import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import {
  AttendanceApprovalStatus,
  ExpiryAlertSeverity,
  ExpiryAlertStatus,
  OrganizationContext,
  Prisma,
  PurchaseOrderStatus,
  ShiftHandoverStatus,
  ShiftSwapRequestStatus,
  StaffShiftStatus,
  WorkItemStatus,
  WorkflowAutomationType,
  WorkflowExecutionStatus,
} from "@scace/db";
import { BillingEnforcementService } from "../billing/billing-enforcement.service.js";
import { CommunicationOutboxService } from "../communications/communication-outbox.service.js";
import { CrmBridgeService } from "../crm/crm-bridge.service.js";
import { CrmConnectionService } from "../crm/crm-connection.service.js";
import { PlatformCrmService } from "../crm/platform-crm.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { ExpiryService } from "../expiry/expiry.service.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { ReportsService } from "../reports/reports.service.js";
import { TemporalService } from "./temporal.service.js";
import type {
  ActivityExecutionSummary,
  ApprovalEscalationEntityType,
  TemporalActivities,
  WorkflowAutomationTypeValue,
} from "./temporal.types.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

@Injectable()
export class TemporalActivitiesService {
  private readonly logger = new Logger(TemporalActivitiesService.name);

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(EmailService) private readonly emailService: EmailService,
    @Inject(CommunicationOutboxService)
    private readonly outboxService: CommunicationOutboxService,
    @Inject(ExpiryService) private readonly expiryService: ExpiryService,
    @Inject(ReportsService) private readonly reportsService: ReportsService,
    @Inject(BillingEnforcementService)
    private readonly billingEnforcement: BillingEnforcementService,
    @Inject(OrganizationsService)
    private readonly organizationsService: OrganizationsService,
    @Inject(CrmBridgeService)
    private readonly crmBridgeService: CrmBridgeService,
    @Inject(TemporalService) private readonly temporalService: TemporalService,
    @Optional()
    @Inject(OrderPlanningService)
    private readonly orderPlanningService?: OrderPlanningService,
    @Optional()
    @Inject(CrmConnectionService)
    private readonly crmConnectionService?: CrmConnectionService,
    @Optional()
    @Inject(PlatformCrmService)
    private readonly platformCrmService?: PlatformCrmService,
  ) {}

  createBoundActivities(): TemporalActivities {
    return {
      recordWorkflowLifecycle: (input) => this.recordWorkflowLifecycle(input),
      runExpiryScanActivity: (input) => this.runExpiryScanActivity(input),
      escalateCriticalExpiriesActivity: (input) =>
        this.escalateCriticalExpiriesActivity(input),
      runScheduledReportsActivity: (input) =>
        this.runScheduledReportsActivity(input),
      dispatchOutboxActivity: (input) => this.dispatchOutboxActivity(input),
      emitOrganizationNotificationActivity: (input) =>
        this.emitOrganizationNotificationActivity(input),
      verifyOrderFulfillmentStatusActivity: (input) =>
        this.verifyOrderFulfillmentStatusActivity(input),
      verifyProcurementStatusActivity: (input) =>
        this.verifyProcurementStatusActivity(input),
      verifyProductionBatchStatusActivity: (input) =>
        this.verifyProductionBatchStatusActivity(input),
      evaluateBillingLifecycleActivity: (input) =>
        this.evaluateBillingLifecycleActivity(input),
      provisionOrganizationOnboardingActivity: (input) =>
        this.provisionOrganizationOnboardingActivity(input),
      runStaffShiftAutomationActivity: (input) =>
        this.runStaffShiftAutomationActivity(input),
      sweepWorkItemSlasActivity: (input) =>
        this.sweepWorkItemSlasActivity(input),
      checkPendingApprovalStatusActivity: (input) =>
        this.checkPendingApprovalStatusActivity(input),
      sweepOverdueApprovalsActivity: (input) =>
        this.sweepOverdueApprovalsActivity(input),
      runCrmSyncActivity: (input) => this.runCrmSyncActivity(input),
      evaluatePreorderStockAndNotifyActivity: (input) =>
        this.evaluatePreorderStockAndNotifyActivity(input),
      preparePreorderProductionAndScheduleStaffActivity: (input) =>
        this.preparePreorderProductionAndScheduleStaffActivity(input),
      finalizePreorderReadyActivity: (input) =>
        this.finalizePreorderReadyActivity(input),
    };
  }

  private runWithOrgContext<T>(
    organizationId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    return OrganizationContext.runWithMetadata(
      organizationId,
      {
        actorUserId: "service:temporal",
        authMethod: "TEMPORAL_WORKER",
      },
      fn,
    );
  }

  async recordWorkflowLifecycle(input: {
    organizationId: string;
    workflowId: string;
    workflowType: WorkflowAutomationTypeValue;
    status:
      | "RUNNING"
      | "COMPLETED"
      | "FAILED"
      | "CANCELLED"
      | "FALLBACK_EXECUTED";
    result?: Record<string, unknown>;
    errorMessage?: string | null;
  }): Promise<void> {
    const dbStatus = input.status as WorkflowExecutionStatus;
    const dbType = input.workflowType as WorkflowAutomationType;
    const now = new Date();
    const isTerminal = dbStatus !== WorkflowExecutionStatus.RUNNING;

    await this.runWithOrgContext(input.organizationId, async () => {
      await this.prismaService.raw.organizationWorkflowRun.updateMany({
        where: {
          organizationId: input.organizationId,
          workflowId: input.workflowId,
        },
        data: {
          status: dbStatus,
          ...(input.result !== undefined
            ? { result: input.result as Prisma.InputJsonValue }
            : {}),
          errorMessage: input.errorMessage ?? null,
          ...(isTerminal ? { completedAt: now } : {}),
        },
      });

      await this.prismaService.raw.organizationWorkflowPolicy.updateMany({
        where: {
          organizationId: input.organizationId,
          workflowType: dbType,
        },
        data: {
          lastStatus: dbStatus,
          lastError: input.errorMessage ?? null,
          ...(isTerminal ? { lastCompletedAt: now } : {}),
        },
      });
    });
  }

  async runExpiryScanActivity(input: {
    organizationId: string;
    triggerMode?: "SCHEDULED" | "MANUAL";
  }): Promise<ActivityExecutionSummary> {
    return this.runWithOrgContext(input.organizationId, async () => {
      const summary = await this.expiryService.runScanForOrganization(
        input.organizationId,
        input.triggerMode ?? "SCHEDULED",
        "service:temporal",
      );
      return {
        ok: true,
        summary: `Scanned ${summary.lotsScanned} lots (${summary.alertsCreated} alerts created, ${summary.autoQuarantinedLotsCount} auto-quarantined).`,
        processedCount: summary.lotsScanned,
        details: summary as unknown as Record<string, unknown>,
      };
    });
  }

  async escalateCriticalExpiriesActivity(input: {
    organizationId: string;
  }): Promise<ActivityExecutionSummary> {
    return this.runWithOrgContext(input.organizationId, async () => {
      const criticalOpen =
        await this.prismaService.scoped.stockExpiryAlert.count({
          where: {
            organizationId: input.organizationId,
            status: ExpiryAlertStatus.OPEN,
            severity: {
              in: [ExpiryAlertSeverity.CRITICAL, ExpiryAlertSeverity.EXPIRED],
            },
          },
        });

      return {
        ok: true,
        summary:
          criticalOpen > 0
            ? `${criticalOpen} open critical/expired lot alert(s) require review.`
            : "No unresolved critical expiry alerts.",
        processedCount: criticalOpen,
        details: { criticalOpen },
      };
    });
  }

  async runScheduledReportsActivity(input: {
    organizationId: string;
    scheduleId?: string | null;
    triggerMode?: "SCHEDULED" | "MANUAL";
  }): Promise<ActivityExecutionSummary> {
    return this.runWithOrgContext(input.organizationId, async () => {
      const result = await this.reportsService.runDueSchedulesForOrganization(
        input.organizationId,
        input.scheduleId ?? null,
        input.triggerMode ?? "SCHEDULED",
      );
      return {
        ok: true,
        summary: `Executed ${result.executedCount} scheduled report(s).`,
        processedCount: result.executedCount,
        details: result as unknown as Record<string, unknown>,
      };
    });
  }

  async dispatchOutboxActivity(input: {
    organizationId: string;
    batchSize?: number;
  }): Promise<ActivityExecutionSummary> {
    return this.runWithOrgContext(input.organizationId, async () => {
      const res = await this.outboxService.dispatchPendingEvents(
        input.batchSize ?? 25,
        input.organizationId,
      );
      return {
        ok: true,
        summary: `Dispatched ${res.dispatchedCount}/${res.processedCount} outbox event(s).`,
        processedCount: res.processedCount,
        details: res as unknown as Record<string, unknown>,
      };
    });
  }

  async emitOrganizationNotificationActivity(input: {
    organizationId: string;
    eventType: string;
    subject: string;
    message: string;
    entityType?: string;
    entityId?: string;
    targetRoles?: string[];
    payload?: Record<string, unknown>;
  }): Promise<ActivityExecutionSummary> {
    return this.runWithOrgContext(input.organizationId, async () => {
      await this.prismaService.raw.auditLog.create({
        data: {
          organizationId: input.organizationId,
          actorUserId: null,
          action: `workflow.notification.${input.eventType.toLowerCase()}`,
          resourceType: input.entityType ?? "Organization",
          resourceId: input.entityId ?? null,
          metadata: {
            eventType: input.eventType,
            subject: input.subject,
            message: input.message,
            ...(input.payload ?? {}),
          } as Prisma.InputJsonValue,
        },
      });

      const roles =
        input.targetRoles && input.targetRoles.length > 0
          ? input.targetRoles.map((r) => r.toLowerCase())
          : ["owner", "admin"];

      const members = await this.prismaService.raw.member.findMany({
        where: {
          organizationId: input.organizationId,
          role: { in: roles },
        },
        include: {
          user: { select: { email: true } },
        },
      });

      const recipients = Array.from(
        new Set(
          members
            .map((m) => m.user?.email?.trim().toLowerCase())
            .filter((e): e is string => Boolean(e)),
        ),
      );

      let sentCount = 0;
      for (const to of recipients) {
        try {
          await this.emailService.sendEmail({
            to,
            subject: input.subject,
            text: input.message,
            html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;"><h2 style="margin:0 0 12px;font-size:18px;">${escapeHtml(input.subject)}</h2><p style="margin:0;line-height:1.5;color:#334155;">${escapeHtml(input.message)}</p></div>`,
          });
          sentCount += 1;
        } catch (err) {
          this.logger.warn(
            `Workflow notification email failed for ${to}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }

      return {
        ok: true,
        summary: `Recorded workflow notification ${input.eventType} (${sentCount} email(s)).`,
        processedCount: sentCount,
        details: { recipientsCount: recipients.length, sentCount },
      };
    });
  }

  async verifyOrderFulfillmentStatusActivity(input: {
    organizationId: string;
    orderId: string;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      const order = await this.prismaService.scoped.order.findFirst({
        where: { id: input.orderId, organizationId: input.organizationId },
        select: {
          id: true,
          status: true,
          paidAmountCents: true,
          totalCents: true,
        },
      });
      if (!order) {
        return {
          exists: false,
          status: "NOT_FOUND",
          isPaid: false,
          isFulfilled: false,
        };
      }
      return {
        exists: true,
        status: order.status,
        isPaid: order.paidAmountCents >= order.totalCents,
        isFulfilled:
          order.status === "FULFILLED" ||
          order.status === "COMPLETED" ||
          order.status === "CANCELLED",
      };
    });
  }

  async verifyProcurementStatusActivity(input: {
    organizationId: string;
    purchaseOrderId: string;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      const po = await this.prismaService.scoped.purchaseOrder.findFirst({
        where: {
          id: input.purchaseOrderId,
          organizationId: input.organizationId,
        },
        select: { id: true, status: true },
      });
      if (!po) {
        return { exists: false, status: "NOT_FOUND", isReceived: false };
      }
      return {
        exists: true,
        status: po.status,
        isReceived:
          po.status === PurchaseOrderStatus.RECEIVED ||
          po.status === PurchaseOrderStatus.CANCELLED,
      };
    });
  }

  async verifyProductionBatchStatusActivity(input: {
    organizationId: string;
    batchId: string;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      const batch = await this.prismaService.scoped.productionBatch.findFirst({
        where: { id: input.batchId, organizationId: input.organizationId },
        select: { id: true, status: true, qcStatus: true },
      });
      if (!batch) {
        return { exists: false, status: "NOT_FOUND", qcStatus: "UNKNOWN" };
      }
      return {
        exists: true,
        status: batch.status,
        qcStatus: batch.qcStatus,
      };
    });
  }

  async evaluateBillingLifecycleActivity(input: { organizationId: string }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      const entitlement =
        await this.billingEnforcement.evaluateOrganizationEntitlement(
          input.organizationId,
          { skipCache: true },
        );
      return {
        status: entitlement.status,
        inGracePeriod: entitlement.inGracePeriod,
        isLockedOut: entitlement.isLockedOut,
        daysRemainingInTrial: entitlement.daysRemainingInTrial,
        daysRemainingInGrace: entitlement.daysRemainingInGrace,
      };
    });
  }

  async provisionOrganizationOnboardingActivity(input: {
    organizationId: string;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      await this.organizationsService.getOrCreateSettings(input.organizationId);
      const schedules =
        await this.temporalService.ensureDefaultSchedulesForOrganization(
          input.organizationId,
          "service:temporal",
        );

      const [locationCount, memberCount] = await Promise.all([
        this.prismaService.scoped.location.count({
          where: { organizationId: input.organizationId },
        }),
        this.prismaService.raw.member.count({
          where: { organizationId: input.organizationId },
        }),
      ]);

      if (this.crmConnectionService) {
        try {
          const runtime = this.platformCrmService
            ? await this.platformCrmService.resolveEffectiveRuntimeConfig()
            : null;
          if (
            !runtime ||
            (runtime.configured && runtime.isEnabled && runtime.autoProvisionOnOrgCreate)
          ) {
            await this.crmConnectionService.provisionOrganizationWorkspace(
              input.organizationId,
              {
                actorUserId: "service:temporal",
                throwIfUnconfigured: false,
                throwOnError: false,
              },
            );
          }
        } catch (crmErr) {
          this.logger.warn(
            `CRM onboarding provisioning fallback skipped for ${input.organizationId}: ${
              crmErr instanceof Error ? crmErr.message : String(crmErr)
            }`,
          );
        }
      }

      return {
        defaultsVerified: true,
        schedulesProvisioned: schedules.length > 0,
        setupRemaining: locationCount === 0 || memberCount <= 1,
      };
    });
  }

  async runStaffShiftAutomationActivity(input: {
    organizationId: string;
    shiftId?: string | null;
    lookaheadHours?: number;
  }): Promise<ActivityExecutionSummary> {
    return this.runWithOrgContext(input.organizationId, async () => {
      const now = new Date();
      const horizon = new Date(
        now.getTime() + (input.lookaheadHours ?? 24) * 60 * 60 * 1000,
      );

      const [upcomingShifts, openShifts] = await Promise.all([
        this.prismaService.scoped.staffShift.count({
          where: {
            organizationId: input.organizationId,
            ...(input.shiftId ? { id: input.shiftId } : {}),
            status: StaffShiftStatus.PUBLISHED,
            startAt: { gte: now, lte: horizon },
          },
        }),
        this.prismaService.scoped.staffShift.count({
          where: {
            organizationId: input.organizationId,
            ...(input.shiftId ? { id: input.shiftId } : {}),
            status: StaffShiftStatus.OPEN,
            startAt: { gte: now, lte: horizon },
          },
        }),
      ]);

      if (openShifts > 0) {
        await this.emitOrganizationNotificationActivity({
          organizationId: input.organizationId,
          eventType: "STAFF_OPEN_SHIFTS_ALERT",
          subject: `${openShifts} open shift(s) need coverage`,
          message: `There are ${openShifts} open shift(s) starting within the next ${input.lookaheadHours ?? 24} hours.`,
          entityType: "StaffShift",
          entityId: input.shiftId ?? undefined,
          targetRoles: ["owner", "admin", "manager"],
        });
      }

      return {
        ok: true,
        summary: `Checked ${upcomingShifts} upcoming and ${openShifts} open shift(s).`,
        processedCount: upcomingShifts + openShifts,
        details: { upcomingShifts, openShifts },
      };
    });
  }

  async sweepWorkItemSlasActivity(input: {
    organizationId: string;
    workItemId?: string | null;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      if (input.workItemId) {
        const item = await this.prismaService.scoped.workItem.findFirst({
          where: {
            id: input.workItemId,
            organizationId: input.organizationId,
          },
          select: { id: true, status: true, dueAt: true },
        });
        if (!item) {
          return {
            overdueCount: 0,
            completed: true,
            summary: "Work item no longer exists.",
          };
        }
        const done =
          item.status === WorkItemStatus.DONE ||
          item.status === WorkItemStatus.CANCELLED;
        const overdue =
          !done && item.dueAt !== null && item.dueAt.getTime() <= Date.now();
        return {
          overdueCount: overdue ? 1 : 0,
          completed: done,
          summary: done
            ? "Work item completed."
            : overdue
              ? "Work item exceeded dueAt SLA."
              : "Work item within SLA.",
        };
      }

      const overdueCount = await this.prismaService.scoped.workItem.count({
        where: {
          organizationId: input.organizationId,
          status: {
            in: [
              WorkItemStatus.TODO,
              WorkItemStatus.IN_PROGRESS,
              WorkItemStatus.BLOCKED,
              WorkItemStatus.IN_REVIEW,
            ],
          },
          dueAt: { lt: new Date() },
        },
      });

      if (overdueCount > 0) {
        await this.emitOrganizationNotificationActivity({
          organizationId: input.organizationId,
          eventType: "WORK_ITEMS_OVERDUE_DIGEST",
          subject: `${overdueCount} work item(s) past due`,
          message: `${overdueCount} active work item(s) have passed their scheduled due date.`,
          entityType: "WorkItem",
          targetRoles: ["owner", "admin", "manager"],
        });
      }

      return {
        overdueCount,
        completed: overdueCount === 0,
        summary: `Found ${overdueCount} overdue work item(s).`,
      };
    });
  }

  async checkPendingApprovalStatusActivity(input: {
    organizationId: string;
    entityType: ApprovalEscalationEntityType;
    entityId: string;
  }): Promise<{ exists: boolean; stillPending: boolean; summary: string }> {
    return this.runWithOrgContext(input.organizationId, async () => {
      switch (input.entityType) {
        case "ATTENDANCE_APPROVAL": {
          const log = await this.prismaService.scoped.staffAttendanceLog.findFirst({
            where: { id: input.entityId, organizationId: input.organizationId },
            select: { id: true, approvalStatus: true },
          });
          if (!log) {
            return { exists: false, stillPending: false, summary: "Attendance log missing." };
          }
          const stillPending = log.approvalStatus === AttendanceApprovalStatus.PENDING_APPROVAL;
          return {
            exists: true,
            stillPending,
            summary: stillPending ? "Attendance approval still pending." : "Attendance already reviewed.",
          };
        }
        case "WORK_ITEM_REVIEW": {
          const item = await this.prismaService.scoped.workItem.findFirst({
            where: { id: input.entityId, organizationId: input.organizationId },
            select: { id: true, status: true },
          });
          if (!item) {
            return { exists: false, stillPending: false, summary: "Work item missing." };
          }
          const stillPending = item.status === WorkItemStatus.IN_REVIEW;
          return {
            exists: true,
            stillPending,
            summary: stillPending ? "Work item still awaits review." : "Work item review resolved.",
          };
        }
        case "SHIFT_SWAP": {
          const swap = await this.prismaService.scoped.shiftSwapRequest.findFirst({
            where: { id: input.entityId, organizationId: input.organizationId },
            select: { id: true, status: true },
          });
          if (!swap) {
            return { exists: false, stillPending: false, summary: "Swap request missing." };
          }
          const stillPending = swap.status === ShiftSwapRequestStatus.PENDING_APPROVAL;
          return {
            exists: true,
            stillPending,
            summary: stillPending ? "Shift swap still awaits manager approval." : "Shift swap resolved.",
          };
        }
        case "SHIFT_HANDOVER": {
          const handover = await this.prismaService.scoped.shiftHandover.findFirst({
            where: { id: input.entityId, organizationId: input.organizationId },
            select: { id: true, status: true },
          });
          if (!handover) {
            return { exists: false, stillPending: false, summary: "Shift handover missing." };
          }
          const stillPending = handover.status === ShiftHandoverStatus.SUBMITTED;
          return {
            exists: true,
            stillPending,
            summary: stillPending ? "Shift handover awaits acknowledgment." : "Shift handover resolved.",
          };
        }
      }
    });
  }

  async sweepOverdueApprovalsActivity(input: {
    organizationId: string;
    escalateAfterMinutes?: number;
  }): Promise<{ overdueCount: number; byType: Record<string, number>; summary: string }> {
    return this.runWithOrgContext(input.organizationId, async () => {
      const policy = await this.prismaService.raw.shiftAttendancePolicy?.findUnique?.({
        where: { organizationId: input.organizationId },
      });
      const slaMinutes = input.escalateAfterMinutes ?? policy?.approvalEscalationMinutes ?? 240;
      const cutoff = new Date(Date.now() - slaMinutes * 60_000);

      const [attendanceCount, workItemCount, swapCount, handoverCount] = await Promise.all([
        this.prismaService.scoped.staffAttendanceLog.count({
          where: {
            organizationId: input.organizationId,
            approvalStatus: AttendanceApprovalStatus.PENDING_APPROVAL,
            updatedAt: { lt: cutoff },
          },
        }),
        this.prismaService.scoped.workItem.count({
          where: {
            organizationId: input.organizationId,
            status: WorkItemStatus.IN_REVIEW,
            OR: [
              { submittedForReviewAt: { lt: cutoff } },
              { submittedForReviewAt: null, updatedAt: { lt: cutoff } },
            ],
          },
        }),
        this.prismaService.scoped.shiftSwapRequest.count({
          where: {
            organizationId: input.organizationId,
            status: ShiftSwapRequestStatus.PENDING_APPROVAL,
            updatedAt: { lt: cutoff },
          },
        }),
        this.prismaService.scoped.shiftHandover.count({
          where: {
            organizationId: input.organizationId,
            status: ShiftHandoverStatus.SUBMITTED,
            createdAt: { lt: cutoff },
          },
        }),
      ]);

      const overdueCount = attendanceCount + workItemCount + swapCount + handoverCount;
      const byType = {
        ATTENDANCE_APPROVAL: attendanceCount,
        WORK_ITEM_REVIEW: workItemCount,
        SHIFT_SWAP: swapCount,
        SHIFT_HANDOVER: handoverCount,
      };

      if (overdueCount > 0) {
        await this.emitOrganizationNotificationActivity({
          organizationId: input.organizationId,
          eventType: "MANAGER_APPROVAL_OVERDUE_DIGEST",
          subject: `${overdueCount} overdue manager approval(s) require action`,
          message: `Overdue approvals beyond ${slaMinutes}m SLA — Attendance: ${attendanceCount}, Work Items: ${workItemCount}, Swaps: ${swapCount}, Handovers: ${handoverCount}.`,
          entityType: "ManagerApproval",
          targetRoles: ["owner", "admin", "manager"],
          payload: { slaMinutes, byType },
        });
      }

      return {
        overdueCount,
        byType,
        summary: `Found ${overdueCount} overdue manager approval(s) beyond ${slaMinutes}m SLA.`,
      };
    });
  }

  async runCrmSyncActivity(input: {
    organizationId: string;
    mode?: "WEBHOOK_RETRY" | "CATALOG_SYNC" | "FULL_SYNC";
    webhookEventId?: string | null;
  }): Promise<ActivityExecutionSummary> {
    return this.runWithOrgContext(input.organizationId, async () => {
      const conn = await this.prismaService.raw.crmConnection.findFirst({
        where: { organizationId: input.organizationId },
        select: { id: true, isEnabled: true },
      });
      if (!conn || !conn.isEnabled) {
        return {
          ok: true,
          summary: "CRM integration is not enabled for this organization.",
          processedCount: 0,
        };
      }

      if (input.mode === "CATALOG_SYNC" || input.mode === "FULL_SYNC") {
        const res = await this.crmBridgeService.pushCatalogToCustomerMates(
          {
            organizationId: input.organizationId,
            memberId: "system",
            role: "owner",
            userId: "service:temporal",
          },
          {},
        );
        return {
          ok: true,
          summary: `Synced ${res.pushedCount} catalog item(s) to CustomerMates CRM.`,
          processedCount: res.pushedCount,
          details: res as unknown as Record<string, unknown>,
        };
      }

      const recentEvents =
        await this.prismaService.scoped.crmWebhookEvent.count({
          where: {
            organizationId: input.organizationId,
            ...(input.webhookEventId ? { id: input.webhookEventId } : {}),
          },
        });

      return {
        ok: true,
        summary: `Verified CRM sync state (${recentEvents} webhook event(s)).`,
        processedCount: recentEvents,
      };
    });
  }

  async evaluatePreorderStockAndNotifyActivity(input: {
    organizationId: string;
    orderId: string;
    notifyOnPlaced?: boolean;
    notifyOnShortfall?: boolean;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      if (this.orderPlanningService) {
        return this.orderPlanningService.evaluatePreorderStockForWorkflow(
          input.organizationId,
          input.orderId,
          {
            notifyOnPlaced: input.notifyOnPlaced,
            notifyOnShortfall: input.notifyOnShortfall,
          },
        );
      }

      const order = await this.prismaService.raw.order.findFirst({
        where: { id: input.orderId, organizationId: input.organizationId },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          planningStatus: true,
        },
      });
      if (!order) {
        return {
          exists: false,
          cancelled: false,
          alreadyReady: false,
          materialsReady: false,
          orderNumber: null,
          planningStatus: "NOT_FOUND",
          shortfalls: [],
        };
      }
      return {
        exists: true,
        cancelled: order.status === "CANCELLED",
        alreadyReady: order.planningStatus === "READY",
        materialsReady: order.planningStatus !== "AWAITING_RESTOCK",
        orderNumber: order.orderNumber,
        planningStatus: order.planningStatus,
        shortfalls: [],
      };
    });
  }

  async preparePreorderProductionAndScheduleStaffActivity(input: {
    organizationId: string;
    orderId: string;
    autoAssignOperators?: boolean;
    maxStaffUtilizationPct?: number;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      if (this.orderPlanningService) {
        return this.orderPlanningService.prepareAndSchedulePreorderFromWorkflow(
          input.organizationId,
          input.orderId,
          {
            autoAssignOperators: input.autoAssignOperators,
            maxStaffUtilizationPct: input.maxStaffUtilizationPct,
          },
        );
      }

      return {
        ok: false,
        materialsReady: false,
        planningStatus: "UNAVAILABLE",
        batchIds: [],
        workItemIds: [],
        assignedShiftIds: [],
        assignedStaffIds: [],
        shortfalls: [],
      };
    });
  }

  async finalizePreorderReadyActivity(input: {
    organizationId: string;
    orderId: string;
  }) {
    return this.runWithOrgContext(input.organizationId, async () => {
      if (this.orderPlanningService) {
        return this.orderPlanningService.finalizePreorderReadyFromWorkflow(
          input.organizationId,
          input.orderId,
        );
      }

      return {
        ok: false,
        orderId: input.orderId,
        planningStatus: "UNAVAILABLE",
        fulfillmentStatus: "UNAVAILABLE",
        readyNotified: false,
      };
    });
  }
}
