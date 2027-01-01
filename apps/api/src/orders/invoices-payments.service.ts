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
  CommunicationChannel,
  CommunicationEventType,
  CustomerPaymentStatus,
  ItemVariantKind,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  Prisma,
  SalesInvoiceStatus,
  StaffStatus,
  StockMovementType,
  OrganizationContext,
} from "@scace/db";
import { verifyPinSecret } from "../auth/crypto.utils.js";
import { CommunicationOutboxService } from "../communications/communication-outbox.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { KraComplianceService } from "../kra/kra-compliance.service.js";
import { CreditControlService } from "./credit-control.service.js";
import type {
  PrintableInvoiceDocument,
  PrintableParty,
  PrintableReceiptDocument,
} from "./document-renderer.utils.js";
import {
  DEFAULT_ORGANIZATION_DOCUMENT_SETTINGS,
  normalizeOrganizationDocumentSettings,
  type NormalizedOrganizationDocumentSettings,
} from "./document-templates.utils.js";
import {
  releaseOrderStockInTransaction,
  resolveLineStockTargets,
} from "./order-stock.utils.js";
import {
  verifyManagerPinOrThrow,
  type ReceiptRefundEntry,
  type ReceiptRefundLineInput,
} from "./manager-pin.utils.js";

export interface CreateStandaloneInvoiceLineInput {
  itemId: string;
  quantity: number;
  unitPriceCents?: number;
  discountCents?: number;
  description?: string | null;
  unitOfMeasure?: string | null;
}

export interface CreateStandaloneInvoiceInput {
  customerId: string;
  invoiceNumber?: string;
  status?: "DRAFT" | "ISSUED";
  currency?: string;
  paymentTermsDays?: number;
  customerPoNumber?: string | null;
  dueAt?: string | null;
  notes?: string | null;
  taxCents?: number;
  lines: CreateStandaloneInvoiceLineInput[];
}

export interface CreateInvoiceFromOrderInput {
  invoiceNumber?: string;
  status?: "DRAFT" | "ISSUED";
  taxCents?: number;
  dueAt?: string | null;
  notes?: string | null;
}

export interface ListInvoicesQuery {
  status?: SalesInvoiceStatus;
  orderId?: string;
  customerId?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface RecordCashPaymentInput {
  method?: "CASH";
  amountCents?: number;
  cashTenderedCents?: number;
  reference?: string | null;
  notes?: string | null;
}

export interface ListPaymentsQuery {
  orderId?: string;
  salesInvoiceId?: string;
  customerId?: string;
  status?: CustomerPaymentStatus;
  limit: number;
  cursor?: string;
}

export interface ListReceiptsQuery {
  orderId?: string;
  salesInvoiceId?: string;
  customerId?: string;
  search?: string;
  limit: number;
  cursor?: string;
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

@Injectable()
export class InvoicesPaymentsService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(CreditControlService)
    private readonly creditControlService: CreditControlService,
    @Inject(CommunicationOutboxService)
    private readonly outboxService: CommunicationOutboxService,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
    @Optional()
    @Inject(KraComplianceService)
    private readonly kraCompliance?: KraComplianceService,
  ) {}

  async createStandaloneInvoice(
    tenant: AuthenticatedOrganization,
    input: CreateStandaloneInvoiceInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (!input.lines || input.lines.length === 0) {
      throw new BadRequestException("An invoice must have at least one line item.");
    }

    const customer = await this.prismaService.raw.customer.findFirst({
      where: { id: input.customerId, organizationId },
    });
    if (!customer) {
      throw new NotFoundException("Customer was not found.");
    }
    if (customer.status === "ARCHIVED") {
      throw new BadRequestException("Cannot create an invoice for an archived customer.");
    }

    const itemIds = [...new Set(input.lines.map((l) => l.itemId))];
    const items = await this.prismaService.raw.item.findMany({
      where: { id: { in: itemIds }, organizationId },
    });
    const itemMap = new Map(items.map((it) => [it.id, it]));

    for (const line of input.lines) {
      const it = itemMap.get(line.itemId);
      if (!it) {
        throw new BadRequestException(`Item "${line.itemId}" does not exist in this organization.`);
      }
      if (it.variantKind === ItemVariantKind.TEMPLATE) {
        throw new BadRequestException(`Item "${it.sku}" is a template item. Select a concrete variant SKU.`);
      }
    }

    let subtotalCents = 0;
    let discountTotalCents = 0;

    const calculatedLines = input.lines.map((l) => {
      const it = itemMap.get(l.itemId)!;
      const unitPriceCents =
        l.unitPriceCents !== undefined ? Math.max(0, l.unitPriceCents) : it.salePriceCents;
      const discountCents =
        l.discountCents !== undefined ? Math.max(0, l.discountCents) : 0;
      const lineTotalCents = Math.max(0, l.quantity * unitPriceCents - discountCents);

      subtotalCents += l.quantity * unitPriceCents;
      discountTotalCents += discountCents;

      return {
        itemId: it.id,
        sku: it.sku,
        description: l.description?.trim() || it.description || it.name,
        unitOfMeasure: l.unitOfMeasure?.trim() || it.unitOfMeasure || "unit",
        quantity: l.quantity,
        unitPriceCents,
        discountCents,
        lineTotalCents,
      };
    });

    const taxCents = input.taxCents !== undefined ? Math.max(0, input.taxCents) : 0;
    const totalCents = Math.max(0, subtotalCents - discountTotalCents + taxCents);

    const targetStatus =
      input.status === "DRAFT" ? SalesInvoiceStatus.DRAFT : SalesInvoiceStatus.ISSUED;

    if (targetStatus === SalesInvoiceStatus.ISSUED) {
      await this.creditControlService.assertCreditAllowed(
        organizationId,
        customer.id,
        totalCents,
        { actorRole: tenant.role },
      );
    }

    const invoiceNumber =
      input.invoiceNumber?.trim().toUpperCase() || generateDocNumber("INV");
    const currency = (input.currency || customer.currency || "USD").toUpperCase();
    const paymentTermsDays =
      input.paymentTermsDays !== undefined
        ? input.paymentTermsDays
        : customer.paymentTermsDays;

    const now = new Date();
    const dueAt = input.dueAt
      ? new Date(input.dueAt)
      : new Date(now.getTime() + paymentTermsDays * 86_400_000);

    try {
      const createdInvoice = await this.prismaService.raw.$transaction(async (tx) => {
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

        const invoice = await tx.salesInvoice.create({
          data: {
            organizationId,
            invoiceNumber,
            customerId: customer.id,
            orderId: null,
            customerPoNumber: input.customerPoNumber?.trim() || null,
            paymentTermsDays,
            status: targetStatus,
            currency,
            subtotalCents,
            discountTotalCents,
            taxCents,
            totalCents,
            paidAmountCents: 0,
            issuedAt: targetStatus === SalesInvoiceStatus.ISSUED ? now : null,
            dueAt,
            notes: input.notes?.trim() || null,
            customerSnapshot: {
              id: customer.id,
              code: customer.code,
              type: customer.type,
              name: customer.name,
              companyName: customer.companyName,
              email: customer.email,
              phone: customer.phone,
              taxId: customer.taxId,
              billingAddressLine1: customer.billingAddressLine1,
              billingAddressLine2: customer.billingAddressLine2,
              billingCity: customer.billingCity,
              billingState: customer.billingState,
              billingPostalCode: customer.billingPostalCode,
              billingCountry: customer.billingCountry,
            } as Prisma.InputJsonValue,
            organizationSnapshot: {
              id: organizationId,
              name: org?.name ?? "Organization",
              companyLegalName:
                settings?.companyLegalName ?? org?.name ?? "Organization",
            } as Prisma.InputJsonValue,
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
            lines: {
              create: calculatedLines.map((l) => ({
                organizationId,
                itemId: l.itemId,
                sku: l.sku,
                description: l.description,
                unitOfMeasure: l.unitOfMeasure,
                quantity: l.quantity,
                unitPriceCents: l.unitPriceCents,
                discountCents: l.discountCents,
                lineTotalCents: l.lineTotalCents,
              })),
            },
          },
          include: {
            customer: true,
            lines: true,
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "invoice.created",
            resourceType: "SalesInvoice",
            resourceId: invoice.id,
            metadata: {
              invoiceNumber: invoice.invoiceNumber,
              customerPoNumber: invoice.customerPoNumber,
              status: invoice.status,
              totalCents: invoice.totalCents,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        const kraFiscal =
          targetStatus === SalesInvoiceStatus.ISSUED
            ? ((await this.kraCompliance?.fiscalizeInvoice(
                organizationId,
                invoice.id,
                tenant.userId,
                tx,
              )) ?? null)
            : null;

        return {
          ...invoice,
          balanceDueCents: invoice.totalCents,
          kraFiscal,
        };
      });

      if (targetStatus === SalesInvoiceStatus.ISSUED && customer.email) {
        await this.outboxService.emitEvent(null, {
          organizationId,
          eventType: CommunicationEventType.INVOICE_ISSUED,
          targetEmails: [customer.email],
          channelHints: [CommunicationChannel.EMAIL],
          subject: `Invoice ${createdInvoice.invoiceNumber}`,
          summaryText: `An invoice has been issued. Total Due: ${createdInvoice.currency} ${(createdInvoice.totalCents / 100).toFixed(2)}, due on ${dueAt.toISOString().slice(0, 10)}.`,
          sourceEntityType: "SalesInvoice",
          sourceEntityId: createdInvoice.id,
          payload: {
            invoiceId: createdInvoice.id,
            invoiceNumber: createdInvoice.invoiceNumber,
            customerId: customer.id,
            totalCents: createdInvoice.totalCents,
            dueAt: dueAt.toISOString(),
          },
        });
      }

      this.analyticsService.captureDomainEvent({
        event: "invoice.created",
        distinctId: tenant.userId,
        organizationId,
        properties: {
          invoice_id: createdInvoice.id,
          invoice_number: createdInvoice.invoiceNumber,
          is_standalone: true,
          status: createdInvoice.status,
          currency: createdInvoice.currency,
          total_cents: createdInvoice.totalCents,
        },
      });

      return createdInvoice;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Invoice number "${invoiceNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async createInvoiceFromOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: CreateInvoiceFromOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const invoiceNumber =
      input.invoiceNumber?.trim().toUpperCase() || generateDocNumber("INV");
    const targetStatus = input.status ?? SalesInvoiceStatus.ISSUED;

    try {
      const createdInvoice = await this.prismaService.raw.$transaction(async (tx) => {
        const [order, org, settings] = await Promise.all([
          tx.order.findFirst({
            where: { id: orderId, organizationId },
            include: {
              customer: true,
              lines: true,
              invoices: {
                where: { status: { not: SalesInvoiceStatus.VOID } },
                select: { id: true, invoiceNumber: true, totalCents: true },
              },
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

        if (!order) {
          throw new NotFoundException("Order was not found.");
        }
        if (order.status === OrderStatus.CANCELLED) {
          throw new BadRequestException(
            "Cannot create an invoice for a cancelled order.",
          );
        }
        if (order.invoices.length > 0) {
          throw new ConflictException(
            `Order "${order.orderNumber}" already has an active invoice (${order.invoices[0]?.invoiceNumber}).`,
          );
        }

        const now = new Date();
        const taxCents =
          input.taxCents !== undefined ? input.taxCents : order.taxCents;
        const totalCents = Math.max(
          0,
          order.subtotalCents - order.discountTotalCents + taxCents,
        );
        const alreadyPaid = Math.min(order.paidAmountCents, totalCents);
        const computedStatus =
          alreadyPaid >= totalCents && totalCents > 0
            ? SalesInvoiceStatus.PAID
            : alreadyPaid > 0
              ? SalesInvoiceStatus.PARTIALLY_PAID
              : targetStatus;

        if (computedStatus === SalesInvoiceStatus.ISSUED && order.customerId) {
          await this.creditControlService.assertCreditAllowed(
            organizationId,
            order.customerId,
            totalCents,
            { actorRole: tenant.role },
          );
        }

        const dueAt = input.dueAt
          ? new Date(input.dueAt)
          : new Date(
              now.getTime() +
                (order.customer?.paymentTermsDays ?? 30) * 86_400_000,
            );

        const invoice = await tx.salesInvoice.create({
          data: {
            organizationId,
            invoiceNumber,
            orderId: order.id,
            customerId: order.customerId,
            customerPurchaseOrderId: order.customerPurchaseOrderId,
            customerPoNumber: order.customerPoNumber,
            paymentTermsDays: order.customer?.paymentTermsDays ?? 30,
            status: computedStatus,
            currency: order.currency,
            subtotalCents: order.subtotalCents,
            discountTotalCents: order.discountTotalCents,
            taxCents,
            totalCents,
            paidAmountCents: alreadyPaid,
            issuedAt:
              computedStatus === SalesInvoiceStatus.DRAFT ? null : now,
            dueAt,
            paidAt: computedStatus === SalesInvoiceStatus.PAID ? now : null,
            notes: input.notes?.trim() || order.notes,
            customerSnapshot: order.customer
              ? ({
                  id: order.customer.id,
                  code: order.customer.code,
                  type: order.customer.type,
                  name: order.customer.name,
                  companyName: order.customer.companyName,
                  email: order.customer.email,
                  phone: order.customer.phone,
                  taxId: order.customer.taxId,
                  billingAddressLine1: order.customer.billingAddressLine1,
                  billingAddressLine2: order.customer.billingAddressLine2,
                  billingCity: order.customer.billingCity,
                  billingState: order.customer.billingState,
                  billingPostalCode: order.customer.billingPostalCode,
                  billingCountry: order.customer.billingCountry,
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
              create: order.lines.map((l) => ({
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
          include: {
            order: { select: { id: true, orderNumber: true, channel: true, status: true } },
            customer: true,
            lines: true,
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "invoice.created",
            resourceType: "SalesInvoice",
            resourceId: invoice.id,
            metadata: {
              invoiceNumber: invoice.invoiceNumber,
              orderNumber: order.orderNumber,
              status: invoice.status,
              totalCents: invoice.totalCents,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        const kraFiscal =
          invoice.status === SalesInvoiceStatus.ISSUED
            ? ((await this.kraCompliance?.fiscalizeInvoice(
                organizationId,
                invoice.id,
                tenant.userId,
                tx,
              )) ?? null)
            : null;

        return {
          ...invoice,
          balanceDueCents: Math.max(0, invoice.totalCents - invoice.paidAmountCents),
          kraFiscal,
        };
      });

      if (
        createdInvoice.status === SalesInvoiceStatus.ISSUED &&
        createdInvoice.customer?.email
      ) {
        await this.outboxService.emitEvent(null, {
          organizationId,
          eventType: CommunicationEventType.INVOICE_ISSUED,
          targetEmails: [createdInvoice.customer.email],
          channelHints: [CommunicationChannel.EMAIL],
          subject: `Invoice ${createdInvoice.invoiceNumber}`,
          summaryText: `Invoice ${createdInvoice.invoiceNumber} has been issued. Amount due: ${createdInvoice.currency} ${(createdInvoice.totalCents / 100).toFixed(2)}.`,
          sourceEntityType: "SalesInvoice",
          sourceEntityId: createdInvoice.id,
          payload: {
            invoiceId: createdInvoice.id,
            invoiceNumber: createdInvoice.invoiceNumber,
            totalCents: createdInvoice.totalCents,
            dueAt: createdInvoice.dueAt?.toISOString() ?? null,
          },
        });
      }

      this.analyticsService.captureDomainEvent({
        event: "invoice.created",
        distinctId: tenant.userId,
        organizationId,
        properties: {
          invoice_id: createdInvoice.id,
          invoice_number: createdInvoice.invoiceNumber,
          order_id: createdInvoice.orderId,
          status: createdInvoice.status,
          currency: createdInvoice.currency,
          total_cents: createdInvoice.totalCents,
        },
      });

      return createdInvoice;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Invoice number "${invoiceNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async issueInvoice(
    tenant: AuthenticatedOrganization,
    invoiceId: string,
    dueAt?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.salesInvoice.findFirst({
        where: { id: invoiceId, organizationId },
        include: { customer: true },
      });
      if (!existing) {
        throw new NotFoundException("Invoice was not found.");
      }
      if (existing.status !== SalesInvoiceStatus.DRAFT) {
        throw new BadRequestException(
          `Only DRAFT invoices can be issued (current status: ${existing.status}).`,
        );
      }

      if (existing.customerId) {
        await this.creditControlService.assertCreditAllowed(
          organizationId,
          existing.customerId,
          existing.totalCents,
          { actorRole: tenant.role },
        );
      }

      const now = new Date();
      const resolvedDueAt = dueAt
        ? new Date(dueAt)
        : existing.dueAt ??
          new Date(
            now.getTime() +
              (existing.paymentTermsDays || existing.customer?.paymentTermsDays || 30) * 86_400_000,
          );

      const claimed = await tx.salesInvoice.updateMany({
        where: {
          id: existing.id,
          organizationId,
          status: SalesInvoiceStatus.DRAFT,
        },
        data: {
          status: SalesInvoiceStatus.ISSUED,
          issuedAt: now,
          dueAt: resolvedDueAt,
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Invoice state changed concurrently. Refresh and retry.",
        );
      }

      const updated = await tx.salesInvoice.findFirstOrThrow({
        where: { id: existing.id, organizationId },
        include: {
          order: { select: { id: true, orderNumber: true, channel: true, status: true } },
          customer: true,
          lines: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "invoice.issued",
          resourceType: "SalesInvoice",
          resourceId: existing.id,
          metadata: {
            invoiceNumber: existing.invoiceNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      const kraFiscal =
        (await this.kraCompliance?.fiscalizeInvoice(
          organizationId,
          existing.id,
          tenant.userId,
          tx,
        )) ?? null;

      return {
        ...updated,
        balanceDueCents: Math.max(0, updated.totalCents - updated.paidAmountCents),
        kraFiscal,
      };
    });

    if (result.customer?.email) {
      await this.outboxService.emitEvent(null, {
        organizationId,
        eventType: CommunicationEventType.INVOICE_ISSUED,
        targetEmails: [result.customer.email],
        channelHints: [CommunicationChannel.EMAIL],
        subject: `Invoice ${result.invoiceNumber} Issued`,
        summaryText: `Invoice ${result.invoiceNumber} has been issued. Total Due: ${result.currency} ${(result.totalCents / 100).toFixed(2)}, due on ${result.dueAt ? result.dueAt.toISOString().slice(0, 10) : "-"}.`,
        sourceEntityType: "SalesInvoice",
        sourceEntityId: result.id,
        payload: {
          invoiceId: result.id,
          invoiceNumber: result.invoiceNumber,
          customerId: result.customerId,
          totalCents: result.totalCents,
          dueAt: result.dueAt?.toISOString() ?? null,
        },
      });
    }

    this.analyticsService.captureDomainEvent({
      event: "invoice.issued",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        invoice_id: result.id,
        invoice_number: result.invoiceNumber,
        currency: result.currency,
        total_cents: result.totalCents,
      },
    });

    return result;
  }

  async voidInvoice(
    tenant: AuthenticatedOrganization,
    invoiceId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.salesInvoice.findFirst({
        where: { id: invoiceId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Invoice was not found.");
      }
      if (existing.status === SalesInvoiceStatus.VOID) {
        throw new BadRequestException("Invoice is already void.");
      }
      if (existing.paidAmountCents > 0) {
        throw new BadRequestException(
          "Cannot void an invoice that has recorded cash payments.",
        );
      }

      const claimed = await tx.salesInvoice.updateMany({
        where: {
          id: existing.id,
          organizationId,
          paidAmountCents: 0,
          status: { in: [SalesInvoiceStatus.DRAFT, SalesInvoiceStatus.ISSUED] },
        },
        data: {
          status: SalesInvoiceStatus.VOID,
          voidedAt: new Date(),
          voidReason: reason?.trim() || null,
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Invoice state changed concurrently. Refresh and retry.",
        );
      }

      const voided = await tx.salesInvoice.findFirstOrThrow({
        where: { id: existing.id, organizationId },
        include: {
          order: { select: { id: true, orderNumber: true, channel: true, status: true } },
          customer: true,
          lines: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "invoice.voided",
          resourceType: "SalesInvoice",
          resourceId: existing.id,
          metadata: {
            invoiceNumber: existing.invoiceNumber,
            ...(reason ? { reason } : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      const kraCreditNote =
        existing.status === SalesInvoiceStatus.ISSUED
          ? ((await this.kraCompliance?.fiscalizeInvoiceVoidCreditNote(
              organizationId,
              existing.id,
              reason,
              tenant.userId,
              tx,
            )) ?? null)
          : null;

      return {
        ...voided,
        balanceDueCents: 0,
        kraCreditNote,
      };
    });

    this.analyticsService.captureDomainEvent({
      event: "invoice.voided",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        invoice_id: result.id,
        invoice_number: result.invoiceNumber,
        total_cents: result.totalCents,
      },
    });

    return result;
  }

  async recordCashPayment(
    tenant: AuthenticatedOrganization,
    invoiceId: string,
    input: RecordCashPaymentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.method && input.method !== PaymentMethod.CASH) {
      throw new BadRequestException(
        "Only CASH payment is currently supported.",
      );
    }

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const invoice = await tx.salesInvoice.findFirst({
        where: { id: invoiceId, organizationId },
        include: {
          order: {
            include: {
              location: { select: { id: true, code: true, name: true } },
            },
          },
          customer: true,
          lines: true,
        },
      });

      if (!invoice) {
        throw new NotFoundException("Invoice was not found.");
      }
      if (
        invoice.status !== SalesInvoiceStatus.ISSUED &&
        invoice.status !== SalesInvoiceStatus.PARTIALLY_PAID
      ) {
        throw new BadRequestException(
          `Payments can only be recorded on ISSUED or PARTIALLY_PAID invoices (current status: ${invoice.status}).`,
        );
      }

      const remainingCents = invoice.totalCents - invoice.paidAmountCents;
      if (remainingCents <= 0) {
        throw new BadRequestException("Invoice is already fully paid.");
      }

      const amountAppliedCents =
        input.amountCents !== undefined
          ? input.amountCents
          : input.cashTenderedCents !== undefined
            ? Math.min(input.cashTenderedCents, remainingCents)
            : remainingCents;

      if (amountAppliedCents <= 0) {
        throw new BadRequestException(
          "Payment amount must be greater than 0 cents.",
        );
      }
      if (amountAppliedCents > remainingCents) {
        throw new BadRequestException(
          `Payment amount (${amountAppliedCents} cents) exceeds remaining balance due (${remainingCents} cents).`,
        );
      }

      const cashTenderedCents =
        input.cashTenderedCents !== undefined
          ? input.cashTenderedCents
          : amountAppliedCents;

      if (cashTenderedCents < amountAppliedCents) {
        throw new BadRequestException(
          `Cash tendered (${cashTenderedCents} cents) cannot be less than amount applied (${amountAppliedCents} cents).`,
        );
      }

      const changeGivenCents = cashTenderedCents - amountAppliedCents;
      const nextPaidAmount = invoice.paidAmountCents + amountAppliedCents;
      const nextInvoiceStatus =
        nextPaidAmount >= invoice.totalCents
          ? SalesInvoiceStatus.PAID
          : SalesInvoiceStatus.PARTIALLY_PAID;
      const now = new Date();

      const claimed = await tx.salesInvoice.updateMany({
        where: {
          id: invoice.id,
          organizationId,
          paidAmountCents: invoice.paidAmountCents,
          status: {
            in: [SalesInvoiceStatus.ISSUED, SalesInvoiceStatus.PARTIALLY_PAID],
          },
        },
        data: {
          paidAmountCents: nextPaidAmount,
          status: nextInvoiceStatus,
          ...(nextInvoiceStatus === SalesInvoiceStatus.PAID
            ? { paidAt: now }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Invoice balance changed concurrently. Refresh and retry.",
        );
      }

      if (invoice.order && invoice.orderId) {
        const nextOrderPaid = Math.min(
          invoice.order.totalCents,
          invoice.order.paidAmountCents + amountAppliedCents,
        );
        const shouldCompleteOrder =
          invoice.order.status === OrderStatus.FULFILLED &&
          nextOrderPaid >= invoice.order.totalCents;

        await tx.order.update({
          where: { id: invoice.orderId },
          data: {
            paidAmountCents: nextOrderPaid,
            ...(shouldCompleteOrder
              ? { status: OrderStatus.COMPLETED, completedAt: now }
              : {}),
            updatedByUserId: tenant.userId,
          },
        });
      }

      const paymentNumber = generateDocNumber("PAY");
      const receiptNumber = generateDocNumber("RCP");

      const payment = await tx.customerPayment.create({
        data: {
          organizationId,
          paymentNumber,
          orderId: invoice.orderId,
          salesInvoiceId: invoice.id,
          customerId: invoice.customerId,
          method: PaymentMethod.CASH,
          status: CustomerPaymentStatus.COMPLETED,
          currency: invoice.currency,
          amountAppliedCents,
          cashTenderedCents,
          changeGivenCents,
          reference: input.reference?.trim() || null,
          notes: input.notes?.trim() || null,
          receivedByUserId: tenant.userId,
          receivedAt: now,
        },
      });

      const orgSnap = invoice.organizationSnapshot as {
        name?: string;
        companyLegalName?: string;
      } | null;

      const resolvedChannel = invoice.order?.channel ?? OrderChannel.B2B;
      const receiptSnapshot: PrintableReceiptDocument = {
        receiptNumber,
        paymentNumber,
        orderNumber: invoice.order?.orderNumber ?? invoice.invoiceNumber,
        invoiceNumber: invoice.invoiceNumber,
        channel: resolvedChannel,
        paymentMethod: PaymentMethod.CASH,
        currency: invoice.currency,
        issuedAt: now.toISOString(),
        locationName: invoice.order?.location?.name ?? null,
        locationCode: invoice.order?.location?.code ?? null,
        subtotalCents: invoice.subtotalCents,
        discountTotalCents: invoice.discountTotalCents,
        taxCents: invoice.taxCents,
        totalCents: invoice.totalCents,
        amountAppliedCents,
        cashTenderedCents,
        changeGivenCents,
        notes: input.notes?.trim() || invoice.notes,
        organization: {
          name: orgSnap?.name ?? "Organization",
          companyName: orgSnap?.companyLegalName ?? orgSnap?.name ?? "Organization",
        },
        customer: invoice.customer
          ? {
              name: invoice.customer.name,
              companyName: invoice.customer.companyName,
              code: invoice.customer.code,
              email: invoice.customer.email,
              phone: invoice.customer.phone,
              taxId: invoice.customer.taxId,
            }
          : null,
        lines: invoice.lines.map((l) => ({
          sku: l.sku,
          description: l.description,
          unitOfMeasure: l.unitOfMeasure,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          discountCents: l.discountCents,
          lineTotalCents: l.lineTotalCents,
        })),
      };

      const receipt = await tx.paymentReceipt.create({
        data: {
          organizationId,
          receiptNumber,
          paymentId: payment.id,
          orderId: invoice.orderId,
          salesInvoiceId: invoice.id,
          customerId: invoice.customerId,
          channel: resolvedChannel,
          currency: invoice.currency,
          totalCents: invoice.totalCents,
          cashTenderedCents,
          changeGivenCents,
          snapshot: receiptSnapshot as unknown as Prisma.InputJsonValue,
          issuedAt: now,
          issuedByUserId: tenant.userId,
        },
      });

      const updatedInvoice = await tx.salesInvoice.findFirstOrThrow({
        where: { id: invoice.id, organizationId },
        include: {
          order: { select: { id: true, orderNumber: true, channel: true, status: true } },
          customer: true,
          lines: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "invoice.payment.recorded",
          resourceType: "SalesInvoice",
          resourceId: invoice.id,
          metadata: {
            invoiceNumber: invoice.invoiceNumber,
            paymentNumber: payment.paymentNumber,
            receiptNumber: receipt.receiptNumber,
            method: PaymentMethod.CASH,
            amountAppliedCents,
            cashTenderedCents,
            changeGivenCents,
            nextStatus: nextInvoiceStatus,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      const kraFiscal =
        (await this.kraCompliance?.fiscalizePosReceipt(
          organizationId,
          receipt.id,
          tenant.userId,
          tx,
        )) ?? null;

      return {
        invoice: {
          ...updatedInvoice,
          balanceDueCents: Math.max(
            0,
            updatedInvoice.totalCents - updatedInvoice.paidAmountCents,
          ),
        },
        payment,
        receipt,
        kraFiscal,
      };
    });

    this.analyticsService.captureDomainEvent({
      event: "payment.recorded",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        payment_id: result.payment.id,
        payment_number: result.payment.paymentNumber,
        invoice_id: result.invoice.id,
        order_id: result.payment.orderId,
        method: result.payment.method,
        currency: result.payment.currency,
        amount_applied_cents: result.payment.amountAppliedCents,
        invoice_status: result.invoice.status,
      },
    });

    if (result.payment.orderId) {
      void this.temporalService
        ?.signalOrderPaymentConfirmed(organizationId, result.payment.orderId, {
          paymentMethod: result.payment.method,
          amountCents: result.payment.amountAppliedCents,
        })
        .catch(() => undefined);
    }

    return result;
  }

  async listInvoices(tenant: AuthenticatedOrganization, query: ListInvoicesQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.scoped.salesInvoice.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.orderId ? { orderId: query.orderId } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(search
          ? {
              OR: [
                { invoiceNumber: { contains: search, mode: "insensitive" } },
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
              ],
            }
          : {}),
      },
      include: {
        order: { select: { id: true, orderNumber: true, channel: true, status: true } },
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            companyName: true,
            type: true,
          },
        },
        _count: { select: { lines: true, payments: true } },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const sliced = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (sliced[sliced.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items: sliced.map((inv) => ({
        ...inv,
        balanceDueCents: Math.max(0, inv.totalCents - inv.paidAmountCents),
      })),
      nextCursor,
    };
  }

  async getInvoice(tenant: AuthenticatedOrganization, invoiceId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const invoice = await this.prismaService.scoped.salesInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        order: { select: { id: true, orderNumber: true, channel: true, status: true } },
        customer: true,
        lines: true,
        payments: {
          orderBy: { receivedAt: "desc" },
          include: { receipt: true },
        },
      },
    });

    if (!invoice) {
      throw new NotFoundException("Invoice was not found.");
    }

    const kraFiscal =
      (await this.kraCompliance?.getInvoiceKraFiscal(
        tenant.organizationId,
        invoice.id,
      )) ?? null;

    return {
      ...invoice,
      balanceDueCents: Math.max(0, invoice.totalCents - invoice.paidAmountCents),
      kraFiscal,
    };
  }

  async buildInvoicePrintableDocument(
    tenant: AuthenticatedOrganization,
    invoiceId: string,
  ): Promise<PrintableInvoiceDocument> {
    const invoice = await this.getInvoice(tenant, invoiceId);
    const orgSnap = invoice.organizationSnapshot as {
      name?: string;
      companyLegalName?: string;
    } | null;

    const custSnap = invoice.customerSnapshot as {
      name?: string;
      companyName?: string | null;
      code?: string | null;
      email?: string | null;
      phone?: string | null;
      taxId?: string | null;
      billingAddressLine1?: string | null;
      billingAddressLine2?: string | null;
      billingCity?: string | null;
      billingState?: string | null;
      billingPostalCode?: string | null;
      billingCountry?: string | null;
    } | null;

    let customerParty: PrintableParty | null = null;
    if (custSnap?.name) {
      const cityStateZip = [
        custSnap.billingCity,
        custSnap.billingState,
        custSnap.billingPostalCode,
      ]
        .filter(Boolean)
        .join(", ");
      customerParty = {
        name: custSnap.name,
        companyName: custSnap.companyName ?? null,
        code: custSnap.code ?? null,
        email: custSnap.email ?? null,
        phone: custSnap.phone ?? null,
        taxId: custSnap.taxId ?? null,
        addressLines: [
          custSnap.billingAddressLine1,
          custSnap.billingAddressLine2,
          cityStateZip || null,
          custSnap.billingCountry,
        ].filter((v): v is string => Boolean(v && v.trim().length > 0)),
      };
    } else if (invoice.customer) {
      const cityStateZip = [
        invoice.customer.billingCity,
        invoice.customer.billingState,
        invoice.customer.billingPostalCode,
      ]
        .filter(Boolean)
        .join(", ");
      customerParty = {
        name: invoice.customer.name,
        companyName: invoice.customer.companyName,
        code: invoice.customer.code,
        email: invoice.customer.email,
        phone: invoice.customer.phone,
        taxId: invoice.customer.taxId,
        addressLines: [
          invoice.customer.billingAddressLine1,
          invoice.customer.billingAddressLine2,
          cityStateZip || null,
          invoice.customer.billingCountry,
        ].filter((v): v is string => Boolean(v && v.trim().length > 0)),
      };
    }

    const branding = await this.loadOrganizationBranding(tenant.organizationId);

    return {
      invoiceNumber: invoice.invoiceNumber,
      orderNumber: invoice.order?.orderNumber ?? null,
      customerPoNumber: invoice.customerPoNumber ?? null,
      paymentTermsDays: invoice.paymentTermsDays,
      status: invoice.status,
      currency: invoice.currency,
      issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
      dueAt: invoice.dueAt ? invoice.dueAt.toISOString() : null,
      paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
      subtotalCents: invoice.subtotalCents,
      discountTotalCents: invoice.discountTotalCents,
      taxCents: invoice.taxCents,
      totalCents: invoice.totalCents,
      paidAmountCents: invoice.paidAmountCents,
      balanceDueCents: invoice.balanceDueCents,
      notes: invoice.notes,
      organization: {
        name: orgSnap?.name ?? "Organization",
        companyName: orgSnap?.companyLegalName ?? orgSnap?.name ?? "Organization",
        email: branding.brand.email,
        phone: branding.brand.phone,
        taxId: branding.brand.taxId,
        addressLines: branding.brand.addressLines,
      },
      customer: customerParty,
      lines: invoice.lines.map((l) => ({
        sku: l.sku,
        description: l.description,
        unitOfMeasure: l.unitOfMeasure,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        discountCents: l.discountCents,
        lineTotalCents: l.lineTotalCents,
      })),
      branding,
      kraFiscal: invoice.kraFiscal ?? null,
    };
  }

  private async loadOrganizationBranding(
    organizationId: string,
  ): Promise<NormalizedOrganizationDocumentSettings> {
    try {
      const [org, settings] = await Promise.all([
        this.prismaService.raw.organization?.findUnique({
          where: { id: organizationId },
          select: { logo: true },
        }),
        this.prismaService.raw.organizationSettings?.findUnique({
          where: { organizationId },
          select: { documentSettings: true },
        }),
      ]);
      return normalizeOrganizationDocumentSettings(
        settings?.documentSettings ?? null,
        org?.logo ?? null,
      );
    } catch {
      return DEFAULT_ORGANIZATION_DOCUMENT_SETTINGS;
    }
  }

  async listPayments(tenant: AuthenticatedOrganization, query: ListPaymentsQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);

    const records = await this.prismaService.scoped.customerPayment.findMany({
      where: {
        ...(query.orderId ? { orderId: query.orderId } : {}),
        ...(query.salesInvoiceId
          ? { salesInvoiceId: query.salesInvoiceId }
          : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        order: { select: { id: true, orderNumber: true, channel: true } },
        salesInvoice: { select: { id: true, invoiceNumber: true, status: true } },
        customer: {
          select: { id: true, code: true, name: true, companyName: true },
        },
        receipt: { select: { id: true, receiptNumber: true, issuedAt: true } },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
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

  async getPayment(tenant: AuthenticatedOrganization, paymentId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const payment = await this.prismaService.scoped.customerPayment.findUnique({
      where: { id: paymentId },
      include: {
        order: { select: { id: true, orderNumber: true, channel: true, status: true } },
        salesInvoice: { select: { id: true, invoiceNumber: true, status: true } },
        customer: true,
        receipt: true,
      },
    });
    if (!payment) {
      throw new NotFoundException("Payment was not found.");
    }
    return payment;
  }

  async listReceipts(tenant: AuthenticatedOrganization, query: ListReceiptsQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.scoped.paymentReceipt.findMany({
      where: {
        ...(query.orderId ? { orderId: query.orderId } : {}),
        ...(query.salesInvoiceId
          ? { salesInvoiceId: query.salesInvoiceId }
          : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(search
          ? {
              OR: [
                { receiptNumber: { contains: search, mode: "insensitive" } },
                {
                  order: {
                    orderNumber: { contains: search, mode: "insensitive" },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        order: { select: { id: true, orderNumber: true, channel: true, status: true, locationId: true } },
        salesInvoice: { select: { id: true, invoiceNumber: true, status: true } },
        customer: {
          select: { id: true, code: true, name: true, companyName: true },
        },
        payment: {
          select: {
            id: true,
            paymentNumber: true,
            method: true,
            status: true,
            amountAppliedCents: true,
            reference: true,
            notes: true,
            voidedAt: true,
            voidReason: true,
          },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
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

  async getReceipt(tenant: AuthenticatedOrganization, receiptId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const receipt = await this.prismaService.scoped.paymentReceipt.findUnique({
      where: { id: receiptId },
      include: {
        payment: true,
        order: { select: { id: true, orderNumber: true, channel: true, status: true } },
        salesInvoice: { select: { id: true, invoiceNumber: true, status: true } },
        customer: true,
      },
    });
    if (!receipt) {
      throw new NotFoundException("Receipt was not found.");
    }
    return receipt;
  }

  async buildReceiptPrintableDocument(
    tenant: AuthenticatedOrganization,
    receiptId: string,
  ): Promise<PrintableReceiptDocument> {
    const [receipt, branding] = await Promise.all([
      this.getReceipt(tenant, receiptId),
      this.loadOrganizationBranding(tenant.organizationId),
    ]);
    const fallback: PrintableReceiptDocument = {
      receiptNumber: receipt.receiptNumber,
      paymentNumber: receipt.payment.paymentNumber,
      orderNumber:
        receipt.order?.orderNumber ??
        receipt.salesInvoice?.invoiceNumber ??
        receipt.receiptNumber,
      invoiceNumber: receipt.salesInvoice?.invoiceNumber ?? null,
      channel: receipt.channel,
      paymentMethod: receipt.payment.method,
      reference: receipt.payment.reference ?? null,
      mpesaReceiptNumber:
        receipt.payment.method === PaymentMethod.MPESA
          ? (receipt.payment.reference ?? null)
          : null,
      currency: receipt.currency || "USD",
      issuedAt: receipt.issuedAt.toISOString(),
      subtotalCents: receipt.totalCents,
      discountTotalCents: 0,
      taxCents: 0,
      totalCents: receipt.totalCents,
      amountAppliedCents: receipt.payment.amountAppliedCents,
      cashTenderedCents: receipt.cashTenderedCents,
      changeGivenCents: receipt.changeGivenCents,
      organization: {
        name: "Organization",
        email: branding.brand.email,
        phone: branding.brand.phone,
        taxId: branding.brand.taxId,
        addressLines: branding.brand.addressLines,
      },
      customer: receipt.customer
        ? {
            name: receipt.customer.name,
            companyName: receipt.customer.companyName,
            code: receipt.customer.code,
          }
        : null,
      lines: [],
      branding,
    };

    const rawSnap = receipt.snapshot;
    const fallbackKraFiscal =
      await this.kraCompliance?.getReceiptKraFiscal(
        tenant.organizationId,
        receipt.id,
      );
    if (!rawSnap || typeof rawSnap !== "object" || Array.isArray(rawSnap)) {
      return {
        ...fallback,
        kraFiscal: fallbackKraFiscal ?? null,
      };
    }

    const snap = rawSnap as Partial<PrintableReceiptDocument>;
    const finiteOr = (value: unknown, fb: number): number =>
      typeof value === "number" && Number.isFinite(value) ? value : fb;
    const stringOr = (value: unknown, fb: string): string =>
      typeof value === "string" && value.trim().length > 0 ? value : fb;

    const org =
      snap.organization && typeof snap.organization === "object"
        ? {
            ...fallback.organization,
            ...snap.organization,
            name: stringOr(snap.organization.name, fallback.organization.name),
          }
        : fallback.organization;

    return {
      ...fallback,
      ...snap,
      receiptNumber: stringOr(snap.receiptNumber, fallback.receiptNumber),
      paymentNumber: stringOr(snap.paymentNumber, fallback.paymentNumber),
      orderNumber: stringOr(snap.orderNumber, fallback.orderNumber),
      channel: stringOr(snap.channel, fallback.channel),
      paymentMethod: stringOr(snap.paymentMethod, fallback.paymentMethod),
      currency: stringOr(snap.currency, fallback.currency),
      issuedAt: stringOr(snap.issuedAt, fallback.issuedAt),
      subtotalCents: finiteOr(snap.subtotalCents, fallback.subtotalCents),
      discountTotalCents: finiteOr(
        snap.discountTotalCents,
        fallback.discountTotalCents,
      ),
      taxCents: finiteOr(snap.taxCents, fallback.taxCents),
      totalCents: finiteOr(snap.totalCents, fallback.totalCents),
      amountAppliedCents: finiteOr(
        snap.amountAppliedCents,
        fallback.amountAppliedCents,
      ),
      cashTenderedCents: finiteOr(
        snap.cashTenderedCents,
        fallback.cashTenderedCents,
      ),
      changeGivenCents: finiteOr(
        snap.changeGivenCents,
        fallback.changeGivenCents,
      ),
      organization: org,
      customer: snap.customer ?? fallback.customer,
      lines: Array.isArray(snap.lines) ? snap.lines : fallback.lines,
      tenders: Array.isArray(snap.tenders) ? snap.tenders : undefined,
      branding,
      kraFiscal: snap.kraFiscal ?? fallbackKraFiscal ?? null,
    };
  }

  async buildLatestReceiptPrintableDocumentForOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
  ): Promise<PrintableReceiptDocument> {
    this.resolveVerifiedOrganizationId(tenant);
    const receipt = await this.prismaService.scoped.paymentReceipt.findFirst({
      where: { orderId },
      orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    if (!receipt) {
      throw new NotFoundException("No receipt was found for this order.");
    }
    return this.buildReceiptPrintableDocument(tenant, receipt.id);
  }

  async refundReceipt(
    tenant: AuthenticatedOrganization,
    receiptId: string,
    input: {
      reason?: string;
      managerPin?: string;
      refundMethod?: "ORIGINAL" | "CASH" | "MPESA_MANUAL" | "AIRTEL_MONEY" | "CARD";
      lines?: ReceiptRefundLineInput[];
    },
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const reason = input.reason?.trim() || "POS receipt refund/void";
    const { approverUserId } = await verifyManagerPinOrThrow(
      this.prismaService.raw,
      organizationId,
      input.managerPin,
      "receipt refund/void",
    );

    const receipt = await this.prismaService.raw.paymentReceipt.findFirst({
      where: { id: receiptId, organizationId },
      include: {
        payment: true,
        order: {
          include: {
            location: { select: { id: true, code: true } },
            lines: { include: { item: true, addons: true } },
          },
        },
        salesInvoice: true,
      },
    });
    if (!receipt) {
      throw new NotFoundException("Receipt was not found.");
    }
    if (receipt.payment.status === CustomerPaymentStatus.VOIDED) {
      throw new ConflictException(
        `Receipt "${receipt.receiptNumber}" has already been refunded/voided.`,
      );
    }
    if (
      tenant.deviceLocationId &&
      receipt.order &&
      receipt.order.locationId !== tenant.deviceLocationId
    ) {
      throw new ForbiddenException(
        "This device is initialized to a different branch location.",
      );
    }

    const existingSnapshot =
      receipt.snapshot &&
      typeof receipt.snapshot === "object" &&
      !Array.isArray(receipt.snapshot)
        ? (receipt.snapshot as Record<string, unknown>)
        : {};
    const priorRefunds = Array.isArray(existingSnapshot.refunds)
      ? (existingSnapshot.refunds as ReceiptRefundEntry[])
      : [];
    const priorRefundedAmountCents = Number(
      existingSnapshot.refundedAmountCents ?? 0,
    );
    const previouslyRefundedByLineId = new Map<string, number>();
    for (const entry of priorRefunds) {
      for (const l of entry.lines ?? []) {
        previouslyRefundedByLineId.set(
          l.orderLineId,
          (previouslyRefundedByLineId.get(l.orderLineId) ?? 0) + l.quantity,
        );
      }
    }

    const isExplicitPartial = Boolean(input.lines && input.lines.length > 0);
    const refundMethod = input.refundMethod ?? "ORIGINAL";
    const totalReceiptAmountCents = Number(
      receipt.totalCents ?? receipt.payment.amountAppliedCents,
    );
    const remainingRefundableCents = Math.max(
      0,
      totalReceiptAmountCents - priorRefundedAmountCents,
    );

    const plannedLines: Array<{
      line: NonNullable<typeof receipt.order>["lines"][number];
      quantity: number;
      disposition: "RESTOCK" | "DAMAGED";
      amountCents: number;
    }> = [];

    if (receipt.order) {
      const orderLines = receipt.order.lines;
      if (isExplicitPartial) {
        for (const reqLine of input.lines!) {
          const matched = orderLines.find(
            (ol) =>
              (reqLine.orderLineId && ol.id === reqLine.orderLineId) ||
              (reqLine.sku && ol.sku === reqLine.sku),
          );
          if (!matched) {
            throw new BadRequestException(
              `Line "${reqLine.orderLineId ?? reqLine.sku ?? "unknown"}" was not found on this receipt's order.`,
            );
          }
          const alreadyQty = previouslyRefundedByLineId.get(matched.id) ?? 0;
          const existingPlanned = plannedLines
            .filter((p) => p.line.id === matched.id)
            .reduce((s, p) => s + p.quantity, 0);
          const remainingQty = Math.max(
            0,
            matched.quantity - alreadyQty - existingPlanned,
          );
          if (reqLine.quantity <= 0 || reqLine.quantity > remainingQty) {
            throw new BadRequestException(
              `Cannot refund ${reqLine.quantity} of "${matched.sku ?? matched.id}". Only ${remainingQty} remaining refundable.`,
            );
          }
          const lineTotalCents = Number(
            matched.lineTotalCents ??
              (matched.unitPriceCents ?? 0) * matched.quantity,
          );
          const lineRefundCents =
            matched.quantity > 0
              ? Math.round((lineTotalCents * reqLine.quantity) / matched.quantity)
              : 0;
          plannedLines.push({
            line: matched,
            quantity: reqLine.quantity,
            disposition: reqLine.disposition ?? "RESTOCK",
            amountCents: lineRefundCents,
          });
        }
      } else {
        for (const ol of orderLines) {
          const alreadyQty = previouslyRefundedByLineId.get(ol.id) ?? 0;
          const remainingQty = Math.max(0, ol.quantity - alreadyQty);
          if (remainingQty <= 0) continue;
          const lineTotalCents = Number(
            ol.lineTotalCents ?? (ol.unitPriceCents ?? 0) * ol.quantity,
          );
          const lineRefundCents =
            ol.quantity > 0
              ? Math.round((lineTotalCents * remainingQty) / ol.quantity)
              : 0;
          plannedLines.push({
            line: ol,
            quantity: remainingQty,
            disposition: "RESTOCK",
            amountCents: lineRefundCents,
          });
        }
      }
    }

    const totalRemainingQtyBefore = receipt.order
      ? receipt.order.lines.reduce(
          (sum, ol) =>
            sum + Math.max(0, ol.quantity - (previouslyRefundedByLineId.get(ol.id) ?? 0)),
          0,
        )
      : 0;
    const totalRequestedQty = plannedLines.reduce((sum, p) => sum + p.quantity, 0);
    const isFullRefund =
      !receipt.order ||
      !isExplicitPartial ||
      totalRequestedQty >= totalRemainingQtyBefore;

    const computedRefundCents = isFullRefund
      ? remainingRefundableCents
      : Math.min(
          remainingRefundableCents,
          Math.max(
            0,
            plannedLines.reduce((sum, p) => sum + p.amountCents, 0),
          ),
        );

    const now = new Date();
    const refunded = await this.prismaService.raw.$transaction(async (tx) => {
      if (isFullRefund) {
        const claim = await tx.customerPayment.updateMany({
          where: {
            id: receipt.paymentId,
            organizationId,
            status: CustomerPaymentStatus.COMPLETED,
          },
          data: {
            status: CustomerPaymentStatus.VOIDED,
            voidedAt: now,
            voidReason: reason,
          },
        });
        if (claim.count !== 1) {
          throw new ConflictException(
            "Receipt payment status changed concurrently. Refresh and retry.",
          );
        }
        if (receipt.orderId && typeof tx.customerPayment.updateMany === "function") {
          await tx.customerPayment.updateMany({
            where: {
              orderId: receipt.orderId,
              organizationId,
              status: CustomerPaymentStatus.COMPLETED,
              id: { not: receipt.paymentId },
            },
            data: {
              status: CustomerPaymentStatus.VOIDED,
              voidedAt: now,
              voidReason: reason,
            },
          });
        }
      }

      if (receipt.salesInvoice && isFullRefund) {
        const nextInvPaid = Math.max(
          0,
          receipt.salesInvoice.paidAmountCents - receipt.payment.amountAppliedCents,
        );
        await tx.salesInvoice.update({
          where: { id: receipt.salesInvoice.id },
          data: {
            paidAmountCents: nextInvPaid,
            status: SalesInvoiceStatus.VOID,
            voidedAt: now,
            voidReason: reason,
            updatedByUserId: approverUserId,
          },
        });
      }

      if (receipt.order) {
        const order = receipt.order;
        const hasDeductedStock =
          order.status === OrderStatus.COMPLETED ||
          order.status === OrderStatus.FULFILLED ||
          order.status === OrderStatus.PARTIALLY_FULFILLED;

        if (hasDeductedStock) {
          for (const planned of plannedLines) {
            const { line, quantity: refundQty, disposition } = planned;
            if (line.fulfilledBaseQty > 0 && refundQty > 0) {
              const unitBaseRatio =
                line.quantity > 0
                  ? Math.round((line.fulfilledBaseQty * refundQty) / line.quantity)
                  : line.fulfilledBaseQty;
              const targets = await resolveLineStockTargets(
                tx,
                organizationId,
                line.item,
                unitBaseRatio,
                Math.max(1, refundQty),
              );
              for (const target of targets) {
                if (target.baseQty <= 0) continue;
                const existingBal = await tx.stockBalance.findUnique({
                  where: {
                    organizationId_itemId_locationId: {
                      organizationId,
                      itemId: target.itemId,
                      locationId: order.locationId,
                    },
                  },
                });
                const prevOnHand = existingBal?.onHandQty ?? 0;
                if (disposition === "RESTOCK") {
                  const nextOnHand = prevOnHand + target.baseQty;
                  if (existingBal) {
                    await tx.stockBalance.update({
                      where: { id: existingBal.id },
                      data: { onHandQty: nextOnHand },
                    });
                  } else {
                    await tx.stockBalance.create({
                      data: {
                        organizationId,
                        itemId: target.itemId,
                        locationId: order.locationId,
                        onHandQty: nextOnHand,
                        reservedQty: 0,
                      },
                    });
                  }
                  await tx.stockMovement.create({
                    data: {
                      organizationId,
                      itemId: target.itemId,
                      locationId: order.locationId,
                      type: StockMovementType.SALE_RETURN,
                      quantityDelta: target.baseQty,
                      balanceAfter: nextOnHand,
                      referenceType: "PaymentReceipt",
                      referenceId: receipt.id,
                      reason: `${isFullRefund ? "Refund" : "Partial refund"} ${receipt.receiptNumber} (restock): ${reason}`,
                      actorUserId: approverUserId,
                    },
                  });
                } else {
                  await tx.stockMovement.create({
                    data: {
                      organizationId,
                      itemId: target.itemId,
                      locationId: order.locationId,
                      type: StockMovementType.EXPIRY_WRITEOFF,
                      quantityDelta: 0,
                      balanceAfter: prevOnHand,
                      referenceType: "PaymentReceipt",
                      referenceId: receipt.id,
                      reason: `${isFullRefund ? "Refund" : "Partial refund"} ${receipt.receiptNumber} (damaged - not restocked, qty ${target.baseQty}): ${reason}`,
                      actorUserId: approverUserId,
                    },
                  });
                }
              }
            }

            if (disposition === "RESTOCK" && line.addons?.length && line.fulfilledBaseQty > 0) {
              const unitBaseRatio =
                line.quantity > 0
                  ? Math.round((line.fulfilledBaseQty * refundQty) / line.quantity)
                  : line.fulfilledBaseQty;
              for (const addon of line.addons) {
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
                const restoreQty = addon.componentBaseQtyPerUnit * unitBaseRatio;
                if (restoreQty <= 0) continue;
                const existingBal = await tx.stockBalance.findUnique({
                  where: {
                    organizationId_itemId_locationId: {
                      organizationId,
                      itemId: addon.componentItemId,
                      locationId: order.locationId,
                    },
                  },
                });
                const prevOnHand = existingBal?.onHandQty ?? 0;
                const nextOnHand = prevOnHand + restoreQty;
                if (existingBal) {
                  await tx.stockBalance.update({
                    where: { id: existingBal.id },
                    data: { onHandQty: nextOnHand },
                  });
                } else {
                  await tx.stockBalance.create({
                    data: {
                      organizationId,
                      itemId: addon.componentItemId,
                      locationId: order.locationId,
                      onHandQty: nextOnHand,
                      reservedQty: 0,
                    },
                  });
                }
                await tx.stockMovement.create({
                  data: {
                    organizationId,
                    itemId: addon.componentItemId,
                    locationId: order.locationId,
                    type: StockMovementType.SALE_RETURN,
                    quantityDelta: restoreQty,
                    balanceAfter: nextOnHand,
                    referenceType: "PaymentReceipt",
                    referenceId: receipt.id,
                    reason: `${isFullRefund ? "Refund" : "Partial refund"} ${receipt.receiptNumber} addon: ${reason}`,
                    actorUserId: approverUserId,
                  },
                });
              }
            }
          }
        } else if (isFullRefund) {
          await releaseOrderStockInTransaction(tx, {
            organizationId,
            orderId: order.id,
          });
        }

        const nextOrderPaid = Math.max(
          0,
          order.paidAmountCents - computedRefundCents,
        );
        const orderMeta =
          order.metadata &&
          typeof order.metadata === "object" &&
          !Array.isArray(order.metadata)
            ? (order.metadata as Record<string, unknown>)
            : {};
        const refundEntry: ReceiptRefundEntry = {
          id: `rfnd_${now.getTime()}`,
          refundedAt: now.toISOString(),
          amountCents: computedRefundCents,
          refundMethod,
          reason,
          approvedByUserId: approverUserId,
          managerPinVerified: true,
          isPartial: !isFullRefund,
          lines: plannedLines.map((p) => ({
            orderLineId: p.line.id,
            sku: p.line.sku ?? "",
            name: p.line.name ?? p.line.description ?? p.line.sku ?? "Item",
            quantity: p.quantity,
            amountCents: p.amountCents,
            disposition: p.disposition,
          })),
        };
        const updatedRefunds = [...priorRefunds, refundEntry];
        const nextRefundedTotalCents =
          priorRefundedAmountCents + computedRefundCents;
        const nextRefundStatus = isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED";

        await tx.order.update({
          where: { id: order.id },
          data: {
            paidAmountCents: nextOrderPaid,
            ...(isFullRefund
              ? {
                  status: OrderStatus.CANCELLED,
                  cancelledAt: now,
                  cancelReason: reason,
                }
              : {}),
            metadata: {
              ...orderMeta,
              refundStatus: nextRefundStatus,
              refundedAmountCents: nextRefundedTotalCents,
              refunds: updatedRefunds,
            } as unknown as Prisma.InputJsonValue,
            updatedByUserId: approverUserId,
          },
        });

        if (typeof tx.paymentReceipt.update === "function") {
          await tx.paymentReceipt.update({
            where: { id: receipt.id },
            data: {
              snapshot: {
                ...existingSnapshot,
                refundStatus: nextRefundStatus,
                refundedAmountCents: nextRefundedTotalCents,
                refunds: updatedRefunds,
              } as unknown as Prisma.InputJsonValue,
            },
          });
        }
      } else if (typeof tx.paymentReceipt.update === "function") {
        const nextRefundedTotalCents =
          priorRefundedAmountCents + computedRefundCents;
        await tx.paymentReceipt.update({
          where: { id: receipt.id },
          data: {
            snapshot: {
              ...existingSnapshot,
              refundStatus: "REFUNDED",
              refundedAmountCents: nextRefundedTotalCents,
            } as unknown as Prisma.InputJsonValue,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: approverUserId,
          action: isFullRefund ? "receipt.refunded" : "receipt.partially_refunded",
          resourceType: "PaymentReceipt",
          resourceId: receipt.id,
          metadata: {
            receiptNumber: receipt.receiptNumber,
            paymentNumber: receipt.payment.paymentNumber,
            orderId: receipt.orderId,
            amountRefundedCents: computedRefundCents,
            isPartial: !isFullRefund,
            refundMethod,
            reason,
            managerPinVerified: true,
            lines: plannedLines.map((p) => ({
              orderLineId: p.line.id,
              sku: p.line.sku,
              quantity: p.quantity,
              disposition: p.disposition,
              amountCents: p.amountCents,
            })),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      const kraCreditNote =
        (await this.kraCompliance?.fiscalizeReceiptRefundCreditNote(
          organizationId,
          {
            receiptId: receipt.id,
            refundReference: `rfnd_${now.getTime()}`,
            refundAmountCents: computedRefundCents,
            reason,
            currency: receipt.currency,
          },
          approverUserId,
          tx,
        )) ?? null;

      return {
        refunded: true,
        isPartial: !isFullRefund,
        refundStatus: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
        receiptId: receipt.id,
        receiptNumber: receipt.receiptNumber,
        paymentId: receipt.paymentId,
        orderId: receipt.orderId,
        amountRefundedCents: computedRefundCents,
        totalRefundedCents: priorRefundedAmountCents + computedRefundCents,
        refundMethod,
        voidedAt: now,
        reason,
        kraCreditNote,
        lines: plannedLines.map((p) => ({
          orderLineId: p.line.id,
          sku: p.line.sku,
          quantity: p.quantity,
          disposition: p.disposition,
          amountCents: p.amountCents,
        })),
      };
    });

    this.analyticsService.captureDomainEvent({
      event: refunded.isPartial ? "receipt.partially_refunded" : "receipt.refunded",
      distinctId: approverUserId,
      organizationId,
      properties: {
        receipt_id: refunded.receiptId,
        payment_id: refunded.paymentId,
        order_id: refunded.orderId,
        amount_refunded_cents: refunded.amountRefundedCents,
        is_partial: refunded.isPartial,
      },
    });

    return refunded;
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
