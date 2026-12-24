import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import {
  AttachmentDocumentType as DbAttachmentDocumentType,
  CodStatus,
  CommunicationChannel,
  CustomerPaymentStatus,
  CustomerStatus,
  DeliveryAttemptOutcome,
  DeliveryFailureReason,
  DeliveryMode,
  DeliveryPodMethod,
  DeliveryRunStatus,
  DeliveryStage,
  DeliveryStopStatus,
  FulfillmentStatus,
  FulfillmentType,
  LocationStatus,
  NotificationEventType,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  PreorderDepositStatus,
  PreorderProductionRouting,
  PriceBookDirection,
  Prisma,
  StaffJobStatus,
  StaffStatus,
  StoredObjectStatus,
  ThirdPartyShipmentStatus,
  OrganizationContext,
} from "@scace/db";
import {
  hasOrganizationPermission,
  isValidOrganizationRole,
} from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import type { PrintableReceiptDocument } from "../orders/document-renderer.utils.js";
import { OrdersService, type OrderLineInput } from "../orders/orders.service.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  generateNumericOtp,
  generateTrackingCode,
  generateTrackingToken,
  hashDeliveryOtp,
  hashTrackingToken,
  verifyDeliveryOtpHash,
  verifyTrackingToken,
} from "./delivery-security.utils.js";
import { FulfillmentNotificationsService } from "./fulfillment-notifications.service.js";
import { StaffJobsService } from "./staff-jobs.service.js";

export interface UpdateFulfillmentSettingsInput {
  autoConvertPreordersToJobs?: boolean;
  preorderProductionRouting?: PreorderProductionRouting;
  requireFullPaymentForPickup?: boolean;
  defaultJobLeadMinutes?: number;
  defaultJobAssigneeStaffId?: string | null;
  defaultJobAssigneeRole?: string | null;
  syncJobsToCrm?: boolean;
  defaultChannel?: CommunicationChannel;
  autoNotifyOnPreorderReady?: boolean;
  autoNotifyOnJobCompleted?: boolean;
  autoNotifyOnDeliveryUpdates?: boolean;
  defaultDeliveryMode?: DeliveryMode;
  requirePodForInHouse?: boolean;
  requirePodForThirdParty?: boolean;
  defaultPodMethod?: DeliveryPodMethod;
  otpExpiryMinutes?: number;
  maxDeliveryAttempts?: number;
  autoRescheduleFailedDeliveries?: boolean;
  defaultRetryDelayMinutes?: number;
  publicTrackingRequirePhoneLast4?: boolean;
}

export interface CreateFulfillmentInput {
  type: FulfillmentType;
  orderId?: string;
  orderNumber?: string;
  orderChannel?: OrderChannel;
  locationId?: string;
  customerId?: string | null;
  priceBookId?: string | null;
  promoCodes?: string[];
  currency?: string;
  taxCents?: number;
  notes?: string | null;
  lines?: OrderLineInput[];
  confirmImmediately?: boolean;
  // Preorder fields
  scheduledFulfillmentAt?: string | null;
  depositRequiredCents?: number;
  cashPaymentCents?: number;
  cashTenderedCents?: number;
  paymentMethod?: "CASH";
  preparationNotes?: string | null;
  autoConvertToJob?: boolean | null;
  // Pickup fields
  pickupWindowStart?: string | null;
  pickupWindowEnd?: string | null;
  pickupInstructions?: string | null;
  // Delivery fields
  deliveryMode?: DeliveryMode | null;
  deliveryFeeCents?: number;
  parcelCount?: number;
  totalWeightGrams?: number | null;
  codExpectedCents?: number;
  requiredPodMethod?: DeliveryPodMethod;
  maxAttempts?: number;
  deliveryAddressLine1?: string | null;
  deliveryAddressLine2?: string | null;
  deliveryCity?: string | null;
  deliveryState?: string | null;
  deliveryPostalCode?: string | null;
  deliveryCountry?: string | null;
  deliveryInstructions?: string | null;
  deliveryWindowStart?: string | null;
  deliveryWindowEnd?: string | null;
  courierStaffId?: string | null;
  courierName?: string | null;
  courierPhone?: string | null;
  // Notification controls
  notificationsEnabled?: boolean;
  preferredChannel?: CommunicationChannel | null;
  notifyOnPreorderReady?: boolean;
  notifyOnJobCompleted?: boolean;
  notifyOnDeliveryUpdates?: boolean;
}

export interface UpdateFulfillmentInput {
  scheduledFulfillmentAt?: string | null;
  depositRequiredCents?: number;
  preparationNotes?: string | null;
  autoConvertToJob?: boolean | null;
  pickupWindowStart?: string | null;
  pickupWindowEnd?: string | null;
  pickupInstructions?: string | null;
  deliveryMode?: DeliveryMode | null;
  deliveryFeeCents?: number;
  parcelCount?: number;
  totalWeightGrams?: number | null;
  codExpectedCents?: number;
  requiredPodMethod?: DeliveryPodMethod;
  maxAttempts?: number;
  deliveryAddressLine1?: string | null;
  deliveryAddressLine2?: string | null;
  deliveryCity?: string | null;
  deliveryState?: string | null;
  deliveryPostalCode?: string | null;
  deliveryCountry?: string | null;
  deliveryInstructions?: string | null;
  deliveryWindowStart?: string | null;
  deliveryWindowEnd?: string | null;
  courierStaffId?: string | null;
  courierName?: string | null;
  courierPhone?: string | null;
}

export interface UpdateNotificationPreferencesInput {
  notificationsEnabled?: boolean;
  preferredChannel?: CommunicationChannel | null;
  notifyOnPreorderReady?: boolean;
  notifyOnJobCompleted?: boolean;
  notifyOnDeliveryUpdates?: boolean;
}

export interface RecordFulfillmentCashPaymentInput {
  method?: "CASH";
  amountCents: number;
  cashTenderedCents?: number;
  reference?: string | null;
  notes?: string | null;
}

export interface RecordProofOfDeliveryInput {
  method?: DeliveryPodMethod;
  recipientName?: string | null;
  recipientRelation?: string | null;
  otpCode?: string | null;
  signatureStoredObjectId?: string | null;
  photoStoredObjectId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
  bypassPolicy?: boolean;
}

export interface RecordFailedAttemptInput {
  failureReason: DeliveryFailureReason;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  photoStoredObjectId?: string | null;
  autoReschedule?: boolean;
  nextRetryAt?: string | null;
  runStopId?: string | null;
  shipmentId?: string | null;
}

export interface RescheduleDeliveryInput {
  nextRetryAt?: string | null;
  deliveryWindowStart?: string | null;
  deliveryWindowEnd?: string | null;
  courierStaffId?: string | null;
  courierName?: string | null;
  courierPhone?: string | null;
  notes?: string | null;
  increaseMaxAttempts?: boolean;
}

export interface ListFulfillmentsQuery {
  type?: FulfillmentType;
  status?: FulfillmentStatus;
  deliveryMode?: DeliveryMode;
  deliveryStage?: DeliveryStage;
  codStatus?: CodStatus;
  depositStatus?: PreorderDepositStatus;
  customerId?: string;
  locationId?: string;
  courierStaffId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

function generateDocNumber(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function computeDepositStatus(
  depositRequiredCents: number,
  paidAmountCents: number,
  totalCents: number,
): PreorderDepositStatus {
  if (totalCents > 0 && paidAmountCents >= totalCents) {
    return PreorderDepositStatus.PAID;
  }
  if (depositRequiredCents <= 0) {
    return paidAmountCents > 0
      ? PreorderDepositStatus.DEPOSIT_PAID
      : PreorderDepositStatus.NOT_REQUIRED;
  }
  if (paidAmountCents >= depositRequiredCents) {
    return PreorderDepositStatus.DEPOSIT_PAID;
  }
  return PreorderDepositStatus.UNPAID;
}

@Injectable()
export class FulfillmentsService {
  private orderPaymentSettledHandler?: (event: {
    organizationId: string;
    orderId: string;
    actorUserId?: string | null;
    ipAddress?: string;
  }) => Promise<unknown>;

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(PricingEngineService)
    private readonly pricingEngine: PricingEngineService,
    @Inject(OrdersService) private readonly ordersService: OrdersService,
    @Inject(StaffJobsService) private readonly staffJobsService: StaffJobsService,
    @Inject(FulfillmentNotificationsService)
    private readonly notificationsService: FulfillmentNotificationsService,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
  ) {}

  registerOrderPaymentSettledHandler(
    handler: (event: {
      organizationId: string;
      orderId: string;
      actorUserId?: string | null;
      ipAddress?: string;
    }) => Promise<unknown>,
  ) {
    this.orderPaymentSettledHandler = handler;
  }

  async getOrCreateSettings(tenant: AuthenticatedOrganization) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const existing = await this.prismaService.scoped.fulfillmentSettings.findFirst({
      where: { organizationId },
    });
    if (existing) {
      return existing;
    }

    return this.prismaService.raw.fulfillmentSettings.create({
      data: {
        organizationId,
      },
    });
  }

  async updateSettings(
    tenant: AuthenticatedOrganization,
    input: UpdateFulfillmentSettingsInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.defaultJobAssigneeStaffId) {
      const staff = await this.prismaService.raw.staffProfile.findFirst({
        where: { id: input.defaultJobAssigneeStaffId, organizationId },
        select: { id: true, status: true },
      });
      if (!staff || staff.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException(
          "Default job assignee staff profile must exist and not be offboarded.",
        );
      }
    }

    if (
      input.defaultJobAssigneeRole &&
      !isValidOrganizationRole(input.defaultJobAssigneeRole)
    ) {
      throw new BadRequestException(
        `Invalid default organization role "${input.defaultJobAssigneeRole}".`,
      );
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const saved = await tx.fulfillmentSettings.upsert({
        where: { organizationId },
        create: {
          organizationId,
          autoConvertPreordersToJobs: input.autoConvertPreordersToJobs ?? false,
          preorderProductionRouting:
            input.preorderProductionRouting ??
            PreorderProductionRouting.AUTO_ON_SUBMIT,
          requireFullPaymentForPickup:
            input.requireFullPaymentForPickup ?? true,
          defaultJobLeadMinutes: input.defaultJobLeadMinutes ?? 120,
          defaultJobAssigneeStaffId: input.defaultJobAssigneeStaffId ?? null,
          defaultJobAssigneeRole: input.defaultJobAssigneeRole ?? null,
          syncJobsToCrm: input.syncJobsToCrm ?? false,
          defaultChannel: input.defaultChannel ?? CommunicationChannel.SMS,
          autoNotifyOnPreorderReady: input.autoNotifyOnPreorderReady ?? true,
          autoNotifyOnJobCompleted: input.autoNotifyOnJobCompleted ?? true,
          autoNotifyOnDeliveryUpdates:
            input.autoNotifyOnDeliveryUpdates ?? true,
          defaultDeliveryMode: input.defaultDeliveryMode ?? DeliveryMode.IN_HOUSE,
          requirePodForInHouse: input.requirePodForInHouse ?? true,
          requirePodForThirdParty: input.requirePodForThirdParty ?? false,
          defaultPodMethod: input.defaultPodMethod ?? DeliveryPodMethod.SIGNATURE,
          otpExpiryMinutes: input.otpExpiryMinutes ?? 120,
          maxDeliveryAttempts: input.maxDeliveryAttempts ?? 3,
          autoRescheduleFailedDeliveries:
            input.autoRescheduleFailedDeliveries ?? false,
          defaultRetryDelayMinutes: input.defaultRetryDelayMinutes ?? 1440,
          publicTrackingRequirePhoneLast4:
            input.publicTrackingRequirePhoneLast4 ?? false,
        },
        update: {
          ...(input.autoConvertPreordersToJobs !== undefined
            ? { autoConvertPreordersToJobs: input.autoConvertPreordersToJobs }
            : {}),
          ...(input.preorderProductionRouting !== undefined
            ? { preorderProductionRouting: input.preorderProductionRouting }
            : {}),
          ...(input.requireFullPaymentForPickup !== undefined
            ? {
                requireFullPaymentForPickup:
                  input.requireFullPaymentForPickup,
              }
            : {}),
          ...(input.defaultJobLeadMinutes !== undefined
            ? { defaultJobLeadMinutes: input.defaultJobLeadMinutes }
            : {}),
          ...(input.defaultJobAssigneeStaffId !== undefined
            ? { defaultJobAssigneeStaffId: input.defaultJobAssigneeStaffId }
            : {}),
          ...(input.defaultJobAssigneeRole !== undefined
            ? { defaultJobAssigneeRole: input.defaultJobAssigneeRole }
            : {}),
          ...(input.syncJobsToCrm !== undefined
            ? { syncJobsToCrm: input.syncJobsToCrm }
            : {}),
          ...(input.defaultChannel !== undefined
            ? { defaultChannel: input.defaultChannel }
            : {}),
          ...(input.autoNotifyOnPreorderReady !== undefined
            ? { autoNotifyOnPreorderReady: input.autoNotifyOnPreorderReady }
            : {}),
          ...(input.autoNotifyOnJobCompleted !== undefined
            ? { autoNotifyOnJobCompleted: input.autoNotifyOnJobCompleted }
            : {}),
          ...(input.autoNotifyOnDeliveryUpdates !== undefined
            ? {
                autoNotifyOnDeliveryUpdates: input.autoNotifyOnDeliveryUpdates,
              }
            : {}),
          ...(input.defaultDeliveryMode !== undefined
            ? { defaultDeliveryMode: input.defaultDeliveryMode }
            : {}),
          ...(input.requirePodForInHouse !== undefined
            ? { requirePodForInHouse: input.requirePodForInHouse }
            : {}),
          ...(input.requirePodForThirdParty !== undefined
            ? { requirePodForThirdParty: input.requirePodForThirdParty }
            : {}),
          ...(input.defaultPodMethod !== undefined
            ? { defaultPodMethod: input.defaultPodMethod }
            : {}),
          ...(input.otpExpiryMinutes !== undefined
            ? { otpExpiryMinutes: input.otpExpiryMinutes }
            : {}),
          ...(input.maxDeliveryAttempts !== undefined
            ? { maxDeliveryAttempts: input.maxDeliveryAttempts }
            : {}),
          ...(input.autoRescheduleFailedDeliveries !== undefined
            ? {
                autoRescheduleFailedDeliveries:
                  input.autoRescheduleFailedDeliveries,
              }
            : {}),
          ...(input.defaultRetryDelayMinutes !== undefined
            ? { defaultRetryDelayMinutes: input.defaultRetryDelayMinutes }
            : {}),
          ...(input.publicTrackingRequirePhoneLast4 !== undefined
            ? {
                publicTrackingRequirePhoneLast4:
                  input.publicTrackingRequirePhoneLast4,
              }
            : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.settings.updated",
          resourceType: "FulfillmentSettings",
          resourceId: saved.id,
          metadata: input as unknown as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });
  }

  async createFulfillment(
    tenant: AuthenticatedOrganization,
    input: CreateFulfillmentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.paymentMethod && input.paymentMethod !== PaymentMethod.CASH) {
      throw new BadRequestException(
        "Only CASH payment is currently supported.",
      );
    }

    if (input.courierStaffId) {
      const courier = await this.prismaService.raw.staffProfile.findFirst({
        where: { id: input.courierStaffId, organizationId },
        select: { id: true, status: true },
      });
      if (!courier || courier.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException(
          "Assigned courier staff profile must exist and not be offboarded.",
        );
      }
    }

    const settings = await this.getOrCreateSettings(tenant);

    if (input.orderId) {
      return this.attachFulfillmentToExistingOrder(
        tenant,
        input,
        settings,
        ipAddress,
      );
    }

    if (!input.locationId || !input.lines || input.lines.length === 0) {
      throw new BadRequestException(
        "Either orderId OR (locationId and lines) must be provided to create a fulfillment.",
      );
    }

    const [location, customer, org, organizationSettings] = await Promise.all([
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
      }),
      input.customerId
        ? this.prismaService.raw.customer.findFirst({
            where: { id: input.customerId, organizationId },
          })
        : Promise.resolve(null),
      this.prismaService.raw.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true },
      }),
      this.prismaService.raw.organizationSettings.findUnique({
        where: { organizationId },
        select: { companyLegalName: true, defaultCurrency: true },
      }),
    ]);

    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }
    if (input.customerId && !customer) {
      throw new NotFoundException("Customer was not found.");
    }
    if (customer && customer.status === CustomerStatus.ARCHIVED) {
      throw new BadRequestException(
        "Cannot link an archived customer to a fulfillment order.",
      );
    }

    const orderChannel =
      input.orderChannel ??
      (input.type === FulfillmentType.DELIVERY
        ? OrderChannel.B2B
        : OrderChannel.POS);

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency:
        input.currency ?? customer?.currency ?? organizationSettings?.defaultCurrency,
      priceBookId: input.priceBookId ?? null,
      customerSegment: customer?.customerSegment ?? null,
      externalAccountId:
        customer?.externalAccountId ??
        customer?.externalCompanyId ??
        customer?.externalContactId ??
        null,
      channel: orderChannel,
      promoCodes: input.promoCodes,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: l.overrideUnitPriceCents ?? null,
      })),
    });

    const subtotalCents = quote.subtotalAfterTiersCents;
    const discountTotalCents = quote.totalDiscountCents;
    const taxCents = input.taxCents ?? 0;
    const totalCents = quote.totalCents + taxCents;

    const cashPaymentCents = input.cashPaymentCents ?? 0;
    if (cashPaymentCents > totalCents) {
      throw new BadRequestException(
        `Cash payment (${cashPaymentCents} cents) cannot exceed order total (${totalCents} cents).`,
      );
    }
    const cashTenderedCents =
      input.cashTenderedCents !== undefined
        ? input.cashTenderedCents
        : cashPaymentCents;
    if (cashPaymentCents > 0 && cashTenderedCents < cashPaymentCents) {
      throw new BadRequestException(
        `Cash tendered (${cashTenderedCents} cents) cannot be less than cash payment (${cashPaymentCents} cents).`,
      );
    }

    const depositRequiredCents = input.depositRequiredCents ?? 0;
    const depositStatus = computeDepositStatus(
      depositRequiredCents,
      cashPaymentCents,
      totalCents,
    );

    const orderNumber =
      input.orderNumber?.trim().toUpperCase() ||
      generateDocNumber(
        input.type === FulfillmentType.PREORDER
          ? "PRE"
          : input.type === FulfillmentType.PICKUP
            ? "PKP"
            : "DLV",
      );
    const fulfillmentNumber = generateDocNumber("FUL");
    const now = new Date();
    const shouldConfirm = input.confirmImmediately ?? false;

    const deliveryFields = this.resolveDeliveryFields(input, customer);

    const createdFulfillment = await this.prismaService.raw.$transaction(
      async (tx) => {
        const lineDescMap = new Map<number, string>();
        input.lines!.forEach((l, idx) => {
          if (l.description && l.description.trim().length > 0) {
            lineDescMap.set(idx, l.description.trim());
          }
        });

        const order = await tx.order.create({
          data: {
            organizationId,
            orderNumber,
            channel: orderChannel,
            status: shouldConfirm ? OrderStatus.CONFIRMED : OrderStatus.DRAFT,
            locationId: location.id,
            customerId: customer?.id ?? null,
            priceBookId: input.priceBookId ?? null,
            customerSegment: customer?.customerSegment ?? null,
            promoCodes: quote.promoCodes,
            currency: quote.currency,
            subtotalCents,
            discountTotalCents,
            taxCents,
            totalCents,
            paidAmountCents: cashPaymentCents,
            notes: input.notes?.trim() || null,
            ...(shouldConfirm
              ? { confirmedAt: now, confirmedByUserId: tenant.userId }
              : {}),
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
            lines: {
              create: quote.lines.map((ql, idx) => ({
                organizationId,
                itemId: ql.itemId,
                packId: ql.packId,
                servicePlanId: ql.servicePlanId,
                sku: ql.sku,
                name: ql.name,
                description: lineDescMap.get(idx) ?? ql.name,
                unitOfMeasure: ql.unitOfMeasure,
                unitsPerPack: ql.unitsPerPack,
                quantity: ql.quantity,
                fulfilledQty: 0,
                orderedBaseQty:
                  ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack,
                reservedBaseQty: 0,
                fulfilledBaseQty: 0,
                bonusUnits: ql.bonusUnits,
                unitPriceCents: ql.effectiveUnitPriceCents,
                discountCents: ql.lineDiscountCents,
                lineTotalCents: ql.finalLineTotalCents,
                pricingSnapshot: {
                  pricingModel: ql.pricingModel,
                  listUnitPriceCents: ql.listUnitPriceCents,
                  tierSubtotalCents: ql.tierSubtotalCents,
                  appliedTiers: ql.appliedTiers,
                  appliedDiscounts: ql.appliedDiscounts,
                  bundleBreakdown: ql.bundleBreakdown,
                } as unknown as Prisma.InputJsonValue,
              })),
            },
          },
          include: { lines: true },
        });

        if (shouldConfirm) {
          await this.ordersService.reserveOrderStockInTx(tx, {
            organizationId,
            orderId: order.id,
          });
        }

        if (cashPaymentCents > 0) {
          await this.createCashPaymentAndReceiptInTx(tx, {
            organizationId,
            actorUserId: tenant.userId,
            order,
            location,
            customer,
            orgName: org?.name ?? "Organization",
            companyLegalName:
              organizationSettings?.companyLegalName ?? org?.name ?? "Organization",
            amountAppliedCents: cashPaymentCents,
            cashTenderedCents,
            notes: input.notes?.trim() || `Preorder/Order cash payment`,
            now,
          });
        }

        const deliveryMode =
          input.deliveryMode ??
          (input.type === FulfillmentType.DELIVERY
            ? settings.defaultDeliveryMode
            : null);
        const isDeliveryFulfillment =
          input.type === FulfillmentType.DELIVERY || deliveryMode !== null;
        const trackingCode = isDeliveryFulfillment ? generateTrackingCode() : null;
        const trackingTokenHash = isDeliveryFulfillment
          ? hashTrackingToken(generateTrackingToken())
          : null;
        const codExpectedCents = input.codExpectedCents ?? 0;
        const codStatus =
          codExpectedCents > 0
            ? cashPaymentCents >= codExpectedCents
              ? CodStatus.COLLECTED
              : cashPaymentCents > 0
                ? CodStatus.PARTIAL
                : CodStatus.PENDING
            : CodStatus.NOT_APPLICABLE;
        const requiredPodMethod =
          input.requiredPodMethod ??
          (deliveryMode === DeliveryMode.IN_HOUSE
            ? settings.requirePodForInHouse
              ? settings.defaultPodMethod
              : DeliveryPodMethod.NONE
            : deliveryMode === DeliveryMode.THIRD_PARTY
              ? settings.requirePodForThirdParty
                ? settings.defaultPodMethod
                : DeliveryPodMethod.NONE
              : DeliveryPodMethod.NONE);

        const fulfillment = await tx.orderFulfillment.create({
          data: {
            organizationId,
            fulfillmentNumber,
            orderId: order.id,
            locationId: location.id,
            customerId: customer?.id ?? null,
            type: input.type,
            status: FulfillmentStatus.PENDING,
            deliveryMode,
            deliveryStage: isDeliveryFulfillment
              ? DeliveryStage.PENDING_DISPATCH
              : DeliveryStage.NONE,
            trackingCode,
            trackingTokenHash,
            deliveryFeeCents: input.deliveryFeeCents ?? 0,
            parcelCount: input.parcelCount ?? 1,
            totalWeightGrams: input.totalWeightGrams ?? null,
            codExpectedCents,
            codCollectedCents: Math.min(cashPaymentCents, codExpectedCents),
            codStatus,
            requiredPodMethod,
            maxAttempts: input.maxAttempts ?? settings.maxDeliveryAttempts,
            stockReserved: shouldConfirm,
            stockDeducted: false,
            scheduledFulfillmentAt: input.scheduledFulfillmentAt
              ? new Date(input.scheduledFulfillmentAt)
              : null,
            depositRequiredCents,
            depositStatus,
            preparationNotes: input.preparationNotes?.trim() || null,
            autoConvertToJob: input.autoConvertToJob ?? null,
            pickupWindowStart: input.pickupWindowStart
              ? new Date(input.pickupWindowStart)
              : null,
            pickupWindowEnd: input.pickupWindowEnd
              ? new Date(input.pickupWindowEnd)
              : null,
            pickupInstructions: input.pickupInstructions?.trim() || null,
            ...deliveryFields,
            notificationsEnabled: input.notificationsEnabled ?? true,
            preferredChannel: input.preferredChannel ?? null,
            notifyOnPreorderReady: input.notifyOnPreorderReady ?? true,
            notifyOnJobCompleted: input.notifyOnJobCompleted ?? true,
            notifyOnDeliveryUpdates: input.notifyOnDeliveryUpdates ?? true,
            ...(shouldConfirm
              ? { confirmedAt: now, confirmedByUserId: tenant.userId }
              : {}),
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "fulfillment.created",
            resourceType: "OrderFulfillment",
            resourceId: fulfillment.id,
            metadata: {
              fulfillmentNumber: fulfillment.fulfillmentNumber,
              orderNumber: order.orderNumber,
              type: fulfillment.type,
              confirmImmediately: shouldConfirm,
              totalCents,
              cashPaymentCents,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return fulfillment;
      },
    );

    const shouldAutoConvert =
      input.type === FulfillmentType.PREORDER &&
      (input.autoConvertToJob ?? settings.autoConvertPreordersToJobs);

    if (shouldAutoConvert) {
      await this.staffJobsService.convertFulfillmentToJob(
        tenant,
        createdFulfillment.id,
        {},
        ipAddress,
      );
    }

    return this.getFulfillment(tenant, createdFulfillment.id);
  }

  private async attachFulfillmentToExistingOrder(
    tenant: AuthenticatedOrganization,
    input: CreateFulfillmentInput,
    settings: { autoConvertPreordersToJobs: boolean },
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const existingOrder = await this.prismaService.raw.order.findFirst({
      where: { id: input.orderId!, organizationId },
      include: {
        location: true,
        customer: true,
        fulfillment: { select: { id: true, fulfillmentNumber: true } },
      },
    });
    if (!existingOrder) {
      throw new NotFoundException("Order was not found.");
    }
    if (existingOrder.status === OrderStatus.CANCELLED) {
      throw new BadRequestException(
        "Cannot create a fulfillment for a cancelled order.",
      );
    }
    if (existingOrder.fulfillment) {
      throw new ConflictException(
        `Order "${existingOrder.orderNumber}" already has fulfillment "${existingOrder.fulfillment.fulfillmentNumber}".`,
      );
    }

    const fulfillmentNumber = generateDocNumber("FUL");
    const depositRequiredCents = input.depositRequiredCents ?? 0;
    const depositStatus = computeDepositStatus(
      depositRequiredCents,
      existingOrder.paidAmountCents,
      existingOrder.totalCents,
    );
    const shouldConfirm = input.confirmImmediately ?? false;
    const now = new Date();
    const deliveryFields = this.resolveDeliveryFields(input, existingOrder.customer);

    const created = await this.prismaService.raw.$transaction(async (tx) => {
      if (shouldConfirm) {
        await this.ordersService.reserveOrderStockInTx(tx, {
          organizationId,
          orderId: existingOrder.id,
        });
        if (existingOrder.status === OrderStatus.DRAFT) {
          await tx.order.update({
            where: { id: existingOrder.id },
            data: {
              status: OrderStatus.CONFIRMED,
              confirmedAt: existingOrder.confirmedAt ?? now,
              confirmedByUserId:
                existingOrder.confirmedByUserId ?? tenant.userId,
              updatedByUserId: tenant.userId,
            },
          });
        }
      }

      const existingSettings = await tx.fulfillmentSettings.findUnique({
        where: { organizationId },
      });
      const deliveryMode =
        input.deliveryMode ??
        (input.type === FulfillmentType.DELIVERY
          ? (existingSettings?.defaultDeliveryMode ?? DeliveryMode.IN_HOUSE)
          : null);
      const isDeliveryFulfillment =
        input.type === FulfillmentType.DELIVERY || deliveryMode !== null;
      const trackingCode = isDeliveryFulfillment ? generateTrackingCode() : null;
      const trackingTokenHash = isDeliveryFulfillment
        ? hashTrackingToken(generateTrackingToken())
        : null;
      const codExpectedCents = input.codExpectedCents ?? 0;
      const codStatus =
        codExpectedCents > 0
          ? existingOrder.paidAmountCents >= codExpectedCents
            ? CodStatus.COLLECTED
            : existingOrder.paidAmountCents > 0
              ? CodStatus.PARTIAL
              : CodStatus.PENDING
          : CodStatus.NOT_APPLICABLE;
      const requiredPodMethod =
        input.requiredPodMethod ??
        (deliveryMode === DeliveryMode.IN_HOUSE
          ? (existingSettings?.requirePodForInHouse ?? true)
            ? (existingSettings?.defaultPodMethod ?? DeliveryPodMethod.SIGNATURE)
            : DeliveryPodMethod.NONE
          : deliveryMode === DeliveryMode.THIRD_PARTY
            ? (existingSettings?.requirePodForThirdParty ?? false)
              ? (existingSettings?.defaultPodMethod ?? DeliveryPodMethod.SIGNATURE)
              : DeliveryPodMethod.NONE
            : DeliveryPodMethod.NONE);

      const fulfillment = await tx.orderFulfillment.create({
        data: {
          organizationId,
          fulfillmentNumber,
          orderId: existingOrder.id,
          locationId: existingOrder.locationId,
          customerId: existingOrder.customerId,
          type: input.type,
          status: FulfillmentStatus.PENDING,
          deliveryMode,
          deliveryStage: isDeliveryFulfillment
            ? DeliveryStage.PENDING_DISPATCH
            : DeliveryStage.NONE,
          trackingCode,
          trackingTokenHash,
          deliveryFeeCents: input.deliveryFeeCents ?? 0,
          parcelCount: input.parcelCount ?? 1,
          totalWeightGrams: input.totalWeightGrams ?? null,
          codExpectedCents,
          codCollectedCents: Math.min(
            existingOrder.paidAmountCents,
            codExpectedCents,
          ),
          codStatus,
          requiredPodMethod,
          maxAttempts:
            input.maxAttempts ?? (existingSettings?.maxDeliveryAttempts ?? 3),
          stockReserved: shouldConfirm,
          stockDeducted: false,
          scheduledFulfillmentAt: input.scheduledFulfillmentAt
            ? new Date(input.scheduledFulfillmentAt)
            : null,
          depositRequiredCents,
          depositStatus,
          preparationNotes: input.preparationNotes?.trim() || null,
          autoConvertToJob: input.autoConvertToJob ?? null,
          pickupWindowStart: input.pickupWindowStart
            ? new Date(input.pickupWindowStart)
            : null,
          pickupWindowEnd: input.pickupWindowEnd
            ? new Date(input.pickupWindowEnd)
            : null,
          pickupInstructions: input.pickupInstructions?.trim() || null,
          ...deliveryFields,
          notificationsEnabled: input.notificationsEnabled ?? true,
          preferredChannel: input.preferredChannel ?? null,
          notifyOnPreorderReady: input.notifyOnPreorderReady ?? true,
          notifyOnJobCompleted: input.notifyOnJobCompleted ?? true,
          notifyOnDeliveryUpdates: input.notifyOnDeliveryUpdates ?? true,
          ...(shouldConfirm
            ? { confirmedAt: now, confirmedByUserId: tenant.userId }
            : {}),
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.created_for_order",
          resourceType: "OrderFulfillment",
          resourceId: fulfillment.id,
          metadata: {
            fulfillmentNumber,
            orderNumber: existingOrder.orderNumber,
            type: input.type,
            confirmImmediately: shouldConfirm,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return fulfillment;
    });

    const shouldAutoConvert =
      input.type === FulfillmentType.PREORDER &&
      (input.autoConvertToJob ?? settings.autoConvertPreordersToJobs);

    if (shouldAutoConvert) {
      await this.staffJobsService.convertFulfillmentToJob(
        tenant,
        created.id,
        {},
        ipAddress,
      );
    }

    const fulfillment = await this.getFulfillment(tenant, created.id);
    this.analyticsService.captureDomainEvent({
      event: "fulfillment.created",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        fulfillment_id: fulfillment.id,
        fulfillment_number: fulfillment.fulfillmentNumber,
        order_id: fulfillment.orderId,
        type: fulfillment.type,
        status: fulfillment.status,
      },
    });
    return fulfillment;
  }

  async confirmFulfillment(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const settings = await this.getOrCreateSettings(tenant);

    const txResult = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: {
          order: true,
          staffJobs: {
            where: { status: { not: StaffJobStatus.CANCELLED } },
            select: { id: true },
          },
        },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot confirm a ${existing.status} fulfillment.`,
        );
      }

      if (!existing.stockReserved && !existing.stockDeducted) {
        await this.ordersService.reserveOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
        });
      }

      const now = new Date();
      if (existing.order.status === OrderStatus.DRAFT) {
        await tx.order.update({
          where: { id: existing.orderId },
          data: {
            status: OrderStatus.CONFIRMED,
            confirmedAt: existing.order.confirmedAt ?? now,
            confirmedByUserId:
              existing.order.confirmedByUserId ?? tenant.userId,
            updatedByUserId: tenant.userId,
          },
        });
      }

      const nextStatus =
        existing.status === FulfillmentStatus.PENDING
          ? FulfillmentStatus.IN_PROGRESS
          : existing.status;

      const updated = await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          stockReserved: true,
          confirmedAt: existing.confirmedAt ?? now,
          confirmedByUserId: existing.confirmedByUserId ?? tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.confirmed",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            orderNumber: existing.order.orderNumber,
            stockReserved: true,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        fulfillment: updated,
        hasActiveJobs: existing.staffJobs.length > 0,
      };
    });

    const shouldAutoConvert =
      txResult.fulfillment.type === FulfillmentType.PREORDER &&
      !txResult.hasActiveJobs &&
      (txResult.fulfillment.autoConvertToJob ??
        settings.autoConvertPreordersToJobs);

    if (shouldAutoConvert) {
      await this.staffJobsService.convertFulfillmentToJob(
        tenant,
        txResult.fulfillment.id,
        {},
        ipAddress,
      );
    }

    const confirmed = await this.getFulfillment(tenant, txResult.fulfillment.id);
    this.analyticsService.captureDomainEvent({
      event: "fulfillment.confirmed",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        fulfillment_id: confirmed.id,
        fulfillment_number: confirmed.fulfillmentNumber,
        type: confirmed.type,
        status: confirmed.status,
      },
    });
    return confirmed;
  }

  async updateFulfillment(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    input: UpdateFulfillmentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.courierStaffId) {
      const courier = await this.prismaService.raw.staffProfile.findFirst({
        where: { id: input.courierStaffId, organizationId },
        select: { id: true, status: true },
      });
      if (!courier || courier.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException(
          "Assigned courier staff profile must exist and not be offboarded.",
        );
      }
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: { order: true },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot modify a ${existing.status} fulfillment.`,
        );
      }

      const nextDepositReq =
        input.depositRequiredCents !== undefined
          ? input.depositRequiredCents
          : existing.depositRequiredCents;
      const nextDepositStatus = computeDepositStatus(
        nextDepositReq,
        existing.order.paidAmountCents,
        existing.order.totalCents,
      );

      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          ...(input.scheduledFulfillmentAt !== undefined
            ? {
                scheduledFulfillmentAt: input.scheduledFulfillmentAt
                  ? new Date(input.scheduledFulfillmentAt)
                  : null,
              }
            : {}),
          ...(input.depositRequiredCents !== undefined
            ? {
                depositRequiredCents: nextDepositReq,
                depositStatus: nextDepositStatus,
              }
            : {}),
          ...(input.preparationNotes !== undefined
            ? { preparationNotes: input.preparationNotes?.trim() || null }
            : {}),
          ...(input.autoConvertToJob !== undefined
            ? { autoConvertToJob: input.autoConvertToJob }
            : {}),
          ...(input.pickupWindowStart !== undefined
            ? {
                pickupWindowStart: input.pickupWindowStart
                  ? new Date(input.pickupWindowStart)
                  : null,
              }
            : {}),
          ...(input.pickupWindowEnd !== undefined
            ? {
                pickupWindowEnd: input.pickupWindowEnd
                  ? new Date(input.pickupWindowEnd)
                  : null,
              }
            : {}),
          ...(input.pickupInstructions !== undefined
            ? { pickupInstructions: input.pickupInstructions?.trim() || null }
            : {}),
          ...(input.deliveryMode !== undefined
            ? {
                deliveryMode: input.deliveryMode,
                trackingCode: existing.trackingCode ?? generateTrackingCode(),
              }
            : {}),
          ...(input.deliveryFeeCents !== undefined
            ? { deliveryFeeCents: input.deliveryFeeCents }
            : {}),
          ...(input.parcelCount !== undefined
            ? { parcelCount: input.parcelCount }
            : {}),
          ...(input.totalWeightGrams !== undefined
            ? { totalWeightGrams: input.totalWeightGrams }
            : {}),
          ...(input.codExpectedCents !== undefined
            ? {
                codExpectedCents: input.codExpectedCents,
                codStatus:
                  input.codExpectedCents > 0
                    ? existing.codCollectedCents >= input.codExpectedCents
                      ? CodStatus.COLLECTED
                      : existing.codCollectedCents > 0
                        ? CodStatus.PARTIAL
                        : CodStatus.PENDING
                    : CodStatus.NOT_APPLICABLE,
              }
            : {}),
          ...(input.requiredPodMethod !== undefined
            ? { requiredPodMethod: input.requiredPodMethod }
            : {}),
          ...(input.maxAttempts !== undefined
            ? { maxAttempts: input.maxAttempts }
            : {}),
          ...(input.deliveryAddressLine1 !== undefined
            ? {
                deliveryAddressLine1:
                  input.deliveryAddressLine1?.trim() || null,
              }
            : {}),
          ...(input.deliveryAddressLine2 !== undefined
            ? {
                deliveryAddressLine2:
                  input.deliveryAddressLine2?.trim() || null,
              }
            : {}),
          ...(input.deliveryCity !== undefined
            ? { deliveryCity: input.deliveryCity?.trim() || null }
            : {}),
          ...(input.deliveryState !== undefined
            ? { deliveryState: input.deliveryState?.trim() || null }
            : {}),
          ...(input.deliveryPostalCode !== undefined
            ? { deliveryPostalCode: input.deliveryPostalCode?.trim() || null }
            : {}),
          ...(input.deliveryCountry !== undefined
            ? { deliveryCountry: input.deliveryCountry?.trim() || null }
            : {}),
          ...(input.deliveryInstructions !== undefined
            ? {
                deliveryInstructions:
                  input.deliveryInstructions?.trim() || null,
              }
            : {}),
          ...(input.deliveryWindowStart !== undefined
            ? {
                deliveryWindowStart: input.deliveryWindowStart
                  ? new Date(input.deliveryWindowStart)
                  : null,
              }
            : {}),
          ...(input.deliveryWindowEnd !== undefined
            ? {
                deliveryWindowEnd: input.deliveryWindowEnd
                  ? new Date(input.deliveryWindowEnd)
                  : null,
              }
            : {}),
          ...(input.courierStaffId !== undefined
            ? { courierStaffId: input.courierStaffId }
            : {}),
          ...(input.courierName !== undefined
            ? { courierName: input.courierName?.trim() || null }
            : {}),
          ...(input.courierPhone !== undefined
            ? { courierPhone: input.courierPhone?.trim() || null }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.updated",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.getFulfillment(tenant, existing.id);
    });
  }

  async recordCashDepositPayment(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    input: RecordFulfillmentCashPaymentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (input.method && input.method !== PaymentMethod.CASH) {
      throw new BadRequestException(
        "Only CASH payment is currently supported.",
      );
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const [fulfillment, org, organizationSettings] = await Promise.all([
        tx.orderFulfillment.findFirst({
          where: { id: fulfillmentId, organizationId },
          include: {
            order: { include: { lines: true } },
            location: true,
            customer: true,
          },
        }),
        tx.organization.findUnique({
          where: { id: organizationId },
          select: { id: true, name: true },
        }),
        tx.organizationSettings.findUnique({
          where: { organizationId },
          select: { companyLegalName: true },
        }),
      ]);

      if (!fulfillment) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (fulfillment.status === FulfillmentStatus.CANCELLED) {
        throw new BadRequestException(
          "Cannot record payment on a cancelled fulfillment.",
        );
      }

      const remainingBalance = Math.max(
        0,
        fulfillment.order.totalCents - fulfillment.order.paidAmountCents,
      );
      if (remainingBalance <= 0) {
        throw new BadRequestException("Order is already paid in full.");
      }
      if (input.amountCents <= 0 || input.amountCents > remainingBalance) {
        throw new BadRequestException(
          `Cash payment (${input.amountCents} cents) must be between 1 and ${remainingBalance} cents.`,
        );
      }

      const cashTenderedCents =
        input.cashTenderedCents !== undefined
          ? input.cashTenderedCents
          : input.amountCents;
      if (cashTenderedCents < input.amountCents) {
        throw new BadRequestException(
          `Cash tendered (${cashTenderedCents} cents) cannot be less than amount applied (${input.amountCents} cents).`,
        );
      }

      const now = new Date();
      const nextPaid = fulfillment.order.paidAmountCents + input.amountCents;
      const shouldCompleteOrder =
        fulfillment.order.status === OrderStatus.FULFILLED &&
        nextPaid >= fulfillment.order.totalCents;

      await tx.order.update({
        where: { id: fulfillment.orderId },
        data: {
          paidAmountCents: nextPaid,
          ...(shouldCompleteOrder
            ? { status: OrderStatus.COMPLETED, completedAt: now }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      const nextDepositStatus = computeDepositStatus(
        fulfillment.depositRequiredCents,
        nextPaid,
        fulfillment.order.totalCents,
      );

      const updatedFulfillment = await tx.orderFulfillment.update({
        where: { id: fulfillment.id },
        data: {
          depositStatus: nextDepositStatus,
          updatedByUserId: tenant.userId,
        },
      });

      const { payment, receipt } =
        await this.createCashPaymentAndReceiptInTx(tx, {
          organizationId,
          actorUserId: tenant.userId,
          order: fulfillment.order,
          location: fulfillment.location,
          customer: fulfillment.customer,
          orgName: org?.name ?? "Organization",
          companyLegalName:
            organizationSettings?.companyLegalName ?? org?.name ?? "Organization",
          amountAppliedCents: input.amountCents,
          cashTenderedCents,
          reference: input.reference ?? null,
          notes:
            input.notes?.trim() ||
            `Cash payment for ${fulfillment.type} ${fulfillment.fulfillmentNumber}`,
          now,
        });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.payment.recorded",
          resourceType: "OrderFulfillment",
          resourceId: fulfillment.id,
          metadata: {
            fulfillmentNumber: fulfillment.fulfillmentNumber,
            paymentNumber: payment.paymentNumber,
            receiptNumber: receipt.receiptNumber,
            amountAppliedCents: input.amountCents,
            depositStatus: nextDepositStatus,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        fulfillment: updatedFulfillment,
        payment,
        receipt,
      };
    }).then(async (result) => {
      if (this.orderPaymentSettledHandler) {
        try {
          await this.orderPaymentSettledHandler({
            organizationId,
            orderId: result.fulfillment.orderId,
            actorUserId: tenant.userId,
            ipAddress,
          });
        } catch {
          // Non-blocking: payment is already committed; routing issues are tracked on the order.
        }
      }
      return result;
    });
  }

  async updateNotificationPreferences(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    input: UpdateNotificationPreferencesInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const existing = await this.prismaService.raw.orderFulfillment.findFirst({
      where: { id: fulfillmentId, organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Order fulfillment was not found.");
    }

    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const saved = await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          ...(input.notificationsEnabled !== undefined
            ? { notificationsEnabled: input.notificationsEnabled }
            : {}),
          ...(input.preferredChannel !== undefined
            ? { preferredChannel: input.preferredChannel }
            : {}),
          ...(input.notifyOnPreorderReady !== undefined
            ? { notifyOnPreorderReady: input.notifyOnPreorderReady }
            : {}),
          ...(input.notifyOnJobCompleted !== undefined
            ? { notifyOnJobCompleted: input.notifyOnJobCompleted }
            : {}),
          ...(input.notifyOnDeliveryUpdates !== undefined
            ? { notifyOnDeliveryUpdates: input.notifyOnDeliveryUpdates }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.notifications.updated",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: input as unknown as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });

    return updated;
  }

  async transitionStatus(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    nextStatus: FulfillmentStatus,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (nextStatus === FulfillmentStatus.CANCELLED) {
      if (
        !hasOrganizationPermission(tenant.role, { fulfillment: ["cancel"] })
      ) {
        throw new ForbiddenException(
          "Insufficient role permissions to cancel fulfillments.",
        );
      }
      return this.cancelFulfillment(tenant, fulfillmentId, undefined, ipAddress);
    }

    if (
      nextStatus === FulfillmentStatus.COMPLETED &&
      !hasOrganizationPermission(tenant.role, { fulfillment: ["complete"] })
    ) {
      throw new ForbiddenException(
        "Insufficient role permissions to complete fulfillments.",
      );
    }

    const txResult = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: { order: true },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.status === FulfillmentStatus.CANCELLED ||
        existing.status === FulfillmentStatus.COMPLETED
      ) {
        throw new BadRequestException(
          `Cannot transition a ${existing.status} fulfillment to ${nextStatus}.`,
        );
      }

      const now = new Date();
      let stockReserved = existing.stockReserved;
      let stockDeducted = existing.stockDeducted;

      if (
        (nextStatus === FulfillmentStatus.IN_PROGRESS ||
          nextStatus === FulfillmentStatus.READY) &&
        !stockReserved &&
        !stockDeducted
      ) {
        await this.ordersService.reserveOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
        });
        stockReserved = true;
      }

      if (nextStatus === FulfillmentStatus.COMPLETED && !stockDeducted) {
        await this.ordersService.deductOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
          actorUserId: tenant.userId,
          reason: `${existing.type} fulfillment ${existing.fulfillmentNumber} completed`,
        });
        stockDeducted = true;
        stockReserved = false;

        await tx.order.update({
          where: { id: existing.orderId },
          data: {
            status:
              existing.order.paidAmountCents >= existing.order.totalCents
                ? OrderStatus.COMPLETED
                : OrderStatus.FULFILLED,
            fulfilledAt: now,
            fulfilledByUserId: tenant.userId,
            ...(existing.order.paidAmountCents >= existing.order.totalCents
              ? { completedAt: now }
              : {}),
            updatedByUserId: tenant.userId,
          },
        });
      }

      const updated = await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          stockReserved,
          stockDeducted,
          ...(nextStatus !== FulfillmentStatus.PENDING && !existing.confirmedAt
            ? { confirmedAt: now, confirmedByUserId: tenant.userId }
            : {}),
          ...(nextStatus === FulfillmentStatus.READY && !existing.readyAt
            ? { readyAt: now }
            : {}),
          ...(nextStatus === FulfillmentStatus.COMPLETED
            ? {
                readyAt: existing.readyAt ?? now,
                completedAt: now,
                completedByUserId: tenant.userId,
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.status_updated",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            previousStatus: existing.status,
            nextStatus,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });

    let notification = null;
    if (
      nextStatus === FulfillmentStatus.READY &&
      txResult.type === FulfillmentType.PREORDER
    ) {
      notification =
        await this.notificationsService.dispatchFulfillmentNotification(
          tenant,
          {
            fulfillmentId: txResult.id,
            eventType: NotificationEventType.PREORDER_READY,
            triggerSource: "AUTO",
          },
          ipAddress,
        );
    }

    const full = await this.getFulfillment(tenant, txResult.id);
    if (full.orderId) {
      void this.temporalService
        ?.signalOrderFulfillmentUpdated(organizationId, full.orderId, full.status)
        .catch(() => undefined);
    }

    return {
      fulfillment: full,
      notification,
    };
  }

  async confirmPickupHandoff(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    notes?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: { order: true },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.type !== FulfillmentType.PICKUP &&
        existing.type !== FulfillmentType.PREORDER
      ) {
        throw new BadRequestException(
          "Pickup handoff is only applicable to PICKUP or PREORDER fulfillments.",
        );
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot confirm handoff for a ${existing.status} fulfillment.`,
        );
      }

      const fulSettings = tx.fulfillmentSettings
        ? await tx.fulfillmentSettings.findUnique({
            where: { organizationId },
            select: { requireFullPaymentForPickup: true },
          })
        : null;
      const requireFullPayment =
        fulSettings?.requireFullPaymentForPickup ?? true;
      const remainingCents = Math.max(
        0,
        existing.order.totalCents - existing.order.paidAmountCents,
      );
      if (requireFullPayment && remainingCents > 0) {
        throw new BadRequestException(
          `Full payment is required before pickup handoff. Remaining balance: ${(remainingCents / 100).toFixed(2)} ${existing.order.currency}.`,
        );
      }

      const now = new Date();
      if (!existing.stockDeducted) {
        await this.ordersService.deductOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
          actorUserId: tenant.userId,
          reason: `Pickup handoff ${existing.fulfillmentNumber}`,
        });
      }

      await tx.order.update({
        where: { id: existing.orderId },
        data: {
          status:
            existing.order.paidAmountCents >= existing.order.totalCents
              ? OrderStatus.COMPLETED
              : OrderStatus.FULFILLED,
          fulfilledAt: now,
          fulfilledByUserId: tenant.userId,
          ...(existing.order.paidAmountCents >= existing.order.totalCents
            ? { completedAt: now }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          status: FulfillmentStatus.COMPLETED,
          stockReserved: false,
          stockDeducted: true,
          confirmedAt: existing.confirmedAt ?? now,
          confirmedByUserId: existing.confirmedByUserId ?? tenant.userId,
          readyAt: existing.readyAt ?? now,
          handoffConfirmedAt: now,
          handoffConfirmedByUserId: tenant.userId,
          completedAt: now,
          completedByUserId: tenant.userId,
          ...(notes
            ? {
                pickupInstructions: existing.pickupInstructions
                  ? `${existing.pickupInstructions}\n[Handoff]: ${notes.trim()}`
                  : notes.trim(),
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.pickup.handoff_confirmed",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            orderNumber: existing.order.orderNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getFulfillment(tenant, fulfillmentId);
  }

  async markOutForDelivery(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    input: {
      courierStaffId?: string | null;
      courierName?: string | null;
      courierPhone?: string | null;
      notes?: string | null;
    },
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.courierStaffId) {
      const courier = await this.prismaService.raw.staffProfile.findFirst({
        where: { id: input.courierStaffId, organizationId },
        select: { id: true, status: true },
      });
      if (!courier || courier.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException(
          "Assigned courier staff profile must exist and not be offboarded.",
        );
      }
    }

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: { order: true },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.type !== FulfillmentType.DELIVERY &&
        existing.type !== FulfillmentType.PREORDER
      ) {
        throw new BadRequestException(
          "Delivery dispatch is only valid for DELIVERY or PREORDER fulfillments.",
        );
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot mark a ${existing.status} fulfillment as out for delivery.`,
        );
      }

      if (!existing.stockReserved && !existing.stockDeducted) {
        await this.ordersService.reserveOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
        });
      }

      const now = new Date();
      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          status:
            existing.status === FulfillmentStatus.PENDING
              ? FulfillmentStatus.IN_PROGRESS
              : existing.status,
          deliveryStage: DeliveryStage.OUT_FOR_DELIVERY,
          outForDeliveryAt: now,
          stockReserved: true,
          confirmedAt: existing.confirmedAt ?? now,
          confirmedByUserId: existing.confirmedByUserId ?? tenant.userId,
          ...(input.courierStaffId !== undefined
            ? { courierStaffId: input.courierStaffId }
            : {}),
          ...(input.courierName !== undefined
            ? { courierName: input.courierName?.trim() || null }
            : {}),
          ...(input.courierPhone !== undefined
            ? { courierPhone: input.courierPhone?.trim() || null }
            : {}),
          ...(input.notes
            ? {
                deliveryInstructions: existing.deliveryInstructions
                  ? `${existing.deliveryInstructions}\n[Dispatch]: ${input.notes.trim()}`
                  : input.notes.trim(),
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.delivery.out_for_delivery",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            orderNumber: existing.order.orderNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    const notification =
      await this.notificationsService.dispatchFulfillmentNotification(
        tenant,
        {
          fulfillmentId,
          eventType: NotificationEventType.DELIVERY_OUT_FOR_DELIVERY,
          triggerSource: "AUTO",
        },
        ipAddress,
      );

    return {
      fulfillment: await this.getFulfillment(tenant, fulfillmentId),
      notification,
    };
  }

  async markDelivered(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    notesOrInput?: string | null | RecordProofOfDeliveryInput,
    ipAddress?: string,
  ) {
    const podInput: RecordProofOfDeliveryInput =
      typeof notesOrInput === "string" || notesOrInput === null || notesOrInput === undefined
        ? { notes: notesOrInput ?? null, bypassPolicy: true }
        : notesOrInput;
    return this.recordProofOfDelivery(
      tenant,
      fulfillmentId,
      podInput,
      ipAddress,
    );
  }

  async issueDeliveryOtp(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const settings = await this.getOrCreateSettings(tenant);

    const fulfillment = await this.prismaService.raw.orderFulfillment.findFirst({
      where: { id: fulfillmentId, organizationId },
      select: {
        id: true,
        type: true,
        status: true,
        deliveryStage: true,
        fulfillmentNumber: true,
        trackingCode: true,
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
        "Delivery OTP is only supported for DELIVERY or PREORDER fulfillments.",
      );
    }
    if (
      fulfillment.status === FulfillmentStatus.COMPLETED ||
      fulfillment.status === FulfillmentStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot issue a delivery OTP for a ${fulfillment.status} fulfillment.`,
      );
    }

    const otpCode = generateNumericOtp(6);
    const otpHash = hashDeliveryOtp(fulfillment.id, otpCode);
    const otpExpiresAt = new Date(
      Date.now() + settings.otpExpiryMinutes * 60_000,
    );

    await this.prismaService.raw.$transaction(async (tx) => {
      await tx.orderFulfillment.update({
        where: { id: fulfillment.id },
        data: {
          podOtpHash: otpHash,
          podOtpExpiresAt: otpExpiresAt,
          podOtpAttemptCount: 0,
          podOtpVerifiedAt: null,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.delivery.otp_issued",
          resourceType: "OrderFulfillment",
          resourceId: fulfillment.id,
          metadata: {
            fulfillmentNumber: fulfillment.fulfillmentNumber,
            otpExpiresAt: otpExpiresAt.toISOString(),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    const notification =
      await this.notificationsService.dispatchFulfillmentNotification(
        tenant,
        {
          fulfillmentId: fulfillment.id,
          eventType: NotificationEventType.DELIVERY_OTP_ISSUED,
          otpCode,
          triggerSource: "MANUAL",
          overrideDisabled: true,
        },
        ipAddress,
      );

    return {
      fulfillmentId: fulfillment.id,
      trackingCode: fulfillment.trackingCode,
      otpIssued: true,
      otpExpiresAt,
      notification,
    };
  }

  async recordProofOfDelivery(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    input: RecordProofOfDeliveryInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const settings = await this.getOrCreateSettings(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: {
          order: true,
          runStops: {
            where: {
              status: {
                in: [
                  DeliveryStopStatus.PENDING,
                  DeliveryStopStatus.EN_ROUTE,
                  DeliveryStopStatus.ARRIVED,
                ],
              },
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          thirdPartyShipments: {
            where: {
              status: {
                notIn: [
                  ThirdPartyShipmentStatus.CANCELLED,
                  ThirdPartyShipmentStatus.RETURNED,
                ],
              },
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      });

      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.type !== FulfillmentType.DELIVERY &&
        existing.type !== FulfillmentType.PREORDER
      ) {
        throw new BadRequestException(
          "Proof of delivery is only valid for DELIVERY or PREORDER fulfillments.",
        );
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot complete delivery for a ${existing.status} fulfillment.`,
        );
      }

      const policyMethod =
        existing.requiredPodMethod !== DeliveryPodMethod.NONE
          ? existing.requiredPodMethod
          : existing.deliveryMode === DeliveryMode.THIRD_PARTY
            ? settings.requirePodForThirdParty
              ? settings.defaultPodMethod
              : DeliveryPodMethod.NONE
            : settings.requirePodForInHouse
              ? settings.defaultPodMethod
              : DeliveryPodMethod.NONE;

      const requestedMethod = input.method ?? policyMethod;
      const now = new Date();
      let otpVerified = Boolean(existing.podOtpVerifiedAt);

      if (!input.bypassPolicy && policyMethod !== DeliveryPodMethod.NONE) {
        const needsSignature =
          policyMethod === DeliveryPodMethod.SIGNATURE ||
          (policyMethod === DeliveryPodMethod.COMBINED &&
            !input.photoStoredObjectId);
        const needsPhoto =
          policyMethod === DeliveryPodMethod.PHOTO ||
          (policyMethod === DeliveryPodMethod.COMBINED &&
            !input.signatureStoredObjectId);
        const needsOtp =
          policyMethod === DeliveryPodMethod.OTP ||
          policyMethod === DeliveryPodMethod.COMBINED;

        if (
          needsSignature &&
          !input.signatureStoredObjectId &&
          policyMethod === DeliveryPodMethod.SIGNATURE
        ) {
          throw new BadRequestException(
            "Signature attachment (signatureStoredObjectId) is required by POD policy.",
          );
        }
        if (
          needsPhoto &&
          !input.photoStoredObjectId &&
          policyMethod === DeliveryPodMethod.PHOTO
        ) {
          throw new BadRequestException(
            "Delivery photo (photoStoredObjectId) is required by POD policy.",
          );
        }
        if (
          policyMethod === DeliveryPodMethod.COMBINED &&
          !input.signatureStoredObjectId &&
          !input.photoStoredObjectId
        ) {
          throw new BadRequestException(
            "Combined POD requires OTP plus either a signature or photo stored object.",
          );
        }
        if (needsOtp && !otpVerified) {
          if (!input.otpCode || !input.otpCode.trim()) {
            throw new BadRequestException(
              "Customer delivery OTP code is required by POD policy.",
            );
          }
        }
      }

      if (input.otpCode && input.otpCode.trim()) {
        if (!existing.podOtpHash || !existing.podOtpExpiresAt) {
          throw new BadRequestException(
            "No active delivery OTP has been issued for this fulfillment.",
          );
        }
        if (existing.podOtpAttemptCount >= 5) {
          throw new BadRequestException(
            "Maximum OTP verification attempts exceeded. Issue a new delivery OTP.",
          );
        }
        if (existing.podOtpExpiresAt.getTime() < now.getTime()) {
          throw new BadRequestException(
            "Delivery OTP has expired. Issue a new delivery OTP.",
          );
        }
        const matched = verifyDeliveryOtpHash(
          existing.id,
          input.otpCode,
          existing.podOtpHash,
        );
        if (!matched) {
          await this.prismaService.raw.orderFulfillment.update({
            where: { id: existing.id },
            data: { podOtpAttemptCount: { increment: 1 } },
          });
          throw new BadRequestException("Invalid customer delivery OTP code.");
        }
        otpVerified = true;
      }

      let signatureAttachmentId: string | null = null;
      if (input.signatureStoredObjectId) {
        const sigObj = await tx.storedObject.findFirst({
          where: {
            id: input.signatureStoredObjectId,
            organizationId,
            status: { not: StoredObjectStatus.DELETED },
          },
          select: { id: true },
        });
        if (!sigObj) {
          throw new NotFoundException(
            `Signature stored object "${input.signatureStoredObjectId}" was not found.`,
          );
        }
        const att = await tx.documentAttachment.create({
          data: {
            organizationId,
            storedObjectId: sigObj.id,
            documentType: DbAttachmentDocumentType.POD_SIGNATURE,
            caption: `POD Signature for ${existing.fulfillmentNumber}`,
            uploadedByUserId: tenant.userId,
          },
        });
        signatureAttachmentId = att.id;
      }

      let photoAttachmentId: string | null = null;
      if (input.photoStoredObjectId) {
        const photoObj = await tx.storedObject.findFirst({
          where: {
            id: input.photoStoredObjectId,
            organizationId,
            status: { not: StoredObjectStatus.DELETED },
          },
          select: { id: true },
        });
        if (!photoObj) {
          throw new NotFoundException(
            `POD photo stored object "${input.photoStoredObjectId}" was not found.`,
          );
        }
        const att = await tx.documentAttachment.create({
          data: {
            organizationId,
            storedObjectId: photoObj.id,
            documentType: DbAttachmentDocumentType.POD_PHOTO,
            caption: `POD Photo for ${existing.fulfillmentNumber}`,
            uploadedByUserId: tenant.userId,
          },
        });
        photoAttachmentId = att.id;
      }

      if (!existing.stockDeducted) {
        await this.ordersService.deductOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
          actorUserId: tenant.userId,
          reason: `Delivered fulfillment ${existing.fulfillmentNumber}`,
        });
      }

      await tx.order.update({
        where: { id: existing.orderId },
        data: {
          status:
            existing.order.paidAmountCents >= existing.order.totalCents
              ? OrderStatus.COMPLETED
              : OrderStatus.FULFILLED,
          fulfilledAt: now,
          fulfilledByUserId: tenant.userId,
          ...(existing.order.paidAmountCents >= existing.order.totalCents
            ? { completedAt: now }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      const activeStop = existing.runStops[0] ?? null;
      const activeShipment = existing.thirdPartyShipments[0] ?? null;
      const nextAttemptNumber = existing.attemptCount + 1;

      const proof = await tx.deliveryProof.create({
        data: {
          organizationId,
          fulfillmentId: existing.id,
          runStopId: activeStop?.id ?? null,
          shipmentId: activeShipment?.id ?? null,
          method: requestedMethod,
          recipientName: input.recipientName?.trim() || null,
          recipientRelation: input.recipientRelation?.trim() || null,
          otpVerified,
          signatureAttachmentId,
          photoAttachmentId,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          notes: input.notes?.trim() || null,
          capturedByUserId: tenant.userId,
          capturedAt: now,
        },
      });

      await tx.deliveryAttempt.create({
        data: {
          organizationId,
          fulfillmentId: existing.id,
          runStopId: activeStop?.id ?? null,
          shipmentId: activeShipment?.id ?? null,
          attemptNumber: nextAttemptNumber,
          outcome: DeliveryAttemptOutcome.SUCCEEDED,
          notes: input.notes?.trim() || "Delivery completed with POD",
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          photoAttachmentId,
          attemptedByUserId: tenant.userId,
          attemptedAt: now,
        },
      });

      if (activeStop) {
        await tx.deliveryRunStop.update({
          where: { id: activeStop.id },
          data: {
            status: DeliveryStopStatus.DELIVERED,
            arrivedAt: activeStop.arrivedAt ?? now,
            completedAt: now,
          },
        });
        await this.syncRunCompletionInTx(tx, activeStop.runId, now);
      }

      if (activeShipment) {
        await tx.thirdPartyShipment.update({
          where: { id: activeShipment.id },
          data: {
            status: ThirdPartyShipmentStatus.DELIVERED,
            deliveredAt: now,
            updatedByUserId: tenant.userId,
          },
        });
      }

      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          status: FulfillmentStatus.COMPLETED,
          deliveryStage: DeliveryStage.DELIVERED,
          outForDeliveryAt: existing.outForDeliveryAt ?? now,
          deliveredAt: now,
          readyAt: existing.readyAt ?? now,
          completedAt: now,
          completedByUserId: tenant.userId,
          attemptCount: nextAttemptNumber,
          lastAttemptAt: now,
          nextRetryAt: null,
          ...(otpVerified ? { podOtpVerifiedAt: now } : {}),
          stockReserved: false,
          stockDeducted: true,
          ...(input.notes
            ? {
                deliveryInstructions: existing.deliveryInstructions
                  ? `${existing.deliveryInstructions}\n[Delivered]: ${input.notes.trim()}`
                  : input.notes.trim(),
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.delivery.delivered",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            orderNumber: existing.order.orderNumber,
            proofId: proof.id,
            podMethod: proof.method,
            otpVerified,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    const notification =
      await this.notificationsService.dispatchFulfillmentNotification(
        tenant,
        {
          fulfillmentId,
          eventType: NotificationEventType.DELIVERY_DELIVERED,
          triggerSource: "AUTO",
        },
        ipAddress,
      );

    const delivered = await this.getFulfillment(tenant, fulfillmentId);
    this.analyticsService.captureDomainEvent({
      event: "fulfillment.delivered",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        fulfillment_id: delivered.id,
        fulfillment_number: delivered.fulfillmentNumber,
        type: delivered.type,
        status: delivered.status,
      },
    });

    if (delivered.orderId) {
      void this.temporalService
        ?.signalOrderFulfillmentUpdated(
          organizationId,
          delivered.orderId,
          delivered.status,
        )
        .catch(() => undefined);
    }

    return {
      fulfillment: delivered,
      notification,
    };
  }

  async recordFailedAttempt(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    input: RecordFailedAttemptInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const settings = await this.getOrCreateSettings(tenant);

    const txResult = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: {
          order: { select: { id: true, orderNumber: true } },
          runStops: {
            where: {
              status: {
                in: [
                  DeliveryStopStatus.PENDING,
                  DeliveryStopStatus.EN_ROUTE,
                  DeliveryStopStatus.ARRIVED,
                ],
              },
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      });

      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.type !== FulfillmentType.DELIVERY &&
        existing.type !== FulfillmentType.PREORDER
      ) {
        throw new BadRequestException(
          "Failed attempt logging is only valid for DELIVERY or PREORDER fulfillments.",
        );
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot record failed attempt on a ${existing.status} fulfillment.`,
        );
      }

      let photoAttachmentId: string | null = null;
      if (input.photoStoredObjectId) {
        const photoObj = await tx.storedObject.findFirst({
          where: {
            id: input.photoStoredObjectId,
            organizationId,
            status: { not: StoredObjectStatus.DELETED },
          },
          select: { id: true },
        });
        if (!photoObj) {
          throw new NotFoundException(
            `Attempt photo stored object "${input.photoStoredObjectId}" was not found.`,
          );
        }
        const att = await tx.documentAttachment.create({
          data: {
            organizationId,
            storedObjectId: photoObj.id,
            documentType: DbAttachmentDocumentType.POD_PHOTO,
            caption: `Failed attempt evidence for ${existing.fulfillmentNumber}`,
            uploadedByUserId: tenant.userId,
          },
        });
        photoAttachmentId = att.id;
      }

      const now = new Date();
      const attemptNumber = existing.attemptCount + 1;
      const canAutoReschedule =
        attemptNumber < existing.maxAttempts &&
        (input.autoReschedule ?? settings.autoRescheduleFailedDeliveries);
      const nextRetryAt = input.nextRetryAt
        ? new Date(input.nextRetryAt)
        : canAutoReschedule
          ? new Date(now.getTime() + settings.defaultRetryDelayMinutes * 60_000)
          : null;
      const nextStage = canAutoReschedule
        ? DeliveryStage.RESCHEDULED
        : DeliveryStage.ATTEMPT_FAILED;

      const activeStopId = input.runStopId ?? existing.runStops[0]?.id ?? null;

      const attempt = await tx.deliveryAttempt.create({
        data: {
          organizationId,
          fulfillmentId: existing.id,
          runStopId: activeStopId,
          shipmentId: input.shipmentId ?? null,
          attemptNumber,
          outcome: DeliveryAttemptOutcome.FAILED,
          failureReason: input.failureReason,
          notes: input.notes?.trim() || null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          photoAttachmentId,
          attemptedByUserId: tenant.userId,
          attemptedAt: now,
          nextRetryAt,
        },
      });

      if (activeStopId) {
        const stop = await tx.deliveryRunStop.update({
          where: { id: activeStopId },
          data: {
            status: DeliveryStopStatus.FAILED,
            arrivedAt: existing.runStops[0]?.arrivedAt ?? now,
            completedAt: now,
            notes: input.notes?.trim() || existing.runStops[0]?.notes || null,
          },
        });
        await this.syncRunCompletionInTx(tx, stop.runId, now);
      }

      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          deliveryStage: nextStage,
          attemptCount: attemptNumber,
          lastAttemptAt: now,
          nextRetryAt,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.delivery.attempt_failed",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            attemptNumber,
            failureReason: input.failureReason,
            nextStage,
            nextRetryAt: nextRetryAt?.toISOString() ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { attempt, nextStage, nextRetryAt };
    });

    const notification =
      await this.notificationsService.dispatchFulfillmentNotification(
        tenant,
        {
          fulfillmentId,
          eventType: NotificationEventType.DELIVERY_ATTEMPT_FAILED,
          attemptNumber: txResult.attempt.attemptNumber,
          failureReason: input.failureReason,
          nextRetryAt: txResult.nextRetryAt,
          triggerSource: "AUTO",
        },
        ipAddress,
      );

    return {
      attempt: txResult.attempt,
      fulfillment: await this.getFulfillment(tenant, fulfillmentId),
      notification,
    };
  }

  async rescheduleDelivery(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    input: RescheduleDeliveryInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.courierStaffId) {
      const courier = await this.prismaService.raw.staffProfile.findFirst({
        where: { id: input.courierStaffId, organizationId },
        select: { id: true, status: true },
      });
      if (!courier || courier.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException(
          "Assigned courier staff profile must exist and not be offboarded.",
        );
      }
    }

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot reschedule a ${existing.status} fulfillment.`,
        );
      }
      if (
        existing.attemptCount >= existing.maxAttempts &&
        !input.increaseMaxAttempts
      ) {
        throw new BadRequestException(
          `Maximum delivery attempts (${existing.maxAttempts}) reached. Pass increaseMaxAttempts=true to extend or mark as RETURNED.`,
        );
      }

      const nextRetryAt = input.nextRetryAt
        ? new Date(input.nextRetryAt)
        : input.deliveryWindowStart
          ? new Date(input.deliveryWindowStart)
          : new Date(Date.now() + 86_400_000);

      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          deliveryStage: DeliveryStage.RESCHEDULED,
          nextRetryAt,
          ...(input.increaseMaxAttempts &&
          existing.attemptCount >= existing.maxAttempts
            ? { maxAttempts: existing.attemptCount + 1 }
            : {}),
          ...(input.deliveryWindowStart !== undefined
            ? {
                deliveryWindowStart: input.deliveryWindowStart
                  ? new Date(input.deliveryWindowStart)
                  : null,
              }
            : {}),
          ...(input.deliveryWindowEnd !== undefined
            ? {
                deliveryWindowEnd: input.deliveryWindowEnd
                  ? new Date(input.deliveryWindowEnd)
                  : null,
              }
            : {}),
          ...(input.courierStaffId !== undefined
            ? { courierStaffId: input.courierStaffId }
            : {}),
          ...(input.courierName !== undefined
            ? { courierName: input.courierName?.trim() || null }
            : {}),
          ...(input.courierPhone !== undefined
            ? { courierPhone: input.courierPhone?.trim() || null }
            : {}),
          ...(input.notes
            ? {
                deliveryInstructions: existing.deliveryInstructions
                  ? `${existing.deliveryInstructions}\n[Rescheduled]: ${input.notes.trim()}`
                  : input.notes.trim(),
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.delivery.rescheduled",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            nextRetryAt: nextRetryAt.toISOString(),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    const notification =
      await this.notificationsService.dispatchFulfillmentNotification(
        tenant,
        {
          fulfillmentId,
          eventType: NotificationEventType.DELIVERY_RESCHEDULED,
          triggerSource: "AUTO",
        },
        ipAddress,
      );

    return {
      fulfillment: await this.getFulfillment(tenant, fulfillmentId),
      notification,
    };
  }

  async markReturned(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    reason?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: {
          order: { select: { id: true, orderNumber: true } },
          runStops: {
            where: {
              status: {
                in: [
                  DeliveryStopStatus.PENDING,
                  DeliveryStopStatus.EN_ROUTE,
                  DeliveryStopStatus.ARRIVED,
                ],
              },
            },
          },
        },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot mark a ${existing.status} fulfillment as returned.`,
        );
      }

      const now = new Date();
      if (existing.stockReserved && !existing.stockDeducted) {
        await this.ordersService.releaseOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
        });
      }

      for (const stop of existing.runStops) {
        await tx.deliveryRunStop.update({
          where: { id: stop.id },
          data: {
            status: DeliveryStopStatus.SKIPPED,
            completedAt: now,
            notes: reason?.trim() || "Returned to sender",
          },
        });
        await this.syncRunCompletionInTx(tx, stop.runId, now);
      }

      await tx.thirdPartyShipment.updateMany({
        where: {
          organizationId,
          fulfillmentId: existing.id,
          status: {
            notIn: [
              ThirdPartyShipmentStatus.DELIVERED,
              ThirdPartyShipmentStatus.CANCELLED,
            ],
          },
        },
        data: {
          status: ThirdPartyShipmentStatus.RETURNED,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          status: FulfillmentStatus.CANCELLED,
          deliveryStage: DeliveryStage.RETURNED,
          stockReserved: false,
          returnedAt: now,
          returnReason: reason?.trim() || null,
          cancelledAt: now,
          cancelReason: reason?.trim() || "Delivery returned",
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.delivery.returned",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            orderNumber: existing.order.orderNumber,
            reason: reason?.trim() || null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getFulfillment(tenant, fulfillmentId);
  }

  async getDeliveryTimeline(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
  ) {
    const fulfillment = await this.getFulfillment(tenant, fulfillmentId);

    const events: Array<{
      timestamp: string;
      category: "STATUS" | "DISPATCH" | "ATTEMPT" | "POD" | "SHIPMENT" | "NOTIFICATION";
      title: string;
      details: string | null;
      metadata?: Record<string, unknown>;
    }> = [];

    events.push({
      timestamp: fulfillment.createdAt.toISOString(),
      category: "STATUS",
      title: "Fulfillment created",
      details: `${fulfillment.fulfillmentNumber} (${fulfillment.type}${fulfillment.deliveryMode ? ` / ${fulfillment.deliveryMode}` : ""})`,
    });

    if (fulfillment.confirmedAt) {
      events.push({
        timestamp: fulfillment.confirmedAt.toISOString(),
        category: "STATUS",
        title: "Fulfillment confirmed",
        details: fulfillment.stockReserved ? "Inventory reserved" : null,
      });
    }

    if (fulfillment.outForDeliveryAt) {
      events.push({
        timestamp: fulfillment.outForDeliveryAt.toISOString(),
        category: "DISPATCH",
        title: "Out for delivery",
        details: fulfillment.courierName
          ? `Courier: ${fulfillment.courierName}`
          : null,
      });
    }

    for (const stop of fulfillment.runStops ?? []) {
      if (stop.run?.dispatchedAt) {
        events.push({
          timestamp: stop.run.dispatchedAt.toISOString(),
          category: "DISPATCH",
          title: `Dispatched on run ${stop.run.runNumber}`,
          details: `Stop #${stop.sequence}`,
        });
      }
      if (stop.arrivedAt) {
        events.push({
          timestamp: stop.arrivedAt.toISOString(),
          category: "DISPATCH",
          title: `Rider arrived at stop #${stop.sequence}`,
          details: stop.run?.runNumber ?? null,
        });
      }
    }

    for (const shipment of fulfillment.thirdPartyShipments ?? []) {
      events.push({
        timestamp: shipment.createdAt.toISOString(),
        category: "SHIPMENT",
        title: `Third-party shipment ${shipment.shipmentNumber} (${shipment.mode})`,
        details: `${shipment.carrierNameSnapshot}${shipment.trackingNumber ? ` • Tracking: ${shipment.trackingNumber}` : ""}`,
      });
      if (shipment.dispatchedAt) {
        events.push({
          timestamp: shipment.dispatchedAt.toISOString(),
          category: "SHIPMENT",
          title: `Handed over to ${shipment.carrierNameSnapshot}`,
          details: shipment.trackingNumber ?? null,
        });
      }
    }

    for (const attempt of fulfillment.deliveryAttempts ?? []) {
      events.push({
        timestamp: attempt.attemptedAt.toISOString(),
        category: "ATTEMPT",
        title:
          attempt.outcome === DeliveryAttemptOutcome.SUCCEEDED
            ? `Delivery attempt #${attempt.attemptNumber} succeeded`
            : `Delivery attempt #${attempt.attemptNumber} failed (${attempt.failureReason ?? "OTHER"})`,
        details: attempt.notes,
        metadata: {
          outcome: attempt.outcome,
          failureReason: attempt.failureReason,
          nextRetryAt: attempt.nextRetryAt?.toISOString() ?? null,
        },
      });
    }

    for (const proof of fulfillment.deliveryProofs ?? []) {
      events.push({
        timestamp: proof.capturedAt.toISOString(),
        category: "POD",
        title: `Proof of Delivery captured (${proof.method})`,
        details: proof.recipientName
          ? `Received by ${proof.recipientName}${proof.recipientRelation ? ` (${proof.recipientRelation})` : ""}`
          : null,
        metadata: {
          otpVerified: proof.otpVerified,
          hasSignature: Boolean(proof.signatureAttachmentId),
          hasPhoto: Boolean(proof.photoAttachmentId),
        },
      });
    }

    if (fulfillment.deliveredAt) {
      events.push({
        timestamp: fulfillment.deliveredAt.toISOString(),
        category: "STATUS",
        title: "Delivered",
        details: null,
      });
    }

    if (fulfillment.returnedAt) {
      events.push({
        timestamp: fulfillment.returnedAt.toISOString(),
        category: "STATUS",
        title: "Returned to sender",
        details: fulfillment.returnReason,
      });
    }

    for (const notif of fulfillment.notifications ?? []) {
      events.push({
        timestamp: notif.createdAt.toISOString(),
        category: "NOTIFICATION",
        title: `Notification: ${notif.eventType} (${notif.channel})`,
        details: `Status: ${notif.status}`,
      });
    }

    events.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );

    return {
      fulfillmentId: fulfillment.id,
      fulfillmentNumber: fulfillment.fulfillmentNumber,
      trackingCode: fulfillment.trackingCode,
      deliveryMode: fulfillment.deliveryMode,
      deliveryStage: fulfillment.deliveryStage,
      status: fulfillment.status,
      events,
    };
  }

  async getPublicTracking(
    trackingCode: string,
    verification?: { token?: string; phoneLast4?: string },
  ) {
    const cleanCode = trackingCode.trim().toUpperCase();
    const fulfillment = await this.prismaService.raw.orderFulfillment.findUnique(
      {
        where: { trackingCode: cleanCode },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              fulfillmentSettings: {
                select: { publicTrackingRequirePhoneLast4: true },
              },
            },
          },
          order: { select: { orderNumber: true } },
          location: { select: { name: true, city: true } },
          customer: { select: { phone: true } },
          courierStaff: { select: { displayName: true } },
          thirdPartyShipments: {
            where: { status: { not: ThirdPartyShipmentStatus.CANCELLED } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              carrierNameSnapshot: true,
              trackingNumber: true,
              trackingUrl: true,
              status: true,
              dispatchedAt: true,
              deliveredAt: true,
            },
          },
          deliveryAttempts: {
            orderBy: { attemptNumber: "asc" },
            select: {
              attemptNumber: true,
              outcome: true,
              failureReason: true,
              attemptedAt: true,
              nextRetryAt: true,
            },
          },
          deliveryProofs: {
            orderBy: { capturedAt: "desc" },
            take: 1,
            select: {
              method: true,
              capturedAt: true,
              otpVerified: true,
            },
          },
        },
      },
    );

    if (!fulfillment) {
      throw new NotFoundException("Tracking record was not found.");
    }

    const requirePhoneLast4 =
      fulfillment.organization.fulfillmentSettings
        ?.publicTrackingRequirePhoneLast4 ?? false;

    const tokenMatches = verification?.token
      ? verifyTrackingToken(verification.token, fulfillment.trackingTokenHash)
      : false;

    if (requirePhoneLast4 && !tokenMatches) {
      const customerDigits = (fulfillment.customer?.phone ?? "").replace(
        /\D/g,
        "",
      );
      const providedLast4 = (verification?.phoneLast4 ?? "").replace(/\D/g, "");
      if (
        !customerDigits ||
        providedLast4.length !== 4 ||
        !customerDigits.endsWith(providedLast4)
      ) {
        throw new UnauthorizedException(
          "Valid tracking token or recipient phone last 4 digits required.",
        );
      }
    }

    const activeShipment = fulfillment.thirdPartyShipments[0] ?? null;
    const rawCourierName =
      fulfillment.courierStaff?.displayName ?? fulfillment.courierName ?? null;
    const maskedCourierFirstName = rawCourierName
      ? rawCourierName.trim().split(/\s+/)[0] ?? null
      : null;

    return {
      trackingCode: fulfillment.trackingCode,
      organizationName: fulfillment.organization.name,
      originCity: fulfillment.location.city ?? fulfillment.location.name,
      destinationCity: fulfillment.deliveryCity,
      orderNumber: fulfillment.order.orderNumber,
      status: fulfillment.status,
      deliveryMode: fulfillment.deliveryMode,
      deliveryStage: fulfillment.deliveryStage,
      parcelCount: fulfillment.parcelCount,
      deliveryWindowStart: fulfillment.deliveryWindowStart,
      deliveryWindowEnd: fulfillment.deliveryWindowEnd,
      courierFirstName: maskedCourierFirstName,
      carrier: activeShipment
        ? {
            name: activeShipment.carrierNameSnapshot,
            trackingNumber: activeShipment.trackingNumber,
            trackingUrl: activeShipment.trackingUrl,
            status: activeShipment.status,
          }
        : null,
      attemptCount: fulfillment.attemptCount,
      nextRetryAt: fulfillment.nextRetryAt,
      outForDeliveryAt: fulfillment.outForDeliveryAt,
      deliveredAt: fulfillment.deliveredAt,
      returnedAt: fulfillment.returnedAt,
      proofCaptured: fulfillment.deliveryProofs.length > 0,
      attempts: fulfillment.deliveryAttempts.map((a) => ({
        attemptNumber: a.attemptNumber,
        outcome: a.outcome,
        failureReason: a.failureReason,
        attemptedAt: a.attemptedAt,
        nextRetryAt: a.nextRetryAt,
      })),
    };
  }

  private async syncRunCompletionInTx(
    tx: Prisma.TransactionClient,
    runId: string,
    now: Date,
  ) {
    const run = await tx.deliveryRun.findUnique({
      where: { id: runId },
      include: { stops: true },
    });
    if (
      !run ||
      run.status === DeliveryRunStatus.CANCELLED ||
      run.status === DeliveryRunStatus.COMPLETED
    ) {
      return;
    }

    const allTerminal =
      run.stops.length > 0 &&
      run.stops.every(
        (s) =>
          s.status === DeliveryStopStatus.DELIVERED ||
          s.status === DeliveryStopStatus.FAILED ||
          s.status === DeliveryStopStatus.SKIPPED,
      );

    if (!allTerminal) {
      if (run.status === DeliveryRunStatus.DISPATCHED) {
        await tx.deliveryRun.update({
          where: { id: run.id },
          data: { status: DeliveryRunStatus.IN_PROGRESS },
        });
      }
      return;
    }

    const needsSettlement =
      run.codCollectedTotalCents > 0 && run.codReconciledAt === null;

    await tx.deliveryRun.update({
      where: { id: run.id },
      data: {
        status: needsSettlement
          ? DeliveryRunStatus.AWAITING_SETTLEMENT
          : DeliveryRunStatus.COMPLETED,
        ...(needsSettlement ? {} : { completedAt: now }),
      },
    });
  }

  async cancelFulfillment(
    tenant: AuthenticatedOrganization,
    fulfillmentId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.orderFulfillment.findFirst({
        where: { id: fulfillmentId, organizationId },
        include: { order: true },
      });
      if (!existing) {
        throw new NotFoundException("Order fulfillment was not found.");
      }
      if (
        existing.status === FulfillmentStatus.COMPLETED ||
        existing.status === FulfillmentStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot cancel a ${existing.status} fulfillment.`,
        );
      }

      const now = new Date();
      if (existing.stockReserved && !existing.stockDeducted) {
        await this.ordersService.releaseOrderStockInTx(tx, {
          organizationId,
          orderId: existing.orderId,
        });
      }

      await tx.staffJob.updateMany({
        where: {
          organizationId,
          fulfillmentId: existing.id,
          status: { in: [StaffJobStatus.ASSIGNED, StaffJobStatus.IN_PROGRESS] },
        },
        data: {
          status: StaffJobStatus.CANCELLED,
          cancelledAt: now,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.orderFulfillment.update({
        where: { id: existing.id },
        data: {
          status: FulfillmentStatus.CANCELLED,
          stockReserved: false,
          cancelledAt: now,
          cancelReason: reason?.trim() || null,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "fulfillment.cancelled",
          resourceType: "OrderFulfillment",
          resourceId: existing.id,
          metadata: {
            fulfillmentNumber: existing.fulfillmentNumber,
            previousStatus: existing.status,
            ...(reason ? { reason } : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    const cancelled = await this.getFulfillment(tenant, fulfillmentId);
    this.analyticsService.captureDomainEvent({
      event: "fulfillment.cancelled",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        fulfillment_id: cancelled.id,
        fulfillment_number: cancelled.fulfillmentNumber,
        type: cancelled.type,
      },
    });
    return cancelled;
  }

  async listFulfillments(
    tenant: AuthenticatedOrganization,
    query: ListFulfillmentsQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const dateFilter: Prisma.DateTimeNullableFilter | undefined =
      query.dateFrom || query.dateTo
        ? {
            ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
            ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
          }
        : undefined;

    const records = await this.prismaService.scoped.orderFulfillment.findMany({
      where: {
        ...(query.type ? { type: query.type } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.deliveryMode ? { deliveryMode: query.deliveryMode } : {}),
        ...(query.deliveryStage ? { deliveryStage: query.deliveryStage } : {}),
        ...(query.codStatus ? { codStatus: query.codStatus } : {}),
        ...(query.depositStatus ? { depositStatus: query.depositStatus } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.courierStaffId ? { courierStaffId: query.courierStaffId } : {}),
        ...(dateFilter ? { scheduledFulfillmentAt: dateFilter } : {}),
        ...(search
          ? {
              OR: [
                { fulfillmentNumber: { contains: search, mode: "insensitive" } },
                { trackingCode: { contains: search, mode: "insensitive" } },
                {
                  order: {
                    orderNumber: { contains: search, mode: "insensitive" },
                  },
                },
                {
                  customer: {
                    name: { contains: search, mode: "insensitive" },
                  },
                },
                { courierName: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true, type: true } },
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            companyName: true,
            phone: true,
            email: true,
          },
        },
        courierStaff: {
          select: { id: true, displayName: true, phone: true },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            channel: true,
            status: true,
            currency: true,
            totalCents: true,
            paidAmountCents: true,
          },
        },
        _count: {
          select: {
            staffJobs: true,
            notifications: true,
            deliveryAttempts: true,
            deliveryProofs: true,
          },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const items = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async getFulfillment(tenant: AuthenticatedOrganization, fulfillmentId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const fulfillment =
      await this.prismaService.scoped.orderFulfillment.findUnique({
        where: { id: fulfillmentId },
        include: {
          location: { select: { id: true, code: true, name: true, type: true } },
          customer: true,
          courierStaff: {
            select: { id: true, displayName: true, phone: true, workEmail: true },
          },
          order: {
            include: {
              lines: true,
              payments: {
                orderBy: { receivedAt: "desc" },
                include: { receipt: true },
              },
            },
          },
          staffJobs: {
            orderBy: { createdAt: "desc" },
            include: {
              assignedStaff: {
                select: { id: true, displayName: true, jobTitle: true },
              },
              assignedDepartment: {
                select: { id: true, code: true, name: true },
              },
              assignedTeam: {
                select: { id: true, slug: true, name: true },
              },
            },
          },
          runStops: {
            orderBy: { createdAt: "desc" },
            include: {
              run: {
                select: {
                  id: true,
                  runNumber: true,
                  status: true,
                  dispatchedAt: true,
                  driverStaffId: true,
                  driverName: true,
                  driverPhone: true,
                  vehicle: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      plateNumber: true,
                      vehicleType: true,
                    },
                  },
                },
              },
            },
          },
          thirdPartyShipments: {
            orderBy: { createdAt: "desc" },
            include: {
              carrier: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  providerType: true,
                },
              },
            },
          },
          deliveryAttempts: {
            orderBy: { attemptNumber: "desc" },
            include: {
              photoAttachment: {
                include: {
                  storedObject: {
                    select: {
                      id: true,
                      originalName: true,
                      mimeType: true,
                    },
                  },
                },
              },
            },
          },
          deliveryProofs: {
            orderBy: { capturedAt: "desc" },
            include: {
              signatureAttachment: {
                include: {
                  storedObject: {
                    select: {
                      id: true,
                      originalName: true,
                      mimeType: true,
                    },
                  },
                },
              },
              photoAttachment: {
                include: {
                  storedObject: {
                    select: {
                      id: true,
                      originalName: true,
                      mimeType: true,
                    },
                  },
                },
              },
            },
          },
          notifications: {
            orderBy: { createdAt: "desc" },
            take: 25,
          },
        },
      });

    if (!fulfillment) {
      throw new NotFoundException("Order fulfillment was not found.");
    }

    return fulfillment;
  }

  private resolveDeliveryFields(
    input: CreateFulfillmentInput,
    customer: {
      shippingAddressLine1: string | null;
      shippingAddressLine2: string | null;
      shippingCity: string | null;
      shippingState: string | null;
      shippingPostalCode: string | null;
      shippingCountry: string | null;
      billingAddressLine1: string | null;
      billingAddressLine2: string | null;
      billingCity: string | null;
      billingState: string | null;
      billingPostalCode: string | null;
      billingCountry: string | null;
    } | null,
  ) {
    return {
      deliveryAddressLine1:
        input.deliveryAddressLine1?.trim() ||
        customer?.shippingAddressLine1 ||
        customer?.billingAddressLine1 ||
        null,
      deliveryAddressLine2:
        input.deliveryAddressLine2?.trim() ||
        customer?.shippingAddressLine2 ||
        customer?.billingAddressLine2 ||
        null,
      deliveryCity:
        input.deliveryCity?.trim() ||
        customer?.shippingCity ||
        customer?.billingCity ||
        null,
      deliveryState:
        input.deliveryState?.trim() ||
        customer?.shippingState ||
        customer?.billingState ||
        null,
      deliveryPostalCode:
        input.deliveryPostalCode?.trim() ||
        customer?.shippingPostalCode ||
        customer?.billingPostalCode ||
        null,
      deliveryCountry:
        input.deliveryCountry?.trim() ||
        customer?.shippingCountry ||
        customer?.billingCountry ||
        null,
      deliveryInstructions: input.deliveryInstructions?.trim() || null,
      deliveryWindowStart: input.deliveryWindowStart
        ? new Date(input.deliveryWindowStart)
        : null,
      deliveryWindowEnd: input.deliveryWindowEnd
        ? new Date(input.deliveryWindowEnd)
        : null,
      courierStaffId: input.courierStaffId ?? null,
      courierName: input.courierName?.trim() || null,
      courierPhone: input.courierPhone?.trim() || null,
    };
  }

  private async createCashPaymentAndReceiptInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      actorUserId: string;
      order: {
        id: string;
        orderNumber: string;
        channel: OrderChannel;
        currency: string;
        subtotalCents: number;
        discountTotalCents: number;
        taxCents: number;
        totalCents: number;
        lines: Array<{
          sku: string;
          name: string;
          description: string | null;
          unitOfMeasure: string;
          quantity: number;
          unitPriceCents: number;
          discountCents: number;
          lineTotalCents: number;
        }>;
      };
      location: { name: string; code: string };
      customer: {
        id: string;
        code: string;
        name: string;
        companyName: string | null;
        email: string | null;
        phone: string | null;
        taxId: string | null;
      } | null;
      orgName: string;
      companyLegalName: string;
      amountAppliedCents: number;
      cashTenderedCents: number;
      reference?: string | null;
      notes?: string | null;
      now: Date;
    },
  ) {
    const paymentNumber = generateDocNumber("PAY");
    const receiptNumber = generateDocNumber("RCP");
    const changeGivenCents = params.cashTenderedCents - params.amountAppliedCents;

    const payment = await tx.customerPayment.create({
      data: {
        organizationId: params.organizationId,
        paymentNumber,
        orderId: params.order.id,
        customerId: params.customer?.id ?? null,
        method: PaymentMethod.CASH,
        status: CustomerPaymentStatus.COMPLETED,
        currency: params.order.currency,
        amountAppliedCents: params.amountAppliedCents,
        cashTenderedCents: params.cashTenderedCents,
        changeGivenCents,
        reference: params.reference?.trim() || null,
        notes: params.notes?.trim() || null,
        receivedByUserId: params.actorUserId,
        receivedAt: params.now,
      },
    });

    const receiptSnapshot: PrintableReceiptDocument = {
      receiptNumber,
      paymentNumber,
      orderNumber: params.order.orderNumber,
      invoiceNumber: null,
      channel: params.order.channel,
      paymentMethod: PaymentMethod.CASH,
      currency: params.order.currency,
      issuedAt: params.now.toISOString(),
      locationName: params.location.name,
      locationCode: params.location.code,
      subtotalCents: params.order.subtotalCents,
      discountTotalCents: params.order.discountTotalCents,
      taxCents: params.order.taxCents,
      totalCents: params.order.totalCents,
      amountAppliedCents: params.amountAppliedCents,
      cashTenderedCents: params.cashTenderedCents,
      changeGivenCents,
      notes: params.notes ?? null,
      organization: {
        name: params.orgName,
        companyName: params.companyLegalName,
      },
      customer: params.customer
        ? {
            name: params.customer.name,
            companyName: params.customer.companyName,
            code: params.customer.code,
            email: params.customer.email,
            phone: params.customer.phone,
            taxId: params.customer.taxId,
          }
        : null,
      lines: params.order.lines.map((l) => ({
        sku: l.sku,
        description: l.description || l.name,
        unitOfMeasure: l.unitOfMeasure,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        discountCents: l.discountCents,
        lineTotalCents: l.lineTotalCents,
      })),
    };

    const receipt = await tx.paymentReceipt.create({
      data: {
        organizationId: params.organizationId,
        receiptNumber,
        paymentId: payment.id,
        orderId: params.order.id,
        customerId: params.customer?.id ?? null,
        channel: params.order.channel,
        currency: params.order.currency,
        totalCents: params.order.totalCents,
        cashTenderedCents: params.cashTenderedCents,
        changeGivenCents,
        snapshot: receiptSnapshot as unknown as Prisma.InputJsonValue,
        issuedAt: params.now,
        issuedByUserId: params.actorUserId,
      },
    });

    return { payment, receipt };
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
