import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Logger,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { hasOrganizationPermission } from "../auth/permissions.js";
import {
  BypassDeviceCheckInRequirement,
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { DevicesService, type InitializeDeviceInput } from "./devices.service.js";

const deviceTypeEnum = z.enum([
  "ANDROID",
  "POS_TERMINAL",
  "PRODUCTION_KIOSK",
  "SCANNER",
  "SYSTEM_AGENT",
]);

const createDeviceSchema = z.object({
  name: z.string().trim().min(1).max(120),
  deviceCode: z.string().trim().min(2).max(40).optional(),
  deviceType: deviceTypeEnum,
  locationId: z.string().trim().min(1),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  allowedScopes: z.array(z.string().trim().min(1)).max(120).optional(),
  requireUserCheckIn: z.boolean().optional(),
  restrictToBranchStaff: z.boolean().optional(),
  checkInTtlMinutes: z.number().int().min(15).max(1440).optional(),
  idleTimeoutMinutes: z.number().int().min(0).max(480).optional(),
  ipAllowlist: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  setupExpiresInMinutes: z.number().int().min(5).max(1440).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const issueSetupTokenSchema = z.object({
  expiresInMinutes: z.number().int().min(5).max(1440).optional(),
});

const sanitizeOptionalString = (max: number) =>
  z
    .unknown()
    .optional()
    .transform((val) => {
      if (val === null || val === undefined) return undefined;
      if (typeof val === "number") {
        const s = String(val).trim();
        return s.length > 0 ? s : undefined;
      }
      if (typeof val !== "string") return undefined;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    })
    .refine((val) => val === undefined || val.length <= max, {
      message: `Must not exceed ${max} characters.`,
    });

const initializeDeviceSchema = z
  .object({
    setupToken: sanitizeOptionalString(255),
    setupCode: sanitizeOptionalString(255),
    setupCredential: sanitizeOptionalString(255),
    deviceIdentifier: sanitizeOptionalString(160),
    hardwareId: sanitizeOptionalString(160),
    deviceId: sanitizeOptionalString(160),
    name: sanitizeOptionalString(120),
    osVersion: sanitizeOptionalString(80),
    appVersion: sanitizeOptionalString(80),
    metadata: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .transform((val) => {
    let resolvedToken = val.setupToken;
    let resolvedCode = val.setupCode;

    // Support single setupCredential input (e.g., from kiosk setup screens)
    if (val.setupCredential) {
      if (val.setupCredential.startsWith("scace_dsetup_")) {
        resolvedToken = resolvedToken ?? val.setupCredential;
      } else {
        resolvedCode = resolvedCode ?? val.setupCredential;
      }
    }

    // Auto-detect if setupCode is actually a setupToken (e.g. pasted into code field)
    if (resolvedCode && resolvedCode.startsWith("scace_dsetup_")) {
      resolvedToken = resolvedToken ?? resolvedCode;
      resolvedCode = undefined;
    }

    // Auto-detect if setupToken is actually an alphanumeric setupCode
    if (resolvedToken && !resolvedToken.startsWith("scace_dsetup_") && resolvedToken.length <= 32) {
      resolvedCode = resolvedCode ?? resolvedToken;
      resolvedToken = undefined;
    }

    const resolvedIdentifier =
      val.deviceIdentifier ?? val.hardwareId ?? val.deviceId;

    return {
      setupToken: resolvedToken,
      setupCode: resolvedCode,
      deviceIdentifier: resolvedIdentifier,
      name: val.name,
      osVersion: val.osVersion,
      appVersion: val.appVersion,
      metadata: val.metadata,
    };
  })
  .refine((val) => Boolean(val.setupToken || val.setupCode), {
    message: "Either setupToken or setupCode is required.",
  })
  .refine(
    (val) => Boolean(val.deviceIdentifier && val.deviceIdentifier.length >= 2),
    {
      message: "deviceIdentifier (or hardwareId) must be at least 2 characters.",
    },
  );

const listDevicesQuerySchema = z.object({
  deviceType: deviceTypeEnum.optional(),
  status: z
    .enum(["PENDING_INITIALIZATION", "ACTIVE", "SUSPENDED", "REVOKED"])
    .optional(),
  locationId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const updateDeviceSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  deviceCode: z.string().trim().min(2).max(40).nullable().optional(),
  locationId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  allowedScopes: z.array(z.string().trim().min(1)).max(120).optional(),
  requireUserCheckIn: z.boolean().optional(),
  restrictToBranchStaff: z.boolean().optional(),
  checkInTtlMinutes: z.number().int().min(15).max(1440).optional(),
  idleTimeoutMinutes: z.number().int().min(0).max(480).optional(),
  ipAllowlist: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  trusted: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const setStaffCredentialSchema = z
  .object({
    pin: sanitizeOptionalString(12),
    badgeCode: sanitizeOptionalString(128),
    clearBadge: z
      .boolean()
      .nullable()
      .optional()
      .transform((v) => (v === null ? undefined : v)),
    isActive: z
      .boolean()
      .nullable()
      .optional()
      .transform((v) => (v === null ? undefined : v)),
  })
  .refine(
    (val) =>
      val.pin !== undefined ||
      val.badgeCode !== undefined ||
      val.clearBadge === true ||
      val.isActive !== undefined,
    {
      message: "Provide pin, badgeCode, clearBadge, or isActive.",
    },
  );

const checkInSchema = z
  .object({
    pin: sanitizeOptionalString(12),
    badgeCode: sanitizeOptionalString(128),
    employeeCode: sanitizeOptionalString(64),
    staffId: sanitizeOptionalString(120),
    deviceId: sanitizeOptionalString(120),
  })
  .refine((val) => Boolean(val.pin || val.badgeCode), {
    message: "Provide either a PIN or badgeCode.",
  });

const checkOutSchema = z.object({
  reason: sanitizeOptionalString(200),
});

const activityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

@Controller("api/v1/devices")
export class DevicesController {
  private readonly logger = new Logger(DevicesController.name);

  constructor(
    @Inject(DevicesService) private readonly devicesService: DevicesService,
  ) {}

  // ==========================================
  // Hardware Self-Initialization (One-Time Setup Exchange)
  // ==========================================

  @Post("initialize")
  @AllowAnonymous()
  async initialize(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = initializeDeviceSchema.safeParse(body);
    if (!parsed.success) {
      this.logger.warn(
        `Device initialization rejected with validation error: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
      );
      throw new BadRequestException({
        message: "Invalid device initialization payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.initializeDevice(
      parsed.data as InitializeDeviceInput,
      req.ip,
    );
  }

  // ==========================================
  // Device Context & Staff Operator Check-In / Check-Out
  // (Declared before :deviceId routes for Fastify routing)
  // ==========================================

  @Get("current")
  @RequireActiveOrganization()
  @BypassDeviceCheckInRequirement()
  async getCurrentContext(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.devicesService.getCurrentDeviceContext(tenant);
  }

  @Post("check-in")
  @RequireActiveOrganization()
  @BypassDeviceCheckInRequirement()
  async checkIn(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = checkInSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid device check-in payload.",
        issues: parsed.error.issues,
      });
    }
    if (
      !tenant.deviceId &&
      !hasOrganizationPermission(
        tenant.role,
        { device: ["manageCheckIns"] },
        tenant.grantedScopes,
      )
    ) {
      throw new ForbiddenException(
        "Insufficient permissions to initiate a remote device check-in.",
      );
    }
    return this.devicesService.checkInOnDevice(tenant, parsed.data, req.ip);
  }

  @Post("check-out")
  @RequireActiveOrganization()
  @BypassDeviceCheckInRequirement()
  async checkOut(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = checkOutSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid device check-out payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.checkOutFromDevice(
      tenant,
      parsed.data.reason,
      req.ip,
    );
  }

  @Put("staff/:staffId/credential")
  @RequireActiveOrganization()
  async setStaffCredential(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("staffId") staffId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = setStaffCredentialSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid staff device credential payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.setStaffDeviceCredential(
      tenant,
      staffId,
      parsed.data,
      req.ip,
    );
  }

  @Delete("staff/:staffId/credential")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["manageCheckIns"] })
  async revokeStaffCredential(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("staffId") staffId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.devicesService.revokeStaffDeviceCredential(
      tenant,
      staffId,
      req.ip,
    );
  }

  // ==========================================
  // Admin Provisioning & Management
  // ==========================================

  @Post()
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["create"] })
  async createDevice(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createDeviceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid device registration payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.createDevice(tenant, parsed.data, req.ip);
  }

  @Get()
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["read"] })
  async listDevices(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listDevicesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid devices query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.listDevices(tenant, parsed.data);
  }

  @Get(":deviceId")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["read"] })
  async getDevice(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("deviceId") deviceId: string,
  ) {
    return this.devicesService.getDevice(tenant, deviceId);
  }

  @Patch(":deviceId")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["update"] })
  async updateDevice(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("deviceId") deviceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateDeviceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid device update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.updateDevice(
      tenant,
      deviceId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":deviceId/setup-token")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["create"] })
  async issueSetupToken(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("deviceId") deviceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = issueSetupTokenSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid setup token payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.issueSetupToken(
      tenant,
      deviceId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":deviceId/force-checkout")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["manageCheckIns"] })
  async forceCheckOut(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("deviceId") deviceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = checkOutSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid force check-out payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.forceCheckOut(
      tenant,
      deviceId,
      parsed.data.reason,
      req.ip,
    );
  }

  @Get(":deviceId/activity")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["read"] })
  async listActivity(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("deviceId") deviceId: string,
    @Query() query: unknown,
  ) {
    const parsed = activityQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid device activity query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.listDeviceActivity(
      tenant,
      deviceId,
      parsed.data.limit,
    );
  }

  @Post(":deviceId/revoke")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["revoke"] })
  async revokeDevicePost(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("deviceId") deviceId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = checkOutSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid device revocation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.devicesService.revokeDevice(
      tenant,
      deviceId,
      parsed.data.reason,
      req.ip,
    );
  }

  @Delete(":deviceId")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ device: ["revoke"] })
  async revokeDeviceDelete(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("deviceId") deviceId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.devicesService.revokeDevice(tenant, deviceId, undefined, req.ip);
  }
}
