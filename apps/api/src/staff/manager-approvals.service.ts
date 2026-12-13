import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
} from "@nestjs/common";
import {
  AttendanceApprovalStatus,
  OrganizationContext,
  Prisma,
  ShiftHandoverStatus,
  ShiftSwapRequestStatus,
  StockTransferRequestStatus,
  WorkItemStatus,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import { InventoryService } from "../locations/inventory.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { TemporalService } from "../temporal/temporal.service.js";
import { WorkItemsService } from "../work-items/work-items.service.js";
import { ShiftSchedulingService } from "./shift-scheduling.service.js";

export type ApprovalEntityType =
  | "ATTENDANCE_APPROVAL"
  | "WORK_ITEM_REVIEW"
  | "SHIFT_SWAP"
  | "SHIFT_HANDOVER"
  | "TRANSFER_REQUEST";

export interface ListManagerApprovalsQuery {
  entityType?: ApprovalEntityType;
  locationId?: string;
  departmentId?: string;
  overdueOnly?: boolean;
  limit?: number;
}

export interface BatchApprovalDecisionItem {
  entityType: ApprovalEntityType;
  entityId: string;
  decision: "APPROVE" | "REJECT";
  note?: string | null;
  approvedOvertimeMinutes?: number | null;
  targetStatus?: "IN_PROGRESS" | "TODO";
  transferNotes?: string | null;
  lineApprovals?: Array<{
    itemId: string;
    approvedQty: number;
    notes?: string | null;
  }>;
}

export interface BatchDecideApprovalsInput {
  decisions: BatchApprovalDecisionItem[];
  continueOnError?: boolean;
}

export interface ManagerApprovalInboxItem {
  entityType: ApprovalEntityType;
  entityId: string;
  title: string;
  status: string;
  locationId: string | null;
  staffId: string | null;
  staffDisplayName: string | null;
  submittedAt: string;
  ageMinutes: number;
  isOverdue: boolean;
  details: Record<string, unknown>;
}

@Injectable()
export class ManagerApprovalsService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(ShiftSchedulingService)
    private readonly shiftSchedulingService: ShiftSchedulingService,
    @Inject(WorkItemsService)
    private readonly workItemsService: WorkItemsService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
    @Optional()
    @Inject(InventoryService)
    private readonly inventoryService?: InventoryService,
  ) {}

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId() ?? null;
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new ForbiddenException(
        "Organization context mismatch detected during request.",
      );
    }
    return tenant.organizationId;
  }

  private auditActorUserId(tenant: AuthenticatedOrganization): string | null {
    if (
      tenant.isServicePrincipal ||
      !tenant.userId ||
      tenant.userId.startsWith("service:") ||
      tenant.userId.startsWith("device:")
    ) {
      return null;
    }
    return tenant.userId;
  }

  private async getAttendancePolicyThresholds(organizationId: string): Promise<{
    escalationMinutes: number;
    defaultGeofenceRadiusMeters: number;
    lateApprovalThresholdMinutes: number;
    overtimeApprovalThresholdMinutes: number;
  }> {
    const delegate = (this.prismaService.raw as any).shiftAttendancePolicy;
    const policy = delegate?.findUnique
      ? await delegate.findUnique({
          where: { organizationId },
          select: {
            approvalEscalationMinutes: true,
            defaultGeofenceRadiusMeters: true,
            lateApprovalThresholdMinutes: true,
            overtimeApprovalThresholdMinutes: true,
          },
        })
      : null;
    return {
      escalationMinutes: policy?.approvalEscalationMinutes ?? 240,
      defaultGeofenceRadiusMeters: policy?.defaultGeofenceRadiusMeters ?? 150,
      lateApprovalThresholdMinutes: policy?.lateApprovalThresholdMinutes ?? 15,
      overtimeApprovalThresholdMinutes:
        policy?.overtimeApprovalThresholdMinutes ?? 0,
    };
  }

  async getApprovalsInbox(
    tenant: AuthenticatedOrganization,
    query: ListManagerApprovalsQuery = {},
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const thresholds = await this.getAttendancePolicyThresholds(organizationId);
    const escalationMinutes = thresholds.escalationMinutes;
    const now = new Date();
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);

    const includeAll = !query.entityType;
    const items: ManagerApprovalInboxItem[] = [];

    if (includeAll || query.entityType === "ATTENDANCE_APPROVAL") {
      const logs = await this.prismaService.scoped.staffAttendanceLog.findMany({
        where: {
          organizationId,
          approvalStatus: AttendanceApprovalStatus.PENDING_APPROVAL,
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.departmentId
            ? { staff: { departmentId: query.departmentId } }
            : {}),
        },
        include: {
          staff: { select: { id: true, employeeCode: true, displayName: true } },
          location: {
            select: {
              id: true,
              code: true,
              name: true,
              geofenceRadiusMeters: true,
            },
          },
          shift: { select: { id: true, shiftNumber: true, startAt: true, endAt: true } },
        },
        orderBy: { clockInAt: "asc" },
        take: 200,
      });

      for (const log of logs) {
        const submittedAtDate = log.clockOutAt ?? log.clockInAt;
        const ageMinutes = Math.max(
          0,
          Math.round((now.getTime() - submittedAtDate.getTime()) / 60_000),
        );
        const exceptionReasons: string[] = [];
        if (log.geofenceStatus === "OUTSIDE_GEOFENCE") {
          exceptionReasons.push("OUTSIDE_GEOFENCE");
        } else if (log.geofenceStatus === "NO_COORDINATES") {
          exceptionReasons.push("NO_GPS_COORDINATES");
        }
        if ((log.lateMinutes ?? 0) > thresholds.lateApprovalThresholdMinutes) {
          exceptionReasons.push("LATE_ARRIVAL");
        }
        if (!log.shiftId) {
          exceptionReasons.push("UNSCHEDULED_SHIFT");
        }
        if ((log.overtimeMinutes ?? 0) > thresholds.overtimeApprovalThresholdMinutes) {
          exceptionReasons.push("OVERTIME");
        }
        if ((log.earlyLeaveMinutes ?? 0) > thresholds.lateApprovalThresholdMinutes) {
          exceptionReasons.push("EARLY_DEPARTURE");
        }
        if (log.adjustmentReason) {
          exceptionReasons.push("MANUAL_ADJUSTMENT");
        }

        const geofenceRadiusMeters =
          log.location?.geofenceRadiusMeters ??
          thresholds.defaultGeofenceRadiusMeters;

        items.push({
          entityType: "ATTENDANCE_APPROVAL",
          entityId: log.id,
          title: `Attendance approval: ${log.staff?.displayName ?? log.staffId}`,
          status: log.approvalStatus,
          locationId: log.locationId ?? null,
          staffId: log.staffId,
          staffDisplayName: log.staff?.displayName ?? null,
          submittedAt: submittedAtDate.toISOString(),
          ageMinutes,
          isOverdue: ageMinutes >= escalationMinutes,
          details: {
            shiftId: log.shiftId,
            shiftNumber: log.shift?.shiftNumber ?? null,
            locationId: log.locationId ?? null,
            locationCode: log.location?.code ?? null,
            locationName: log.location?.name ?? null,
            geofenceRadiusMeters,
            checkInDistanceMeters: log.checkInDistanceMeters ?? null,
            checkInLatitude: log.checkInLatitude ?? null,
            checkInLongitude: log.checkInLongitude ?? null,
            clockInAt: log.clockInAt.toISOString(),
            clockOutAt: log.clockOutAt ? log.clockOutAt.toISOString() : null,
            lateMinutes: log.lateMinutes,
            earlyLeaveMinutes: log.earlyLeaveMinutes,
            overtimeMinutes: log.overtimeMinutes,
            workedMinutes: log.workedMinutes,
            geofenceStatus: log.geofenceStatus,
            verificationMethod: log.verificationMethod,
            exceptionReasons,
            notes: log.notes ?? null,
          },
        });
      }
    }

    if (includeAll || query.entityType === "WORK_ITEM_REVIEW") {
      const workItems = await this.prismaService.scoped.workItem.findMany({
        where: {
          organizationId,
          status: WorkItemStatus.IN_REVIEW,
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        },
        include: {
          assignedStaff: {
            select: { id: true, employeeCode: true, displayName: true },
          },
        },
        orderBy: { updatedAt: "asc" },
        take: 200,
      });

      for (const wi of workItems) {
        const submittedAtDate =
          wi.submittedForReviewAt ?? wi.updatedAt ?? wi.createdAt;
        const ageMinutes = Math.max(
          0,
          Math.round((now.getTime() - submittedAtDate.getTime()) / 60_000),
        );
        items.push({
          entityType: "WORK_ITEM_REVIEW",
          entityId: wi.id,
          title: `${wi.itemNumber}: ${wi.title}`,
          status: wi.status,
          locationId: wi.locationId ?? null,
          staffId: wi.submittedByStaffId ?? wi.assignedStaffId ?? null,
          staffDisplayName: wi.assignedStaff?.displayName ?? null,
          submittedAt: submittedAtDate.toISOString(),
          ageMinutes,
          isOverdue: ageMinutes >= escalationMinutes,
          details: {
            itemNumber: wi.itemNumber,
            priority: wi.priority,
            staffShiftId: wi.staffShiftId,
            reworkCount: wi.reworkCount,
            dueAt: wi.dueAt ? wi.dueAt.toISOString() : null,
          },
        });
      }
    }

    if (includeAll || query.entityType === "SHIFT_SWAP") {
      const swaps = await this.prismaService.scoped.shiftSwapRequest.findMany({
        where: {
          organizationId,
          status: ShiftSwapRequestStatus.PENDING_APPROVAL,
          ...(query.locationId
            ? { shift: { locationId: query.locationId } }
            : {}),
          ...(query.departmentId
            ? { shift: { departmentId: query.departmentId } }
            : {}),
        },
        include: {
          shift: {
            select: {
              id: true,
              shiftNumber: true,
              locationId: true,
              startAt: true,
              endAt: true,
            },
          },
          requesterStaff: { select: { id: true, displayName: true } },
          targetStaff: { select: { id: true, displayName: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 200,
      });

      for (const sw of swaps) {
        const submittedAtDate = sw.peerRespondedAt ?? sw.createdAt;
        const ageMinutes = Math.max(
          0,
          Math.round((now.getTime() - submittedAtDate.getTime()) / 60_000),
        );
        items.push({
          entityType: "SHIFT_SWAP",
          entityId: sw.id,
          title: `Shift swap ${sw.shift?.shiftNumber ?? sw.shiftId} (${sw.requesterStaff?.displayName ?? sw.requesterStaffId})`,
          status: sw.status,
          locationId: sw.shift?.locationId ?? null,
          staffId: sw.requesterStaffId,
          staffDisplayName: sw.requesterStaff?.displayName ?? null,
          submittedAt: submittedAtDate.toISOString(),
          ageMinutes,
          isOverdue: ageMinutes >= escalationMinutes,
          details: {
            requestType: sw.requestType,
            shiftId: sw.shiftId,
            targetStaffId: sw.targetStaffId,
            targetStaffDisplayName: sw.targetStaff?.displayName ?? null,
            reason: sw.reason,
          },
        });
      }
    }

    if (
      (includeAll || query.entityType === "SHIFT_HANDOVER") &&
      (this.prismaService.raw as any).shiftHandover?.findMany
    ) {
      const handovers = await (
        this.prismaService.raw as any
      ).shiftHandover.findMany({
        where: {
          organizationId,
          status: ShiftHandoverStatus.SUBMITTED,
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.departmentId
            ? { shift: { departmentId: query.departmentId } }
            : {}),
        },
        include: {
          shift: {
            select: { id: true, shiftNumber: true, startAt: true, endAt: true },
          },
          submittedByStaff: { select: { id: true, displayName: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 200,
      });

      for (const h of handovers) {
        const submittedAtDate =
          h.submittedAt instanceof Date ? h.submittedAt : new Date(h.submittedAt);
        const ageMinutes = Math.max(
          0,
          Math.round((now.getTime() - submittedAtDate.getTime()) / 60_000),
        );
        items.push({
          entityType: "SHIFT_HANDOVER",
          entityId: h.id,
          title: `Shift handover: ${h.shift?.shiftNumber ?? h.shiftId}`,
          status: h.status,
          locationId: h.locationId ?? null,
          staffId: h.submittedByStaffId,
          staffDisplayName: h.submittedByStaff?.displayName ?? null,
          submittedAt: submittedAtDate.toISOString(),
          ageMinutes,
          isOverdue: ageMinutes >= escalationMinutes,
          details: {
            shiftId: h.shiftId,
            targetNextShiftId: h.targetNextShiftId,
            openWorkItemsCount: h.openWorkItemsCount,
            carryOverWorkItemIds: h.carryOverWorkItemIds ?? [],
            notes: h.notes,
          },
        });
      }
    }

    if (
      (includeAll || query.entityType === "TRANSFER_REQUEST") &&
      (this.prismaService.raw as any).stockTransferRequest?.findMany
    ) {
      const requests = await (
        this.prismaService.raw as any
      ).stockTransferRequest.findMany({
        where: {
          organizationId,
          status: StockTransferRequestStatus.SUBMITTED,
          ...(query.locationId
            ? {
                OR: [
                  { fromLocationId: query.locationId },
                  { toLocationId: query.locationId },
                ],
              }
            : {}),
          ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        },
        include: {
          fromLocation: { select: { id: true, code: true, name: true } },
          toLocation: { select: { id: true, code: true, name: true } },
          lines: {
            include: {
              item: { select: { id: true, sku: true, name: true, unitOfMeasure: true } },
            },
          },
        },
        orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
        take: 200,
      });

      for (const req of requests) {
        const rawDate = req.submittedAt ?? req.createdAt;
        const submittedAtDate =
          rawDate instanceof Date ? rawDate : new Date(rawDate);
        const ageMinutes = Math.max(
          0,
          Math.round((now.getTime() - submittedAtDate.getTime()) / 60_000),
        );
        const lines = Array.isArray(req.lines) ? req.lines : [];
        const totalRequestedQty = lines.reduce(
          (sum: number, l: any) => sum + (l.requestedQty ?? 0),
          0,
        );
        items.push({
          entityType: "TRANSFER_REQUEST",
          entityId: req.id,
          title: `Transfer request ${req.requestNumber}: ${req.fromLocation?.code ?? req.fromLocationId} -> ${req.toLocation?.code ?? req.toLocationId}`,
          status: req.status,
          locationId: req.fromLocationId ?? null,
          staffId: null,
          staffDisplayName: null,
          submittedAt: submittedAtDate.toISOString(),
          ageMinutes,
          isOverdue: ageMinutes >= escalationMinutes,
          details: {
            requestNumber: req.requestNumber,
            priority: req.priority,
            fromLocationId: req.fromLocationId,
            fromLocationCode: req.fromLocation?.code ?? null,
            fromLocationName: req.fromLocation?.name ?? null,
            toLocationId: req.toLocationId,
            toLocationCode: req.toLocation?.code ?? null,
            toLocationName: req.toLocation?.name ?? null,
            departmentId: req.departmentId ?? null,
            neededByAt: req.neededByAt
              ? new Date(req.neededByAt).toISOString()
              : null,
            reason: req.reason ?? null,
            lineCount: lines.length,
            totalRequestedQty,
            lines: lines.map((l: any) => ({
              itemId: l.itemId,
              sku: l.item?.sku ?? null,
              name: l.item?.name ?? null,
              requestedQty: l.requestedQty,
            })),
          },
        });
      }
    }

    const filtered = query.overdueOnly
      ? items.filter((item) => item.isOverdue)
      : items;

    filtered.sort((a, b) => b.ageMinutes - a.ageMinutes);

    const byType: Record<ApprovalEntityType, number> = {
      ATTENDANCE_APPROVAL: 0,
      WORK_ITEM_REVIEW: 0,
      SHIFT_SWAP: 0,
      SHIFT_HANDOVER: 0,
      TRANSFER_REQUEST: 0,
    };
    let overdue = 0;
    for (const item of filtered) {
      byType[item.entityType]++;
      if (item.isOverdue) overdue++;
    }

    return {
      escalationMinutes,
      summary: {
        total: filtered.length,
        overdue,
        byType,
      },
      items: filtered.slice(0, limit),
    };
  }

  async getApprovalsSummary(
    tenant: AuthenticatedOrganization,
    query: Omit<ListManagerApprovalsQuery, "limit"> = {},
  ) {
    const inbox = await this.getApprovalsInbox(tenant, {
      ...query,
      limit: 200,
    });
    return {
      escalationMinutes: inbox.escalationMinutes,
      summary: inbox.summary,
    };
  }

  private assertPermissionForEntity(
    tenant: AuthenticatedOrganization,
    entityType: ApprovalEntityType,
  ) {
    switch (entityType) {
      case "ATTENDANCE_APPROVAL":
        if (
          !hasOrganizationPermission(tenant.role, {
            workShift: ["approveAttendance"],
          })
        ) {
          throw new ForbiddenException(
            "Missing permission: workShift.approveAttendance",
          );
        }
        return;
      case "WORK_ITEM_REVIEW":
        if (
          !hasOrganizationPermission(tenant.role, {
            workItem: ["approve"],
          })
        ) {
          throw new ForbiddenException("Missing permission: workItem.approve");
        }
        return;
      case "SHIFT_SWAP":
        if (
          !hasOrganizationPermission(tenant.role, {
            workShift: ["approveSwap"],
          })
        ) {
          throw new ForbiddenException(
            "Missing permission: workShift.approveSwap",
          );
        }
        return;
      case "SHIFT_HANDOVER":
        if (
          !hasOrganizationPermission(tenant.role, {
            workShift: ["acknowledgeHandover"],
          })
        ) {
          throw new ForbiddenException(
            "Missing permission: workShift.acknowledgeHandover",
          );
        }
        return;
      case "TRANSFER_REQUEST":
        if (
          !hasOrganizationPermission(tenant.role, {
            inventory: ["approveTransfer"],
          })
        ) {
          throw new ForbiddenException(
            "Missing permission: inventory.approveTransfer",
          );
        }
        return;
    }
  }

  async batchDecide(
    tenant: AuthenticatedOrganization,
    input: BatchDecideApprovalsInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (!input.decisions || input.decisions.length === 0) {
      throw new BadRequestException("Provide at least one approval decision.");
    }

    for (const d of input.decisions) {
      this.assertPermissionForEntity(tenant, d.entityType);
    }

    const results: Array<{
      entityType: ApprovalEntityType;
      entityId: string;
      decision: "APPROVE" | "REJECT";
      ok: boolean;
      error?: string;
      record?: unknown;
    }> = [];

    for (const item of input.decisions) {
      try {
        let record: unknown;
        if (item.entityType === "ATTENDANCE_APPROVAL") {
          record = await this.shiftSchedulingService.reviewAttendanceLog(
            tenant,
            item.entityId,
            {
              approve: item.decision === "APPROVE",
              approvedOvertimeMinutes: item.approvedOvertimeMinutes,
              note: item.note,
            },
            ipAddress,
          );
        } else if (item.entityType === "WORK_ITEM_REVIEW") {
          record = await this.workItemsService.reviewWorkItem(
            tenant,
            item.entityId,
            {
              decision: item.decision,
              note: item.note,
              targetStatus: item.targetStatus,
            },
            ipAddress,
          );
        } else if (item.entityType === "SHIFT_SWAP") {
          record = await this.shiftSchedulingService.reviewSwapRequest(
            tenant,
            item.entityId,
            {
              approve: item.decision === "APPROVE",
              note: item.note,
            },
            ipAddress,
          );
        } else if (item.entityType === "SHIFT_HANDOVER") {
          record = await this.shiftSchedulingService.acknowledgeShiftHandover(
            tenant,
            item.entityId,
            {
              status: item.decision === "APPROVE" ? "ACKNOWLEDGED" : "FLAGGED",
              note: item.note,
            },
            ipAddress,
          );
        } else {
          if (!this.inventoryService) {
            throw new BadRequestException("InventoryService is unavailable.");
          }
          if (item.decision === "APPROVE") {
            record = await this.inventoryService.approveTransferRequest(
              tenant,
              item.entityId,
              {
                decisionNote: item.note,
                transferNotes: item.transferNotes,
                lineApprovals: item.lineApprovals,
              },
              ipAddress,
            );
          } else {
            record = await this.inventoryService.rejectTransferRequest(
              tenant,
              item.entityId,
              item.note,
              ipAddress,
            );
          }
        }

        results.push({
          entityType: item.entityType,
          entityId: item.entityId,
          decision: item.decision,
          ok: true,
          record,
        });
      } catch (err) {
        if (!input.continueOnError) {
          throw err;
        }
        results.push({
          entityType: item.entityType,
          entityId: item.entityId,
          decision: item.decision,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const succeeded = results.filter((r) => r.ok).length;
    const failed = results.length - succeeded;

    await this.prismaService.raw.auditLog.create({
      data: {
        organizationId,
        actorUserId: this.auditActorUserId(tenant),
        action: "manager_approvals.batch_decided",
        resourceType: "ManagerApprovalInbox",
        resourceId: organizationId,
        metadata: {
          totalRequested: results.length,
          succeeded,
          failed,
          decisions: results.map((r) => ({
            entityType: r.entityType,
            entityId: r.entityId,
            decision: r.decision,
            ok: r.ok,
          })),
        } as Prisma.InputJsonValue,
        ipAddress: ipAddress ?? null,
      },
    });

    return {
      totalRequested: results.length,
      succeeded,
      failed,
      results,
    };
  }
}
