import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  CarrierProviderType,
  DeliveryFailureReason,
  ThirdPartyShipmentMode,
  ThirdPartyShipmentStatus,
} from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { DeliveryCarriersService } from "./delivery-carriers.service.js";

const providerTypeEnum = z.enum([
  CarrierProviderType.MANUAL,
  CarrierProviderType.CUSTOM_WEBHOOK,
  CarrierProviderType.DHL,
  CarrierProviderType.FEDEX,
  CarrierProviderType.UPS,
  CarrierProviderType.GLOVO,
  CarrierProviderType.SENDY,
  CarrierProviderType.FARAS,
]);

const shipmentModeEnum = z.enum([
  ThirdPartyShipmentMode.API_DISPATCH,
  ThirdPartyShipmentMode.MANUAL,
]);

const shipmentStatusEnum = z.enum([
  ThirdPartyShipmentStatus.CREATED,
  ThirdPartyShipmentStatus.LABEL_READY,
  ThirdPartyShipmentStatus.PICKED_UP,
  ThirdPartyShipmentStatus.IN_TRANSIT,
  ThirdPartyShipmentStatus.OUT_FOR_DELIVERY,
  ThirdPartyShipmentStatus.ATTEMPT_FAILED,
  ThirdPartyShipmentStatus.DELIVERED,
  ThirdPartyShipmentStatus.RETURNED,
  ThirdPartyShipmentStatus.CANCELLED,
]);

const failureReasonEnum = z.enum([
  DeliveryFailureReason.NO_ANSWER,
  DeliveryFailureReason.WRONG_ADDRESS,
  DeliveryFailureReason.CUSTOMER_REFUSED,
  DeliveryFailureReason.PAYMENT_UNAVAILABLE,
  DeliveryFailureReason.ACCESS_ISSUE,
  DeliveryFailureReason.DAMAGED_GOODS,
  DeliveryFailureReason.WEATHER_DELAY,
  DeliveryFailureReason.OTHER,
]);

const createCarrierSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/)
    .optional(),
  name: z.string().trim().min(1).max(120),
  providerType: providerTypeEnum.optional(),
  isActive: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  outboundDispatchUrl: z.string().trim().max(500).nullable().optional(),
  trackingUrlTemplate: z.string().trim().max(500).nullable().optional(),
  defaultServiceLevel: z.string().trim().max(80).nullable().optional(),
  apiCredentials: z
    .union([z.string().trim().min(1), z.record(z.string(), z.unknown())])
    .nullable()
    .optional(),
  webhookSecret: z.string().trim().min(8).max(256).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const updateCarrierSchema = createCarrierSchema.omit({ code: true }).partial();

const rotateSecretSchema = z.object({
  rotateToken: z.boolean().optional(),
});

const listCarriersQuerySchema = z.object({
  isActive: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => (typeof v === "string" ? v === "true" : v))
    .optional(),
  providerType: providerTypeEnum.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const createShipmentSchema = z.object({
  fulfillmentId: z.string().trim().min(1),
  carrierId: z.string().trim().min(1).nullable().optional(),
  carrierName: z.string().trim().max(120).nullable().optional(),
  mode: shipmentModeEnum.optional(),
  serviceLevel: z.string().trim().max(80).nullable().optional(),
  trackingNumber: z.string().trim().max(120).nullable().optional(),
  waybillNumber: z.string().trim().max(120).nullable().optional(),
  trackingUrl: z.string().trim().url().max(500).nullable().optional(),
  labelStoredObjectId: z.string().trim().min(1).nullable().optional(),
  shippingCostCents: z.number().int().min(0).max(1_000_000_000).optional(),
  currency: z.string().trim().min(3).max(10).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  fallbackToManualOnFailure: z.boolean().optional(),
  autoDispatch: z.boolean().optional(),
});

const updateShipmentSchema = z.object({
  status: shipmentStatusEnum.optional(),
  serviceLevel: z.string().trim().max(80).nullable().optional(),
  externalShipmentId: z.string().trim().max(160).nullable().optional(),
  trackingNumber: z.string().trim().max(120).nullable().optional(),
  waybillNumber: z.string().trim().max(120).nullable().optional(),
  trackingUrl: z.string().trim().url().max(500).nullable().optional(),
  labelStoredObjectId: z.string().trim().min(1).nullable().optional(),
  shippingCostCents: z.number().int().min(0).max(1_000_000_000).optional(),
  currency: z.string().trim().min(3).max(10).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  recipientName: z.string().trim().max(160).nullable().optional(),
  failureReason: failureReasonEnum.optional(),
});

const cancelShipmentSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

const listShipmentsQuerySchema = z.object({
  fulfillmentId: z.string().trim().min(1).optional(),
  carrierId: z.string().trim().min(1).optional(),
  mode: shipmentModeEnum.optional(),
  status: shipmentStatusEnum.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

@Controller("api/v1/delivery-carriers")
@RequireActiveOrganization()
export class DeliveryCarriersController {
  constructor(
    @Inject(DeliveryCarriersService)
    private readonly carriersService: DeliveryCarriersService,
  ) {}

  @Post()
  @RequiredOrgPermissions({ deliveryCarrier: ["create"] })
  async createCarrier(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createCarrierSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid delivery carrier payload.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.createCarrier(tenant, parsed.data, req.ip);
  }

  @Get()
  @RequiredOrgPermissions({ deliveryCarrier: ["read"] })
  async listCarriers(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listCarriersQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid carrier query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.listCarriers(tenant, parsed.data);
  }

  @Get("shipments")
  @RequiredOrgPermissions({ deliveryCarrier: ["read"] })
  async listShipments(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listShipmentsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shipment query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.listShipments(tenant, parsed.data);
  }

  @Post("shipments")
  @RequiredOrgPermissions({ deliveryCarrier: ["dispatch"] })
  async createShipment(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createShipmentSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid third-party shipment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.createShipment(tenant, parsed.data, req.ip);
  }

  @Get("shipments/:shipmentId")
  @RequiredOrgPermissions({ deliveryCarrier: ["read"] })
  async getShipment(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shipmentId") shipmentId: string,
  ) {
    return this.carriersService.getShipment(tenant, shipmentId);
  }

  @Patch("shipments/:shipmentId")
  @RequiredOrgPermissions({ deliveryCarrier: ["update"] })
  async updateManualTracking(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shipmentId") shipmentId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateShipmentSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid shipment tracking update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.updateManualTracking(
      tenant,
      shipmentId,
      parsed.data,
      req.ip,
    );
  }

  @Post("shipments/:shipmentId/cancel")
  @RequiredOrgPermissions({ deliveryCarrier: ["update"] })
  async cancelShipment(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("shipmentId") shipmentId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = cancelShipmentSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid cancel shipment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.cancelShipment(
      tenant,
      shipmentId,
      parsed.data.reason,
      req.ip,
    );
  }

  @Get(":carrierId")
  @RequiredOrgPermissions({ deliveryCarrier: ["read"] })
  async getCarrier(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("carrierId") carrierId: string,
  ) {
    return this.carriersService.getCarrier(tenant, carrierId);
  }

  @Patch(":carrierId")
  @RequiredOrgPermissions({ deliveryCarrier: ["update"] })
  async updateCarrier(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("carrierId") carrierId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateCarrierSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid carrier update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.updateCarrier(
      tenant,
      carrierId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":carrierId/rotate-secret")
  @RequiredOrgPermissions({ deliveryCarrier: ["update"] })
  async rotateWebhookSecret(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("carrierId") carrierId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = rotateSecretSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid secret rotation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.carriersService.rotateWebhookSecret(
      tenant,
      carrierId,
      parsed.data.rotateToken ?? false,
      req.ip,
    );
  }
}
