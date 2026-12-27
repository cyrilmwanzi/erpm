import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  DeviceCheckInMethod,
  DeviceCheckInStatus,
  OrganizationContext,
  type Prisma,
  RegisteredDeviceStatus,
  RegisteredDeviceType,
  StaffStatus,
} from "@scace/db";
import {
  generateDeviceSetupCode,
  generateRandomToken,
  hashPinSecret,
  matchesIpAllowlist,
  normalizeSetupCode,
  sha256Hex,
  verifyPinSecret,
} from "../auth/crypto.utils.js";
import {
  getResolvedPermissionsForRole,
  hasOrganizationPermission,
  intersectPermissionsWithScopes,
  isValidErpScope,
  normalizeScopesInput,
} from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { RedisService } from "../redis/redis.service.js";

export interface CreateDeviceInput {
  name: string;
  deviceCode?: string;
  deviceType: RegisteredDeviceType;
  locationId: string;
  workCenterId?: string | null;
  allowedScopes?: string[];
  requireUserCheckIn?: boolean;
  restrictToBranchStaff?: boolean;
  checkInTtlMinutes?: number;
  idleTimeoutMinutes?: number;
  ipAllowlist?: string[];
  setupExpiresInMinutes?: number;
  metadata?: Record<string, unknown> | null;
}

export interface UpdateDeviceConfigInput {
  name?: string;
  deviceCode?: string | null;
  locationId?: string;
  workCenterId?: string | null;
  status?: "ACTIVE" | "SUSPENDED";
  allowedScopes?: string[];
  requireUserCheckIn?: boolean;
  restrictToBranchStaff?: boolean;
  checkInTtlMinutes?: number;
  idleTimeoutMinutes?: number;
  ipAllowlist?: string[];
  trusted?: boolean;
  metadata?: Record<string, unknown> | null;
}

export interface IssueSetupTokenInput {
  expiresInMinutes?: number;
}

export interface InitializeDeviceInput {
  setupToken?: string;
  setupCode?: string;
  deviceIdentifier: string;
  name?: string;
  osVersion?: string;
  appVersion?: string;
  metadata?: Record<string, unknown> | null;
}

export interface ListDevicesQuery {
  deviceType?: RegisteredDeviceType;
  status?: RegisteredDeviceStatus;
  locationId?: string;
  workCenterId?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface SetStaffDeviceCredentialInput {
  pin?: string;
  badgeCode?: string;
  clearBadge?: boolean;
  isActive?: boolean;
}

export interface DeviceCheckInInput {
  pin?: string;
  badgeCode?: string;
  employeeCode?: string;
  staffId?: string;
  deviceId?: string;
}

export interface VerifiedDeviceCredential {
  deviceId: string;
  organizationId: string;
  name: string;
  deviceCode: string | null;
  deviceType: RegisteredDeviceType;
  deviceIdentifier: string;
  locationId: string | null;
  workCenterId: string | null;
  allowedScopes: string[];
  requireUserCheckIn: boolean;
  restrictToBranchStaff: boolean;
  checkInTtlMinutes: number;
  idleTimeoutMinutes: number;
}

export interface ResolvedDeviceCheckInOperator {
  sessionId: string;
  organizationId: string;
  deviceId: string;
  staffId: string;
  employeeCode: string | null;
  displayName: string;
  memberId: string;
  role: string;
  userId: string;
  userEmail: string;
  userName: string;
  emailVerified: boolean;
  locationId: string | null;
  checkInMethod: DeviceCheckInMethod;
  checkedInAt: Date;
  expiresAt: Date;
}

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCK_MINUTES = 15;
const DEVICE_FAILURE_WINDOW_LIMIT = 12;

@Injectable()
export class DevicesService {
  private readonly lastSeenTouchMap = new Map<string, number>();
  private readonly sessionTouchMap = new Map<string, number>();
  private readonly fallbackDeviceFailures = new Map<string, { count: number; resetAt: number }>();

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(RedisService) private readonly redisService: RedisService,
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

  private async recordAuditTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      actorUserId?: string | null;
      action: string;
      resourceType: string;
      resourceId?: string | null;
      metadata?: Record<string, unknown>;
      ipAddress?: string | null;
    },
  ) {
    try {
      await tx.auditLog.create({
        data: {
          organizationId: params.organizationId,
          actorUserId: params.actorUserId ?? null,
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId ?? null,
          metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
          ipAddress: params.ipAddress ?? null,
        },
      });
    } catch {
      // Non-fatal if audit log write cannot complete
    }
  }

  private sanitizeDevice(device: {
    credentialHash?: unknown;
    [key: string]: unknown;
  }) {
    const { credentialHash: _hash, ...safe } = device;
    return safe;
  }

  private defaultDeviceCode(deviceType: RegisteredDeviceType): string {
    const prefix =
      deviceType === "POS_TERMINAL"
        ? "POS"
        : deviceType === "PRODUCTION_KIOSK"
          ? "PROD"
          : deviceType === "SCANNER"
            ? "SCAN"
            : deviceType === "ANDROID"
              ? "AND"
              : "DEV";
    const suffix = generateRandomToken(4)
      .replace(/[^A-Za-z0-9]/g, "")
      .toUpperCase()
      .slice(0, 6);
    return `${prefix}-${suffix || "0001"}`;
  }

  private validateAllowedScopes(scopes?: string[]): string[] {
    if (!scopes || scopes.length === 0) {
      return [];
    }
    const normalized = normalizeScopesInput(scopes);
    for (const s of normalized) {
      if (!isValidErpScope(s)) {
        throw new BadRequestException(`Invalid ERP scope "${s}" in device allowedScopes.`);
      }
    }
    return normalized;
  }

  private async createSetupTokenTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      deviceId: string;
      createdByUserId: string;
      expiresInMinutes: number;
    },
  ) {
    const setupCode = generateDeviceSetupCode();
    const setupToken = `scace_dsetup_${generateRandomToken(24)}`;
    const setupCodeHash = sha256Hex(normalizeSetupCode(setupCode));
    const setupTokenHash = sha256Hex(setupToken);
    const expiresAt = new Date(
      Date.now() + Math.min(Math.max(params.expiresInMinutes, 5), 1440) * 60_000,
    );

    const record = await tx.deviceSetupToken.create({
      data: {
        organizationId: params.organizationId,
        deviceId: params.deviceId,
        setupCodePrefix: setupCode.slice(0, 4),
        setupCodeHash,
        setupTokenHash,
        createdByUserId: params.createdByUserId,
        expiresAt,
      },
    });

    return {
      id: record.id,
      setupCode,
      setupToken,
      expiresAt,
    };
  }

  private deviceInclude() {
    return {
      location: {
        select: { id: true, code: true, name: true, type: true, status: true },
      },
      workCenter: {
        select: { id: true, code: true, name: true, status: true, locationId: true },
      },
      checkInSessions: {
        where: { status: DeviceCheckInStatus.ACTIVE },
        take: 1,
        orderBy: { checkedInAt: "desc" as const },
        select: {
          id: true,
          staffId: true,
          userId: true,
          memberId: true,
          checkInMethod: true,
          checkedInAt: true,
          lastActivityAt: true,
          expiresAt: true,
          staff: {
            select: {
              id: true,
              employeeCode: true,
              displayName: true,
              jobTitle: true,
            },
          },
        },
      },
    };
  }

  // ==========================================
  // Admin Provisioning & Device Management
  // ==========================================

  async createDevice(
    tenant: AuthenticatedOrganization,
    input: CreateDeviceInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const allowedScopes = this.validateAllowedScopes(input.allowedScopes);

    return this.prismaService.raw.$transaction(async (tx) => {
      const location = await tx.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true, code: true, name: true, type: true, status: true },
      });
      if (!location) {
        throw new NotFoundException("Branch location was not found in this organization.");
      }
      if (location.status === "ARCHIVED") {
        throw new BadRequestException("Cannot initialize a device to an archived branch.");
      }

      if (input.workCenterId) {
        const wc = await tx.workCenter.findFirst({
          where: { id: input.workCenterId, organizationId },
          select: { id: true, locationId: true },
        });
        if (!wc) {
          throw new NotFoundException("Work center was not found in this organization.");
        }
        if (wc.locationId !== location.id) {
          throw new BadRequestException(
            "Selected work center belongs to a different branch location.",
          );
        }
      }

      const deviceCode = (
        input.deviceCode?.trim() || this.defaultDeviceCode(input.deviceType)
      ).toUpperCase();

      const existingCode = await tx.registeredDevice.findFirst({
        where: { organizationId, deviceCode },
        select: { id: true },
      });
      if (existingCode) {
        throw new ConflictException(`Device code "${deviceCode}" already exists.`);
      }

      const pendingIdentifier = `pending:${generateRandomToken(12)}`;

      const created = await tx.registeredDevice.create({
        data: {
          organizationId,
          locationId: location.id,
          workCenterId: input.workCenterId ?? null,
          deviceType: input.deviceType,
          deviceCode,
          deviceIdentifier: pendingIdentifier,
          name: input.name.trim(),
          allowedScopes,
          requireUserCheckIn: input.requireUserCheckIn ?? true,
          restrictToBranchStaff: input.restrictToBranchStaff ?? false,
          checkInTtlMinutes: input.checkInTtlMinutes ?? 720,
          idleTimeoutMinutes: input.idleTimeoutMinutes ?? 30,
          status: RegisteredDeviceStatus.PENDING_INITIALIZATION,
          trusted: true,
          ipAllowlist: input.ipAllowlist ?? [],
          createdByUserId: tenant.userId,
          metadata: (input.metadata ?? null) as Prisma.InputJsonValue,
        },
        include: this.deviceInclude(),
      });

      const setup = await this.createSetupTokenTx(tx, {
        organizationId,
        deviceId: created.id,
        createdByUserId: tenant.userId,
        expiresInMinutes: input.setupExpiresInMinutes ?? 15,
      });

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: tenant.userId,
        action: "device.created",
        resourceType: "RegisteredDevice",
        resourceId: created.id,
        metadata: {
          deviceCode: created.deviceCode,
          deviceType: created.deviceType,
          locationId: created.locationId,
          workCenterId: created.workCenterId,
          requireUserCheckIn: created.requireUserCheckIn,
        },
        ipAddress,
      });

      return {
        device: this.sanitizeDevice(created),
        setupCode: setup.setupCode,
        setupToken: setup.setupToken,
        setupExpiresAt: setup.expiresAt,
        warning:
          "Provide this setup code or setup token to the branch device once. It expires automatically and cannot be retrieved again.",
      };
    });
  }

  async issueSetupToken(
    tenant: AuthenticatedOrganization,
    deviceId: string,
    input: IssueSetupTokenInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const device = await tx.registeredDevice.findFirst({
        where: { id: deviceId, organizationId },
      });
      if (!device) {
        throw new NotFoundException("Registered device was not found.");
      }
      if (device.status === RegisteredDeviceStatus.REVOKED) {
        throw new BadRequestException(
          "Revoked devices cannot receive setup tokens; create a new device instead.",
        );
      }

      const now = new Date();
      await tx.deviceSetupToken.updateMany({
        where: {
          organizationId,
          deviceId: device.id,
          consumedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      const setup = await this.createSetupTokenTx(tx, {
        organizationId,
        deviceId: device.id,
        createdByUserId: tenant.userId,
        expiresInMinutes: input.expiresInMinutes ?? 15,
      });

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: tenant.userId,
        action: "device.setup_token_issued",
        resourceType: "RegisteredDevice",
        resourceId: device.id,
        metadata: {
          setupCodePrefix: setup.setupCode.slice(0, 4),
          expiresAt: setup.expiresAt.toISOString(),
        },
        ipAddress,
      });

      return {
        deviceId: device.id,
        deviceCode: device.deviceCode,
        setupCode: setup.setupCode,
        setupToken: setup.setupToken,
        setupExpiresAt: setup.expiresAt,
        warning:
          "Store and deliver this one-time setup credential securely; it will not be shown again.",
      };
    });
  }

  async listDevices(tenant: AuthenticatedOrganization, query: ListDevicesQuery) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const search = query.search?.trim();

    const rows = await this.prismaService.scoped.registeredDevice.findMany({
      where: {
        organizationId,
        ...(query.deviceType ? { deviceType: query.deviceType } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { deviceCode: { contains: search, mode: "insensitive" } },
                { deviceIdentifier: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: this.deviceInclude(),
      orderBy: [{ lastSeenAt: "desc" }, { createdAt: "desc" }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = (hasMore ? rows.slice(0, limit) : rows).map((d) =>
      this.sanitizeDevice(d),
    );

    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  async getDevice(tenant: AuthenticatedOrganization, deviceId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const device = await this.prismaService.scoped.registeredDevice.findFirst({
      where: { id: deviceId, organizationId },
      include: this.deviceInclude(),
    });
    if (!device) {
      throw new NotFoundException("Registered device was not found.");
    }
    return this.sanitizeDevice(device);
  }

  async updateDevice(
    tenant: AuthenticatedOrganization,
    deviceId: string,
    input: UpdateDeviceConfigInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const allowedScopes =
      input.allowedScopes !== undefined
        ? this.validateAllowedScopes(input.allowedScopes)
        : undefined;

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.registeredDevice.findFirst({
        where: { id: deviceId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Registered device was not found.");
      }
      if (existing.status === RegisteredDeviceStatus.REVOKED) {
        throw new BadRequestException(
          "Revoked devices cannot be modified; register and initialize a new device.",
        );
      }

      const nextLocationId =
        input.locationId !== undefined ? input.locationId : existing.locationId;

      if (input.locationId) {
        const loc = await tx.location.findFirst({
          where: { id: input.locationId, organizationId },
          select: { id: true, status: true },
        });
        if (!loc) {
          throw new NotFoundException("Branch location was not found.");
        }
        if (loc.status === "ARCHIVED") {
          throw new BadRequestException("Cannot assign device to an archived branch.");
        }
      }

      const nextWorkCenterId =
        input.workCenterId !== undefined
          ? input.workCenterId
          : existing.workCenterId;

      if (nextWorkCenterId) {
        const wc = await tx.workCenter.findFirst({
          where: { id: nextWorkCenterId, organizationId },
          select: { id: true, locationId: true },
        });
        if (!wc) {
          throw new NotFoundException("Work center was not found.");
        }
        if (nextLocationId && wc.locationId !== nextLocationId) {
          throw new BadRequestException(
            "Work center belongs to a different branch location than the device.",
          );
        }
      }

      const nextDeviceCode =
        input.deviceCode !== undefined
          ? input.deviceCode?.trim().toUpperCase() || null
          : existing.deviceCode;

      if (nextDeviceCode && nextDeviceCode !== existing.deviceCode) {
        const dup = await tx.registeredDevice.findFirst({
          where: { organizationId, deviceCode: nextDeviceCode, id: { not: existing.id } },
          select: { id: true },
        });
        if (dup) {
          throw new ConflictException(`Device code "${nextDeviceCode}" already exists.`);
        }
      }

      if (
        input.status === "ACTIVE" &&
        existing.status === RegisteredDeviceStatus.PENDING_INITIALIZATION &&
        !existing.credentialHash
      ) {
        throw new BadRequestException(
          "Device must be initialized with a setup token before becoming ACTIVE.",
        );
      }

      const updated = await tx.registeredDevice.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.deviceCode !== undefined ? { deviceCode: nextDeviceCode } : {}),
          ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
          ...(input.workCenterId !== undefined
            ? { workCenterId: input.workCenterId }
            : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(allowedScopes !== undefined ? { allowedScopes } : {}),
          ...(input.requireUserCheckIn !== undefined
            ? { requireUserCheckIn: input.requireUserCheckIn }
            : {}),
          ...(input.restrictToBranchStaff !== undefined
            ? { restrictToBranchStaff: input.restrictToBranchStaff }
            : {}),
          ...(input.checkInTtlMinutes !== undefined
            ? { checkInTtlMinutes: input.checkInTtlMinutes }
            : {}),
          ...(input.idleTimeoutMinutes !== undefined
            ? { idleTimeoutMinutes: input.idleTimeoutMinutes }
            : {}),
          ...(input.ipAllowlist !== undefined ? { ipAllowlist: input.ipAllowlist } : {}),
          ...(input.trusted !== undefined ? { trusted: input.trusted } : {}),
          ...(input.metadata !== undefined
            ? { metadata: input.metadata as Prisma.InputJsonValue }
            : {}),
        },
        include: this.deviceInclude(),
      });

      if (input.status === "SUSPENDED") {
        const now = new Date();
        await tx.deviceCheckInSession.updateMany({
          where: {
            organizationId,
            deviceId: existing.id,
            status: DeviceCheckInStatus.ACTIVE,
          },
          data: {
            status: DeviceCheckInStatus.FORCE_REVOKED,
            checkedOutAt: now,
            checkedOutByUserId: tenant.userId,
            checkOutReason: "DEVICE_SUSPENDED",
          },
        });
        try {
          await this.redisService.setJson(`device:status:${existing.id}`, "SUSPENDED", 300);
        } catch {
          // non-fatal
        }
      } else if (input.status === "ACTIVE") {
        try {
          await this.redisService.del(`device:status:${existing.id}`);
        } catch {
          // non-fatal
        }
      }

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: tenant.userId,
        action: "device.updated",
        resourceType: "RegisteredDevice",
        resourceId: existing.id,
        metadata: {
          status: updated.status,
          locationId: updated.locationId,
          workCenterId: updated.workCenterId,
          requireUserCheckIn: updated.requireUserCheckIn,
        },
        ipAddress,
      });

      return this.sanitizeDevice(updated);
    });
  }

  async forceCheckOut(
    tenant: AuthenticatedOrganization,
    deviceId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const device = await tx.registeredDevice.findFirst({
        where: { id: deviceId, organizationId },
      });
      if (!device) {
        throw new NotFoundException("Registered device was not found.");
      }

      const now = new Date();
      const result = await tx.deviceCheckInSession.updateMany({
        where: {
          organizationId,
          deviceId: device.id,
          status: DeviceCheckInStatus.ACTIVE,
        },
        data: {
          status: DeviceCheckInStatus.FORCE_REVOKED,
          checkedOutAt: now,
          checkedOutByUserId: tenant.userId,
          checkOutReason: reason ?? "FORCED_BY_ADMIN",
        },
      });

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: tenant.userId,
        action: "device.force_checkout",
        resourceType: "RegisteredDevice",
        resourceId: device.id,
        metadata: {
          revokedSessions: result.count,
          reason: reason ?? "FORCED_BY_ADMIN",
        },
        ipAddress,
      });

      return {
        deviceId: device.id,
        revokedSessions: result.count,
        checkedOutAt: now,
      };
    });
  }

  async revokeDevice(
    tenant: AuthenticatedOrganization,
    deviceId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.registeredDevice.findFirst({
        where: { id: deviceId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Registered device was not found.");
      }

      const now = new Date();
      const updated = await tx.registeredDevice.update({
        where: { id: existing.id },
        data: {
          status: RegisteredDeviceStatus.REVOKED,
          trusted: false,
          revokedAt: now,
          revokedByUserId: tenant.userId,
          revokeReason: reason ?? "Revoked by administrator",
        },
      });

      await tx.deviceSetupToken.updateMany({
        where: {
          organizationId,
          deviceId: existing.id,
          consumedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.deviceCheckInSession.updateMany({
        where: {
          organizationId,
          deviceId: existing.id,
          status: DeviceCheckInStatus.ACTIVE,
        },
        data: {
          status: DeviceCheckInStatus.FORCE_REVOKED,
          checkedOutAt: now,
          checkedOutByUserId: tenant.userId,
          checkOutReason: "DEVICE_REVOKED",
        },
      });

      await tx.oAuthRefreshToken.updateMany({
        where: {
          organizationId,
          registeredDeviceId: existing.id,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revocationReason: "device_revoked",
        },
      });

      try {
        await this.redisService.setJson(`device:status:${existing.id}`, "REVOKED", 86400);
      } catch {
        // non-fatal
      }

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: tenant.userId,
        action: "device.revoked",
        resourceType: "RegisteredDevice",
        resourceId: existing.id,
        metadata: {
          deviceCode: existing.deviceCode,
          deviceType: existing.deviceType,
          reason: updated.revokeReason,
        },
        ipAddress,
      });

      return { id: updated.id, status: updated.status, revokedAt: now };
    });
  }

  async listDeviceActivity(
    tenant: AuthenticatedOrganization,
    deviceId: string,
    limit = 30,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const device = await this.prismaService.scoped.registeredDevice.findFirst({
      where: { id: deviceId, organizationId },
      select: { id: true, name: true, deviceCode: true, locationId: true },
    });
    if (!device) {
      throw new NotFoundException("Registered device was not found.");
    }

    const clampedLimit = Math.min(Math.max(limit, 1), 100);

    const [checkInSessions, recentOrgAudits] = await Promise.all([
      this.prismaService.scoped.deviceCheckInSession.findMany({
        where: { organizationId, deviceId: device.id },
        include: {
          staff: {
            select: { id: true, employeeCode: true, displayName: true, jobTitle: true },
          },
          location: { select: { id: true, code: true, name: true } },
        },
        orderBy: { checkedInAt: "desc" },
        take: clampedLimit,
      }),
      this.prismaService.scoped.auditLog.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        take: clampedLimit * 4,
      }),
    ]);

    const auditEvents = recentOrgAudits
      .filter((entry) => {
        if (entry.resourceType === "RegisteredDevice" && entry.resourceId === device.id) {
          return true;
        }
        const meta =
          entry.metadata &&
          typeof entry.metadata === "object" &&
          !Array.isArray(entry.metadata)
            ? (entry.metadata as Record<string, unknown>)
            : null;
        return meta?.deviceId === device.id;
      })
      .slice(0, clampedLimit);

    return {
      device,
      checkInSessions,
      auditEvents,
    };
  }

  // ==========================================
  // Public Hardware Initialization
  // ==========================================

  async initializeDevice(input: InitializeDeviceInput, clientIp?: string) {
    let rawSetupToken = input.setupToken?.trim() || undefined;
    let rawSetupCode = input.setupCode?.trim() || undefined;

    // Cross-over fallback in case token was passed in code field or vice versa
    if (rawSetupCode?.startsWith("scace_dsetup_")) {
      rawSetupToken = rawSetupToken || rawSetupCode;
      rawSetupCode = undefined;
    } else if (
      rawSetupToken &&
      !rawSetupToken.startsWith("scace_dsetup_") &&
      rawSetupToken.length <= 32
    ) {
      rawSetupCode = rawSetupCode || rawSetupToken;
      rawSetupToken = undefined;
    }

    if (!rawSetupToken && !rawSetupCode) {
      throw new BadRequestException("Provide either setupToken or setupCode to initialize a device.");
    }

    const tokenWhere: Prisma.DeviceSetupTokenWhereUniqueInput = rawSetupToken
      ? { setupTokenHash: sha256Hex(rawSetupToken) }
      : { setupCodeHash: sha256Hex(normalizeSetupCode(rawSetupCode!)) };

    return this.prismaService.raw.$transaction(async (tx) => {
      const setupRow = await tx.deviceSetupToken.findUnique({
        where: tokenWhere,
        include: {
          device: {
            include: {
              location: {
                select: { id: true, code: true, name: true, type: true, status: true },
              },
              workCenter: {
                select: { id: true, code: true, name: true, status: true },
              },
            },
          },
        },
      });

      if (!setupRow) {
        throw new UnauthorizedException("Invalid device setup token or setup code.");
      }
      if (setupRow.revokedAt) {
        throw new UnauthorizedException("This device setup token has been revoked.");
      }
      if (setupRow.consumedAt) {
        throw new ConflictException("This device setup token has already been used.");
      }
      if (setupRow.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedException("This device setup token has expired.");
      }

      const device = setupRow.device;
      if (device.status === RegisteredDeviceStatus.REVOKED) {
        throw new ForbiddenException("This device has been revoked.");
      }
      if (device.status === RegisteredDeviceStatus.SUSPENDED) {
        throw new ForbiddenException("This device is currently suspended.");
      }
      if (!matchesIpAllowlist(clientIp, device.ipAllowlist)) {
        throw new ForbiddenException("Device initialization IP is outside the configured allowlist.");
      }

      const normalizedIdentifier = input.deviceIdentifier.trim();
      const collision = await tx.registeredDevice.findFirst({
        where: {
          organizationId: device.organizationId,
          deviceIdentifier: normalizedIdentifier,
          deviceType: device.deviceType,
          id: { not: device.id },
          status: { not: RegisteredDeviceStatus.REVOKED },
        },
        select: { id: true, deviceCode: true },
      });
      if (collision) {
        throw new ConflictException(
          `Hardware identifier "${normalizedIdentifier}" is already bound to another active ${device.deviceType} device.`,
        );
      }

      const prefixSlug =
        generateRandomToken(8)
          .replace(/[^a-zA-Z0-9]/g, "")
          .slice(0, 10) || "dev0000001";
      const credentialPrefix = `scace_dev_${prefixSlug}`;
      const rawCredential = `${credentialPrefix}_${generateRandomToken(32)}`;
      const credentialHash = sha256Hex(rawCredential);
      const now = new Date();

      await tx.deviceSetupToken.update({
        where: { id: setupRow.id },
        data: {
          consumedAt: now,
          consumedByIdentifier: normalizedIdentifier,
        },
      });

      const updated = await tx.registeredDevice.update({
        where: { id: device.id },
        data: {
          deviceIdentifier: normalizedIdentifier,
          ...(input.name ? { name: input.name.trim() } : {}),
          ...(input.osVersion !== undefined ? { osVersion: input.osVersion } : {}),
          ...(input.appVersion !== undefined ? { appVersion: input.appVersion } : {}),
          ...(input.metadata !== undefined
            ? { metadata: input.metadata as Prisma.InputJsonValue }
            : {}),
          credentialPrefix,
          credentialHash,
          status: RegisteredDeviceStatus.ACTIVE,
          initializedAt: device.initializedAt ?? now,
          initializedByUserId: setupRow.createdByUserId ?? null,
          lastSeenAt: now,
          lastIp: clientIp ?? null,
        },
        include: {
          location: { select: { id: true, code: true, name: true, type: true } },
          workCenter: { select: { id: true, code: true, name: true } },
        },
      });

      try {
        await this.redisService.del(`device:status:${device.id}`);
      } catch {
        // non-fatal
      }

      await this.recordAuditTx(tx, {
        organizationId: device.organizationId,
        actorUserId: setupRow.createdByUserId ?? null,
        action: "device.initialized",
        resourceType: "RegisteredDevice",
        resourceId: device.id,
        metadata: {
          deviceId: device.id,
          deviceCode: updated.deviceCode,
          deviceType: updated.deviceType,
          deviceIdentifier: normalizedIdentifier,
          locationId: updated.locationId,
          workCenterId: updated.workCenterId,
          credentialPrefix,
        },
        ipAddress: clientIp ?? null,
      });

      return {
        device: this.sanitizeDevice(updated),
        credential: rawCredential,
        credentialPrefix,
        branch: updated.location,
        workCenter: updated.workCenter,
        requireUserCheckIn: updated.requireUserCheckIn,
        warning:
          "Store this device credential securely on the branch terminal; it will not be shown again.",
      };
    });
  }

  // ==========================================
  // Device Credential Verification (UnifiedAuthGuard)
  // ==========================================

  async verifyDeviceCredential(
    rawCredential: string,
    clientIp?: string,
  ): Promise<VerifiedDeviceCredential | null> {
    if (!rawCredential.startsWith("scace_dev_")) {
      return null;
    }

    const credentialHash = sha256Hex(rawCredential);
    const device = await this.prismaService.raw.registeredDevice.findUnique({
      where: { credentialHash },
    });
    if (!device) {
      return null;
    }

    let cachedStatus: string | null = null;
    try {
      cachedStatus = await this.redisService.getJson<string>(`device:status:${device.id}`);
    } catch {
      cachedStatus = null;
    }

    if (
      cachedStatus === "REVOKED" ||
      cachedStatus === "SUSPENDED" ||
      device.status !== RegisteredDeviceStatus.ACTIVE
    ) {
      return null;
    }

    if (!matchesIpAllowlist(clientIp, device.ipAllowlist)) {
      throw new ForbiddenException("Request IP is outside this device's IP allowlist.");
    }

    const nowMs = Date.now();
    const lastTouch = this.lastSeenTouchMap.get(device.id) ?? 0;
    if (nowMs - lastTouch > 60_000) {
      this.lastSeenTouchMap.set(device.id, nowMs);
      void this.prismaService.raw.registeredDevice
        .update({
          where: { id: device.id },
          data: { lastSeenAt: new Date(nowMs), lastIp: clientIp ?? null },
        })
        .catch(() => {});
    }

    return {
      deviceId: device.id,
      organizationId: device.organizationId,
      name: device.name,
      deviceCode: device.deviceCode,
      deviceType: device.deviceType,
      deviceIdentifier: device.deviceIdentifier,
      locationId: device.locationId,
      workCenterId: device.workCenterId,
      allowedScopes: device.allowedScopes,
      requireUserCheckIn: device.requireUserCheckIn,
      restrictToBranchStaff: device.restrictToBranchStaff,
      checkInTtlMinutes: device.checkInTtlMinutes,
      idleTimeoutMinutes: device.idleTimeoutMinutes,
    };
  }

  // ==========================================
  // Staff Device Credentials (PIN & Badge)
  // ==========================================

  async setStaffDeviceCredential(
    tenant: AuthenticatedOrganization,
    staffId: string,
    input: SetStaffDeviceCredentialInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (
      input.pin === undefined &&
      input.badgeCode === undefined &&
      input.clearBadge !== true &&
      input.isActive === undefined
    ) {
      throw new BadRequestException(
        "Provide at least one field: pin, badgeCode, clearBadge, or isActive.",
      );
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const staff = await tx.staffProfile.findFirst({
        where: { id: staffId, organizationId },
        select: {
          id: true,
          memberId: true,
          displayName: true,
          employeeCode: true,
          status: true,
        },
      });
      if (!staff) {
        throw new NotFoundException("Staff profile was not found.");
      }

      if (tenant.isServicePrincipal) {
        throw new ForbiddenException(
          "Service principals cannot configure staff device credentials.",
        );
      }

      const canManageCheckIns = hasOrganizationPermission(
        tenant.role,
        { device: ["manageCheckIns"] },
        tenant.grantedScopes,
      );

      const isSelf = Boolean(staff.memberId && staff.memberId === tenant.memberId);
      if (!isSelf) {
        if (!canManageCheckIns) {
          throw new ForbiddenException(
            "Insufficient permissions to configure another staff member's device check-in PIN or badge.",
          );
        }
      } else {
        const canSelfConfigure =
          canManageCheckIns ||
          hasOrganizationPermission(
            tenant.role,
            { device: ["checkIn"] },
            tenant.grantedScopes,
          );
        if (!canSelfConfigure) {
          throw new ForbiddenException(
            "Insufficient organization role or token scope to configure your device check-in credential.",
          );
        }
      }

      const existing = await tx.staffDeviceCredential.findUnique({
        where: { staffId: staff.id },
      });

      let pinHash = existing?.pinHash ?? null;
      if (input.pin !== undefined) {
        const cleanPin = input.pin.trim();
        if (!/^\d{4,12}$/.test(cleanPin)) {
          throw new BadRequestException("PIN must be 4 to 12 numeric digits.");
        }

        // Guarantee unique PINs inside the organization for unambiguous 1-tap PIN check-in
        const orgCredentials = await tx.staffDeviceCredential.findMany({
          where: {
            organizationId,
            staffId: { not: staff.id },
            isActive: true,
            pinHash: { not: null },
          },
          select: { staffId: true, pinHash: true },
        });
        for (const other of orgCredentials) {
          if (verifyPinSecret(cleanPin, other.pinHash)) {
            throw new ConflictException(
              "This PIN is already assigned to another staff member in your organization. Choose a different PIN.",
            );
          }
        }
        pinHash = hashPinSecret(cleanPin);
      }

      let badgeCodeHash = existing?.badgeCodeHash ?? null;
      let badgeCodeLast4 = existing?.badgeCodeLast4 ?? null;
      if (input.clearBadge) {
        badgeCodeHash = null;
        badgeCodeLast4 = null;
      } else if (input.badgeCode !== undefined) {
        const cleanBadge = input.badgeCode.trim();
        if (cleanBadge.length < 4 || cleanBadge.length > 128) {
          throw new BadRequestException("Badge code must be between 4 and 128 characters.");
        }
        const candidateHash = sha256Hex(cleanBadge);
        const dupBadge = await tx.staffDeviceCredential.findFirst({
          where: {
            organizationId,
            badgeCodeHash: candidateHash,
            staffId: { not: staff.id },
          },
          select: { id: true },
        });
        if (dupBadge) {
          throw new ConflictException(
            "This badge code is already assigned to another staff member.",
          );
        }
        badgeCodeHash = candidateHash;
        badgeCodeLast4 = cleanBadge.slice(-4);
      }

      const saved = await tx.staffDeviceCredential.upsert({
        where: { staffId: staff.id },
        create: {
          organizationId,
          staffId: staff.id,
          pinHash,
          badgeCodeHash,
          badgeCodeLast4,
          failedAttempts: 0,
          lockedUntil: null,
          isActive: input.isActive ?? true,
          updatedByUserId: tenant.userId,
        },
        update: {
          pinHash,
          badgeCodeHash,
          badgeCodeLast4,
          ...(input.pin !== undefined ? { failedAttempts: 0, lockedUntil: null } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: tenant.userId,
        action: "staff.device_credential_updated",
        resourceType: "StaffDeviceCredential",
        resourceId: saved.id,
        metadata: {
          staffId: staff.id,
          hasPin: Boolean(saved.pinHash),
          hasBadge: Boolean(saved.badgeCodeHash),
          isActive: saved.isActive,
        },
        ipAddress,
      });

      return {
        id: saved.id,
        staffId: saved.staffId,
        hasPin: Boolean(saved.pinHash),
        hasBadge: Boolean(saved.badgeCodeHash),
        badgeCodeLast4: saved.badgeCodeLast4,
        isActive: saved.isActive,
        lockedUntil: saved.lockedUntil,
        updatedAt: saved.updatedAt,
      };
    });
  }

  async revokeStaffDeviceCredential(
    tenant: AuthenticatedOrganization,
    staffId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.staffDeviceCredential.findFirst({
        where: { organizationId, staffId },
      });
      if (!existing) {
        throw new NotFoundException("Staff device credential was not found.");
      }

      const now = new Date();
      await tx.staffDeviceCredential.update({
        where: { id: existing.id },
        data: {
          isActive: false,
          pinHash: null,
          badgeCodeHash: null,
          badgeCodeLast4: null,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.deviceCheckInSession.updateMany({
        where: {
          organizationId,
          staffId,
          status: DeviceCheckInStatus.ACTIVE,
        },
        data: {
          status: DeviceCheckInStatus.FORCE_REVOKED,
          checkedOutAt: now,
          checkedOutByUserId: tenant.userId,
          checkOutReason: "CREDENTIAL_REVOKED",
        },
      });

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: tenant.userId,
        action: "staff.device_credential_revoked",
        resourceType: "StaffDeviceCredential",
        resourceId: existing.id,
        metadata: { staffId },
        ipAddress,
      });

      return { staffId, revoked: true, revokedAt: now };
    });
  }

  // ==========================================
  // Operator Check-In, Resolution & Check-Out
  // ==========================================

  private async recordDeviceFailure(deviceId: string): Promise<void> {
    const now = Date.now();
    const existing = this.fallbackDeviceFailures.get(deviceId);
    if (!existing || existing.resetAt <= now) {
      this.fallbackDeviceFailures.set(deviceId, { count: 1, resetAt: now + 5 * 60_000 });
    } else {
      existing.count += 1;
    }
    const bucket = this.fallbackDeviceFailures.get(deviceId)!;
    if (bucket.count > DEVICE_FAILURE_WINDOW_LIMIT) {
      throw new ForbiddenException(
        "Too many failed check-in attempts on this device. Wait a few minutes and try again.",
      );
    }
  }

  private assertNotLocked(cred: {
    lockedUntil: Date | null;
    isActive: boolean;
  }): void {
    if (!cred.isActive) {
      throw new ForbiddenException("Staff device credential is disabled.");
    }
    if (cred.lockedUntil && cred.lockedUntil.getTime() > Date.now()) {
      throw new ForbiddenException(
        `Operator credential is temporarily locked until ${cred.lockedUntil.toISOString()}.`,
      );
    }
  }

  async checkInOnDevice(
    tenant: AuthenticatedOrganization,
    input: DeviceCheckInInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const targetDeviceId = tenant.deviceId ?? input.deviceId;
    if (!targetDeviceId) {
      throw new BadRequestException(
        "Check-in must be called from an initialized device or specify deviceId.",
      );
    }
    if (
      !tenant.deviceId &&
      input.deviceId &&
      !hasOrganizationPermission(
        tenant.role,
        { device: ["manageCheckIns"] },
        tenant.grantedScopes,
      )
    ) {
      throw new ForbiddenException(
        "Insufficient organization permissions or token scope to initiate check-ins on behalf of another device.",
      );
    }

    const pin = input.pin?.trim();
    const badgeCode = input.badgeCode?.trim();
    if (!pin && !badgeCode) {
      throw new BadRequestException("Provide either a staff PIN or badgeCode to check in.");
    }

    const device = await this.prismaService.raw.registeredDevice.findFirst({
      where: { id: targetDeviceId, organizationId },
      include: {
        location: { select: { id: true, code: true, name: true, type: true } },
        workCenter: { select: { id: true, code: true, name: true } },
      },
    });
    if (!device) {
      throw new NotFoundException("Registered device was not found.");
    }
    if (device.status !== RegisteredDeviceStatus.ACTIVE) {
      throw new ForbiddenException(
        `Device cannot accept check-ins in status "${device.status}".`,
      );
    }

    const failBucket = this.fallbackDeviceFailures.get(device.id);
    if (
      failBucket &&
      failBucket.resetAt > Date.now() &&
      failBucket.count > DEVICE_FAILURE_WINDOW_LIMIT
    ) {
      throw new ForbiddenException(
        "Too many failed check-in attempts on this device. Wait a few minutes and try again.",
      );
    }

    let matchedCredential: {
      id: string;
      staffId: string;
      pinHash: string | null;
      failedAttempts: number;
      lockedUntil: Date | null;
      isActive: boolean;
    } | null = null;
    let method: DeviceCheckInMethod = DeviceCheckInMethod.PIN;

    if (badgeCode) {
      method = DeviceCheckInMethod.BADGE;
      const badgeHash = sha256Hex(badgeCode);
      const cred = await this.prismaService.raw.staffDeviceCredential.findFirst({
        where: { organizationId, badgeCodeHash: badgeHash },
      });
      if (!cred) {
        await this.recordDeviceFailure(device.id);
        throw new UnauthorizedException("Unrecognized staff badge code.");
      }
      this.assertNotLocked(cred);
      matchedCredential = cred;
    } else if (pin) {
      method = DeviceCheckInMethod.PIN;
      if (input.staffId || input.employeeCode) {
        const staffLookup = await this.prismaService.raw.staffProfile.findFirst({
          where: {
            organizationId,
            ...(input.staffId
              ? { id: input.staffId }
              : { employeeCode: input.employeeCode!.trim() }),
          },
          select: { id: true },
        });
        if (!staffLookup) {
          await this.recordDeviceFailure(device.id);
          throw new UnauthorizedException("Invalid operator credentials.");
        }
        const cred = await this.prismaService.raw.staffDeviceCredential.findFirst({
          where: { organizationId, staffId: staffLookup.id },
        });
        if (!cred) {
          await this.recordDeviceFailure(device.id);
          throw new UnauthorizedException("Operator has no device check-in PIN configured.");
        }
        this.assertNotLocked(cred);
        if (!verifyPinSecret(pin, cred.pinHash)) {
          const nextAttempts = cred.failedAttempts + 1;
          const lockUntil =
            nextAttempts >= MAX_PIN_ATTEMPTS
              ? new Date(Date.now() + PIN_LOCK_MINUTES * 60_000)
              : null;
          await this.prismaService.raw.staffDeviceCredential.update({
            where: { id: cred.id },
            data: { failedAttempts: nextAttempts, lockedUntil: lockUntil },
          });
          await this.recordDeviceFailure(device.id);
          throw new UnauthorizedException("Invalid operator PIN.");
        }
        matchedCredential = cred;
      } else {
        const candidates = await this.prismaService.raw.staffDeviceCredential.findMany({
          where: { organizationId, isActive: true, pinHash: { not: null } },
        });
        const matches = candidates.filter((c) => verifyPinSecret(pin, c.pinHash));
        if (matches.length === 0) {
          await this.recordDeviceFailure(device.id);
          throw new UnauthorizedException("Invalid operator PIN.");
        }
        if (matches.length > 1) {
          throw new ConflictException(
            "Multiple staff share this PIN; provide employeeCode or scan a badge.",
          );
        }
        const only = matches[0]!;
        this.assertNotLocked(only);
        matchedCredential = only;
      }
    }

    if (!matchedCredential) {
      throw new UnauthorizedException("Invalid operator credentials.");
    }

    const staff = await this.prismaService.raw.staffProfile.findFirst({
      where: { id: matchedCredential.staffId, organizationId },
      include: {
        member: {
          include: {
            user: {
              select: { id: true, email: true, name: true, emailVerified: true },
            },
          },
        },
      },
    });

    if (!staff || staff.status !== StaffStatus.ACTIVE) {
      throw new ForbiddenException("Staff profile is inactive or offboarded.");
    }
    if (!staff.member || !staff.member.user) {
      throw new ForbiddenException(
        "Staff profile must be linked to an active organization user account to check into a device.",
      );
    }
    if (
      device.restrictToBranchStaff &&
      staff.locationId &&
      device.locationId &&
      staff.locationId !== device.locationId
    ) {
      throw new ForbiddenException(
        "Staff member is assigned to a different branch and cannot check into this device.",
      );
    }

    const prefixSlug =
      generateRandomToken(8)
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 10) || "chk0000001";
    const sessionTokenPrefix = `scace_dchk_${prefixSlug}`;
    const rawCheckInToken = `${sessionTokenPrefix}_${generateRandomToken(32)}`;
    const sessionTokenHash = sha256Hex(rawCheckInToken);
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + Math.max(15, device.checkInTtlMinutes) * 60_000,
    );

    const session = await this.prismaService.raw.$transaction(async (tx) => {
      await tx.deviceCheckInSession.updateMany({
        where: {
          organizationId,
          deviceId: device.id,
          status: DeviceCheckInStatus.ACTIVE,
        },
        data: {
          status: DeviceCheckInStatus.SWITCHED,
          checkedOutAt: now,
          checkedOutByUserId: staff.member!.user.id,
          checkOutReason: "OPERATOR_SWITCH",
        },
      });

      const createdSession = await tx.deviceCheckInSession.create({
        data: {
          organizationId,
          deviceId: device.id,
          staffId: staff.id,
          memberId: staff.member!.id,
          userId: staff.member!.user.id,
          locationId: device.locationId,
          checkInMethod: method,
          sessionTokenPrefix,
          sessionTokenHash,
          status: DeviceCheckInStatus.ACTIVE,
          checkedInAt: now,
          lastActivityAt: now,
          expiresAt,
          ipAddress: ipAddress ?? null,
        },
      });

      await tx.staffDeviceCredential.update({
        where: { id: matchedCredential!.id },
        data: { failedAttempts: 0, lockedUntil: null, lastUsedAt: now },
      });

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId: staff.member!.user.id,
        action: "device.user_checked_in",
        resourceType: "DeviceCheckInSession",
        resourceId: createdSession.id,
        metadata: {
          deviceId: device.id,
          deviceCode: device.deviceCode,
          deviceLocationId: device.locationId,
          checkedInStaffId: staff.id,
          checkInSessionId: createdSession.id,
          checkInMethod: method,
        },
        ipAddress,
      });

      return createdSession;
    });

    this.fallbackDeviceFailures.delete(device.id);

    const rolePermissions = getResolvedPermissionsForRole(staff.member.role);
    const effectivePermissions =
      device.allowedScopes.length > 0
        ? intersectPermissionsWithScopes(rolePermissions, device.allowedScopes)
        : rolePermissions;

    return {
      checkInSession: {
        id: session.id,
        deviceId: session.deviceId,
        staffId: session.staffId,
        memberId: session.memberId,
        userId: session.userId,
        locationId: session.locationId,
        checkInMethod: session.checkInMethod,
        status: session.status,
        checkedInAt: session.checkedInAt,
        expiresAt: session.expiresAt,
      },
      checkInToken: rawCheckInToken,
      expiresAt: session.expiresAt,
      device: this.sanitizeDevice(device),
      branch: device.location,
      workCenter: device.workCenter,
      operator: {
        userId: staff.member.user.id,
        email: staff.member.user.email,
        name: staff.member.user.name,
        memberId: staff.member.id,
        role: staff.member.role,
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        displayName: staff.displayName,
        jobTitle: staff.jobTitle,
        permissions: effectivePermissions,
      },
    };
  }

  async resolveActiveCheckInSession(
    deviceId: string,
    rawCheckInToken: string,
  ): Promise<ResolvedDeviceCheckInOperator | null> {
    if (!rawCheckInToken || !rawCheckInToken.startsWith("scace_dchk_")) {
      return null;
    }

    const sessionTokenHash = sha256Hex(rawCheckInToken.trim());
    const session = await this.prismaService.raw.deviceCheckInSession.findUnique({
      where: { sessionTokenHash },
      include: {
        device: {
          select: {
            id: true,
            status: true,
            idleTimeoutMinutes: true,
          },
        },
        staff: {
          select: {
            id: true,
            status: true,
            employeeCode: true,
            displayName: true,
            member: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    name: true,
                    emailVerified: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!session || session.deviceId !== deviceId) {
      return null;
    }
    if (session.status !== DeviceCheckInStatus.ACTIVE) {
      return null;
    }
    if (session.device.status !== RegisteredDeviceStatus.ACTIVE) {
      return null;
    }

    const nowMs = Date.now();
    if (session.expiresAt.getTime() <= nowMs) {
      await this.prismaService.raw.deviceCheckInSession
        .update({
          where: { id: session.id },
          data: {
            status: DeviceCheckInStatus.EXPIRED,
            checkedOutAt: new Date(nowMs),
            checkOutReason: "SESSION_EXPIRED",
          },
        })
        .catch(() => {});
      return null;
    }

    if (
      session.device.idleTimeoutMinutes > 0 &&
      nowMs - session.lastActivityAt.getTime() >
        session.device.idleTimeoutMinutes * 60_000
    ) {
      await this.prismaService.raw.deviceCheckInSession
        .update({
          where: { id: session.id },
          data: {
            status: DeviceCheckInStatus.EXPIRED,
            checkedOutAt: new Date(nowMs),
            checkOutReason: "IDLE_TIMEOUT",
          },
        })
        .catch(() => {});
      return null;
    }

    if (
      !session.staff ||
      session.staff.status !== StaffStatus.ACTIVE ||
      !session.staff.member ||
      !session.staff.member.user
    ) {
      return null;
    }

    const lastTouch = this.sessionTouchMap.get(session.id) ?? 0;
    if (nowMs - lastTouch > 30_000) {
      this.sessionTouchMap.set(session.id, nowMs);
      void this.prismaService.raw.deviceCheckInSession
        .update({
          where: { id: session.id },
          data: { lastActivityAt: new Date(nowMs) },
        })
        .catch(() => {});
    }

    return {
      sessionId: session.id,
      organizationId: session.organizationId,
      deviceId: session.deviceId,
      staffId: session.staff.id,
      employeeCode: session.staff.employeeCode,
      displayName: session.staff.displayName,
      memberId: session.staff.member.id,
      role: session.staff.member.role,
      userId: session.staff.member.user.id,
      userEmail: session.staff.member.user.email,
      userName: session.staff.member.user.name,
      emailVerified: Boolean(session.staff.member.user.emailVerified),
      locationId: session.locationId,
      checkInMethod: session.checkInMethod,
      checkedInAt: session.checkedInAt,
      expiresAt: session.expiresAt,
    };
  }

  async checkOutFromDevice(
    tenant: AuthenticatedOrganization,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (!tenant.deviceId) {
      throw new BadRequestException("Device check-out requires an authenticated device context.");
    }

    const now = new Date();
    return this.prismaService.raw.$transaction(async (tx) => {
      const activeSessions = await tx.deviceCheckInSession.findMany({
        where: {
          organizationId,
          deviceId: tenant.deviceId!,
          status: DeviceCheckInStatus.ACTIVE,
          ...(tenant.checkInSessionId ? { id: tenant.checkInSessionId } : {}),
        },
        select: { id: true, userId: true, staffId: true },
      });

      if (activeSessions.length === 0) {
        return { checkedOut: true, count: 0, checkedOutAt: now };
      }

      const actorUserId =
        tenant.isServicePrincipal
          ? activeSessions[0]?.userId ?? null
          : tenant.userId;

      await tx.deviceCheckInSession.updateMany({
        where: {
          id: { in: activeSessions.map((s) => s.id) },
        },
        data: {
          status: DeviceCheckInStatus.CHECKED_OUT,
          checkedOutAt: now,
          checkedOutByUserId: actorUserId,
          checkOutReason: reason ?? "USER_CHECKOUT",
        },
      });

      await this.recordAuditTx(tx, {
        organizationId,
        actorUserId,
        action: "device.user_checked_out",
        resourceType: "RegisteredDevice",
        resourceId: tenant.deviceId!,
        metadata: {
          deviceId: tenant.deviceId,
          deviceLocationId: tenant.deviceLocationId ?? null,
          checkedInStaffId: activeSessions[0]?.staffId ?? null,
          checkInSessionId: activeSessions[0]?.id ?? null,
          reason: reason ?? "USER_CHECKOUT",
        },
        ipAddress,
      });

      return {
        checkedOut: true,
        count: activeSessions.length,
        checkedOutAt: now,
      };
    });
  }

  async getCurrentDeviceContext(tenant: AuthenticatedOrganization) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (!tenant.deviceId) {
      throw new BadRequestException(
        "Current device context is only available when authenticated with a device credential.",
      );
    }

    const device = await this.prismaService.scoped.registeredDevice.findFirst({
      where: { id: tenant.deviceId, organizationId },
      include: {
        location: { select: { id: true, code: true, name: true, type: true } },
        workCenter: { select: { id: true, code: true, name: true } },
      },
    });
    if (!device) {
      throw new NotFoundException("Registered device was not found.");
    }

    const activeCheckIn = tenant.checkInSessionId
      ? await this.prismaService.scoped.deviceCheckInSession.findFirst({
          where: {
            id: tenant.checkInSessionId,
            organizationId,
            deviceId: device.id,
            status: DeviceCheckInStatus.ACTIVE,
          },
          include: {
            staff: {
              select: {
                id: true,
                employeeCode: true,
                displayName: true,
                jobTitle: true,
              },
            },
          },
        })
      : null;

    return {
      device: this.sanitizeDevice(device),
      branch: device.location,
      workCenter: device.workCenter,
      checkInRequired: device.requireUserCheckIn,
      isUserCheckedIn: Boolean(activeCheckIn && !tenant.isServicePrincipal),
      activeCheckIn,
      operator:
        activeCheckIn && !tenant.isServicePrincipal
          ? {
              userId: tenant.userId,
              memberId: tenant.memberId,
              role: tenant.role,
              staffId: activeCheckIn.staffId,
              employeeCode: activeCheckIn.staff.employeeCode,
              displayName: activeCheckIn.staff.displayName,
              jobTitle: activeCheckIn.staff.jobTitle,
            }
          : null,
    };
  }
}
