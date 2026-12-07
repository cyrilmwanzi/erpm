import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  DeliveryMode,
  FulfillmentType,
  OrderType,
  ProductionPriority,
} from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { addonSelectionInputSchema } from "../addons/addons.controller.js";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { OrderPlanningService } from "./order-planning.service.js";

const isoDateString = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: "Must be a valid ISO date or datetime string.",
  });

const upsertCapacityPolicySchema = z.object({
  id: z.string().trim().min(1).optional(),
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(120),
  locationId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  orderType: z
    .enum([OrderType.STANDARD, OrderType.CUSTOM, OrderType.PREORDER])
    .nullable()
    .optional(),
  slotIntervalMinutes: z.number().int().min(15).max(1440).optional(),
  maxOrdersPerSlot: z.number().int().min(1).max(10_000).optional(),
  maxUnitsPerSlot: z.number().int().min(1).max(1_000_000).optional(),
  maxProductionMinutesPerSlot: z.number().int().min(1).max(100_000).optional(),
  dailyProductionCapMinutes: z
    .number()
    .int()
    .min(1)
    .max(100_000)
    .nullable()
    .optional(),
  minLeadTimeMinutes: z.number().int().min(0).max(500_000).optional(),
  cutoffLeadMinutes: z.number().int().min(0).max(500_000).optional(),
  maxStaffUtilizationPct: z.number().int().min(10).max(200).optional(),
  operatingHours: z
    .record(
      z.string(),
      z.object({
        enabled: z.boolean().optional(),
        startHour: z.number().int().min(0).max(23).optional(),
        endHour: z.number().int().min(1).max(24).optional(),
      }),
    )
    .nullable()
    .optional(),
  isActive: z.boolean().optional(),
});

const listPoliciesQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  orderType: z
    .enum([OrderType.STANDARD, OrderType.CUSTOM, OrderType.PREORDER])
    .optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

const plannedLineSchema = z.object({
  itemId: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(1_000_000),
  packId: z.string().trim().min(1).nullable().optional(),
  servicePlanId: z.string().trim().min(1).nullable().optional(),
  isCustom: z.boolean().optional(),
  customizationSpecs: z.record(z.string(), z.unknown()).nullable().optional(),
  customNotes: z.string().trim().max(2000).nullable().optional(),
  customBomId: z.string().trim().min(1).nullable().optional(),
  customRoutingId: z.string().trim().min(1).nullable().optional(),
  requestedDueAt: isoDateString.nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  estimatedMinutesOverride: z.number().int().min(1).max(100_000).nullable().optional(),
  overrideUnitPriceCents: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  addonSelections: z.array(addonSelectionInputSchema).max(100).optional(),
});

const evaluateAvailabilitySchema = z.object({
  locationId: z.string().trim().min(1),
  customerId: z.string().trim().min(1).nullable().optional(),
  orderType: z
    .enum([OrderType.STANDARD, OrderType.CUSTOM, OrderType.PREORDER])
    .optional(),
  priceBookId: z.string().trim().min(1).nullable().optional(),
  promoCodes: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
  currency: z.string().trim().min(3).max(8).optional(),
  targetSlotStart: isoDateString.nullable().optional(),
  lines: z.array(plannedLineSchema).min(1).max(200),
});

const querySlotsSchema = z.object({
  locationId: z.string().trim().min(1),
  workCenterId: z.string().trim().min(1).optional(),
  orderType: z
    .enum([OrderType.STANDARD, OrderType.CUSTOM, OrderType.PREORDER])
    .optional(),
  from: isoDateString.optional(),
  to: isoDateString.optional(),
  requiredUnits: z.coerce.number().int().min(0).max(1_000_000).optional(),
  requiredProductionMinutes: z.coerce
    .number()
    .int()
    .min(0)
    .max(100_000)
    .optional(),
  requiredSkills: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) =>
      v === undefined
        ? undefined
        : Array.isArray(v)
          ? v
          : v
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
    ),
});

const createPlannedOrderSchema = z.object({
  orderNumber: z.string().trim().min(1).max(64).optional(),
  locationId: z.string().trim().min(1),
  customerId: z.string().trim().min(1).nullable().optional(),
  orderType: z.enum([OrderType.CUSTOM, OrderType.PREORDER, OrderType.STANDARD]),
  priceBookId: z.string().trim().min(1).nullable().optional(),
  promoCodes: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
  currency: z.string().trim().min(3).max(8).optional(),
  taxCents: z.number().int().min(0).max(1_000_000_000).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  scheduledTargetAt: isoDateString.nullable().optional(),
  slotWindowStart: isoDateString.nullable().optional(),
  slotWindowEnd: isoDateString.nullable().optional(),
  autoPlanProduction: z.boolean().optional(),
  createPrepJob: z.boolean().optional(),
  autoAssignOperators: z.boolean().optional(),
  priority: z
    .enum([
      ProductionPriority.LOW,
      ProductionPriority.NORMAL,
      ProductionPriority.HIGH,
      ProductionPriority.URGENT,
    ])
    .optional(),
  fulfillmentType: z
    .enum([
      FulfillmentType.PREORDER,
      FulfillmentType.PICKUP,
      FulfillmentType.DELIVERY,
    ])
    .optional(),
  deliveryMode: z
    .enum([DeliveryMode.IN_HOUSE, DeliveryMode.THIRD_PARTY])
    .nullable()
    .optional(),
  deliveryAddressLine1: z.string().trim().max(200).nullable().optional(),
  deliveryAddressLine2: z.string().trim().max(200).nullable().optional(),
  deliveryCity: z.string().trim().max(120).nullable().optional(),
  deliveryState: z.string().trim().max(120).nullable().optional(),
  deliveryPostalCode: z.string().trim().max(40).nullable().optional(),
  deliveryCountry: z.string().trim().max(120).nullable().optional(),
  deliveryInstructions: z.string().trim().max(1000).nullable().optional(),
  pickupInstructions: z.string().trim().max(1000).nullable().optional(),
  preparationNotes: z.string().trim().max(2000).nullable().optional(),
  depositRequiredCents: z.number().int().min(0).max(1_000_000_000).optional(),
  cashPaymentCents: z.number().int().min(0).max(1_000_000_000).optional(),
  requireDepositBeforeConfirm: z.boolean().optional(),
  overrideCapacity: z.boolean().optional(),
  overrideReason: z.string().trim().max(500).nullable().optional(),
  lines: z.array(plannedLineSchema).min(1).max(200),
});

const planExistingOrderSchema = z.object({
  slotWindowStart: isoDateString.nullable().optional(),
  slotWindowEnd: isoDateString.nullable().optional(),
  scheduledTargetAt: isoDateString.nullable().optional(),
  priority: z
    .enum([
      ProductionPriority.LOW,
      ProductionPriority.NORMAL,
      ProductionPriority.HIGH,
      ProductionPriority.URGENT,
    ])
    .optional(),
  autoAssignOperators: z.boolean().optional(),
  createPrepJob: z.boolean().optional(),
  reserveAvailableStock: z.boolean().optional(),
  overrideCapacity: z.boolean().optional(),
  overrideReason: z.string().trim().max(500).nullable().optional(),
});

const rescheduleSlotSchema = z.object({
  slotWindowStart: isoDateString,
  slotWindowEnd: isoDateString.nullable().optional(),
  scheduledTargetAt: isoDateString.nullable().optional(),
  overrideCapacity: z.boolean().optional(),
  overrideReason: z.string().trim().max(500).nullable().optional(),
});

const cancelPlannedOrderSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const workloadQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  from: isoDateString.optional(),
  to: isoDateString.optional(),
  requiredSkills: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) =>
      v === undefined
        ? undefined
        : Array.isArray(v)
          ? v
          : v
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
    ),
});

const assignWorkloadSchema = z.object({
  orderId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  operationIds: z.array(z.string().trim().min(1)).max(100).optional(),
  staffJobIds: z.array(z.string().trim().min(1)).max(100).optional(),
  workItemIds: z.array(z.string().trim().min(1)).max(100).optional(),
  preferredStaffId: z.string().trim().min(1).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  maxUtilizationPct: z.number().int().min(10).max(200).optional(),
  overrideCapacity: z.boolean().optional(),
  overrideReason: z.string().trim().max(500).nullable().optional(),
});

const restockAndResumeSchema = z
  .object({
    locationId: z.string().trim().min(1).optional(),
    adjustments: z
      .array(
        z.object({
          itemId: z.string().trim().min(1),
          quantityDelta: z.number().int().min(1).max(1_000_000),
          reason: z.string().trim().max(500).optional(),
        }),
      )
      .max(200)
      .optional(),
    autoAssignOperators: z.boolean().optional(),
    autoCreateShifts: z.boolean().optional(),
    maxUtilizationPct: z.number().int().min(10).max(200).optional(),
    overrideCapacity: z.boolean().optional(),
    overrideReason: z.string().trim().max(500).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.overrideCapacity && !val.overrideReason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["overrideReason"],
        message: "overrideReason is required when overrideCapacity is true.",
      });
    }
  });

const schedulePreorderProductionSchema = z
  .object({
    startAt: isoDateString.nullable().optional(),
    autoAssignOperators: z.boolean().optional(),
    autoCreateShifts: z.boolean().optional(),
    createPrepJob: z.boolean().optional(),
    requiredSkills: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    maxUtilizationPct: z.number().int().min(10).max(200).optional(),
    rebalance: z.boolean().optional(),
    overrideCapacity: z.boolean().optional(),
    overrideReason: z.string().trim().max(500).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.overrideCapacity && !val.overrideReason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["overrideReason"],
        message: "overrideReason is required when overrideCapacity is true.",
      });
    }
  });

const completePreorderProductionSchema = z.object({
  actualOutputQty: z.number().int().min(1).max(1_000_000).optional(),
  waivePendingQcCheckpoints: z.boolean().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

@Controller("api/v1/order-planning")
@RequireActiveOrganization()
export class OrderPlanningController {
  constructor(
    @Inject(OrderPlanningService)
    private readonly orderPlanningService: OrderPlanningService,
  ) {}

  @Get("capacity-policies")
  @RequiredOrgPermissions({ order: ["read"] })
  async listCapacityPolicies(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listPoliciesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid capacity policies query.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.listCapacityPolicies(tenant, parsed.data);
  }

  @Post("capacity-policies")
  @RequiredOrgPermissions({ fulfillment: ["configure"] })
  async upsertCapacityPolicy(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = upsertCapacityPolicySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid capacity policy payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.upsertCapacityPolicy(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Post("availability")
  @RequiredOrgPermissions({ order: ["read"] })
  async evaluateAvailability(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = evaluateAvailabilitySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid availability check payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.evaluateAvailability(tenant, parsed.data);
  }

  @Get("slots")
  @RequiredOrgPermissions({ order: ["read"] })
  async getAvailableSlots(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = querySlotsSchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid slots query.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.getAvailableSlots(tenant, parsed.data);
  }

  @Post("orders")
  @RequiredOrgPermissions({ order: ["create", "confirm"] })
  async createPlannedOrder(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createPlannedOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid custom/preorder payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.createOrConfirmCustomPreorder(
      tenant,
      parsed.data,
      undefined,
      req.ip,
    );
  }

  @Post("orders/:orderId/plan")
  @RequiredOrgPermissions({ order: ["update"] })
  async planExistingOrder(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = planExistingOrderSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid order planning payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.planExistingOrder(
      tenant,
      orderId,
      parsed.data,
      req.ip,
    );
  }

  @Post("orders/:orderId/reschedule")
  @RequiredOrgPermissions({ order: ["update"] })
  async rescheduleOrderSlot(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = rescheduleSlotSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid reschedule slot payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.rescheduleOrderSlot(
      tenant,
      orderId,
      parsed.data,
      req.ip,
    );
  }

  @Post("orders/:orderId/cancel")
  @RequiredOrgPermissions({ order: ["cancel"] })
  async cancelOrderPlanning(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = cancelPlannedOrderSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid cancel planning payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.cancelOrderPlanning(
      tenant,
      orderId,
      parsed.data.reason,
      req.ip,
    );
  }

  @Get("orders/:orderId/tracking")
  @RequiredOrgPermissions({ order: ["read"] })
  async getOrderTrackingTimeline(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
  ) {
    return this.orderPlanningService.getOrderTrackingTimeline(tenant, orderId);
  }

  @Get("workload")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async getWorkloadOverview(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = workloadQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid workload overview query.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.getWorkloadOverview(tenant, parsed.data);
  }

  @Post("workload/assign")
  @RequiredOrgPermissions({ staffJob: ["assign"] })
  async assignBalancedLoad(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = assignWorkloadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid workload assignment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.suggestAndAssignStaffLoad(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Get("orders/:orderId/preorder-workflow")
  @RequiredOrgPermissions({ order: ["read"] })
  async getPreorderWorkflowStatus(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
  ) {
    return this.orderPlanningService.getPreorderWorkflowStatus(tenant, orderId);
  }

  @Post("orders/:orderId/restock-resume")
  @RequiredOrgPermissions({ order: ["update"] })
  async restockAndResumePreorder(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = restockAndResumeSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid restock and resume payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.restockAndResumePreorder(
      tenant,
      orderId,
      parsed.data,
      req.ip,
    );
  }

  @Post("orders/:orderId/schedule-production")
  @RequiredOrgPermissions({ production: ["schedule"] })
  async schedulePreorderProduction(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = schedulePreorderProductionSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid schedule production payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.schedulePreorderProductionAndShifts(
      tenant,
      orderId,
      parsed.data,
      req.ip,
    );
  }

  @Post("orders/:orderId/complete-production")
  @RequiredOrgPermissions({ production: ["complete"] })
  async completePreorderProduction(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("orderId") orderId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = completePreorderProductionSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid complete production payload.",
        issues: parsed.error.issues,
      });
    }
    return this.orderPlanningService.completePreorderProduction(
      tenant,
      orderId,
      parsed.data,
      req.ip,
    );
  }
}
