import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  CustomerPaymentStatus,
  CustomerStatus,
  ItemStatus,
  ItemVariantKind,
  LocationStatus,
  OrderChannel,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentTargetType,
  PriceBookDirection,
  Prisma,
  SalesInvoiceStatus,
  StockMovementType,
  OrganizationContext,
} from "@scace/db";
import { BillingEnforcementService } from "../billing/billing-enforcement.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { KraComplianceService } from "../kra/kra-compliance.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { MpesaPaymentService } from "../payments/mpesa-payment.service.js";
import {
  centsToDarajaWholeAmount,
  normalizeKenyanPhoneNumber,
} from "../payments/mpesa-security.utils.js";
import {
  PricingEngineService,
  type CalculatedQuoteLine,
} from "../pricing/pricing-engine.service.js";
import type {
  AddonSelectionInput,
  ResolvedSelectedAddon,
} from "../addons/addons.types.js";
import { TemporalService } from "../temporal/temporal.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import type { PrintableReceiptDocument } from "./document-renderer.utils.js";
import {
  deductStockBalance as deductSharedStockBalance,
  releaseOrderStockInTransaction,
  reserveOrderStockInTransaction,
  reserveStockBalance as reserveSharedStockBalance,
} from "./order-stock.utils.js";

import {
  computeSingleManualDiscountCents,
  formatPosChannelLabel,
  verifyManagerPinOrThrow,
  type AppliedManualDiscount,
  type ManualDiscountInput,
  type PosPaymentChannel,
  type PosTenderInput,
  type PosTenderSnapshot,
} from "./manager-pin.utils.js";

export interface OrderLineInput {
  itemId: string;
  quantity: number;
  packId?: string | null;
  servicePlanId?: string | null;
  overrideUnitPriceCents?: number | null;
  manualDiscount?: ManualDiscountInput | null;
  description?: string | null;
  addonSelections?: AddonSelectionInput[];
}

export interface PosCheckoutInput {
  orderNumber?: string;
  locationId: string;
  customerId?: string | null;
  priceBookId?: string | null;
  promoCodes?: string[];
  currency?: string;
  taxCents?: number;
  cashTenderedCents?: number;
  paymentMethod?: "CASH" | "MPESA";
  manualPayment?: boolean;
  paymentChannel?: PosPaymentChannel;
  tenders?: PosTenderInput[];
  cartDiscount?: ManualDiscountInput | null;
  managerPin?: string;
  mpesaPhoneNumber?: string | null;
  mpesaAccountReference?: string | null;
  mpesaTransactionDesc?: string | null;
  reference?: string | null;
  notes?: string | null;
  heldOrderId?: string | null;
  lines: OrderLineInput[];
}

export interface HoldPosOrderInput {
  orderNumber?: string;
  locationId: string;
  customerId?: string | null;
  priceBookId?: string | null;
  promoCodes?: string[];
  currency?: string;
  taxCents?: number;
  notes?: string | null;
  lines: OrderLineInput[];
}

export interface CreateB2bOrderInput {
  orderNumber?: string;
  locationId: string;
  customerId: string;
  priceBookId?: string | null;
  externalDealId?: string | null;
  promoCodes?: string[];
  currency?: string;
  taxCents?: number;
  notes?: string | null;
  lines: OrderLineInput[];
}

export interface UpdateDraftB2bOrderInput {
  locationId?: string;
  customerId?: string;
  priceBookId?: string | null;
  externalDealId?: string | null;
  promoCodes?: string[];
  currency?: string;
  taxCents?: number;
  notes?: string | null;
  lines?: OrderLineInput[];
}

export interface ConfirmB2bOrderInput {
  issueInvoice?: boolean;
  invoiceDueAt?: string | null;
  invoiceNotes?: string | null;
}

export interface FulfillB2bOrderInput {
  lines?: Array<{
    orderLineId: string;
    quantity: number;
  }>;
  notes?: string | null;
}

export interface ListOrdersQuery {
  channel?: OrderChannel;
  orderType?: OrderType;
  status?: OrderStatus;
  customerId?: string;
  locationId?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

export type SalesSummaryPeriod = "today" | "7d" | "30d";

export interface SalesSummaryQuery {
  period?: SalesSummaryPeriod;
  locationId?: string;
  channel?: OrderChannel;
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return asUtc - date.getTime();
}

function resolveSalesPeriodStart(
  now: Date,
  period: SalesSummaryPeriod,
  rawTimezone?: string | null,
): { fromDate: Date; timezone: string } {
  let timezone = rawTimezone?.trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(now);
  } catch {
    timezone = "UTC";
  }

  const offsetMs = getTimeZoneOffsetMs(now, timezone);
  const localNow = new Date(now.getTime() + offsetMs);
  const lookbackDays = period === "30d" ? 29 : period === "7d" ? 6 : 0;
  const localMidnightUtc = Date.UTC(
    localNow.getUTCFullYear(),
    localNow.getUTCMonth(),
    localNow.getUTCDate() - lookbackDays,
    0,
    0,
    0,
    0,
  );
  return {
    fromDate: new Date(localMidnightUtc - offsetMs),
    timezone,
  };
}

function isCardPaymentSignal(
  reference?: string | null,
  notes?: string | null,
  metadata?: unknown,
): boolean {
  const meta =
    metadata && typeof metadata === "object"
      ? (metadata as Record<string, unknown>)
      : null;
  const metaMethod = String(
    meta?.paymentMethod ?? meta?.tenderMethod ?? "",
  )
    .trim()
    .toUpperCase();
  if (metaMethod === "CARD" || metaMethod === "VISA" || metaMethod === "MASTERCARD") {
    return true;
  }
  const combined = `${reference ?? ""} ${notes ?? ""}`.toUpperCase();
  return (
    combined.startsWith("CARD") ||
    combined.includes("CARD-") ||
    combined.includes("CARD PAYMENT") ||
    combined.includes("POS CARD")
  );
}

function resolveOrderPaymentMethod(order: {
  metadata?: unknown;
  payments?: Array<{
    method?: string | null;
    status?: string | null;
    reference?: string | null;
    notes?: string | null;
  }>;
  paymentTransactions?: Array<{
    provider?: string | null;
    status?: string | null;
  }>;
}): "MPESA" | "CARD" | "CASH" | null {
  const completedPayments = (order.payments ?? []).filter(
    (p) => !p.status || p.status === CustomerPaymentStatus.COMPLETED,
  );
  if (completedPayments.length > 0) {
    const primary = completedPayments[0]!;
    if (primary.method === PaymentMethod.MPESA) {
      return "MPESA";
    }
    if (isCardPaymentSignal(primary.reference, primary.notes, order.metadata)) {
      return "CARD";
    }
    return "CASH";
  }

  const succeededTx = (order.paymentTransactions ?? []).find(
    (t) => !t.status || t.status === "SUCCEEDED",
  );
  if (succeededTx?.provider === "MPESA") {
    return "MPESA";
  }

  const meta =
    order.metadata && typeof order.metadata === "object"
      ? (order.metadata as Record<string, unknown>)
      : null;
  const metaMethod = String(
    meta?.paymentMethod ?? meta?.tenderMethod ?? "",
  )
    .trim()
    .toUpperCase();
  if (metaMethod === "MPESA" || metaMethod === "CARD" || metaMethod === "CASH") {
    return metaMethod as "MPESA" | "CARD" | "CASH";
  }
  return null;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function generateDocNumber(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

interface StockDeductionRequirement {
  itemId: string;
  sku: string;
  baseQty: number;
}

@Injectable()
export class OrdersService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(PricingEngineService)
    private readonly pricingEngine: PricingEngineService,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
    @Inject(MpesaPaymentService)
    private readonly mpesaPaymentService: MpesaPaymentService,
    @Optional()
    @Inject(BillingEnforcementService)
    private readonly billingEnforcement?: BillingEnforcementService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
    @Optional()
    @Inject(KraComplianceService)
    private readonly kraCompliance?: KraComplianceService,
  ) {}

  async posCheckout(
    tenant: AuthenticatedOrganization,
    input: PosCheckoutInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (tenant.deviceLocationId && input.locationId !== tenant.deviceLocationId) {
      throw new ForbiddenException(
        "This device is initialized to a different branch and cannot process POS checkout for this location.",
      );
    }
    await this.billingEnforcement?.assertQuotaAvailable(
      organizationId,
      "maxMonthlyOrders",
    );
    const resolvedMethod = input.paymentMethod ?? PaymentMethod.CASH;

    if (
      resolvedMethod !== PaymentMethod.CASH &&
      resolvedMethod !== PaymentMethod.MPESA
    ) {
      throw new BadRequestException(
        "Only CASH and MPESA payment methods are supported.",
      );
    }

    const [location, customer, org, settings] = await Promise.all([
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
        "Cannot link an archived customer to a POS order.",
      );
    }

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency: input.currency ?? customer?.currency ?? settings?.defaultCurrency,
      priceBookId: input.priceBookId ?? null,
      customerSegment: customer?.customerSegment ?? null,
      externalAccountId:
        customer?.externalAccountId ??
        customer?.externalCompanyId ??
        customer?.externalContactId ??
        null,
      channel: "POS",
      promoCodes: input.promoCodes,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: l.overrideUnitPriceCents ?? null,
        addonSelections: l.addonSelections,
      })),
    });

    const templateLine = quote.lines.find(
      (ql) => ql.variantKind === ItemVariantKind.TEMPLATE,
    );
    if (templateLine) {
      throw new BadRequestException(
        `Item "${templateLine.sku}" is a product template. Select a concrete variant SKU instead.`,
      );
    }

    const hasManualAdjustment =
      Boolean(input.cartDiscount) ||
      input.lines.some(
        (l) => l.overrideUnitPriceCents != null || Boolean(l.manualDiscount),
      );
    let managerApproverUserId: string | null = null;
    if (hasManualAdjustment) {
      const approval = await verifyManagerPinOrThrow(
        this.prismaService.raw,
        organizationId,
        input.managerPin,
        "manual discount or price override",
      );
      managerApproverUserId = approval.approverUserId;
    }

    const appliedManualDiscounts: AppliedManualDiscount[] = [];
    const adjustedLines = quote.lines.map((ql, idx) => {
      const lineInput = input.lines[idx];
      let manualDiscountCents = 0;
      let appliedLineManualDiscount: AppliedManualDiscount | null = null;
      if (lineInput?.manualDiscount) {
        manualDiscountCents = computeSingleManualDiscountCents(
          lineInput.manualDiscount,
          ql.finalLineTotalCents,
        );
        appliedLineManualDiscount = {
          scope: "LINE",
          lineIndex: idx,
          sku: ql.sku,
          name: ql.name,
          type: lineInput.manualDiscount.type,
          value: lineInput.manualDiscount.value,
          amountCents: manualDiscountCents,
          reason: lineInput.manualDiscount.reason?.trim() || null,
        };
        appliedManualDiscounts.push(appliedLineManualDiscount);
      }
      return {
        ql,
        lineDiscountCents: ql.lineDiscountCents + manualDiscountCents,
        finalLineTotalCents: Math.max(
          0,
          ql.finalLineTotalCents - manualDiscountCents,
        ),
        appliedLineManualDiscount,
      };
    });

    const totalAfterLineManualCents = adjustedLines.reduce(
      (sum, entry) => sum + entry.finalLineTotalCents,
      0,
    );
    const totalLineManualDiscountCents = appliedManualDiscounts.reduce(
      (sum, d) => sum + d.amountCents,
      0,
    );

    let cartManualDiscountCents = 0;
    if (input.cartDiscount) {
      cartManualDiscountCents = computeSingleManualDiscountCents(
        input.cartDiscount,
        totalAfterLineManualCents,
      );
      appliedManualDiscounts.push({
        scope: "CART",
        type: input.cartDiscount.type,
        value: input.cartDiscount.value,
        amountCents: cartManualDiscountCents,
        reason: input.cartDiscount.reason?.trim() || null,
      });
    }

    const subtotalCents = quote.subtotalAfterTiersCents;
    const discountTotalCents =
      quote.totalDiscountCents +
      totalLineManualDiscountCents +
      cartManualDiscountCents;
    const taxCents = input.taxCents ?? 0;
    const totalCents = Math.max(
      0,
      totalAfterLineManualCents - cartManualDiscountCents + taxCents,
    );
    const orderNumber =
      input.orderNumber?.trim().toUpperCase() || generateDocNumber("POS");
    const now = new Date();

    const useSplitTenders = Boolean(input.tenders && input.tenders.length > 0);
    const isManualPayment =
      Boolean(input.manualPayment) ||
      input.paymentChannel === "MPESA_MANUAL" ||
      input.paymentChannel === "AIRTEL_MONEY" ||
      input.paymentChannel === "CARD";
    const legacyChannel: PosPaymentChannel =
      resolvedMethod === PaymentMethod.MPESA && !isManualPayment
        ? "MPESA_STK"
        : input.paymentChannel === "AIRTEL_MONEY"
          ? "AIRTEL_MONEY"
          : input.paymentChannel === "CARD"
            ? "CARD"
            : resolvedMethod === PaymentMethod.MPESA && isManualPayment
              ? "MPESA_MANUAL"
              : "CASH";

    const normalizedTenders: PosTenderInput[] = useSplitTenders
      ? input.tenders!.map((t) => ({
          channel: t.channel,
          amountCents: t.amountCents,
          cashTenderedCents: t.cashTenderedCents,
          reference: t.reference?.trim() || null,
          phoneNumber: t.phoneNumber?.trim() || null,
        }))
      : [
          {
            channel: legacyChannel,
            amountCents: totalCents,
            cashTenderedCents:
              legacyChannel === "CASH"
                ? input.cashTenderedCents !== undefined
                  ? input.cashTenderedCents
                  : totalCents
                : totalCents,
            reference: input.reference?.trim() || null,
            phoneNumber:
              input.mpesaPhoneNumber?.trim() || customer?.phone?.trim() || null,
          },
        ];

    const tenderSumCents = normalizedTenders.reduce(
      (sum, t) => sum + t.amountCents,
      0,
    );
    if (useSplitTenders && tenderSumCents !== totalCents) {
      throw new BadRequestException(
        `Split tender total (${tenderSumCents} cents) must equal POS total (${totalCents} cents).`,
      );
    }

    const stkTenders = normalizedTenders.filter(
      (t) => t.channel === "MPESA_STK",
    );
    if (stkTenders.length > 1) {
      throw new BadRequestException(
        "Only one M-Pesa STK Push tender is supported per checkout.",
      );
    }
    for (const tender of normalizedTenders) {
      if (tender.channel === "CASH") {
        const tendered =
          tender.cashTenderedCents !== undefined
            ? tender.cashTenderedCents
            : tender.amountCents;
        if (tendered < tender.amountCents) {
          throw new BadRequestException(
            `Insufficient cash tendered (${tendered} cents) for cash portion (${tender.amountCents} cents).`,
          );
        }
      }
      if (
        (tender.channel === "MPESA_MANUAL" ||
          tender.channel === "AIRTEL_MONEY") &&
        !tender.reference
      ) {
        throw new BadRequestException(
          `A payment confirmation code (reference) is required for ${formatPosChannelLabel(tender.channel)}.`,
        );
      }
    }

    const stkTender = stkTenders[0] ?? null;
    const isStkPush = Boolean(stkTender);

    const buildLineCreates = (fulfilled: boolean) =>
      adjustedLines.map(({ ql, lineDiscountCents, finalLineTotalCents, appliedLineManualDiscount }, idx) => {
        const orderedBaseQty =
          ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack;
        return {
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
          fulfilledQty: fulfilled ? ql.quantity : 0,
          orderedBaseQty,
          reservedBaseQty: 0,
          fulfilledBaseQty: fulfilled ? orderedBaseQty : 0,
          bonusUnits: ql.bonusUnits,
          unitPriceCents: ql.effectiveUnitPriceCents,
          addonsTotalCents: ql.addonsTotalCents ?? 0,
          discountCents: lineDiscountCents,
          lineTotalCents: finalLineTotalCents,
          pricingSnapshot: {
            pricingModel: ql.pricingModel,
            listUnitPriceCents: ql.listUnitPriceCents,
            tierSubtotalCents: ql.tierSubtotalCents,
            addonsTotalCents: ql.addonsTotalCents ?? 0,
            selectedAddons: ql.selectedAddons ?? [],
            appliedTiers: ql.appliedTiers,
            appliedDiscounts: ql.appliedDiscounts,
            ...(appliedLineManualDiscount
              ? { manualDiscount: appliedLineManualDiscount }
              : {}),
            bundleBreakdown: ql.bundleBreakdown,
            parentItemId: ql.parentItemId,
            pricingInheritedFromParent: ql.pricingInheritedFromParent,
            variantAttributes: ql.variantAttributes,
          } as unknown as Prisma.InputJsonValue,
          ...(ql.selectedAddons?.length
            ? {
                addons: {
                  create: this.buildOrderLineAddonCreates(
                    organizationId,
                    ql.selectedAddons,
                  ),
                },
              }
            : {}),
        };
      });

    const lineDescMap = new Map<number, string>();
    input.lines.forEach((l, idx) => {
      if (l.description && l.description.trim().length > 0) {
        lineDescMap.set(idx, l.description.trim());
      }
    });

    if (isStkPush && stkTender) {
      const rawPhone =
        stkTender.phoneNumber?.trim() ||
        input.mpesaPhoneNumber?.trim() ||
        customer?.phone?.trim();
      if (!rawPhone) {
        throw new BadRequestException(
          "mpesaPhoneNumber is required when checking out with MPESA.",
        );
      }
      const normalizedPhone = normalizeKenyanPhoneNumber(rawPhone);
      centsToDarajaWholeAmount(stkTender.amountCents);

      const nonStkTenders = normalizedTenders.filter(
        (t) => t.channel !== "MPESA_STK",
      );
      const upfrontPaidCents = nonStkTenders.reduce(
        (sum, t) => sum + t.amountCents,
        0,
      );

      let createdOrder: { id: string; orderNumber: string; currency: string };
      try {
        createdOrder = await this.prismaService.raw.$transaction(async (tx) => {
          const tenderSnapshots: PosTenderSnapshot[] = [];
          const order = await tx.order.create({
            data: {
              organizationId,
              orderNumber,
              channel: OrderChannel.POS,
              status: OrderStatus.CONFIRMED,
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
              paidAmountCents: upfrontPaidCents,
              notes: input.notes?.trim() || null,
              metadata: {
                isSplitPayment: normalizedTenders.length > 1,
                pendingStkAmountCents: stkTender.amountCents,
                ...(appliedManualDiscounts.length > 0
                  ? { manualDiscounts: appliedManualDiscounts }
                  : {}),
                ...(managerApproverUserId
                  ? { managerApprovedByUserId: managerApproverUserId }
                  : {}),
              } as unknown as Prisma.InputJsonValue,
              confirmedAt: now,
              confirmedByUserId: tenant.userId,
              createdByUserId: tenant.userId,
              updatedByUserId: tenant.userId,
              lines: {
                create: buildLineCreates(false),
              },
            },
          });

          for (const tender of nonStkTenders) {
            const method =
              tender.channel === "MPESA_MANUAL" ||
              tender.channel === "AIRTEL_MONEY"
                ? PaymentMethod.MPESA
                : PaymentMethod.CASH;
            const tendered =
              tender.channel === "CASH" && tender.cashTenderedCents !== undefined
                ? tender.cashTenderedCents
                : tender.amountCents;
            const change =
              tender.channel === "CASH"
                ? Math.max(0, tendered - tender.amountCents)
                : 0;
            const payNum = generateDocNumber("PAY");
            const pay = await tx.customerPayment.create({
              data: {
                organizationId,
                paymentNumber: payNum,
                orderId: order.id,
                customerId: customer?.id ?? null,
                method,
                status: CustomerPaymentStatus.COMPLETED,
                currency: order.currency,
                amountAppliedCents: tender.amountCents,
                cashTenderedCents: tendered,
                changeGivenCents: change,
                reference: tender.reference ?? null,
                notes: `${formatPosChannelLabel(tender.channel)} split tender`,
                receivedByUserId: tenant.userId,
                receivedAt: now,
              },
            });
            tenderSnapshots.push({
              channel: tender.channel,
              label: formatPosChannelLabel(tender.channel),
              amountCents: tender.amountCents,
              cashTenderedCents: tendered,
              changeGivenCents: change,
              reference: tender.reference ?? null,
              phoneNumber: tender.phoneNumber ?? null,
              paymentId: pay.id,
              paymentNumber: pay.paymentNumber,
              status: "COMPLETED",
            });
          }

          tenderSnapshots.push({
            channel: "MPESA_STK",
            label: formatPosChannelLabel("MPESA_STK"),
            amountCents: stkTender.amountCents,
            cashTenderedCents: stkTender.amountCents,
            changeGivenCents: 0,
            reference: null,
            phoneNumber: normalizedPhone,
            paymentId: null,
            paymentNumber: null,
            status: "PENDING",
          });

          await tx.order.update({
            where: { id: order.id },
            data: {
              metadata: {
                isSplitPayment: normalizedTenders.length > 1,
                pendingStkAmountCents: stkTender.amountCents,
                tenders: tenderSnapshots,
                ...(appliedManualDiscounts.length > 0
                  ? { manualDiscounts: appliedManualDiscounts }
                  : {}),
                ...(managerApproverUserId
                  ? { managerApprovedByUserId: managerApproverUserId }
                  : {}),
              } as unknown as Prisma.InputJsonValue,
            },
          });

          await reserveOrderStockInTransaction(tx, {
            organizationId,
            orderId: order.id,
          });

          if (input.heldOrderId) {
            await this.consumeHeldOrderInTx(tx, {
              organizationId,
              heldOrderId: input.heldOrderId,
              resumedIntoOrderId: order.id,
              resumedIntoOrderNumber: order.orderNumber,
              actorUserId: tenant.userId,
              deviceLocationId: tenant.deviceLocationId ?? null,
            });
          }

          await tx.auditLog.create({
            data: {
              organizationId,
              actorUserId: tenant.userId,
              action: "order.pos.mpesa_pending",
              resourceType: "Order",
              resourceId: order.id,
              metadata: {
                orderNumber: order.orderNumber,
                locationCode: location.code,
                customerId: customer?.id ?? null,
                totalCents,
                stkAmountCents: stkTender.amountCents,
                upfrontPaidCents,
                isSplitPayment: normalizedTenders.length > 1,
                phoneNumber: normalizedPhone,
                ...(managerApproverUserId
                  ? { managerApprovedByUserId: managerApproverUserId }
                  : {}),
              } as Prisma.InputJsonValue,
              ipAddress: ipAddress ?? null,
            },
          });

          return order;
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictException(
            `Order number "${orderNumber}" already exists in this organization.`,
          );
        }
        throw error;
      }

      try {
        const stkResult = await this.mpesaPaymentService.dispatchStkPush({
          organizationId,
          actorUserId: tenant.userId,
          targetType: PaymentTargetType.POS_ORDER,
          orderId: createdOrder.id,
          customerId: customer?.id ?? null,
          currency: createdOrder.currency,
          amountCents: stkTender.amountCents,
          phoneNumber: normalizedPhone,
          defaultAccountReference: createdOrder.orderNumber,
          accountReference: input.mpesaAccountReference,
          transactionDesc: input.mpesaTransactionDesc,
          ipAddress,
        });

        const fullOrder = await this.getOrder(tenant, createdOrder.id);
        void this.temporalService
          ?.startOrderFulfillmentWorkflow({
            organizationId,
            orderId: fullOrder.id,
            orderNumber: fullOrder.orderNumber,
            channel: fullOrder.channel,
            requiresPayment: true,
            triggeredByUserId: tenant.userId,
            triggerSource: "POS_CHECKOUT_MPESA",
          })
          .catch(() => undefined);

        return {
          checkoutStatus: "PENDING_MPESA_CONFIRMATION",
          order: fullOrder,
          ...stkResult,
        };
      } catch (error) {
        await this.prismaService.raw.$transaction(async (tx) => {
          await releaseOrderStockInTransaction(tx, {
            organizationId,
            orderId: createdOrder.id,
          });
          await tx.order.update({
            where: { id: createdOrder.id },
            data: {
              status: OrderStatus.CANCELLED,
              cancelledAt: new Date(),
              cancelReason: "M-Pesa STK Push initiation failed",
              updatedByUserId: tenant.userId,
            },
          });
        });
        throw error;
      }
    }

    const primaryTender = normalizedTenders[0]!;
    const isSplit = normalizedTenders.length > 1;
    const cashTenderedCents = normalizedTenders.reduce((sum, t) => {
      if (t.channel === "CASH") {
        return sum + (t.cashTenderedCents !== undefined ? t.cashTenderedCents : t.amountCents);
      }
      return sum + t.amountCents;
    }, 0);
    const changeGivenCents = normalizedTenders.reduce((sum, t) => {
      if (t.channel === "CASH") {
        const tendered =
          t.cashTenderedCents !== undefined ? t.cashTenderedCents : t.amountCents;
        return sum + Math.max(0, tendered - t.amountCents);
      }
      return sum;
    }, 0);
    const isManualMobilePrimary =
      primaryTender.channel === "MPESA_MANUAL" ||
      primaryTender.channel === "AIRTEL_MONEY";
    const resolvedChannelLabel = isSplit
      ? `Split (${normalizedTenders.map((t) => formatPosChannelLabel(t.channel)).join(" + ")})`
      : primaryTender.channel === "MPESA_MANUAL"
        ? "M-Pesa STK"
        : formatPosChannelLabel(primaryTender.channel);
    const trimmedReference =
      primaryTender.reference?.trim() || input.reference?.trim() || null;
    const resolvedNotes =
      input.notes?.trim() ||
      (isSplit
        ? `Split payment: ${normalizedTenders.map((t) => formatPosChannelLabel(t.channel)).join(" + ")}`
        : primaryTender.channel === "AIRTEL_MONEY"
          ? "Airtel Money manual confirmation"
          : primaryTender.channel === "MPESA_MANUAL"
            ? "M-Pesa manual confirmation"
            : null);
    const receiptNumber = generateDocNumber("RCP");

    try {
      const result = await this.prismaService.raw.$transaction(async (tx) => {
        const deductionRequirements = await this.collectDeductionRequirements(
          tx,
          organizationId,
          quote.lines,
        );

        const order = await tx.order.create({
          data: {
            organizationId,
            orderNumber,
            channel: OrderChannel.POS,
            status: OrderStatus.COMPLETED,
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
            paidAmountCents: totalCents,
            notes: resolvedNotes,
            metadata: {
              isSplitPayment: isSplit,
              paymentMethod: isSplit
                ? "SPLIT"
                : primaryTender.channel === "CARD"
                  ? "CARD"
                  : isManualMobilePrimary
                    ? PaymentMethod.MPESA
                    : PaymentMethod.CASH,
              paymentChannel: isSplit ? "SPLIT" : primaryTender.channel,
              ...(trimmedReference ? { paymentReference: trimmedReference } : {}),
              ...(primaryTender.phoneNumber
                ? { mpesaPhoneNumber: primaryTender.phoneNumber }
                : {}),
              ...(appliedManualDiscounts.length > 0
                ? { manualDiscounts: appliedManualDiscounts }
                : {}),
              ...(managerApproverUserId
                ? { managerApprovedByUserId: managerApproverUserId }
                : {}),
            } as unknown as Prisma.InputJsonValue,
            confirmedAt: now,
            confirmedByUserId: tenant.userId,
            fulfilledAt: now,
            fulfilledByUserId: tenant.userId,
            completedAt: now,
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
            lines: {
              create: buildLineCreates(true),
            },
          },
          include: {
            location: { select: { id: true, code: true, name: true, type: true } },
            customer: {
              select: {
                id: true,
                code: true,
                name: true,
                companyName: true,
                email: true,
                phone: true,
                taxId: true,
                type: true,
              },
            },
            lines: { include: { addons: true } },
          },
        });

        for (const req of deductionRequirements) {
          await this.deductStockBalance(tx, {
            organizationId,
            itemId: req.itemId,
            locationId: location.id,
            locationCode: location.code,
            baseQty: req.baseQty,
            releaseReservedQty: 0,
            referenceType: "Order",
            referenceId: order.id,
            reason: `POS sale ${order.orderNumber}`,
            actorUserId: tenant.userId,
          });
        }

        const createdPayments: Awaited<
          ReturnType<typeof tx.customerPayment.create>
        >[] = [];
        const tenderSnapshots: PosTenderSnapshot[] = [];

        for (const tender of normalizedTenders) {
          const isMobile =
            tender.channel === "MPESA_MANUAL" ||
            tender.channel === "AIRTEL_MONEY";
          const method = isMobile ? PaymentMethod.MPESA : PaymentMethod.CASH;
          const tendered =
            tender.channel === "CASH" && tender.cashTenderedCents !== undefined
              ? tender.cashTenderedCents
              : tender.amountCents;
          const change =
            tender.channel === "CASH"
              ? Math.max(0, tendered - tender.amountCents)
              : 0;
          const payNum = generateDocNumber("PAY");
          const pay = await tx.customerPayment.create({
            data: {
              organizationId,
              paymentNumber: payNum,
              orderId: order.id,
              customerId: customer?.id ?? null,
              method,
              status: CustomerPaymentStatus.COMPLETED,
              currency: order.currency,
              amountAppliedCents: tender.amountCents,
              cashTenderedCents: tendered,
              changeGivenCents: change,
              reference: tender.reference ?? null,
              notes: isSplit
                ? `${formatPosChannelLabel(tender.channel)} split tender`
                : resolvedNotes,
              receivedByUserId: tenant.userId,
              receivedAt: now,
            },
          });
          createdPayments.push(pay);
          tenderSnapshots.push({
            channel: tender.channel,
            label: formatPosChannelLabel(tender.channel),
            amountCents: tender.amountCents,
            cashTenderedCents: tendered,
            changeGivenCents: change,
            reference: tender.reference ?? null,
            phoneNumber: tender.phoneNumber ?? null,
            paymentId: pay.id,
            paymentNumber: pay.paymentNumber,
            status: "COMPLETED",
          });
        }

        const payment = createdPayments[0]!;

        const receiptSnapshot: PrintableReceiptDocument = {
          receiptNumber,
          paymentNumber: payment.paymentNumber,
          orderNumber: order.orderNumber,
          invoiceNumber: null,
          channel: OrderChannel.POS,
          paymentMethod: resolvedChannelLabel,
          reference: trimmedReference,
          mpesaReceiptNumber: isManualMobilePrimary ? trimmedReference : null,
          phoneNumber: primaryTender.phoneNumber ?? input.mpesaPhoneNumber?.trim() ?? null,
          currency: order.currency,
          issuedAt: now.toISOString(),
          locationName: location.name,
          locationCode: location.code,
          subtotalCents,
          discountTotalCents,
          taxCents,
          totalCents,
          amountAppliedCents: totalCents,
          cashTenderedCents,
          changeGivenCents,
          notes: order.notes,
          tenders: tenderSnapshots,
          ...(appliedManualDiscounts.length > 0
            ? { manualDiscounts: appliedManualDiscounts }
            : {}),
          ...(managerApproverUserId
            ? { managerApprovedByUserId: managerApproverUserId }
            : {}),
          refundedAmountCents: 0,
          refundStatus: "NONE",
          refunds: [],
          organization: {
            name: org?.name ?? "Organization",
            companyName: settings?.companyLegalName ?? org?.name ?? "Organization",
          },
          customer: customer
            ? {
                name: customer.name,
                companyName: customer.companyName,
                code: customer.code,
                email: customer.email,
                phone: customer.phone,
                taxId: customer.taxId,
              }
            : null,
          lines: order.lines.map((l) => ({
            orderLineId: l.id,
            sku: l.sku,
            description: l.description || l.name,
            unitOfMeasure: l.unitOfMeasure,
            quantity: l.quantity,
            unitPriceCents: l.unitPriceCents,
            discountCents: l.discountCents,
            lineTotalCents: l.lineTotalCents,
            variantAttributes:
              (l.pricingSnapshot as Record<string, unknown> | null)
                ?.variantAttributes ?? undefined,
            selectedAddons:
              l.addons && l.addons.length > 0
                ? l.addons.map((a) => ({
                    addonOptionId: a.addonOptionId,
                    addonGroupId: a.addonGroupId,
                    name: a.optionName,
                    extraPriceCents: a.unitPriceDeltaCents,
                  }))
                : undefined,
          })),
        };

        const receipt = await tx.paymentReceipt.create({
          data: {
            organizationId,
            receiptNumber,
            paymentId: payment.id,
            orderId: order.id,
            customerId: customer?.id ?? null,
            channel: OrderChannel.POS,
            currency: order.currency,
            totalCents,
            cashTenderedCents,
            changeGivenCents,
            snapshot: receiptSnapshot as unknown as Prisma.InputJsonValue,
            issuedAt: now,
            issuedByUserId: tenant.userId,
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: {
            metadata: {
              isSplitPayment: isSplit,
              paymentMethod: isSplit
                ? "SPLIT"
                : primaryTender.channel === "CARD"
                  ? "CARD"
                  : isManualMobilePrimary
                    ? PaymentMethod.MPESA
                    : PaymentMethod.CASH,
              paymentChannel: isSplit ? "SPLIT" : primaryTender.channel,
              tenders: tenderSnapshots,
              ...(trimmedReference ? { paymentReference: trimmedReference } : {}),
              ...(primaryTender.phoneNumber
                ? { mpesaPhoneNumber: primaryTender.phoneNumber }
                : {}),
              ...(appliedManualDiscounts.length > 0
                ? { manualDiscounts: appliedManualDiscounts }
                : {}),
              ...(managerApproverUserId
                ? { managerApprovedByUserId: managerApproverUserId }
                : {}),
            } as unknown as Prisma.InputJsonValue,
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "order.pos.checked_out",
            resourceType: "Order",
            resourceId: order.id,
            metadata: {
              orderNumber: order.orderNumber,
              locationCode: location.code,
              customerId: customer?.id ?? null,
              totalCents,
              cashTenderedCents,
              changeGivenCents,
              isSplitPayment: isSplit,
              tenderCount: tenderSnapshots.length,
              manualDiscountCount: appliedManualDiscounts.length,
              ...(managerApproverUserId
                ? { managerApprovedByUserId: managerApproverUserId }
                : {}),
              paymentNumber: payment.paymentNumber,
              receiptNumber: receipt.receiptNumber,
              ...(input.heldOrderId ? { heldOrderId: input.heldOrderId } : {}),
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        if (input.heldOrderId) {
          await this.consumeHeldOrderInTx(tx, {
            organizationId,
            heldOrderId: input.heldOrderId,
            resumedIntoOrderId: order.id,
            resumedIntoOrderNumber: order.orderNumber,
            actorUserId: tenant.userId,
            deviceLocationId: tenant.deviceLocationId ?? null,
          });
        }

        const kraFiscal = this.kraCompliance
          ? await this.kraCompliance.fiscalizePosReceipt(
              organizationId,
              receipt.id,
              tenant.userId,
              tx,
            )
          : null;

        const refreshedReceipt =
          kraFiscal && typeof tx.paymentReceipt.findUnique === "function"
            ? ((await tx.paymentReceipt.findUnique({
                where: { id: receipt.id },
              })) ?? receipt)
            : receipt;

        return {
          order,
          payment,
          payments: createdPayments,
          receipt: refreshedReceipt,
          kraFiscal,
        };
      });

      this.analyticsService.captureDomainEvent({
        event: "pos_checkout.completed",
        distinctId: tenant.userId,
        organizationId,
        properties: {
          order_id: result.order.id,
          order_number: result.order.orderNumber,
          location_id: location.id,
          has_customer: Boolean(customer),
          currency: result.order.currency,
          total_cents: result.order.totalCents,
          line_count: result.order.lines.length,
          payment_method: isSplit
            ? "SPLIT"
            : isManualMobilePrimary
              ? PaymentMethod.MPESA
              : primaryTender.channel,
        },
      });

      void this.temporalService
        ?.startOrderFulfillmentWorkflow({
          organizationId,
          orderId: result.order.id,
          orderNumber: result.order.orderNumber,
          channel: result.order.channel,
          requiresPayment: false,
          triggeredByUserId: tenant.userId,
          triggerSource: isSplit
            ? "POS_CHECKOUT_SPLIT"
            : isManualMobilePrimary
              ? "POS_CHECKOUT_MOBILE_MANUAL"
              : "POS_CHECKOUT_CASH",
        })
        .catch(() => undefined);

      return result;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Order number "${orderNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async createB2bOrder(
    tenant: AuthenticatedOrganization,
    input: CreateB2bOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    await this.billingEnforcement?.assertQuotaAvailable(
      organizationId,
      "maxMonthlyOrders",
    );

    const [location, customer, settings] = await Promise.all([
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
      }),
      this.prismaService.raw.customer.findFirst({
        where: { id: input.customerId, organizationId },
      }),
      this.prismaService.raw.organizationSettings.findUnique({
        where: { organizationId },
        select: { defaultCurrency: true },
      }),
    ]);

    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }
    if (!customer) {
      throw new NotFoundException("Customer was not found.");
    }
    if (customer.status === CustomerStatus.ARCHIVED) {
      throw new BadRequestException(
        "Cannot create a B2B order for an archived customer.",
      );
    }

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency: input.currency ?? customer.currency ?? settings?.defaultCurrency,
      priceBookId: input.priceBookId ?? null,
      customerSegment: customer.customerSegment ?? null,
      externalAccountId:
        customer.externalAccountId ??
        customer.externalCompanyId ??
        customer.externalContactId ??
        null,
      channel: "B2B",
      promoCodes: input.promoCodes,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: l.overrideUnitPriceCents ?? null,
        addonSelections: l.addonSelections,
      })),
    });

    const templateLine = quote.lines.find(
      (ql) => ql.variantKind === ItemVariantKind.TEMPLATE,
    );
    if (templateLine) {
      throw new BadRequestException(
        `Item "${templateLine.sku}" is a product template. Select a concrete variant SKU instead.`,
      );
    }

    const subtotalCents = quote.subtotalAfterTiersCents;
    const discountTotalCents = quote.totalDiscountCents;
    const taxCents = input.taxCents ?? 0;
    const totalCents = quote.totalCents + taxCents;
    const orderNumber =
      input.orderNumber?.trim().toUpperCase() || generateDocNumber("B2B");

    try {
      const order = await this.prismaService.raw.$transaction(async (tx) => {
        const lineDescMap = new Map<number, string>();
        input.lines.forEach((l, idx) => {
          if (l.description && l.description.trim().length > 0) {
            lineDescMap.set(idx, l.description.trim());
          }
        });

        const order = await tx.order.create({
          data: {
            organizationId,
            orderNumber,
            channel: OrderChannel.B2B,
            status: OrderStatus.DRAFT,
            locationId: location.id,
            customerId: customer.id,
            priceBookId: input.priceBookId ?? null,
            externalDealId: input.externalDealId?.trim() || null,
            customerSegment: customer.customerSegment ?? null,
            promoCodes: quote.promoCodes,
            currency: quote.currency,
            subtotalCents,
            discountTotalCents,
            taxCents,
            totalCents,
            paidAmountCents: 0,
            notes: input.notes?.trim() || null,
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
                orderedBaseQty: ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack,
                reservedBaseQty: 0,
                fulfilledBaseQty: 0,
                bonusUnits: ql.bonusUnits,
                unitPriceCents: ql.effectiveUnitPriceCents,
                addonsTotalCents: ql.addonsTotalCents ?? 0,
                discountCents: ql.lineDiscountCents,
                lineTotalCents: ql.finalLineTotalCents,
                pricingSnapshot: {
                  pricingModel: ql.pricingModel,
                  listUnitPriceCents: ql.listUnitPriceCents,
                  tierSubtotalCents: ql.tierSubtotalCents,
                  addonsTotalCents: ql.addonsTotalCents ?? 0,
                  selectedAddons: ql.selectedAddons ?? [],
                  appliedTiers: ql.appliedTiers,
                  appliedDiscounts: ql.appliedDiscounts,
                  bundleBreakdown: ql.bundleBreakdown,
                  parentItemId: ql.parentItemId,
                  pricingInheritedFromParent: ql.pricingInheritedFromParent,
                  variantAttributes: ql.variantAttributes,
                } as unknown as Prisma.InputJsonValue,
                ...(ql.selectedAddons?.length
                  ? {
                      addons: {
                        create: this.buildOrderLineAddonCreates(
                          organizationId,
                          ql.selectedAddons,
                        ),
                      },
                    }
                  : {}),
              })),
            },
          },
          include: {
            location: { select: { id: true, code: true, name: true, type: true } },
            customer: {
              select: {
                id: true,
                code: true,
                name: true,
                companyName: true,
                type: true,
              },
            },
            lines: { include: { addons: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "order.b2b.created",
            resourceType: "Order",
            resourceId: order.id,
            metadata: {
              orderNumber: order.orderNumber,
              customerId: customer.id,
              locationCode: location.code,
              totalCents,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return order;
      });

      this.analyticsService.captureDomainEvent({
        event: "order.created",
        distinctId: tenant.userId,
        organizationId,
        properties: {
          order_id: order.id,
          order_number: order.orderNumber,
          channel: order.channel,
          currency: order.currency,
          total_cents: order.totalCents,
          line_count: order.lines.length,
        },
      });

      return order;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Order number "${orderNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async updateDraftB2bOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: UpdateDraftB2bOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const existing = await this.prismaService.raw.order.findFirst({
      where: { id: orderId, organizationId },
      include: { lines: { include: { addons: true } }, customer: true },
    });
    if (!existing) {
      throw new NotFoundException("Order was not found.");
    }
    if (existing.channel !== OrderChannel.B2B) {
      throw new BadRequestException("Only B2B orders can be edited.");
    }
    if (existing.status !== OrderStatus.DRAFT) {
      throw new BadRequestException(
        `Only DRAFT B2B orders can be edited (current status: ${existing.status}).`,
      );
    }

    const nextLocationId = input.locationId ?? existing.locationId;
    const nextCustomerId = input.customerId ?? existing.customerId;
    if (!nextCustomerId) {
      throw new BadRequestException("B2B orders require a linked customer.");
    }

    const [location, customer] = await Promise.all([
      this.prismaService.raw.location.findFirst({
        where: { id: nextLocationId, organizationId },
      }),
      this.prismaService.raw.customer.findFirst({
        where: { id: nextCustomerId, organizationId },
      }),
    ]);

    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }
    if (!customer || customer.status === CustomerStatus.ARCHIVED) {
      throw new BadRequestException("Customer must exist and not be archived.");
    }

    const linesInput: OrderLineInput[] =
      input.lines ??
      existing.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId,
        servicePlanId: l.servicePlanId,
        overrideUnitPriceCents: l.unitPriceCents,
        description: l.description,
        addonSelections:
          l.addons?.map((a) => ({
            addonOptionId: a.addonOptionId ?? undefined,
            addonGroupId: a.addonGroupId ?? undefined,
            groupCode: a.groupCode,
            optionCode: a.optionCode,
            quantity: a.quantity,
            customNote: a.productionInstructions ?? undefined,
          })) ?? undefined,
      }));

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency: input.currency ?? existing.currency,
      priceBookId:
        input.priceBookId !== undefined ? input.priceBookId : existing.priceBookId,
      customerSegment: customer.customerSegment ?? null,
      externalAccountId:
        customer.externalAccountId ??
        customer.externalCompanyId ??
        customer.externalContactId ??
        null,
      channel: "B2B",
      promoCodes: input.promoCodes ?? existing.promoCodes,
      lines: linesInput.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: l.overrideUnitPriceCents ?? null,
        addonSelections: l.addonSelections,
      })),
    });

    const templateLine = quote.lines.find(
      (ql) => ql.variantKind === ItemVariantKind.TEMPLATE,
    );
    if (templateLine) {
      throw new BadRequestException(
        `Item "${templateLine.sku}" is a product template. Select a concrete variant SKU instead.`,
      );
    }

    const subtotalCents = quote.subtotalAfterTiersCents;
    const discountTotalCents = quote.totalDiscountCents;
    const taxCents = input.taxCents !== undefined ? input.taxCents : existing.taxCents;
    const totalCents = quote.totalCents + taxCents;

    return this.prismaService.raw.$transaction(async (tx) => {
      await tx.orderLine.deleteMany({
        where: { orderId: existing.id, organizationId },
      });

      const lineDescMap = new Map<number, string>();
      linesInput.forEach((l, idx) => {
        if (l.description && l.description.trim().length > 0) {
          lineDescMap.set(idx, l.description.trim());
        }
      });

      const updated = await tx.order.update({
        where: { id: existing.id },
        data: {
          locationId: location.id,
          customerId: customer.id,
          priceBookId:
            input.priceBookId !== undefined
              ? input.priceBookId
              : existing.priceBookId,
          externalDealId:
            input.externalDealId !== undefined
              ? input.externalDealId?.trim() || null
              : existing.externalDealId,
          customerSegment: customer.customerSegment ?? null,
          promoCodes: quote.promoCodes,
          currency: quote.currency,
          subtotalCents,
          discountTotalCents,
          taxCents,
          totalCents,
          notes:
            input.notes !== undefined
              ? input.notes?.trim() || null
              : existing.notes,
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
              orderedBaseQty: ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack,
              reservedBaseQty: 0,
              fulfilledBaseQty: 0,
              bonusUnits: ql.bonusUnits,
              unitPriceCents: ql.effectiveUnitPriceCents,
              addonsTotalCents: ql.addonsTotalCents ?? 0,
              discountCents: ql.lineDiscountCents,
              lineTotalCents: ql.finalLineTotalCents,
              pricingSnapshot: {
                pricingModel: ql.pricingModel,
                listUnitPriceCents: ql.listUnitPriceCents,
                tierSubtotalCents: ql.tierSubtotalCents,
                addonsTotalCents: ql.addonsTotalCents ?? 0,
                selectedAddons: ql.selectedAddons ?? [],
                appliedTiers: ql.appliedTiers,
                appliedDiscounts: ql.appliedDiscounts,
                bundleBreakdown: ql.bundleBreakdown,
                parentItemId: ql.parentItemId,
                pricingInheritedFromParent: ql.pricingInheritedFromParent,
                variantAttributes: ql.variantAttributes,
              } as unknown as Prisma.InputJsonValue,
              ...(ql.selectedAddons?.length
                ? {
                    addons: {
                      create: this.buildOrderLineAddonCreates(
                        organizationId,
                        ql.selectedAddons,
                      ),
                    },
                  }
                : {}),
            })),
          },
        },
        include: {
          location: { select: { id: true, code: true, name: true, type: true } },
          customer: {
            select: {
              id: true,
              code: true,
              name: true,
              companyName: true,
              type: true,
            },
          },
          lines: { include: { addons: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order.b2b.updated",
          resourceType: "Order",
          resourceId: updated.id,
          metadata: {
            orderNumber: updated.orderNumber,
            totalCents,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async confirmB2bOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: ConfirmB2bOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const confirmed = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          location: true,
          customer: true,
          lines: { include: { item: true, addons: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException("Order was not found.");
      }
      if (existing.channel !== OrderChannel.B2B) {
        throw new BadRequestException("Only B2B orders can be confirmed.");
      }
      if (existing.status !== OrderStatus.DRAFT) {
        throw new BadRequestException(
          `Only DRAFT B2B orders can be confirmed (current status: ${existing.status}).`,
        );
      }
      if (existing.location.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException("Order location must be ACTIVE.");
      }

      const now = new Date();
      const claimed = await tx.order.updateMany({
        where: {
          id: existing.id,
          organizationId,
          status: OrderStatus.DRAFT,
        },
        data: {
          status: OrderStatus.CONFIRMED,
          confirmedAt: now,
          confirmedByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Order state changed concurrently. Refresh and retry.",
        );
      }

      // Reserve inventory on confirmation
      for (const line of existing.lines) {
        const reserveTargets = await this.resolveLineStockTargets(
          tx,
          organizationId,
          line.item,
          line.orderedBaseQty,
          line.quantity,
        );

        let totalReservedForLine = 0;
        for (const target of reserveTargets) {
          await this.reserveStockBalance(tx, {
            organizationId,
            itemId: target.itemId,
            locationId: existing.locationId,
            locationCode: existing.location.code,
            baseQty: target.baseQty,
          });
          totalReservedForLine += target.baseQty;
        }

        if (totalReservedForLine > 0) {
          await tx.orderLine.update({
            where: { id: line.id },
            data: { reservedBaseQty: totalReservedForLine },
          });
        }
      }

      let issuedInvoice = null;
      if (input.issueInvoice) {
        const [org, settings] = await Promise.all([
          tx.organization.findUnique({
            where: { id: organizationId },
            select: { id: true, name: true },
          }),
          tx.organizationSettings.findUnique({
            where: { organizationId },
            select: { companyLegalName: true },
          }),
        ]);
        const dueAt = input.invoiceDueAt
          ? new Date(input.invoiceDueAt)
          : new Date(
              now.getTime() +
                (existing.customer?.paymentTermsDays ?? 30) * 86_400_000,
            );
        const invoiceNumber = generateDocNumber("INV");
        issuedInvoice = await tx.salesInvoice.create({
          data: {
            organizationId,
            invoiceNumber,
            orderId: existing.id,
            customerId: existing.customerId,
            status: SalesInvoiceStatus.ISSUED,
            currency: existing.currency,
            subtotalCents: existing.subtotalCents,
            discountTotalCents: existing.discountTotalCents,
            taxCents: existing.taxCents,
            totalCents: existing.totalCents,
            paidAmountCents: 0,
            issuedAt: now,
            dueAt,
            notes: input.invoiceNotes?.trim() || existing.notes,
            customerSnapshot: existing.customer
              ? ({
                  id: existing.customer.id,
                  code: existing.customer.code,
                  type: existing.customer.type,
                  name: existing.customer.name,
                  companyName: existing.customer.companyName,
                  email: existing.customer.email,
                  phone: existing.customer.phone,
                  taxId: existing.customer.taxId,
                  billingAddressLine1: existing.customer.billingAddressLine1,
                  billingAddressLine2: existing.customer.billingAddressLine2,
                  billingCity: existing.customer.billingCity,
                  billingState: existing.customer.billingState,
                  billingPostalCode: existing.customer.billingPostalCode,
                  billingCountry: existing.customer.billingCountry,
                } as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            organizationSnapshot: {
              id: organizationId,
              name: org?.name ?? "Organization",
              companyLegalName:
                settings?.companyLegalName ?? org?.name ?? "Organization",
            } as Prisma.InputJsonValue,
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
            lines: {
              create: existing.lines.map((l) => ({
                organizationId,
                orderLineId: l.id,
                itemId: l.itemId,
                sku: l.sku,
                description: l.description || l.name,
                unitOfMeasure: l.unitOfMeasure,
                quantity: l.quantity,
                unitPriceCents: l.unitPriceCents,
                discountCents: l.discountCents,
                lineTotalCents: l.lineTotalCents,
              })),
            },
          },
          include: { lines: true },
        });
      }

      const confirmed = await tx.order.findFirstOrThrow({
        where: { id: existing.id, organizationId },
        include: {
          location: { select: { id: true, code: true, name: true, type: true } },
          customer: true,
          lines: { include: { addons: true } },
          invoices: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order.b2b.confirmed",
          resourceType: "Order",
          resourceId: existing.id,
          metadata: {
            orderNumber: existing.orderNumber,
            issuedInvoiceNumber: issuedInvoice?.invoiceNumber ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return confirmed;
    });

    this.analyticsService.captureDomainEvent({
      event: "order.confirmed",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        order_id: confirmed.id,
        order_number: confirmed.orderNumber,
        channel: confirmed.channel,
        currency: confirmed.currency,
        total_cents: confirmed.totalCents,
        issued_invoice: (confirmed.invoices?.length ?? 0) > 0,
      },
    });

    void this.temporalService
      ?.startOrderFulfillmentWorkflow({
        organizationId,
        orderId: confirmed.id,
        orderNumber: confirmed.orderNumber,
        channel: confirmed.channel,
        requiresPayment: confirmed.paidAmountCents < confirmed.totalCents,
        triggeredByUserId: tenant.userId,
        triggerSource: "B2B_ORDER_CONFIRMED",
      })
      .catch(() => undefined);

    if (
      confirmed.orderType === OrderType.PREORDER ||
      confirmed.orderType === OrderType.CUSTOM
    ) {
      void this.temporalService
        ?.startPreorderProductionWorkflow({
          organizationId,
          orderId: confirmed.id,
          orderNumber: confirmed.orderNumber,
          locationId: confirmed.locationId,
          triggeredByUserId: tenant.userId,
          triggerSource: "B2B_PREORDER_CONFIRMED",
        })
        .catch(() => undefined);
    }

    return confirmed;
  }

  async fulfillB2bOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: FulfillB2bOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const updated = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          location: true,
          customer: true,
          lines: { include: { item: true, addons: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException("Order was not found.");
      }
      if (existing.channel !== OrderChannel.B2B) {
        throw new BadRequestException("Only B2B orders have a fulfillment step.");
      }
      if (
        existing.status !== OrderStatus.CONFIRMED &&
        existing.status !== OrderStatus.PARTIALLY_FULFILLED
      ) {
        throw new BadRequestException(
          `Only CONFIRMED or PARTIALLY_FULFILLED orders can be fulfilled (current status: ${existing.status}).`,
        );
      }

      const lineById = new Map(existing.lines.map((l) => [l.id, l]));
      const fulfillRequests =
        input.lines && input.lines.length > 0
          ? input.lines
          : existing.lines
              .filter((l) => l.quantity - l.fulfilledQty > 0)
              .map((l) => ({
                orderLineId: l.id,
                quantity: l.quantity - l.fulfilledQty,
              }));

      if (fulfillRequests.length === 0) {
        throw new BadRequestException("No remaining quantities to fulfill.");
      }

      for (const req of fulfillRequests) {
        const orderLine = lineById.get(req.orderLineId);
        if (!orderLine) {
          throw new NotFoundException(
            `Order line "${req.orderLineId}" was not found on this order.`,
          );
        }
        const remainingQty = orderLine.quantity - orderLine.fulfilledQty;
        if (req.quantity < 1 || req.quantity > remainingQty) {
          throw new BadRequestException(
            `Fulfillment quantity (${req.quantity}) for SKU "${orderLine.sku}" must be between 1 and ${remainingQty}.`,
          );
        }

        const remainingBaseQty = Math.max(
          0,
          orderLine.orderedBaseQty - orderLine.fulfilledBaseQty,
        );
        const fulfillBaseQty =
          req.quantity === remainingQty
            ? remainingBaseQty
            : req.quantity * orderLine.unitsPerPack;
        const releaseReserved = Math.min(orderLine.reservedBaseQty, fulfillBaseQty);

        const targets = await this.resolveLineStockTargets(
          tx,
          organizationId,
          orderLine.item,
          fulfillBaseQty,
          req.quantity,
        );

        let remainingReserveToRelease = releaseReserved;
        for (const target of targets) {
          const releaseForTarget = Math.min(
            remainingReserveToRelease,
            target.baseQty,
          );
          remainingReserveToRelease -= releaseForTarget;

          await this.deductStockBalance(tx, {
            organizationId,
            itemId: target.itemId,
            locationId: existing.locationId,
            locationCode: existing.location.code,
            baseQty: target.baseQty,
            releaseReservedQty: releaseForTarget,
            referenceType: "Order",
            referenceId: existing.id,
            reason: `B2B fulfillment ${existing.orderNumber}`,
            actorUserId: tenant.userId,
          });
        }

        if (!orderLine.isCustom && orderLine.addons?.length) {
          for (const addon of orderLine.addons) {
            if (!addon.componentItemId || addon.componentBaseQtyPerUnit <= 0) {
              continue;
            }
            const compItem = await tx.item.findFirst({
              where: { id: addon.componentItemId, organizationId },
              select: { id: true, trackInventory: true },
            });
            if (!compItem?.trackInventory) {
              continue;
            }
            const addonBaseQty = addon.componentBaseQtyPerUnit * fulfillBaseQty;
            if (addonBaseQty > 0) {
              await this.deductStockBalance(tx, {
                organizationId,
                itemId: addon.componentItemId,
                locationId: existing.locationId,
                locationCode: existing.location.code,
                baseQty: addonBaseQty,
                releaseReservedQty: 0,
                referenceType: "Order",
                referenceId: existing.id,
                reason: `B2B fulfillment ${existing.orderNumber} (addon ${addon.optionCode})`,
                actorUserId: tenant.userId,
              });
            }
          }
        }

        await tx.orderLine.update({
          where: { id: orderLine.id },
          data: {
            fulfilledQty: orderLine.fulfilledQty + req.quantity,
            fulfilledBaseQty: orderLine.fulfilledBaseQty + fulfillBaseQty,
            reservedBaseQty: Math.max(0, orderLine.reservedBaseQty - releaseReserved),
          },
        });
      }

      const refreshedLines = await tx.orderLine.findMany({
        where: { orderId: existing.id, organizationId },
      });
      const allFulfilled = refreshedLines.every(
        (l) => l.fulfilledQty >= l.quantity,
      );
      const now = new Date();
      const nextStatus = allFulfilled
        ? existing.paidAmountCents >= existing.totalCents
          ? OrderStatus.COMPLETED
          : OrderStatus.FULFILLED
        : OrderStatus.PARTIALLY_FULFILLED;

      const updated = await tx.order.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          ...(allFulfilled
            ? {
                fulfilledAt: now,
                fulfilledByUserId: tenant.userId,
                ...(nextStatus === OrderStatus.COMPLETED
                  ? { completedAt: now }
                  : {}),
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
        include: {
          location: { select: { id: true, code: true, name: true, type: true } },
          customer: true,
          lines: { include: { addons: true } },
          invoices: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order.b2b.fulfilled",
          resourceType: "Order",
          resourceId: existing.id,
          metadata: {
            orderNumber: existing.orderNumber,
            status: nextStatus,
            notes: input.notes ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });

    this.analyticsService.captureDomainEvent({
      event: "order.fulfilled",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        order_id: updated.id,
        order_number: updated.orderNumber,
        status: updated.status,
        channel: updated.channel,
        total_cents: updated.totalCents,
      },
    });

    return updated;
  }

  async cancelB2bOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const cancelled = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          lines: { include: { item: true } },
          invoices: { where: { status: { not: SalesInvoiceStatus.VOID } } },
        },
      });

      if (!existing) {
        throw new NotFoundException("Order was not found.");
      }
      if (
        existing.status !== OrderStatus.DRAFT &&
        existing.status !== OrderStatus.CONFIRMED
      ) {
        throw new BadRequestException(
          `Only DRAFT or CONFIRMED orders can be cancelled (current status: ${existing.status}).`,
        );
      }
      if (existing.paidAmountCents > 0) {
        throw new BadRequestException(
          "Cannot cancel an order that already has recorded payments.",
        );
      }

      const claimed = await tx.order.updateMany({
        where: {
          id: existing.id,
          organizationId,
          status: existing.status,
        },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: reason?.trim() || null,
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Order state changed concurrently. Refresh and retry.",
        );
      }

      // Release reserved stock if any
      for (const line of existing.lines) {
        if (line.reservedBaseQty > 0) {
          const targets = await this.resolveLineStockTargets(
            tx,
            organizationId,
            line.item,
            line.reservedBaseQty,
            line.quantity,
          );
          let toRelease = line.reservedBaseQty;
          for (const target of targets) {
            const chunk = Math.min(toRelease, target.baseQty);
            toRelease -= chunk;
            if (chunk > 0) {
              const bal = await tx.stockBalance.findUnique({
                where: {
                  organizationId_itemId_locationId: {
                    organizationId,
                    itemId: target.itemId,
                    locationId: existing.locationId,
                  },
                },
              });
              if (bal) {
                await tx.stockBalance.update({
                  where: { id: bal.id },
                  data: { reservedQty: Math.max(0, bal.reservedQty - chunk) },
                });
              }
            }
          }
          await tx.orderLine.update({
            where: { id: line.id },
            data: { reservedBaseQty: 0 },
          });
        }
      }

      // Void any unpaid draft/issued invoices attached to this cancelled order
      if (existing.invoices.length > 0) {
        await tx.salesInvoice.updateMany({
          where: {
            orderId: existing.id,
            organizationId,
            paidAmountCents: 0,
            status: { not: SalesInvoiceStatus.VOID },
          },
          data: {
            status: SalesInvoiceStatus.VOID,
            voidedAt: new Date(),
            voidReason: reason?.trim() || "Order cancelled",
            updatedByUserId: tenant.userId,
          },
        });
      }

      const cancelled = await tx.order.findFirstOrThrow({
        where: { id: existing.id, organizationId },
        include: {
          location: { select: { id: true, code: true, name: true, type: true } },
          customer: true,
          lines: { include: { addons: true } },
          invoices: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order.b2b.cancelled",
          resourceType: "Order",
          resourceId: existing.id,
          metadata: {
            orderNumber: existing.orderNumber,
            previousStatus: existing.status,
            ...(reason ? { reason } : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return cancelled;
    });

    this.analyticsService.captureDomainEvent({
      event: "order.cancelled",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        order_id: cancelled.id,
        order_number: cancelled.orderNumber,
        channel: cancelled.channel,
        total_cents: cancelled.totalCents,
      },
    });

    return cancelled;
  }

  private async consumeHeldOrderInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      heldOrderId: string;
      resumedIntoOrderId: string;
      resumedIntoOrderNumber: string;
      actorUserId: string;
      deviceLocationId: string | null;
    },
  ) {
    const held = await tx.order.findFirst({
      where: {
        id: params.heldOrderId,
        organizationId: params.organizationId,
      },
    });
    if (!held) {
      throw new NotFoundException("Held POS order was not found.");
    }
    if (held.channel !== OrderChannel.POS || held.status !== OrderStatus.DRAFT) {
      throw new BadRequestException(
        `Held order "${held.orderNumber}" cannot be resumed (status: ${held.status}).`,
      );
    }
    if (params.deviceLocationId && held.locationId !== params.deviceLocationId) {
      throw new ForbiddenException(
        "This device is initialized to a different branch and cannot resume this held order.",
      );
    }

    await tx.order.update({
      where: { id: held.id },
      data: {
        status: OrderStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelReason: `Resumed into POS checkout ${params.resumedIntoOrderNumber}`,
        metadata: {
          resumedIntoOrderId: params.resumedIntoOrderId,
          resumedIntoOrderNumber: params.resumedIntoOrderNumber,
        } as Prisma.InputJsonValue,
        updatedByUserId: params.actorUserId,
      },
    });
  }

  async holdPosOrder(
    tenant: AuthenticatedOrganization,
    input: HoldPosOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (tenant.deviceLocationId && input.locationId !== tenant.deviceLocationId) {
      throw new ForbiddenException(
        "This device is initialized to a different branch and cannot hold POS orders for this location.",
      );
    }

    const [location, customer, settings] = await Promise.all([
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
      }),
      input.customerId
        ? this.prismaService.raw.customer.findFirst({
            where: { id: input.customerId, organizationId },
          })
        : Promise.resolve(null),
      this.prismaService.raw.organizationSettings.findUnique({
        where: { organizationId },
        select: { defaultCurrency: true },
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
        "Cannot link an archived customer to a held POS order.",
      );
    }

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency: input.currency ?? customer?.currency ?? settings?.defaultCurrency,
      priceBookId: input.priceBookId ?? null,
      customerSegment: customer?.customerSegment ?? null,
      externalAccountId:
        customer?.externalAccountId ??
        customer?.externalCompanyId ??
        customer?.externalContactId ??
        null,
      channel: "POS",
      promoCodes: input.promoCodes,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: l.overrideUnitPriceCents ?? null,
        addonSelections: l.addonSelections,
      })),
    });

    const templateLine = quote.lines.find(
      (ql) => ql.variantKind === ItemVariantKind.TEMPLATE,
    );
    if (templateLine) {
      throw new BadRequestException(
        `Item "${templateLine.sku}" is a product template. Select a concrete variant SKU instead.`,
      );
    }

    const subtotalCents = quote.subtotalAfterTiersCents;
    const discountTotalCents = quote.totalDiscountCents;
    const taxCents = input.taxCents ?? 0;
    const totalCents = quote.totalCents + taxCents;
    const orderNumber =
      input.orderNumber?.trim().toUpperCase() || generateDocNumber("HOLD");

    const lineDescMap = new Map<number, string>();
    input.lines.forEach((l, idx) => {
      if (l.description && l.description.trim().length > 0) {
        lineDescMap.set(idx, l.description.trim());
      }
    });

    try {
      return await this.prismaService.raw.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            organizationId,
            orderNumber,
            channel: OrderChannel.POS,
            status: OrderStatus.DRAFT,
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
            paidAmountCents: 0,
            notes: input.notes?.trim() || null,
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
            lines: {
              create: quote.lines.map((ql, idx) => {
                const orderedBaseQty =
                  ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack;
                return {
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
                  orderedBaseQty,
                  reservedBaseQty: 0,
                  fulfilledBaseQty: 0,
                  bonusUnits: ql.bonusUnits,
                  unitPriceCents: ql.effectiveUnitPriceCents,
                  addonsTotalCents: ql.addonsTotalCents ?? 0,
                  discountCents: ql.lineDiscountCents,
                  lineTotalCents: ql.finalLineTotalCents,
                  pricingSnapshot: {
                    pricingModel: ql.pricingModel,
                    listUnitPriceCents: ql.listUnitPriceCents,
                    tierSubtotalCents: ql.tierSubtotalCents,
                    addonsTotalCents: ql.addonsTotalCents ?? 0,
                    selectedAddons: ql.selectedAddons ?? [],
                    appliedTiers: ql.appliedTiers,
                    appliedDiscounts: ql.appliedDiscounts,
                    bundleBreakdown: ql.bundleBreakdown,
                    parentItemId: ql.parentItemId,
                    pricingInheritedFromParent: ql.pricingInheritedFromParent,
                    variantAttributes: ql.variantAttributes,
                  } as unknown as Prisma.InputJsonValue,
                  ...(ql.selectedAddons?.length
                    ? {
                        addons: {
                          create: this.buildOrderLineAddonCreates(
                            organizationId,
                            ql.selectedAddons,
                          ),
                        },
                      }
                    : {}),
                };
              }),
            },
          },
          include: {
            location: { select: { id: true, code: true, name: true, type: true } },
            customer: {
              select: {
                id: true,
                code: true,
                name: true,
                companyName: true,
                email: true,
                phone: true,
                type: true,
              },
            },
            lines: { include: { addons: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "order.pos.held",
            resourceType: "Order",
            resourceId: order.id,
            metadata: {
              orderNumber: order.orderNumber,
              locationCode: location.code,
              customerId: customer?.id ?? null,
              totalCents,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return order;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Order number "${orderNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async updateHeldPosOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: HoldPosOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (tenant.deviceLocationId && input.locationId !== tenant.deviceLocationId) {
      throw new ForbiddenException(
        "This device is initialized to a different branch and cannot update this held order.",
      );
    }

    const existing = await this.prismaService.raw.order.findFirst({
      where: { id: orderId, organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Held POS order was not found.");
    }
    if (
      existing.channel !== OrderChannel.POS ||
      existing.status !== OrderStatus.DRAFT
    ) {
      throw new BadRequestException(
        `Only DRAFT POS orders can be updated via hold endpoint (current status: ${existing.status}).`,
      );
    }
    if (
      tenant.deviceLocationId &&
      existing.locationId !== tenant.deviceLocationId
    ) {
      throw new ForbiddenException(
        "This device is initialized to a different branch.",
      );
    }

    const [location, customer, settings] = await Promise.all([
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
      }),
      input.customerId
        ? this.prismaService.raw.customer.findFirst({
            where: { id: input.customerId, organizationId },
          })
        : Promise.resolve(null),
      this.prismaService.raw.organizationSettings.findUnique({
        where: { organizationId },
        select: { defaultCurrency: true },
      }),
    ]);

    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }
    if (input.customerId && !customer) {
      throw new NotFoundException("Customer was not found.");
    }

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency: input.currency ?? customer?.currency ?? settings?.defaultCurrency,
      priceBookId: input.priceBookId ?? null,
      customerSegment: customer?.customerSegment ?? null,
      externalAccountId:
        customer?.externalAccountId ??
        customer?.externalCompanyId ??
        customer?.externalContactId ??
        null,
      channel: "POS",
      promoCodes: input.promoCodes,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: l.overrideUnitPriceCents ?? null,
        addonSelections: l.addonSelections,
      })),
    });

    const templateLine = quote.lines.find(
      (ql) => ql.variantKind === ItemVariantKind.TEMPLATE,
    );
    if (templateLine) {
      throw new BadRequestException(
        `Item "${templateLine.sku}" is a product template. Select a concrete variant SKU instead.`,
      );
    }

    const subtotalCents = quote.subtotalAfterTiersCents;
    const discountTotalCents = quote.totalDiscountCents;
    const taxCents = input.taxCents ?? 0;
    const totalCents = quote.totalCents + taxCents;

    const lineDescMap = new Map<number, string>();
    input.lines.forEach((l, idx) => {
      if (l.description && l.description.trim().length > 0) {
        lineDescMap.set(idx, l.description.trim());
      }
    });

    return this.prismaService.raw.$transaction(async (tx) => {
      await tx.orderLine.deleteMany({
        where: { orderId: existing.id, organizationId },
      });

      const updated = await tx.order.update({
        where: { id: existing.id },
        data: {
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
          notes: input.notes?.trim() || null,
          updatedByUserId: tenant.userId,
          lines: {
            create: quote.lines.map((ql, idx) => {
              const orderedBaseQty =
                ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack;
              return {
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
                orderedBaseQty,
                reservedBaseQty: 0,
                fulfilledBaseQty: 0,
                bonusUnits: ql.bonusUnits,
                unitPriceCents: ql.effectiveUnitPriceCents,
                addonsTotalCents: ql.addonsTotalCents ?? 0,
                discountCents: ql.lineDiscountCents,
                lineTotalCents: ql.finalLineTotalCents,
                pricingSnapshot: {
                  pricingModel: ql.pricingModel,
                  listUnitPriceCents: ql.listUnitPriceCents,
                  tierSubtotalCents: ql.tierSubtotalCents,
                  addonsTotalCents: ql.addonsTotalCents ?? 0,
                  selectedAddons: ql.selectedAddons ?? [],
                  appliedTiers: ql.appliedTiers,
                  appliedDiscounts: ql.appliedDiscounts,
                  bundleBreakdown: ql.bundleBreakdown,
                  parentItemId: ql.parentItemId,
                  pricingInheritedFromParent: ql.pricingInheritedFromParent,
                  variantAttributes: ql.variantAttributes,
                } as unknown as Prisma.InputJsonValue,
                ...(ql.selectedAddons?.length
                  ? {
                      addons: {
                        create: this.buildOrderLineAddonCreates(
                          organizationId,
                          ql.selectedAddons,
                        ),
                      },
                    }
                  : {}),
              };
            }),
          },
        },
        include: {
          location: { select: { id: true, code: true, name: true, type: true } },
          customer: {
            select: {
              id: true,
              code: true,
              name: true,
              companyName: true,
              email: true,
              phone: true,
              type: true,
            },
          },
          lines: { include: { addons: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order.pos.hold_updated",
          resourceType: "Order",
          resourceId: existing.id,
          metadata: {
            orderNumber: existing.orderNumber,
            locationCode: location.code,
            customerId: customer?.id ?? null,
            totalCents,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async listOrders(tenant: AuthenticatedOrganization, query: ListOrdersQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.scoped.order.findMany({
      where: {
        ...(query.channel ? { channel: query.channel } : {}),
        ...(query.orderType ? { orderType: query.orderType } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(search
          ? {
              OR: [
                { orderNumber: { contains: search, mode: "insensitive" } },
                {
                  customer: {
                    name: { contains: search, mode: "insensitive" },
                  },
                },
                {
                  customer: {
                    companyName: { contains: search, mode: "insensitive" },
                  },
                },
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
            type: true,
          },
        },
        lines: {
          include: { addons: true },
          orderBy: { createdAt: "asc" },
        },
        fulfillment: {
          select: {
            id: true,
            fulfillmentNumber: true,
            type: true,
            status: true,
            scheduledFulfillmentAt: true,
            depositRequiredCents: true,
            depositStatus: true,
            readyAt: true,
            handoffConfirmedAt: true,
            pickupInstructions: true,
            preparationNotes: true,
          },
        },
        productionBatches: {
          where: { status: { not: "CANCELLED" } },
          select: {
            id: true,
            batchNumber: true,
            orderLineId: true,
            status: true,
            plannedOutputQty: true,
            actualOutputQty: true,
            completedAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
        payments: {
          where: { status: CustomerPaymentStatus.COMPLETED },
          select: {
            id: true,
            method: true,
            status: true,
            amountAppliedCents: true,
            reference: true,
            notes: true,
            receivedAt: true,
          },
          orderBy: { receivedAt: "desc" },
        },
        paymentTransactions: {
          where: { status: "SUCCEEDED" },
          select: {
            id: true,
            provider: true,
            status: true,
            amountCents: true,
            customerPaymentId: true,
          },
          orderBy: { createdAt: "desc" },
        },
        _count: {
          select: { lines: true, invoices: true, payments: true, receipts: true },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const rawItems = hasMore ? records.slice(0, take) : records;
    const items = rawItems.map((order) => ({
      ...order,
      paymentMethod: resolveOrderPaymentMethod(order) ?? "CASH",
    }));
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async getSalesSummary(
    tenant: AuthenticatedOrganization,
    query: SalesSummaryQuery = {},
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const period: SalesSummaryPeriod = query.period ?? "today";
    const now = new Date();

    const settings = await (
      this.prismaService.raw as any
    ).organizationSettings?.findUnique?.({
      where: { organizationId },
      select: { timezone: true, defaultCurrency: true },
    });

    const { fromDate, timezone } = resolveSalesPeriodStart(
      now,
      period,
      settings?.timezone,
    );

    const [locations, orders] = await Promise.all([
      this.prismaService.raw.location.findMany({
        where: {
          organizationId,
          status: { not: LocationStatus.ARCHIVED },
          ...(query.locationId ? { id: query.locationId } : {}),
        },
        select: {
          id: true,
          code: true,
          name: true,
          type: true,
          status: true,
          isDefault: true,
        },
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      }),
      this.prismaService.scoped.order.findMany({
        where: {
          ...(query.locationId ? { locationId: query.locationId } : {}),
          ...(query.channel ? { channel: query.channel } : {}),
          createdAt: { gte: fromDate, lte: now },
        },
        select: {
          id: true,
          locationId: true,
          channel: true,
          status: true,
          currency: true,
          totalCents: true,
          paidAmountCents: true,
          metadata: true,
          createdAt: true,
          location: { select: { id: true, code: true, name: true, type: true } },
          payments: {
            where: { status: CustomerPaymentStatus.COMPLETED },
            select: {
              id: true,
              method: true,
              status: true,
              amountAppliedCents: true,
              reference: true,
              notes: true,
            },
          },
          paymentTransactions: {
            where: { status: "SUCCEEDED" },
            select: {
              id: true,
              provider: true,
              status: true,
              amountCents: true,
              customerPaymentId: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    type MutableBranchAcc = {
      locationId: string;
      locationCode: string;
      locationName: string;
      locationType: string;
      status: string;
      currency: string;
      orderCount: number;
      cancelledOrderCount: number;
      totalSalesCents: number;
      paidSalesCents: number;
      mpesaCents: number;
      cashCents: number;
      cardCents: number;
      otherCents: number;
      mpesaOrderCount: number;
      cashOrderCount: number;
      cardOrderCount: number;
      lastOrderAt: string | null;
    };

    const defaultCurrency =
      settings?.defaultCurrency ||
      orders.find((o) => Boolean(o.currency))?.currency ||
      "KES";

    const branchMap = new Map<string, MutableBranchAcc>();
    for (const loc of locations) {
      branchMap.set(loc.id, {
        locationId: loc.id,
        locationCode: loc.code,
        locationName: loc.name,
        locationType: loc.type,
        status: loc.status,
        currency: defaultCurrency,
        orderCount: 0,
        cancelledOrderCount: 0,
        totalSalesCents: 0,
        paidSalesCents: 0,
        mpesaCents: 0,
        cashCents: 0,
        cardCents: 0,
        otherCents: 0,
        mpesaOrderCount: 0,
        cashOrderCount: 0,
        cardOrderCount: 0,
        lastOrderAt: null,
      });
    }

    let orgOrderCount = 0;
    let orgCancelledCount = 0;
    let orgTotalSalesCents = 0;
    let orgPaidSalesCents = 0;
    let orgMpesaCents = 0;
    let orgCashCents = 0;
    let orgCardCents = 0;
    let orgOtherCents = 0;
    let orgMpesaOrders = 0;
    let orgCashOrders = 0;
    let orgCardOrders = 0;

    for (const order of orders) {
      const locId = order.locationId;
      let acc = branchMap.get(locId);
      if (!acc) {
        acc = {
          locationId: locId,
          locationCode: order.location?.code ?? locId,
          locationName: order.location?.name ?? locId,
          locationType: order.location?.type ?? "RETAIL_STORE",
          status: "ACTIVE",
          currency: order.currency || defaultCurrency,
          orderCount: 0,
          cancelledOrderCount: 0,
          totalSalesCents: 0,
          paidSalesCents: 0,
          mpesaCents: 0,
          cashCents: 0,
          cardCents: 0,
          otherCents: 0,
          mpesaOrderCount: 0,
          cashOrderCount: 0,
          cardOrderCount: 0,
          lastOrderAt: null,
        };
        branchMap.set(locId, acc);
      }

      if (order.status === OrderStatus.DRAFT) {
        continue;
      }
      if (order.status === OrderStatus.CANCELLED) {
        acc.cancelledOrderCount++;
        orgCancelledCount++;
        continue;
      }

      const orderTotalCents = order.totalCents ?? 0;
      const orderPaidCents = order.paidAmountCents ?? 0;
      const createdAtIso =
        order.createdAt instanceof Date
          ? order.createdAt.toISOString()
          : new Date(order.createdAt).toISOString();

      acc.orderCount++;
      acc.totalSalesCents += orderTotalCents;
      acc.paidSalesCents += orderPaidCents;
      if (order.currency) {
        acc.currency = order.currency;
      }
      if (!acc.lastOrderAt || createdAtIso > acc.lastOrderAt) {
        acc.lastOrderAt = createdAtIso;
      }

      orgOrderCount++;
      orgTotalSalesCents += orderTotalCents;
      orgPaidSalesCents += orderPaidCents;

      let orderMpesa = 0;
      let orderCash = 0;
      let orderCard = 0;
      let orderOther = 0;

      const completedPayments = (order.payments ?? []).filter(
        (p) => !p.status || p.status === CustomerPaymentStatus.COMPLETED,
      );
      for (const p of completedPayments) {
        const amt = p.amountAppliedCents ?? 0;
        if (amt <= 0) continue;
        if (p.method === PaymentMethod.MPESA) {
          orderMpesa += amt;
        } else if (isCardPaymentSignal(p.reference, p.notes, order.metadata)) {
          orderCard += amt;
        } else {
          orderCash += amt;
        }
      }

      const unlinkedSucceededTxs = (order.paymentTransactions ?? []).filter(
        (t) =>
          (!t.status || t.status === "SUCCEEDED") && !t.customerPaymentId,
      );
      for (const tx of unlinkedSucceededTxs) {
        if ((tx.amountCents ?? 0) > 0 && tx.provider === "MPESA") {
          orderMpesa += tx.amountCents;
        }
      }

      const attributedSum = orderMpesa + orderCash + orderCard;
      const fallbackAmount = orderPaidCents > 0 ? orderPaidCents : orderTotalCents;
      if (attributedSum === 0 && fallbackAmount > 0) {
        const inferred = resolveOrderPaymentMethod(order);
        if (inferred === "MPESA") {
          orderMpesa += fallbackAmount;
        } else if (inferred === "CARD") {
          orderCard += fallbackAmount;
        } else if (inferred === "CASH" || order.channel === OrderChannel.POS) {
          orderCash += fallbackAmount;
        } else {
          orderOther += fallbackAmount;
        }
      } else if (orderTotalCents > attributedSum && orderPaidCents >= attributedSum) {
        const unpaidRemainder = Math.max(0, orderTotalCents - attributedSum);
        if (unpaidRemainder > 0) {
          orderOther += unpaidRemainder;
        }
      }

      acc.mpesaCents += orderMpesa;
      acc.cashCents += orderCash;
      acc.cardCents += orderCard;
      acc.otherCents += orderOther;
      if (orderMpesa > 0) {
        acc.mpesaOrderCount++;
        orgMpesaOrders++;
      }
      if (orderCash > 0) {
        acc.cashOrderCount++;
        orgCashOrders++;
      }
      if (orderCard > 0) {
        acc.cardOrderCount++;
        orgCardOrders++;
      }

      orgMpesaCents += orderMpesa;
      orgCashCents += orderCash;
      orgCardCents += orderCard;
      orgOtherCents += orderOther;
    }

    const branches = Array.from(branchMap.values())
      .map((b) => ({
        locationId: b.locationId,
        locationCode: b.locationCode,
        locationName: b.locationName,
        locationType: b.locationType,
        status: b.status,
        currency: b.currency,
        orderCount: b.orderCount,
        cancelledOrderCount: b.cancelledOrderCount,
        totalSalesCents: b.totalSalesCents,
        paidSalesCents: b.paidSalesCents,
        averageOrderCents:
          b.orderCount > 0 ? Math.round(b.totalSalesCents / b.orderCount) : 0,
        channelSplit: {
          mpesaCents: b.mpesaCents,
          cashCents: b.cashCents,
          cardCents: b.cardCents,
          otherCents: b.otherCents,
          mpesaOrderCount: b.mpesaOrderCount,
          cashOrderCount: b.cashOrderCount,
          cardOrderCount: b.cardOrderCount,
        },
        lastOrderAt: b.lastOrderAt,
      }))
      .sort(
        (a, b) =>
          b.totalSalesCents - a.totalSalesCents ||
          a.locationName.localeCompare(b.locationName),
      );

    return {
      organizationId,
      period,
      timezone,
      fromAt: fromDate.toISOString(),
      toAt: now.toISOString(),
      currency: defaultCurrency,
      totals: {
        orderCount: orgOrderCount,
        cancelledOrderCount: orgCancelledCount,
        branchCount: branches.length,
        activeBranchCount: branches.filter((b) => b.orderCount > 0).length,
        totalSalesCents: orgTotalSalesCents,
        paidSalesCents: orgPaidSalesCents,
        averageOrderCents:
          orgOrderCount > 0 ? Math.round(orgTotalSalesCents / orgOrderCount) : 0,
        channelSplit: {
          mpesaCents: orgMpesaCents,
          cashCents: orgCashCents,
          cardCents: orgCardCents,
          otherCents: orgOtherCents,
          mpesaOrderCount: orgMpesaOrders,
          cashOrderCount: orgCashOrders,
          cardOrderCount: orgCardOrders,
        },
      },
      branches,
    };
  }

  async getOrder(tenant: AuthenticatedOrganization, orderId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const order = await this.prismaService.scoped.order.findUnique({
      where: { id: orderId },
      include: {
        location: { select: { id: true, code: true, name: true, type: true } },
        customer: true,
        lines: { include: { addons: { orderBy: { createdAt: "asc" } } } },
        fulfillment: true,
        productionBatches: {
          where: { status: { not: "CANCELLED" } },
          include: {
            addons: { orderBy: { createdAt: "asc" } },
          },
          orderBy: { createdAt: "asc" },
        },
        invoices: {
          orderBy: { createdAt: "desc" },
        },
        payments: {
          orderBy: { receivedAt: "desc" },
          include: { receipt: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order was not found.");
    }

    return order;
  }

  async reserveOrderStockInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      orderId: string;
    },
  ): Promise<boolean> {
    const order = await tx.order.findFirst({
      where: { id: params.orderId, organizationId: params.organizationId },
      include: {
        location: { select: { id: true, code: true, status: true } },
        lines: { include: { item: true } },
      },
    });
    if (!order) {
      throw new NotFoundException("Order was not found.");
    }
    if (order.location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Order location must be ACTIVE.");
    }

    let reservedAny = false;
    for (const line of order.lines) {
      const remainingToReserve = Math.max(
        0,
        line.orderedBaseQty - line.fulfilledBaseQty - line.reservedBaseQty,
      );
      if (remainingToReserve <= 0) {
        continue;
      }

      const targets = await this.resolveLineStockTargets(
        tx,
        params.organizationId,
        line.item,
        remainingToReserve,
        Math.max(1, line.quantity - line.fulfilledQty),
      );

      let totalReservedForLine = 0;
      for (const target of targets) {
        await this.reserveStockBalance(tx, {
          organizationId: params.organizationId,
          itemId: target.itemId,
          locationId: order.locationId,
          locationCode: order.location.code,
          baseQty: target.baseQty,
        });
        totalReservedForLine += target.baseQty;
      }

      if (totalReservedForLine > 0) {
        reservedAny = true;
        await tx.orderLine.update({
          where: { id: line.id },
          data: { reservedBaseQty: line.reservedBaseQty + totalReservedForLine },
        });
      }
    }

    return reservedAny;
  }

  async deductOrderStockInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      orderId: string;
      actorUserId: string;
      reason: string;
    },
  ): Promise<void> {
    const order = await tx.order.findFirst({
      where: { id: params.orderId, organizationId: params.organizationId },
      include: {
        location: { select: { id: true, code: true } },
        lines: { include: { item: true } },
      },
    });
    if (!order) {
      throw new NotFoundException("Order was not found.");
    }

    for (const line of order.lines) {
      const remainingBaseQty = Math.max(
        0,
        line.orderedBaseQty - line.fulfilledBaseQty,
      );
      const remainingLineQty = Math.max(0, line.quantity - line.fulfilledQty);
      if (remainingBaseQty <= 0 && remainingLineQty <= 0) {
        continue;
      }

      const releaseReserved = Math.min(line.reservedBaseQty, remainingBaseQty);
      const targets = await this.resolveLineStockTargets(
        tx,
        params.organizationId,
        line.item,
        remainingBaseQty,
        Math.max(1, remainingLineQty),
      );

      let remainingReserveToRelease = releaseReserved;
      for (const target of targets) {
        const releaseForTarget = Math.min(
          remainingReserveToRelease,
          target.baseQty,
        );
        remainingReserveToRelease -= releaseForTarget;

        await this.deductStockBalance(tx, {
          organizationId: params.organizationId,
          itemId: target.itemId,
          locationId: order.locationId,
          locationCode: order.location.code,
          baseQty: target.baseQty,
          releaseReservedQty: releaseForTarget,
          referenceType: "Order",
          referenceId: order.id,
          reason: params.reason,
          actorUserId: params.actorUserId,
        });
      }

      await tx.orderLine.update({
        where: { id: line.id },
        data: {
          fulfilledQty: line.quantity,
          fulfilledBaseQty: line.orderedBaseQty,
          reservedBaseQty: 0,
        },
      });
    }
  }

  async releaseOrderStockInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      orderId: string;
    },
  ): Promise<void> {
    const order = await tx.order.findFirst({
      where: { id: params.orderId, organizationId: params.organizationId },
      include: {
        lines: { include: { item: true } },
      },
    });
    if (!order) {
      return;
    }

    for (const line of order.lines) {
      if (line.reservedBaseQty <= 0) {
        continue;
      }
      const targets = await this.resolveLineStockTargets(
        tx,
        params.organizationId,
        line.item,
        line.reservedBaseQty,
        Math.max(1, line.quantity - line.fulfilledQty),
      );
      let toRelease = line.reservedBaseQty;
      for (const target of targets) {
        const chunk = Math.min(toRelease, target.baseQty);
        toRelease -= chunk;
        if (chunk > 0) {
          const bal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId: params.organizationId,
                itemId: target.itemId,
                locationId: order.locationId,
              },
            },
          });
          if (bal) {
            await tx.stockBalance.update({
              where: { id: bal.id },
              data: { reservedQty: Math.max(0, bal.reservedQty - chunk) },
            });
          }
        }
      }
      await tx.orderLine.update({
        where: { id: line.id },
        data: { reservedBaseQty: 0 },
      });
    }
  }

  private async collectDeductionRequirements(
    tx: Prisma.TransactionClient,
    organizationId: string,
    quotedLines: CalculatedQuoteLine[],
  ): Promise<StockDeductionRequirement[]> {
    const merged = new Map<string, StockDeductionRequirement>();

    for (const ql of quotedLines) {
      const item = await tx.item.findFirst({
        where: { id: ql.itemId, organizationId },
      });
      if (!item || item.status === ItemStatus.ARCHIVED) {
        throw new BadRequestException(
          `Item "${ql.sku}" does not exist or is archived.`,
        );
      }

      const totalBaseQty = ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack;
      const targets = await this.resolveLineStockTargets(
        tx,
        organizationId,
        item,
        totalBaseQty,
        ql.quantity,
      );

      for (const t of targets) {
        const prev = merged.get(t.itemId);
        if (prev) {
          prev.baseQty += t.baseQty;
        } else {
          merged.set(t.itemId, { ...t });
        }
      }

      for (const addon of ql.selectedAddons ?? []) {
        if (!addon.componentItemId || addon.totalComponentBaseQty <= 0) {
          continue;
        }
        const compItem = await tx.item.findFirst({
          where: { id: addon.componentItemId, organizationId },
          select: { id: true, sku: true, status: true, trackInventory: true },
        });
        if (!compItem || compItem.status === ItemStatus.ARCHIVED) {
          throw new BadRequestException(
            `Addon component SKU "${addon.componentItemSku ?? addon.componentItemId}" does not exist or is archived.`,
          );
        }
        if (!compItem.trackInventory) {
          continue;
        }
        const prev = merged.get(compItem.id);
        if (prev) {
          prev.baseQty += addon.totalComponentBaseQty;
        } else {
          merged.set(compItem.id, {
            itemId: compItem.id,
            sku: compItem.sku,
            baseQty: addon.totalComponentBaseQty,
          });
        }
      }
    }

    return Array.from(merged.values());
  }

  private buildOrderLineAddonCreates(
    organizationId: string,
    selectedAddons: ResolvedSelectedAddon[],
  ) {
    return selectedAddons.map((a) => ({
      organizationId,
      addonGroupId: a.addonGroupId,
      addonOptionId: a.addonOptionId,
      groupCode: a.groupCode,
      groupName: a.groupName,
      optionCode: a.optionCode,
      optionName: a.optionName,
      quantity: a.quantity,
      chargeScope: a.chargeScope,
      unitPriceDeltaCents: a.unitPriceDeltaCents,
      totalPriceDeltaCents: a.totalPriceDeltaCents,
      componentItemId: a.componentItemId,
      componentPackId: a.componentPackId,
      componentBaseQtyPerUnit: a.componentBaseQtyPerUnit,
      scrapBps: a.scrapBps,
      operationSequence: a.operationSequence,
      productionInstructions: a.productionInstructions,
    }));
  }

  private async resolveLineStockTargets(
    tx: Prisma.TransactionClient,
    organizationId: string,
    item: {
      id: string;
      sku: string;
      trackInventory: boolean;
      isBundle: boolean;
    },
    baseQty: number,
    lineQty: number,
  ): Promise<StockDeductionRequirement[]> {
    if (item.trackInventory) {
      return [{ itemId: item.id, sku: item.sku, baseQty }];
    }

    if (!item.isBundle) {
      return [];
    }

    const components = await tx.itemBundleComponent.findMany({
      where: { organizationId, bundleItemId: item.id, isOptional: false },
      include: {
        componentItem: {
          select: { id: true, sku: true, trackInventory: true },
        },
        componentPack: {
          select: { unitsPerPack: true },
        },
      },
    });

    const targets: StockDeductionRequirement[] = [];
    for (const comp of components) {
      if (comp.componentItem.trackInventory) {
        const compBase =
          comp.quantity * lineQty * (comp.componentPack?.unitsPerPack ?? 1);
        targets.push({
          itemId: comp.componentItem.id,
          sku: comp.componentItem.sku,
          baseQty: compBase,
        });
      }
    }

    return targets;
  }

  private async reserveStockBalance(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      itemId: string;
      locationId: string;
      locationCode: string;
      baseQty: number;
    },
  ) {
    return reserveSharedStockBalance(tx, params);
  }

  private async deductStockBalance(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      itemId: string;
      locationId: string;
      locationCode: string;
      baseQty: number;
      releaseReservedQty: number;
      referenceType: string;
      referenceId: string;
      reason: string;
      actorUserId: string;
    },
  ) {
    return deductSharedStockBalance(tx, params);
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
