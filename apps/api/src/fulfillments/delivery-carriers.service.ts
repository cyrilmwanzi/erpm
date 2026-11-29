import { createHash, randomBytes } from "node:crypto";
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  CarrierProviderType,
  DeliveryFailureReason,
  DeliveryMode,
  DeliveryPodMethod,
  DeliveryStage,
  FulfillmentStatus,
  FulfillmentType,
  NotificationEventType,
  OrganizationContext,
  Prisma,
  StoredObjectStatus,
  ThirdPartyShipmentMode,
  ThirdPartyShipmentStatus,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import { OrdersService } from "../orders/orders.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  computeCarrierWebhookSignature,
  decryptCarrierSecret,
  encryptCarrierSecret,
  generateTrackingCode,
  generateTrackingToken,
  hashTrackingToken,
  maskSecretTail,
  validateCarrierEndpointUrl,
  verifyCarrierWebhookSignature,
} from "./delivery-security.utils.js";
import { FulfillmentNotificationsService } from "./fulfillment-notifications.service.js";
import { FulfillmentsService } from "./fulfillments.service.js";

export interface CreateDeliveryCarrierInput {
  code?: string;
  name: string;
  providerType?: CarrierProviderType;
  isActive?: boolean;
  isDefault?: boolean;
  outboundDispatchUrl?: string | null;
  trackingUrlTemplate?: string | null;
  defaultServiceLevel?: string | null;
  apiCredentials?: string | Record<string, unknown> | null;
  webhookSecret?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface UpdateDeliveryCarrierInput {
  name?: string;
  providerType?: CarrierProviderType;
  isActive?: boolean;
  isDefault?: boolean;
  outboundDispatchUrl?: string | null;
  trackingUrlTemplate?: string | null;
  defaultServiceLevel?: string | null;
  apiCredentials?: string | Record<string, unknown> | null;
  webhookSecret?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface ListDeliveryCarriersQuery {
  isActive?: boolean;
  providerType?: CarrierProviderType;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface CreateThirdPartyShipmentInput {
  fulfillmentId: string;
  carrierId?: string | null;
  carrierName?: string | null;
  mode?: ThirdPartyShipmentMode;
  serviceLevel?: string | null;
  trackingNumber?: string | null;
  waybillNumber?: string | null;
  trackingUrl?: string | null;
  labelStoredObjectId?: string | null;
  shippingCostCents?: number;
  currency?: string;
  notes?: string | null;
  fallbackToManualOnFailure?: boolean;
  autoDispatch?: boolean;
}

export interface UpdateThirdPartyShipmentInput {
  status?: ThirdPartyShipmentStatus;
  serviceLevel?: string | null;
  externalShipmentId?: string | null;
  trackingNumber?: string | null;
  waybillNumber?: string | null;
  trackingUrl?: string | null;
  labelStoredObjectId?: string | null;
  shippingCostCents?: number;
  currency?: string;
  notes?: string | null;
  recipientName?: string | null;
  failureReason?: DeliveryFailureReason;
}

export interface ListThirdPartyShipmentsQuery {
  fulfillmentId?: string;
  carrierId?: string;
  mode?: ThirdPartyShipmentMode;
  status?: ThirdPartyShipmentStatus;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface CarrierWebhookPayload {
  eventId?: string;
  id?: string;
  eventType?: string;
  status?: string;
  shipmentId?: string;
  externalShipmentId?: string;
  trackingNumber?: string;
  waybillNumber?: string;
  trackingUrl?: string;
  failureReason?: string;
  recipientName?: string;
  notes?: string;
  occurredAt?: string;
  [key: string]: unknown;
}

function generateCarrierCode(): string {
  return `CAR-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function generateShipmentNumber(): string {
  return `SHP-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;
}

function resolveTrackingUrlFromTemplate(
  template: string | null | undefined,
  trackingNumber: string | null | undefined,
  waybillNumber: string | null | undefined,
): string | null {
  if (!template) {
    return null;
  }
  const code = trackingNumber?.trim() || waybillNumber?.trim();
  if (!code) {
    return null;
  }
  return template
    .replaceAll("{trackingNumber}", encodeURIComponent(code))
    .replaceAll("{tracking_number}", encodeURIComponent(code))
    .replaceAll("{waybillNumber}", encodeURIComponent(waybillNumber?.trim() || code));
}

function serializeCredentials(
  creds: string | Record<string, unknown>,
): { plaintext: string; tail: string | null } {
  const plaintext =
    typeof creds === "string" ? creds.trim() : JSON.stringify(creds);
  return {
    plaintext,
    tail: maskSecretTail(plaintext),
  };
}

function mapExternalStatusToShipmentStatus(
  rawStatus: string | undefined,
): ThirdPartyShipmentStatus | null {
  if (!rawStatus) {
    return null;
  }
  const normalized = rawStatus.trim().toUpperCase().replace(/[\s-]+/g, "_");
  switch (normalized) {
    case "CREATED":
    case "PENDING":
      return ThirdPartyShipmentStatus.CREATED;
    case "LABEL_READY":
    case "READY":
      return ThirdPartyShipmentStatus.LABEL_READY;
    case "PICKED_UP":
    case "DISPATCHED":
    case "COLLECTED":
      return ThirdPartyShipmentStatus.PICKED_UP;
    case "IN_TRANSIT":
    case "TRANSIT":
    case "ON_THE_WAY":
      return ThirdPartyShipmentStatus.IN_TRANSIT;
    case "OUT_FOR_DELIVERY":
    case "ARRIVING":
      return ThirdPartyShipmentStatus.OUT_FOR_DELIVERY;
    case "ATTEMPT_FAILED":
    case "FAILED":
    case "DELIVERY_FAILED":
    case "EXCEPTION":
      return ThirdPartyShipmentStatus.ATTEMPT_FAILED;
    case "DELIVERED":
    case "COMPLETED":
      return ThirdPartyShipmentStatus.DELIVERED;
    case "RETURNED":
    case "RTO":
    case "RETURN_TO_SENDER":
      return ThirdPartyShipmentStatus.RETURNED;
    case "CANCELLED":
    case "CANCELED":
      return ThirdPartyShipmentStatus.CANCELLED;
    default:
      return null;
  }
}

function mapExternalFailureReason(
  rawReason: string | undefined,
): DeliveryFailureReason {
  if (!rawReason) {
    return DeliveryFailureReason.OTHER;
  }
  const normalized = rawReason.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (normalized in DeliveryFailureReason) {
    return DeliveryFailureReason[
      normalized as keyof typeof DeliveryFailureReason
    ];
  }
  if (normalized === "CUSTOMER_UNAVAILABLE") return DeliveryFailureReason.NO_ANSWER;
  if (normalized === "PAYMENT_NOT_READY") return DeliveryFailureReason.PAYMENT_UNAVAILABLE;
  if (normalized === "ACCESS_DENIED") return DeliveryFailureReason.ACCESS_ISSUE;
  if (normalized === "WEATHER_OR_TRAFFIC") return DeliveryFailureReason.WEATHER_DELAY;
  if (normalized === "DAMAGED_IN_TRANSIT") return DeliveryFailureReason.DAMAGED_GOODS;
  return DeliveryFailureReason.OTHER;
}

@Injectable()
export class DeliveryCarriersService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(OrdersService) private readonly ordersService: OrdersService,
    @Inject(FulfillmentsService)
    private readonly fulfillmentsService: FulfillmentsService,
    @Inject(FulfillmentNotificationsService)
    private readonly notificationsService: FulfillmentNotificationsService,
  ) {}

  private sanitizeCarrier<
    T extends {
      apiCredentialsEncrypted?: string | null;
      webhookSecretEncrypted?: string | null;
      webhookToken: string;
    },
  >(carrier: T) {
    const {
      apiCredentialsEncrypted: _apiEnc,
      webhookSecretEncrypted: _whEnc,
      ...rest
    } = carrier;
    return {
      ...rest,
      hasApiCredentials: Boolean(_apiEnc),
      hasWebhookSecret: Boolean(_whEnc),
      webhookEndpointPath: `/api/v1/webhooks/carriers/${carrier.webhookToken}`,
    };
  }

  async createCarrier(
    tenant: AuthenticatedOrganization,
    input: CreateDeliveryCarrierInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const code = (input.code?.trim() || generateCarrierCode()).toUpperCase();
    const outboundDispatchUrl = input.outboundDispatchUrl?.trim()
      ? validateCarrierEndpointUrl(input.outboundDispatchUrl)
      : null;

    let apiCredentialsEncrypted: string | null = null;
    let apiCredentialHint: string | null = null;
    if (input.apiCredentials !== undefined && input.apiCredentials !== null) {
      const { plaintext, tail } = serializeCredentials(input.apiCredentials);
      if (plaintext) {
        apiCredentialsEncrypted = encryptCarrierSecret(plaintext);
        apiCredentialHint = tail;
      }
    }

    const rawWebhookSecret =
      input.webhookSecret?.trim() || randomBytes(24).toString("hex");
    const webhookSecretEncrypted = encryptCarrierSecret(rawWebhookSecret);
    const webhookSecretHint = maskSecretTail(rawWebhookSecret);
    const webhookToken = randomBytes(20).toString("hex");

    const carrier = await this.prismaService.raw.$transaction(async (tx) => {
      const existingCode = await tx.deliveryCarrier.findFirst({
        where: { organizationId, code },
        select: { id: true },
      });
      if (existingCode) {
        throw new ConflictException(
          `Delivery carrier code "${code}" already exists in this organization.`,
        );
      }

      if (input.isDefault) {
        await tx.deliveryCarrier.updateMany({
          where: { organizationId, isDefault: true },
          data: { isDefault: false },
        });
      }

      const created = await tx.deliveryCarrier.create({
        data: {
          organizationId,
          code,
          name: input.name.trim(),
          providerType: input.providerType ?? CarrierProviderType.MANUAL,
          isActive: input.isActive ?? true,
          isDefault: input.isDefault ?? false,
          outboundDispatchUrl,
          trackingUrlTemplate: input.trackingUrlTemplate?.trim() || null,
          defaultServiceLevel: input.defaultServiceLevel?.trim() || null,
          apiCredentialsEncrypted,
          apiCredentialHint,
          webhookToken,
          webhookSecretEncrypted,
          webhookSecretHint,
          ...(input.metadata !== undefined
            ? { metadata: input.metadata as Prisma.InputJsonValue }
            : {}),
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery_carrier.created",
          resourceType: "DeliveryCarrier",
          resourceId: created.id,
          metadata: {
            code: created.code,
            name: created.name,
            providerType: created.providerType,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return created;
    });

    return {
      carrier: this.sanitizeCarrier(carrier),
      webhookSigningSecret: rawWebhookSecret,
    };
  }

  async listCarriers(
    tenant: AuthenticatedOrganization,
    query: ListDeliveryCarriersQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const rows = await this.prismaService.scoped.deliveryCarrier.findMany({
      where: {
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
        ...(query.providerType ? { providerType: query.providerType } : {}),
        ...(search
          ? {
              OR: [
                { code: { contains: search, mode: "insensitive" } },
                { name: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        _count: { select: { shipments: true, webhookEvents: true } },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });

    const hasMore = rows.length > take;
    const sliced = hasMore ? rows.slice(0, take) : rows;
    const nextCursor = hasMore ? (sliced[sliced.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items: sliced.map((c) => this.sanitizeCarrier(c)),
      nextCursor,
    };
  }

  async getCarrier(tenant: AuthenticatedOrganization, carrierId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const carrier = await this.prismaService.scoped.deliveryCarrier.findUnique({
      where: { id: carrierId },
      include: {
        _count: { select: { shipments: true, webhookEvents: true } },
      },
    });
    if (!carrier) {
      throw new NotFoundException("Delivery carrier was not found.");
    }
    return this.sanitizeCarrier(carrier);
  }

  async updateCarrier(
    tenant: AuthenticatedOrganization,
    carrierId: string,
    input: UpdateDeliveryCarrierInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.deliveryCarrier.findFirst({
        where: { id: carrierId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Delivery carrier was not found.");
      }

      const outboundDispatchUrl =
        input.outboundDispatchUrl !== undefined
          ? input.outboundDispatchUrl?.trim()
            ? validateCarrierEndpointUrl(input.outboundDispatchUrl)
            : null
          : undefined;

      let credData: {
        apiCredentialsEncrypted?: string | null;
        apiCredentialHint?: string | null;
      } = {};
      if (input.apiCredentials !== undefined) {
        if (input.apiCredentials === null) {
          credData = {
            apiCredentialsEncrypted: null,
            apiCredentialHint: null,
          };
        } else {
          const { plaintext, tail } = serializeCredentials(
            input.apiCredentials,
          );
          credData = plaintext
            ? {
                apiCredentialsEncrypted: encryptCarrierSecret(plaintext),
                apiCredentialHint: tail,
              }
            : { apiCredentialsEncrypted: null, apiCredentialHint: null };
        }
      }

      let secretData: {
        webhookSecretEncrypted?: string | null;
        webhookSecretHint?: string | null;
      } = {};
      if (input.webhookSecret !== undefined) {
        if (input.webhookSecret === null || !input.webhookSecret.trim()) {
          throw new BadRequestException(
            "Use rotateWebhookSecret to regenerate webhook signing secrets; webhookSecret cannot be cleared to empty.",
          );
        }
        const trimmed = input.webhookSecret.trim();
        secretData = {
          webhookSecretEncrypted: encryptCarrierSecret(trimmed),
          webhookSecretHint: maskSecretTail(trimmed),
        };
      }

      if (input.isDefault === true) {
        await tx.deliveryCarrier.updateMany({
          where: {
            organizationId,
            isDefault: true,
            id: { not: existing.id },
          },
          data: { isDefault: false },
        });
      }

      const row = await tx.deliveryCarrier.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.providerType !== undefined
            ? { providerType: input.providerType }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.isDefault !== undefined
            ? { isDefault: input.isDefault }
            : {}),
          ...(outboundDispatchUrl !== undefined
            ? { outboundDispatchUrl }
            : {}),
          ...(input.trackingUrlTemplate !== undefined
            ? {
                trackingUrlTemplate:
                  input.trackingUrlTemplate?.trim() || null,
              }
            : {}),
          ...(input.defaultServiceLevel !== undefined
            ? {
                defaultServiceLevel:
                  input.defaultServiceLevel?.trim() || null,
              }
            : {}),
          ...credData,
          ...secretData,
          ...(input.metadata !== undefined
            ? {
                metadata:
                  input.metadata === null
                    ? Prisma.JsonNull
                    : (input.metadata as Prisma.InputJsonValue),
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery_carrier.updated",
          resourceType: "DeliveryCarrier",
          resourceId: existing.id,
          metadata: {
            code: row.code,
            isActive: row.isActive,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return row;
    });

    return this.sanitizeCarrier(updated);
  }

  async rotateWebhookSecret(
    tenant: AuthenticatedOrganization,
    carrierId: string,
    rotateToken = false,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const newSecret = randomBytes(24).toString("hex");
    const encrypted = encryptCarrierSecret(newSecret);
    const hint = maskSecretTail(newSecret);
    const newToken = rotateToken ? randomBytes(20).toString("hex") : undefined;

    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.deliveryCarrier.findFirst({
        where: { id: carrierId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Delivery carrier was not found.");
      }

      const row = await tx.deliveryCarrier.update({
        where: { id: existing.id },
        data: {
          webhookSecretEncrypted: encrypted,
          webhookSecretHint: hint,
          ...(newToken ? { webhookToken: newToken } : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery_carrier.webhook_secret_rotated",
          resourceType: "DeliveryCarrier",
          resourceId: existing.id,
          metadata: {
            code: row.code,
            tokenRotated: Boolean(newToken),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return row;
    });

    return {
      carrier: this.sanitizeCarrier(updated),
      webhookSigningSecret: newSecret,
    };
  }

  async createShipment(
    tenant: AuthenticatedOrganization,
    input: CreateThirdPartyShipmentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const prep = await this.prismaService.raw.$transaction(async (tx) => {
      const fulfillment = await tx.orderFulfillment.findFirst({
        where: { id: input.fulfillmentId, organizationId },
        include: {
          order: { select: { id: true, orderNumber: true, currency: true } },
          location: {
            select: {
              id: true,
              name: true,
              addressLine1: true,
              city: true,
              country: true,
            },
          },
          customer: {
            select: {
              id: true,
              name: true,
              phone: true,
              email: true,
            },
          },
        },
      });
      if (!fulfillment) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        fulfillment.type !== FulfillmentType.DELIVERY &&
        fulfillment.type !== FulfillmentType.PREORDER
      ) {
        throw new BadRequestException(
          "Third-party shipments can only be created for DELIVERY or PREORDER fulfillments.",
        );
      }
      if (
        fulfillment.status === FulfillmentStatus.COMPLETED ||
        fulfillment.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot create a shipment for a ${fulfillment.status} fulfillment.`,
        );
      }

      const activeRunStop = await tx.deliveryRunStop.findFirst({
        where: {
          organizationId,
          fulfillmentId: fulfillment.id,
          status: {
            in: ["PENDING", "EN_ROUTE", "ARRIVED"],
          },
        },
        select: { id: true },
      });
      if (activeRunStop) {
        throw new ConflictException(
          "Fulfillment is currently assigned to an active in-house delivery run stop.",
        );
      }

      let carrier: Awaited<
        ReturnType<typeof tx.deliveryCarrier.findFirst>
      > | null = null;
      if (input.carrierId) {
        carrier = await tx.deliveryCarrier.findFirst({
          where: { id: input.carrierId, organizationId },
        });
        if (!carrier) {
          throw new NotFoundException("Delivery carrier was not found.");
        }
        if (!carrier.isActive) {
          throw new BadRequestException("Selected delivery carrier is inactive.");
        }
      } else if (!input.carrierName?.trim()) {
        carrier = await tx.deliveryCarrier.findFirst({
          where: { organizationId, isActive: true, isDefault: true },
        });
      }

      const carrierNameSnapshot =
        input.carrierName?.trim() || carrier?.name || null;
      if (!carrierNameSnapshot) {
        throw new BadRequestException(
          "Provide carrierId, carrierName, or configure a default active carrier.",
        );
      }

      if (input.labelStoredObjectId) {
        const obj = await tx.storedObject.findFirst({
          where: {
            id: input.labelStoredObjectId,
            organizationId,
            status: { not: StoredObjectStatus.DELETED },
          },
          select: { id: true },
        });
        if (!obj) {
          throw new NotFoundException(
            `Label stored object "${input.labelStoredObjectId}" was not found.`,
          );
        }
      }

      if (!fulfillment.stockReserved && !fulfillment.stockDeducted) {
        await this.ordersService.reserveOrderStockInTx(tx, {
          organizationId,
          orderId: fulfillment.orderId,
        });
      }

      return { fulfillment, carrier, carrierNameSnapshot };
    });

    const { fulfillment, carrier, carrierNameSnapshot } = prep;
    const requestedMode =
      input.mode ??
      (carrier?.outboundDispatchUrl
        ? ThirdPartyShipmentMode.API_DISPATCH
        : ThirdPartyShipmentMode.MANUAL);
    const allowFallback = input.fallbackToManualOnFailure ?? true;

    let finalMode = requestedMode;
    let status: ThirdPartyShipmentStatus = ThirdPartyShipmentStatus.CREATED;
    let externalShipmentId: string | null = null;
    let trackingNumber = input.trackingNumber?.trim() || null;
    let waybillNumber = input.waybillNumber?.trim() || null;
    let trackingUrl = input.trackingUrl?.trim() || null;
    let shippingCostCents = input.shippingCostCents ?? 0;
    const rawEvents: Array<Record<string, unknown>> = [];

    if (requestedMode === ThirdPartyShipmentMode.API_DISPATCH) {
      if (!carrier?.outboundDispatchUrl) {
        if (!allowFallback) {
          throw new BadRequestException(
            "Carrier does not have an outboundDispatchUrl configured for API dispatch.",
          );
        }
        finalMode = ThirdPartyShipmentMode.MANUAL;
        rawEvents.push({
          type: "API_DISPATCH_SKIPPED_FALLBACK",
          reason: "Carrier has no outboundDispatchUrl configured",
          at: new Date().toISOString(),
        });
      } else {
        try {
          const validatedUrl = validateCarrierEndpointUrl(
            carrier.outboundDispatchUrl,
          );
          const decryptedCreds = carrier.apiCredentialsEncrypted
            ? decryptCarrierSecret(carrier.apiCredentialsEncrypted)
            : null;
          const webhookSecret = carrier.webhookSecretEncrypted
            ? decryptCarrierSecret(carrier.webhookSecretEncrypted)
            : null;

          const dispatchBody = JSON.stringify({
            organizationId,
            fulfillmentId: fulfillment.id,
            fulfillmentNumber: fulfillment.fulfillmentNumber,
            orderNumber: fulfillment.order.orderNumber,
            serviceLevel:
              input.serviceLevel?.trim() || carrier.defaultServiceLevel || null,
            parcelCount: fulfillment.parcelCount,
            totalWeightGrams: fulfillment.totalWeightGrams,
            codExpectedCents: fulfillment.codExpectedCents,
            currency: input.currency ?? fulfillment.order.currency,
            pickupLocation: fulfillment.location,
            recipient: {
              name: fulfillment.customer?.name ?? null,
              phone: fulfillment.customer?.phone ?? null,
              email: fulfillment.customer?.email ?? null,
              addressLine1: fulfillment.deliveryAddressLine1,
              addressLine2: fulfillment.deliveryAddressLine2,
              city: fulfillment.deliveryCity,
              state: fulfillment.deliveryState,
              postalCode: fulfillment.deliveryPostalCode,
              country: fulfillment.deliveryCountry,
              instructions: fulfillment.deliveryInstructions,
            },
          });

          const headers: Record<string, string> = {
            "content-type": "application/json",
          };
          if (decryptedCreds) {
            headers["authorization"] = decryptedCreds.startsWith("Bearer ")
              ? decryptedCreds
              : `Bearer ${decryptedCreds}`;
          }
          if (webhookSecret) {
            headers["x-scace-signature"] = `sha256=${computeCarrierWebhookSignature(
              webhookSecret,
              dispatchBody,
            )}`;
          }

          const response = await fetch(validatedUrl, {
            method: "POST",
            headers,
            body: dispatchBody,
            signal: AbortSignal.timeout(10_000),
          });

          if (!response.ok) {
            throw new BadGatewayException(
              `Carrier outbound dispatch returned HTTP ${response.status}.`,
            );
          }

          const respData = (await response
            .json()
            .catch(() => ({}))) as Record<string, unknown>;
          externalShipmentId =
            typeof respData.externalShipmentId === "string"
              ? respData.externalShipmentId
              : typeof respData.id === "string"
                ? respData.id
                : null;
          trackingNumber =
            (typeof respData.trackingNumber === "string"
              ? respData.trackingNumber
              : null) ?? trackingNumber;
          waybillNumber =
            (typeof respData.waybillNumber === "string"
              ? respData.waybillNumber
              : null) ?? waybillNumber;
          trackingUrl =
            (typeof respData.trackingUrl === "string"
              ? respData.trackingUrl
              : null) ?? trackingUrl;
          if (typeof respData.shippingCostCents === "number") {
            shippingCostCents = respData.shippingCostCents;
          }
          const mappedStatus =
            typeof respData.status === "string"
              ? mapExternalStatusToShipmentStatus(respData.status)
              : null;
          status = mappedStatus ?? ThirdPartyShipmentStatus.PICKED_UP;
          rawEvents.push({
            type: "API_DISPATCH_SUCCEEDED",
            externalShipmentId,
            trackingNumber,
            status,
            at: new Date().toISOString(),
          });
        } catch (err) {
          if (!allowFallback) {
            if (err instanceof BadRequestException || err instanceof BadGatewayException) {
              throw err;
            }
            throw new BadGatewayException(
              `Carrier outbound dispatch failed: ${err instanceof Error ? err.message : "Unknown error"}`,
            );
          }
          finalMode = ThirdPartyShipmentMode.MANUAL;
          status = ThirdPartyShipmentStatus.CREATED;
          rawEvents.push({
            type: "API_DISPATCH_FAILED_FALLBACK",
            error: err instanceof Error ? err.message : String(err),
            at: new Date().toISOString(),
          });
        }
      }
    }

    if (!trackingUrl && carrier?.trackingUrlTemplate) {
      trackingUrl = resolveTrackingUrlFromTemplate(
        carrier.trackingUrlTemplate,
        trackingNumber,
        waybillNumber,
      );
    }

    const autoDispatch = input.autoDispatch ?? true;
    const now = new Date();
    if (
      autoDispatch &&
      status === ThirdPartyShipmentStatus.CREATED &&
      (trackingNumber || waybillNumber || finalMode === ThirdPartyShipmentMode.API_DISPATCH)
    ) {
      status = ThirdPartyShipmentStatus.PICKED_UP;
    }

    const shipmentNumber = generateShipmentNumber();
    const trackingCode = fulfillment.trackingCode ?? generateTrackingCode();
    const publicToken = fulfillment.trackingTokenHash
      ? null
      : generateTrackingToken();

    const shipment = await this.prismaService.raw.$transaction(async (tx) => {
      const created = await tx.thirdPartyShipment.create({
        data: {
          organizationId,
          shipmentNumber,
          fulfillmentId: fulfillment.id,
          carrierId: carrier?.id ?? null,
          carrierNameSnapshot,
          mode: finalMode,
          status,
          serviceLevel:
            input.serviceLevel?.trim() || carrier?.defaultServiceLevel || null,
          externalShipmentId,
          trackingNumber,
          waybillNumber,
          trackingUrl,
          labelStoredObjectId: input.labelStoredObjectId ?? null,
          shippingCostCents,
          currency: input.currency ?? fulfillment.order.currency,
          rawEvents:
            rawEvents.length > 0
              ? (rawEvents as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          dispatchedAt:
            status !== ThirdPartyShipmentStatus.CREATED ? now : null,
          notes: input.notes?.trim() || null,
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
        include: {
          carrier: {
            select: {
              id: true,
              code: true,
              name: true,
              providerType: true,
            },
          },
          fulfillment: {
            select: {
              id: true,
              fulfillmentNumber: true,
              trackingCode: true,
              deliveryStage: true,
            },
          },
        },
      });

      const nextDeliveryStage =
        status === ThirdPartyShipmentStatus.OUT_FOR_DELIVERY
          ? DeliveryStage.OUT_FOR_DELIVERY
          : status === ThirdPartyShipmentStatus.IN_TRANSIT
            ? DeliveryStage.IN_TRANSIT
            : status === ThirdPartyShipmentStatus.PICKED_UP
              ? DeliveryStage.PICKED_UP
              : DeliveryStage.ASSIGNED;

      await tx.orderFulfillment.update({
        where: { id: fulfillment.id },
        data: {
          status:
            fulfillment.status === FulfillmentStatus.PENDING
              ? FulfillmentStatus.IN_PROGRESS
              : fulfillment.status,
          confirmedAt: fulfillment.confirmedAt ?? now,
          stockReserved: true,
          deliveryMode: DeliveryMode.THIRD_PARTY,
          deliveryStage: nextDeliveryStage,
          outForDeliveryAt:
            nextDeliveryStage === DeliveryStage.OUT_FOR_DELIVERY
              ? (fulfillment.outForDeliveryAt ?? now)
              : fulfillment.outForDeliveryAt,
          trackingCode,
          ...(publicToken
            ? { trackingTokenHash: hashTrackingToken(publicToken) }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "third_party_shipment.created",
          resourceType: "ThirdPartyShipment",
          resourceId: created.id,
          metadata: {
            shipmentNumber: created.shipmentNumber,
            fulfillmentId: fulfillment.id,
            carrierName: carrierNameSnapshot,
            requestedMode,
            finalMode,
            status,
            trackingNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return created;
    });

    const notification =
      await this.notificationsService.dispatchFulfillmentNotification(
        tenant,
        {
          fulfillmentId: fulfillment.id,
          eventType: NotificationEventType.DELIVERY_DISPATCHED,
          carrierName: carrierNameSnapshot,
          trackingUrl: trackingUrl ?? undefined,
          triggerSource: "AUTO",
        },
        ipAddress,
      );

    return {
      shipment,
      fallbackUsed:
        requestedMode === ThirdPartyShipmentMode.API_DISPATCH &&
        finalMode === ThirdPartyShipmentMode.MANUAL,
      ...(publicToken ? { publicTrackingToken: publicToken } : {}),
      notification,
    };
  }

  async updateManualTracking(
    tenant: AuthenticatedOrganization,
    shipmentId: string,
    input: UpdateThirdPartyShipmentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const existing = await this.prismaService.scoped.thirdPartyShipment.findUnique(
      {
        where: { id: shipmentId },
        include: { carrier: true, fulfillment: true },
      },
    );
    if (!existing) {
      throw new NotFoundException("Third-party shipment was not found.");
    }
    if (existing.status === ThirdPartyShipmentStatus.CANCELLED) {
      throw new BadRequestException("Cannot update a cancelled shipment.");
    }

    if (input.labelStoredObjectId) {
      const obj = await this.prismaService.raw.storedObject.findFirst({
        where: {
          id: input.labelStoredObjectId,
          organizationId,
          status: { not: StoredObjectStatus.DELETED },
        },
        select: { id: true },
      });
      if (!obj) {
        throw new NotFoundException(
          `Label stored object "${input.labelStoredObjectId}" was not found.`,
        );
      }
    }

    const nextTrackingNumber =
      input.trackingNumber !== undefined
        ? input.trackingNumber?.trim() || null
        : existing.trackingNumber;
    const nextWaybillNumber =
      input.waybillNumber !== undefined
        ? input.waybillNumber?.trim() || null
        : existing.waybillNumber;
    let nextTrackingUrl =
      input.trackingUrl !== undefined
        ? input.trackingUrl?.trim() || null
        : existing.trackingUrl;
    if (!nextTrackingUrl && existing.carrier?.trackingUrlTemplate) {
      nextTrackingUrl = resolveTrackingUrlFromTemplate(
        existing.carrier.trackingUrlTemplate,
        nextTrackingNumber,
        nextWaybillNumber,
      );
    }

    const nextStatus = input.status ?? existing.status;

    const updatedShipment = await this.prismaService.raw.$transaction(
      async (tx) => {
        const now = new Date();
        const row = await tx.thirdPartyShipment.update({
          where: { id: existing.id },
          data: {
            ...(input.serviceLevel !== undefined
              ? { serviceLevel: input.serviceLevel?.trim() || null }
              : {}),
            ...(input.externalShipmentId !== undefined
              ? { externalShipmentId: input.externalShipmentId?.trim() || null }
              : {}),
            trackingNumber: nextTrackingNumber,
            waybillNumber: nextWaybillNumber,
            trackingUrl: nextTrackingUrl,
            ...(input.labelStoredObjectId !== undefined
              ? { labelStoredObjectId: input.labelStoredObjectId }
              : {}),
            ...(input.shippingCostCents !== undefined
              ? { shippingCostCents: input.shippingCostCents }
              : {}),
            ...(input.currency !== undefined
              ? { currency: input.currency }
              : {}),
            ...(input.notes !== undefined
              ? { notes: input.notes?.trim() || null }
              : {}),
            ...(nextStatus !== ThirdPartyShipmentStatus.DELIVERED &&
            nextStatus !== ThirdPartyShipmentStatus.RETURNED
              ? {
                  status: nextStatus,
                  dispatchedAt:
                    existing.dispatchedAt ??
                    (nextStatus !== ThirdPartyShipmentStatus.CREATED
                      ? now
                      : null),
                }
              : {}),
            updatedByUserId: tenant.userId,
          },
        });

        if (
          nextStatus === ThirdPartyShipmentStatus.PICKED_UP ||
          nextStatus === ThirdPartyShipmentStatus.IN_TRANSIT
        ) {
          await tx.orderFulfillment.update({
            where: { id: existing.fulfillmentId },
            data: {
              deliveryStage: DeliveryStage.IN_TRANSIT,
              updatedByUserId: tenant.userId,
            },
          });
        } else if (nextStatus === ThirdPartyShipmentStatus.OUT_FOR_DELIVERY) {
          await tx.orderFulfillment.update({
            where: { id: existing.fulfillmentId },
            data: {
              deliveryStage: DeliveryStage.OUT_FOR_DELIVERY,
              outForDeliveryAt: existing.fulfillment.outForDeliveryAt ?? now,
              updatedByUserId: tenant.userId,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "third_party_shipment.updated",
            resourceType: "ThirdPartyShipment",
            resourceId: existing.id,
            metadata: {
              shipmentNumber: existing.shipmentNumber,
              status: nextStatus,
              trackingNumber: nextTrackingNumber,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return row;
      },
    );

    if (nextStatus === ThirdPartyShipmentStatus.DELIVERED) {
      await this.fulfillmentsService.recordProofOfDelivery(
        tenant,
        existing.fulfillmentId,
        {
          method: DeliveryPodMethod.NONE,
          recipientName: input.recipientName ?? null,
          notes: input.notes ?? "Confirmed delivered by carrier",
          bypassPolicy: true,
        },
        ipAddress,
      );
    } else if (nextStatus === ThirdPartyShipmentStatus.ATTEMPT_FAILED) {
      await this.fulfillmentsService.recordFailedAttempt(
        tenant,
        existing.fulfillmentId,
        {
          failureReason:
            input.failureReason ?? DeliveryFailureReason.OTHER,
          notes: input.notes ?? "Carrier reported failed delivery attempt",
          shipmentId: existing.id,
        },
        ipAddress,
      );
    } else if (nextStatus === ThirdPartyShipmentStatus.RETURNED) {
      await this.fulfillmentsService.markReturned(
        tenant,
        existing.fulfillmentId,
        input.notes ?? "Returned by carrier",
        ipAddress,
      );
    }

    return this.getShipment(tenant, updatedShipment.id);
  }

  async listShipments(
    tenant: AuthenticatedOrganization,
    query: ListThirdPartyShipmentsQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const rows = await this.prismaService.scoped.thirdPartyShipment.findMany({
      where: {
        ...(query.fulfillmentId ? { fulfillmentId: query.fulfillmentId } : {}),
        ...(query.carrierId ? { carrierId: query.carrierId } : {}),
        ...(query.mode ? { mode: query.mode } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(search
          ? {
              OR: [
                { shipmentNumber: { contains: search, mode: "insensitive" } },
                { trackingNumber: { contains: search, mode: "insensitive" } },
                { waybillNumber: { contains: search, mode: "insensitive" } },
                {
                  carrierNameSnapshot: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        carrier: {
          select: { id: true, code: true, name: true, providerType: true },
        },
        fulfillment: {
          select: {
            id: true,
            fulfillmentNumber: true,
            trackingCode: true,
            deliveryStage: true,
            status: true,
          },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async getShipment(tenant: AuthenticatedOrganization, shipmentId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const shipment =
      await this.prismaService.scoped.thirdPartyShipment.findUnique({
        where: { id: shipmentId },
        include: {
          carrier: {
            select: {
              id: true,
              code: true,
              name: true,
              providerType: true,
              trackingUrlTemplate: true,
            },
          },
          fulfillment: {
            select: {
              id: true,
              fulfillmentNumber: true,
              trackingCode: true,
              deliveryStage: true,
              status: true,
              deliveryAddressLine1: true,
              deliveryCity: true,
              deliveryCountry: true,
            },
          },
          labelStoredObject: {
            select: {
              id: true,
              originalName: true,
              mimeType: true,
              sizeBytes: true,
            },
          },
          webhookEvents: {
            orderBy: { processedAt: "desc" },
            take: 25,
          },
        },
      });
    if (!shipment) {
      throw new NotFoundException("Third-party shipment was not found.");
    }
    return shipment;
  }

  async cancelShipment(
    tenant: AuthenticatedOrganization,
    shipmentId: string,
    reason?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.thirdPartyShipment.findFirst({
        where: { id: shipmentId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Third-party shipment was not found.");
      }
      if (
        existing.status === ThirdPartyShipmentStatus.DELIVERED ||
        existing.status === ThirdPartyShipmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot cancel a ${existing.status} shipment.`,
        );
      }

      const now = new Date();
      await tx.thirdPartyShipment.update({
        where: { id: existing.id },
        data: {
          status: ThirdPartyShipmentStatus.CANCELLED,
          cancelledAt: now,
          notes: reason?.trim() || existing.notes,
          updatedByUserId: tenant.userId,
        },
      });

      const otherActive = await tx.thirdPartyShipment.count({
        where: {
          organizationId,
          fulfillmentId: existing.fulfillmentId,
          id: { not: existing.id },
          status: {
            notIn: [
              ThirdPartyShipmentStatus.CANCELLED,
              ThirdPartyShipmentStatus.RETURNED,
            ],
          },
        },
      });

      if (otherActive === 0) {
        await tx.orderFulfillment.update({
          where: { id: existing.fulfillmentId },
          data: {
            deliveryStage: DeliveryStage.PENDING_DISPATCH,
            updatedByUserId: tenant.userId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "third_party_shipment.cancelled",
          resourceType: "ThirdPartyShipment",
          resourceId: existing.id,
          metadata: {
            shipmentNumber: existing.shipmentNumber,
            reason: reason?.trim() || null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getShipment(tenant, shipmentId);
  }

  async handleCarrierWebhook(
    webhookToken: string,
    rawBody: string | Buffer,
    signatureHeader: string | undefined,
    payload: CarrierWebhookPayload,
    ipAddress?: string,
  ) {
    const carrier = await this.prismaService.raw.deliveryCarrier.findUnique({
      where: { webhookToken: webhookToken.trim() },
    });

    if (!carrier || !carrier.isActive) {
      throw new UnauthorizedException("Invalid or inactive carrier webhook.");
    }

    if (!carrier.webhookSecretEncrypted) {
      throw new UnauthorizedException(
        "Carrier webhook signing secret is not configured.",
      );
    }

    const secret = decryptCarrierSecret(carrier.webhookSecretEncrypted);
    const valid = verifyCarrierWebhookSignature(
      secret,
      rawBody,
      signatureHeader,
    );
    if (!valid) {
      throw new UnauthorizedException("Invalid carrier webhook signature.");
    }

    const externalEventId =
      payload.eventId?.trim() ||
      payload.id?.trim() ||
      createHash("sha256").update(rawBody).digest("hex");

    const existingEvent =
      await this.prismaService.raw.deliveryWebhookEvent.findUnique({
        where: {
          carrierId_externalEventId: {
            carrierId: carrier.id,
            externalEventId,
          },
        },
      });

    if (existingEvent) {
      return {
        received: true,
        duplicate: true,
        webhookEventId: existingEvent.id,
        shipmentId: existingEvent.shipmentId,
      };
    }

    return OrganizationContext.run(carrier.organizationId, async () => {
      const shipment = await this.prismaService.raw.thirdPartyShipment.findFirst(
        {
          where: {
            organizationId: carrier.organizationId,
            carrierId: carrier.id,
            OR: [
              ...(payload.shipmentId ? [{ id: payload.shipmentId }] : []),
              ...(payload.externalShipmentId
                ? [{ externalShipmentId: payload.externalShipmentId }]
                : []),
              ...(payload.trackingNumber
                ? [{ trackingNumber: payload.trackingNumber }]
                : []),
              ...(payload.waybillNumber
                ? [{ waybillNumber: payload.waybillNumber }]
                : []),
            ],
          },
        },
      );

      const mappedStatus = mapExternalStatusToShipmentStatus(
        payload.status ?? payload.eventType,
      );

      const now = new Date();
      const recordedEvent =
        await this.prismaService.raw.deliveryWebhookEvent.create({
          data: {
            organizationId: carrier.organizationId,
            carrierId: carrier.id,
            shipmentId: shipment?.id ?? null,
            externalEventId,
            eventType: payload.eventType ?? payload.status ?? "WEBHOOK_EVENT",
            signatureValid: true,
            payload: payload as Prisma.InputJsonValue,
            processedAt: now,
          },
        });

      if (!shipment) {
        return {
          received: true,
          duplicate: false,
          matchedShipment: false,
          webhookEventId: recordedEvent.id,
        };
      }

      const prevEvents = Array.isArray(shipment.rawEvents)
        ? (shipment.rawEvents as Array<Record<string, unknown>>)
        : [];
      const nextEvents = [
        ...prevEvents.slice(-24),
        {
          eventId: externalEventId,
          eventType: payload.eventType ?? payload.status ?? "WEBHOOK",
          status: mappedStatus ?? payload.status ?? null,
          receivedAt: now.toISOString(),
        },
      ];

      await this.prismaService.raw.thirdPartyShipment.update({
        where: { id: shipment.id },
        data: {
          lastWebhookAt: now,
          rawEvents: nextEvents as Prisma.InputJsonValue,
          ...(payload.trackingUrl
            ? { trackingUrl: payload.trackingUrl.trim() }
            : {}),
          ...(payload.trackingNumber && !shipment.trackingNumber
            ? { trackingNumber: payload.trackingNumber.trim() }
            : {}),
          ...(mappedStatus &&
          mappedStatus !== ThirdPartyShipmentStatus.DELIVERED &&
          mappedStatus !== ThirdPartyShipmentStatus.RETURNED
            ? { status: mappedStatus }
            : {}),
        },
      });

      const systemTenant: AuthenticatedOrganization = {
        organizationId: carrier.organizationId,
        memberId: "system:carrier-webhook",
        role: "owner",
        userId:
          shipment.createdByUserId ??
          carrier.createdByUserId ??
          "system:carrier-webhook",
        isServicePrincipal: true,
      };

      if (mappedStatus === ThirdPartyShipmentStatus.DELIVERED) {
        await this.fulfillmentsService.recordProofOfDelivery(
          systemTenant,
          shipment.fulfillmentId,
          {
            method: DeliveryPodMethod.NONE,
            recipientName: payload.recipientName ?? null,
            notes: payload.notes ?? `Delivered via ${carrier.name}`,
            bypassPolicy: true,
          },
          ipAddress,
        );
      } else if (mappedStatus === ThirdPartyShipmentStatus.ATTEMPT_FAILED) {
        await this.fulfillmentsService.recordFailedAttempt(
          systemTenant,
          shipment.fulfillmentId,
          {
            failureReason: mapExternalFailureReason(payload.failureReason),
            notes: payload.notes ?? `Carrier webhook failed attempt`,
            shipmentId: shipment.id,
          },
          ipAddress,
        );
      } else if (mappedStatus === ThirdPartyShipmentStatus.RETURNED) {
        await this.fulfillmentsService.markReturned(
          systemTenant,
          shipment.fulfillmentId,
          payload.notes ?? `Returned by ${carrier.name}`,
          ipAddress,
        );
      } else if (
        mappedStatus === ThirdPartyShipmentStatus.PICKED_UP ||
        mappedStatus === ThirdPartyShipmentStatus.IN_TRANSIT
      ) {
        await this.prismaService.raw.orderFulfillment.update({
          where: { id: shipment.fulfillmentId },
          data: { deliveryStage: DeliveryStage.IN_TRANSIT },
        });
      } else if (mappedStatus === ThirdPartyShipmentStatus.OUT_FOR_DELIVERY) {
        await this.prismaService.raw.orderFulfillment.update({
          where: { id: shipment.fulfillmentId },
          data: {
            deliveryStage: DeliveryStage.OUT_FOR_DELIVERY,
            outForDeliveryAt: now,
          },
        });
      }

      return {
        received: true,
        duplicate: false,
        matchedShipment: true,
        webhookEventId: recordedEvent.id,
        shipmentId: shipment.id,
        mappedStatus,
      };
    });
  }

  private resolveVerifiedOrganizationId(
    tenant: AuthenticatedOrganization,
  ): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
