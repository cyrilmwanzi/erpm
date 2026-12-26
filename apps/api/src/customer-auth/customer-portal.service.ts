import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import {
  CustomerAccountStatus,
  CustomerOtpChannel,
  CustomerOtpPurpose,
  CustomerPoStatus,
  CustomerStatus,
  DeliveryMode,
  DeliveryStage,
  FulfillmentStatus,
  FulfillmentType,
  ItemStatus,
  ItemType,
  ItemVariantKind,
  OrderChannel,
  OrderStatus,
  OrderType,
  PaymentMethod,
  Prisma,
  SalesInvoiceStatus,
} from "@scace/db";
import { AddonsService } from "../addons/addons.service.js";
import type {
  AddonSelectionInput,
  EffectiveAddonGroup,
  ResolvedSelectedAddon,
} from "../addons/addons.types.js";
import { getEnv } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import type {
  PrintableInvoiceDocument,
  PrintableParty,
  PrintableReceiptDocument,
} from "../orders/document-renderer.utils.js";
import {
  DEFAULT_ORGANIZATION_DOCUMENT_SETTINGS,
  normalizeOrganizationDocumentSettings,
  type NormalizedOrganizationDocumentSettings,
} from "../orders/document-templates.utils.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import type { AuthenticatedCustomer } from "./customer-auth.decorators.js";
import { CustomerAuthService } from "./customer-auth.service.js";
import {
  hashCustomerPassword,
  maskDestination,
  normalizeCustomerEmail,
  normalizeCustomerPhone,
  signCustomerAccessJwt,
  verifyCustomerPassword,
} from "./customer-auth.utils.js";

export interface UpdateCustomerPortalProfileInput {
  name?: string;
  companyName?: string | null;
  taxId?: string | null;
  billingAddressLine1?: string | null;
  billingAddressLine2?: string | null;
  billingCity?: string | null;
  billingState?: string | null;
  billingPostalCode?: string | null;
  billingCountry?: string | null;
  shippingAddressLine1?: string | null;
  shippingAddressLine2?: string | null;
  shippingCity?: string | null;
  shippingState?: string | null;
  shippingPostalCode?: string | null;
  shippingCountry?: string | null;
}

export interface ChangeCustomerPasswordInput {
  currentPassword?: string;
  newPassword: string;
}

export interface RequestContactOtpInput {
  channel: CustomerOtpChannel;
  identifier: string;
}

export interface VerifyContactOtpInput {
  channel: CustomerOtpChannel;
  identifier: string;
  code: string;
}

export interface PortalListOrdersQuery {
  status?: OrderStatus;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface PortalListInvoicesQuery {
  status?: SalesInvoiceStatus;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface PortalListReceiptsQuery {
  orderId?: string;
  salesInvoiceId?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface PortalListDeliveriesQuery {
  status?: FulfillmentStatus;
  deliveryStage?: DeliveryStage;
  limit: number;
  cursor?: string;
}

export interface PortalListPosQuery {
  status?: CustomerPoStatus;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface SubmitPortalPoLineInput {
  itemId: string;
  quantity: number;
  description?: string | null;
  unitOfMeasure?: string | null;
}

export interface SubmitPortalPoInput {
  poNumber: string;
  issueDate?: string | null;
  expiryDate?: string | null;
  notes?: string | null;
  lines: SubmitPortalPoLineInput[];
}

export interface PortalPlannedLineInput {
  itemId: string;
  quantity: number;
  packId?: string | null;
  servicePlanId?: string | null;
  isCustom?: boolean;
  customizationSpecs?: Record<string, unknown> | null;
  customNotes?: string | null;
  requestedDueAt?: string | null;
  addonSelections?: AddonSelectionInput[];
}

export interface PortalListCatalogQuery {
  type?: ItemType;
  variantKind?: ItemVariantKind;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface PortalCheckAvailabilityInput {
  locationId: string;
  orderType?: OrderType;
  promoCodes?: string[];
  targetSlotStart?: string | null;
  lines: PortalPlannedLineInput[];
}

export interface PortalListSlotsQuery {
  locationId: string;
  orderType?: OrderType;
  from?: string;
  to?: string;
  requiredUnits?: number;
}

export interface SubmitPortalCustomPreorderInput {
  locationId: string;
  orderType: "CUSTOM" | "PREORDER";
  promoCodes?: string[];
  notes?: string | null;
  scheduledTargetAt?: string | null;
  slotWindowStart?: string | null;
  slotWindowEnd?: string | null;
  fulfillmentType?: FulfillmentType;
  deliveryMode?: DeliveryMode | null;
  deliveryAddressLine1?: string | null;
  deliveryAddressLine2?: string | null;
  deliveryCity?: string | null;
  deliveryState?: string | null;
  deliveryPostalCode?: string | null;
  deliveryCountry?: string | null;
  deliveryInstructions?: string | null;
  pickupInstructions?: string | null;
  lines: PortalPlannedLineInput[];
}

function generateDocNumber(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

@Injectable()
export class CustomerPortalService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(CustomerAuthService)
    private readonly customerAuthService: CustomerAuthService,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
    @Optional()
    @Inject(OrderPlanningService)
    private readonly orderPlanningService?: OrderPlanningService,
    @Optional()
    @Inject(AddonsService)
    private readonly addonsService?: AddonsService,
  ) {}

  private requireOrderPlanning(): OrderPlanningService {
    if (!this.orderPlanningService) {
      throw new BadRequestException("Order planning module is not enabled.");
    }
    return this.orderPlanningService;
  }

  private toSyntheticOrgTenant(
    auth: AuthenticatedCustomer,
  ): AuthenticatedOrganization {
    return {
      organizationId: auth.organizationId,
      memberId: auth.customerAccountId,
      role: "viewer",
      userId: auth.customerAccountId,
    };
  }

  async getProfile(auth: AuthenticatedCustomer) {
    const [account, customer] = await Promise.all([
      this.prismaService.raw.customerAccount.findFirst({
        where: {
          id: auth.customerAccountId,
          organizationId: auth.organizationId,
        },
        select: {
          id: true,
          status: true,
          email: true,
          phone: true,
          emailVerified: true,
          phoneVerified: true,
          passwordHash: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prismaService.raw.customer.findFirst({
        where: {
          id: auth.customerId,
          organizationId: auth.organizationId,
        },
        select: {
          id: true,
          code: true,
          type: true,
          status: true,
          name: true,
          companyName: true,
          email: true,
          phone: true,
          taxId: true,
          currency: true,
          paymentTermsDays: true,
          billingAddressLine1: true,
          billingAddressLine2: true,
          billingCity: true,
          billingState: true,
          billingPostalCode: true,
          billingCountry: true,
          shippingAddressLine1: true,
          shippingAddressLine2: true,
          shippingCity: true,
          shippingState: true,
          shippingPostalCode: true,
          shippingCountry: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    if (!account || !customer) {
      throw new NotFoundException("Customer profile was not found.");
    }

    return {
      organization: {
        id: auth.organizationId,
        slug: auth.organizationSlug,
        name: auth.organizationName,
      },
      account: {
        id: account.id,
        status: account.status,
        email: account.email,
        phone: account.phone,
        emailVerified: account.emailVerified,
        phoneVerified: account.phoneVerified,
        hasPassword: Boolean(account.passwordHash),
        lastLoginAt: account.lastLoginAt,
        createdAt: account.createdAt,
        updatedAt: account.updatedAt,
      },
      customer,
    };
  }

  async updateProfile(
    auth: AuthenticatedCustomer,
    input: UpdateCustomerPortalProfileInput,
    ipAddress?: string,
  ) {
    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.customer.findFirst({
        where: {
          id: auth.customerId,
          organizationId: auth.organizationId,
          status: CustomerStatus.ACTIVE,
        },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundException("Active customer profile was not found.");
      }

      await tx.customer.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.companyName !== undefined
            ? { companyName: input.companyName?.trim() || null }
            : {}),
          ...(input.taxId !== undefined
            ? { taxId: input.taxId?.trim() || null }
            : {}),
          ...(input.billingAddressLine1 !== undefined
            ? { billingAddressLine1: input.billingAddressLine1?.trim() || null }
            : {}),
          ...(input.billingAddressLine2 !== undefined
            ? { billingAddressLine2: input.billingAddressLine2?.trim() || null }
            : {}),
          ...(input.billingCity !== undefined
            ? { billingCity: input.billingCity?.trim() || null }
            : {}),
          ...(input.billingState !== undefined
            ? { billingState: input.billingState?.trim() || null }
            : {}),
          ...(input.billingPostalCode !== undefined
            ? { billingPostalCode: input.billingPostalCode?.trim() || null }
            : {}),
          ...(input.billingCountry !== undefined
            ? { billingCountry: input.billingCountry?.trim() || null }
            : {}),
          ...(input.shippingAddressLine1 !== undefined
            ? {
                shippingAddressLine1:
                  input.shippingAddressLine1?.trim() || null,
              }
            : {}),
          ...(input.shippingAddressLine2 !== undefined
            ? {
                shippingAddressLine2:
                  input.shippingAddressLine2?.trim() || null,
              }
            : {}),
          ...(input.shippingCity !== undefined
            ? { shippingCity: input.shippingCity?.trim() || null }
            : {}),
          ...(input.shippingState !== undefined
            ? { shippingState: input.shippingState?.trim() || null }
            : {}),
          ...(input.shippingPostalCode !== undefined
            ? { shippingPostalCode: input.shippingPostalCode?.trim() || null }
            : {}),
          ...(input.shippingCountry !== undefined
            ? { shippingCountry: input.shippingCountry?.trim() || null }
            : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          action: "customer_portal.profile_updated",
          resourceType: "Customer",
          resourceId: existing.id,
          metadata: {
            customerAccountId: auth.customerAccountId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getProfile(auth);
  }

  async changePassword(
    auth: AuthenticatedCustomer,
    input: ChangeCustomerPasswordInput,
    ipAddress?: string,
  ) {
    const account = await this.prismaService.raw.customerAccount.findFirst({
      where: {
        id: auth.customerAccountId,
        organizationId: auth.organizationId,
      },
      select: {
        id: true,
        passwordHash: true,
        tokenVersion: true,
      },
    });
    if (!account) {
      throw new NotFoundException("Customer account was not found.");
    }

    if (account.passwordHash) {
      if (
        !input.currentPassword ||
        !verifyCustomerPassword(input.currentPassword, account.passwordHash)
      ) {
        throw new UnauthorizedException("Current password is incorrect.");
      }
    }

    const newPasswordHash = hashCustomerPassword(input.newPassword);
    const now = new Date();

    const { updatedAccount, revokedOtherSessions } =
      await this.prismaService.raw.$transaction(async (tx) => {
        const upd = await tx.customerAccount.update({
          where: { id: account.id },
          data: {
            passwordHash: newPasswordHash,
            tokenVersion: { increment: 1 },
          },
          select: { id: true, tokenVersion: true },
        });

        const revoked = await tx.customerSession.updateMany({
          where: {
            organizationId: auth.organizationId,
            customerAccountId: account.id,
            id: { not: auth.sessionId },
            revokedAt: null,
          },
          data: {
            revokedAt: now,
            revokedReason: "password_changed",
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            action: "customer_portal.password_changed",
            resourceType: "CustomerAccount",
            resourceId: account.id,
            metadata: {
              revokedOtherSessions: revoked.count,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return { updatedAccount: upd, revokedOtherSessions: revoked.count };
      });

    const jwt = signCustomerAccessJwt({
      customerAccountId: auth.customerAccountId,
      customerId: auth.customerId,
      organizationId: auth.organizationId,
      sessionId: auth.sessionId,
      tokenVersion: updatedAccount.tokenVersion,
    });

    return {
      changed: true,
      revokedOtherSessions,
      tokenType: "Bearer",
      accessToken: jwt.token,
      expiresIn: jwt.expiresIn,
      expiresAt: jwt.expiresAt.toISOString(),
    };
  }

  async requestContactOtp(
    auth: AuthenticatedCustomer,
    input: RequestContactOtpInput,
    ipAddress?: string,
  ) {
    const normalized =
      input.channel === CustomerOtpChannel.EMAIL
        ? normalizeCustomerEmail(input.identifier)
        : normalizeCustomerPhone(input.identifier);

    const conflict = await this.prismaService.raw.customerAccount.findFirst({
      where: {
        organizationId: auth.organizationId,
        id: { not: auth.customerAccountId },
        ...(input.channel === CustomerOtpChannel.EMAIL
          ? { email: normalized }
          : { phone: normalized }),
      },
      select: { id: true },
    });

    if (conflict) {
      throw new ConflictException(
        `That ${input.channel.toLowerCase()} is already registered to another customer account in this organization.`,
      );
    }

    const challenge = await this.customerAuthService.createAndSendOtpChallenge({
      organizationId: auth.organizationId,
      organizationName: auth.organizationName,
      customerAccountId: auth.customerAccountId,
      channel: input.channel,
      identifier: normalized,
      purpose: CustomerOtpPurpose.CONTACT_VERIFY,
      ipAddress,
    });

    const env = getEnv();
    return {
      sent: true,
      channel: input.channel,
      destinationMasked: maskDestination(input.channel, normalized),
      expiresAt: challenge.expiresAt.toISOString(),
      expiresInSeconds: env.CUSTOMER_OTP_TTL_SECONDS,
    };
  }

  async verifyContactOtp(
    auth: AuthenticatedCustomer,
    input: VerifyContactOtpInput,
    ipAddress?: string,
  ) {
    const normalized =
      input.channel === CustomerOtpChannel.EMAIL
        ? normalizeCustomerEmail(input.identifier)
        : normalizeCustomerPhone(input.identifier);

    await this.customerAuthService.consumeOtpChallenge({
      organizationId: auth.organizationId,
      channel: input.channel,
      identifier: normalized,
      purposes: [CustomerOtpPurpose.CONTACT_VERIFY],
      code: input.code,
    });

    try {
      await this.prismaService.raw.$transaction(async (tx) => {
        await tx.customerAccount.update({
          where: { id: auth.customerAccountId },
          data:
            input.channel === CustomerOtpChannel.EMAIL
              ? { email: normalized, emailVerified: true }
              : { phone: normalized, phoneVerified: true },
        });

        await tx.customer.update({
          where: { id: auth.customerId },
          data:
            input.channel === CustomerOtpChannel.EMAIL
              ? { email: normalized }
              : { phone: normalized },
        });

        await tx.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            action: "customer_portal.contact_verified",
            resourceType: "CustomerAccount",
            resourceId: auth.customerAccountId,
            metadata: {
              channel: input.channel,
              destinationMasked: maskDestination(input.channel, normalized),
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `That ${input.channel.toLowerCase()} is already linked to another customer account.`,
        );
      }
      throw error;
    }

    return this.getProfile(auth);
  }

  async listOrders(auth: AuthenticatedCustomer, query: PortalListOrdersQuery) {
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.raw.order.findMany({
      where: {
        organizationId: auth.organizationId,
        customerId: auth.customerId,
        ...(query.status ? { status: query.status } : {}),
        ...(search
          ? {
              OR: [
                { orderNumber: { contains: search, mode: "insensitive" } },
                { customerPoNumber: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        orderNumber: true,
        channel: true,
        orderType: true,
        planningStatus: true,
        status: true,
        customerPoNumber: true,
        currency: true,
        subtotalCents: true,
        discountTotalCents: true,
        taxCents: true,
        totalCents: true,
        paidAmountCents: true,
        scheduledTargetAt: true,
        slotWindowStart: true,
        slotWindowEnd: true,
        notes: true,
        confirmedAt: true,
        fulfilledAt: true,
        completedAt: true,
        cancelledAt: true,
        cancelReason: true,
        createdAt: true,
        updatedAt: true,
        location: {
          select: { id: true, name: true, code: true },
        },
        _count: {
          select: { lines: true, invoices: true },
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
      organizationId: auth.organizationId,
      customerId: auth.customerId,
      items,
      nextCursor,
    };
  }

  async getOrder(auth: AuthenticatedCustomer, orderId: string) {
    const order = await this.prismaService.raw.order.findFirst({
      where: {
        id: orderId,
        organizationId: auth.organizationId,
        customerId: auth.customerId,
      },
      select: {
        id: true,
        orderNumber: true,
        channel: true,
        orderType: true,
        planningStatus: true,
        status: true,
        customerPoNumber: true,
        customerPurchaseOrderId: true,
        currency: true,
        subtotalCents: true,
        discountTotalCents: true,
        taxCents: true,
        totalCents: true,
        paidAmountCents: true,
        scheduledTargetAt: true,
        slotWindowStart: true,
        slotWindowEnd: true,
        notes: true,
        confirmedAt: true,
        fulfilledAt: true,
        completedAt: true,
        cancelledAt: true,
        cancelReason: true,
        createdAt: true,
        updatedAt: true,
        location: {
          select: { id: true, name: true, code: true },
        },
        lines: {
          select: {
            id: true,
            itemId: true,
            sku: true,
            name: true,
            description: true,
            unitOfMeasure: true,
            unitsPerPack: true,
            quantity: true,
            fulfilledQty: true,
            isCustom: true,
            customizationSpecs: true,
            customNotes: true,
            requestedDueAt: true,
            unitPriceCents: true,
            addonsTotalCents: true,
            discountCents: true,
            lineTotalCents: true,
            addons: {
              select: {
                id: true,
                groupCode: true,
                groupName: true,
                optionCode: true,
                optionName: true,
                quantity: true,
                chargeScope: true,
                unitPriceDeltaCents: true,
                totalPriceDeltaCents: true,
                productionInstructions: true,
              },
              orderBy: { createdAt: "asc" },
            },
          },
          orderBy: { createdAt: "asc" },
        },
        invoices: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            currency: true,
            totalCents: true,
            paidAmountCents: true,
            issuedAt: true,
            dueAt: true,
            paidAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
        fulfillment: {
          select: {
            id: true,
            fulfillmentNumber: true,
            type: true,
            status: true,
            deliveryMode: true,
            deliveryStage: true,
            trackingCode: true,
            scheduledFulfillmentAt: true,
            deliveryWindowStart: true,
            deliveryWindowEnd: true,
            outForDeliveryAt: true,
            deliveredAt: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Customer order was not found.");
    }

    return order;
  }

  async listInvoices(
    auth: AuthenticatedCustomer,
    query: PortalListInvoicesQuery,
  ) {
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.raw.salesInvoice.findMany({
      where: {
        organizationId: auth.organizationId,
        customerId: auth.customerId,
        ...(query.status ? { status: query.status } : {}),
        ...(search
          ? {
              OR: [
                { invoiceNumber: { contains: search, mode: "insensitive" } },
                { customerPoNumber: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        invoiceNumber: true,
        orderId: true,
        customerPurchaseOrderId: true,
        customerPoNumber: true,
        status: true,
        currency: true,
        paymentTermsDays: true,
        subtotalCents: true,
        discountTotalCents: true,
        taxCents: true,
        totalCents: true,
        paidAmountCents: true,
        issuedAt: true,
        dueAt: true,
        paidAt: true,
        voidedAt: true,
        createdAt: true,
        updatedAt: true,
        order: {
          select: { id: true, orderNumber: true },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const sliced = hasMore ? records.slice(0, take) : records;
    const items = sliced.map((inv) => ({
      ...inv,
      balanceDueCents: Math.max(0, inv.totalCents - inv.paidAmountCents),
    }));
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: auth.organizationId,
      customerId: auth.customerId,
      items,
      nextCursor,
    };
  }

  async getInvoice(auth: AuthenticatedCustomer, invoiceId: string) {
    const invoice = await this.prismaService.raw.salesInvoice.findFirst({
      where: {
        id: invoiceId,
        organizationId: auth.organizationId,
        customerId: auth.customerId,
      },
      select: {
        id: true,
        invoiceNumber: true,
        orderId: true,
        customerPurchaseOrderId: true,
        customerPoNumber: true,
        status: true,
        currency: true,
        paymentTermsDays: true,
        subtotalCents: true,
        discountTotalCents: true,
        taxCents: true,
        totalCents: true,
        paidAmountCents: true,
        issuedAt: true,
        dueAt: true,
        paidAt: true,
        voidedAt: true,
        voidReason: true,
        notes: true,
        customerSnapshot: true,
        organizationSnapshot: true,
        createdAt: true,
        updatedAt: true,
        order: {
          select: { id: true, orderNumber: true, status: true },
        },
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            companyName: true,
            email: true,
            phone: true,
            taxId: true,
            billingAddressLine1: true,
            billingAddressLine2: true,
            billingCity: true,
            billingState: true,
            billingPostalCode: true,
            billingCountry: true,
          },
        },
        lines: {
          select: {
            id: true,
            sku: true,
            description: true,
            unitOfMeasure: true,
            quantity: true,
            unitPriceCents: true,
            discountCents: true,
            lineTotalCents: true,
          },
          orderBy: { createdAt: "asc" },
        },
        payments: {
          select: {
            id: true,
            paymentNumber: true,
            method: true,
            status: true,
            currency: true,
            amountAppliedCents: true,
            receivedAt: true,
            receipt: {
              select: {
                id: true,
                receiptNumber: true,
                issuedAt: true,
              },
            },
          },
          orderBy: { receivedAt: "desc" },
        },
      },
    });

    if (!invoice) {
      throw new NotFoundException("Customer invoice was not found.");
    }

    return {
      ...invoice,
      balanceDueCents: Math.max(0, invoice.totalCents - invoice.paidAmountCents),
    };
  }

  async buildInvoicePrintableDocument(
    auth: AuthenticatedCustomer,
    invoiceId: string,
  ): Promise<PrintableInvoiceDocument> {
    const invoice = await this.getInvoice(auth, invoiceId);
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

    const branding = await this.loadOrganizationBranding(auth.organizationId);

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
        name: orgSnap?.name ?? auth.organizationName,
        companyName:
          orgSnap?.companyLegalName ?? orgSnap?.name ?? auth.organizationName,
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

  async listReceipts(
    auth: AuthenticatedCustomer,
    query: PortalListReceiptsQuery,
  ) {
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.raw.paymentReceipt.findMany({
      where: {
        organizationId: auth.organizationId,
        customerId: auth.customerId,
        ...(query.orderId ? { orderId: query.orderId } : {}),
        ...(query.salesInvoiceId
          ? { salesInvoiceId: query.salesInvoiceId }
          : {}),
        ...(search
          ? {
              OR: [
                { receiptNumber: { contains: search, mode: "insensitive" } },
                {
                  order: {
                    orderNumber: { contains: search, mode: "insensitive" },
                  },
                },
                {
                  salesInvoice: {
                    invoiceNumber: { contains: search, mode: "insensitive" },
                  },
                },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        receiptNumber: true,
        channel: true,
        currency: true,
        totalCents: true,
        cashTenderedCents: true,
        changeGivenCents: true,
        issuedAt: true,
        order: { select: { id: true, orderNumber: true, status: true } },
        salesInvoice: {
          select: { id: true, invoiceNumber: true, status: true },
        },
        payment: {
          select: {
            id: true,
            paymentNumber: true,
            method: true,
            status: true,
            amountAppliedCents: true,
            reference: true,
            receivedAt: true,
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
      organizationId: auth.organizationId,
      customerId: auth.customerId,
      items,
      nextCursor,
    };
  }

  async getReceipt(auth: AuthenticatedCustomer, receiptId: string) {
    const receipt = await this.prismaService.raw.paymentReceipt.findFirst({
      where: {
        id: receiptId,
        organizationId: auth.organizationId,
        customerId: auth.customerId,
      },
      select: {
        id: true,
        receiptNumber: true,
        channel: true,
        currency: true,
        totalCents: true,
        cashTenderedCents: true,
        changeGivenCents: true,
        snapshot: true,
        issuedAt: true,
        order: { select: { id: true, orderNumber: true, status: true } },
        salesInvoice: {
          select: { id: true, invoiceNumber: true, status: true },
        },
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            companyName: true,
            email: true,
            phone: true,
          },
        },
        payment: {
          select: {
            id: true,
            paymentNumber: true,
            method: true,
            status: true,
            amountAppliedCents: true,
            reference: true,
            receivedAt: true,
          },
        },
      },
    });

    if (!receipt) {
      throw new NotFoundException("Customer receipt was not found.");
    }

    return receipt;
  }

  async buildReceiptPrintableDocument(
    auth: AuthenticatedCustomer,
    receiptId: string,
  ): Promise<PrintableReceiptDocument> {
    const [receipt, branding] = await Promise.all([
      this.getReceipt(auth, receiptId),
      this.loadOrganizationBranding(auth.organizationId),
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
        name: auth.organizationName,
        companyName: auth.organizationName,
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
            email: receipt.customer.email,
            phone: receipt.customer.phone,
          }
        : null,
      lines: [],
      branding,
    };

    const rawSnap = receipt.snapshot;
    if (!rawSnap || typeof rawSnap !== "object" || Array.isArray(rawSnap)) {
      return fallback;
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
    };
  }

  async buildLatestReceiptPrintableDocumentForOrder(
    auth: AuthenticatedCustomer,
    orderId: string,
  ): Promise<PrintableReceiptDocument> {
    const receipt = await this.prismaService.raw.paymentReceipt.findFirst({
      where: {
        orderId,
        organizationId: auth.organizationId,
        customerId: auth.customerId,
      },
      orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    if (!receipt) {
      throw new NotFoundException("No receipt was found for this order.");
    }
    return this.buildReceiptPrintableDocument(auth, receipt.id);
  }

  async listDeliveries(
    auth: AuthenticatedCustomer,
    query: PortalListDeliveriesQuery,
  ) {
    const take = Math.min(Math.max(query.limit, 1), 100);

    const records = await this.prismaService.raw.orderFulfillment.findMany({
      where: {
        organizationId: auth.organizationId,
        customerId: auth.customerId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.deliveryStage ? { deliveryStage: query.deliveryStage } : {}),
      },
      select: {
        id: true,
        fulfillmentNumber: true,
        orderId: true,
        type: true,
        status: true,
        deliveryMode: true,
        deliveryStage: true,
        trackingCode: true,
        parcelCount: true,
        attemptCount: true,
        maxAttempts: true,
        lastAttemptAt: true,
        nextRetryAt: true,
        scheduledFulfillmentAt: true,
        pickupWindowStart: true,
        pickupWindowEnd: true,
        deliveryWindowStart: true,
        deliveryWindowEnd: true,
        deliveryCity: true,
        deliveryState: true,
        deliveryCountry: true,
        courierName: true,
        outForDeliveryAt: true,
        readyAt: true,
        deliveredAt: true,
        completedAt: true,
        cancelledAt: true,
        createdAt: true,
        updatedAt: true,
        order: {
          select: { id: true, orderNumber: true, status: true },
        },
        location: {
          select: { id: true, name: true, code: true },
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
      organizationId: auth.organizationId,
      customerId: auth.customerId,
      items,
      nextCursor,
    };
  }

  async getDelivery(auth: AuthenticatedCustomer, fulfillmentId: string) {
    const fulfillment = await this.prismaService.raw.orderFulfillment.findFirst({
      where: {
        id: fulfillmentId,
        organizationId: auth.organizationId,
        customerId: auth.customerId,
      },
      select: {
        id: true,
        fulfillmentNumber: true,
        orderId: true,
        type: true,
        status: true,
        deliveryMode: true,
        deliveryStage: true,
        trackingCode: true,
        parcelCount: true,
        totalWeightGrams: true,
        codExpectedCents: true,
        codCollectedCents: true,
        codStatus: true,
        requiredPodMethod: true,
        podOtpVerifiedAt: true,
        attemptCount: true,
        maxAttempts: true,
        lastAttemptAt: true,
        nextRetryAt: true,
        returnedAt: true,
        returnReason: true,
        scheduledFulfillmentAt: true,
        pickupWindowStart: true,
        pickupWindowEnd: true,
        pickupInstructions: true,
        handoffConfirmedAt: true,
        deliveryAddressLine1: true,
        deliveryAddressLine2: true,
        deliveryCity: true,
        deliveryState: true,
        deliveryPostalCode: true,
        deliveryCountry: true,
        deliveryInstructions: true,
        deliveryWindowStart: true,
        deliveryWindowEnd: true,
        courierName: true,
        outForDeliveryAt: true,
        readyAt: true,
        deliveredAt: true,
        completedAt: true,
        cancelledAt: true,
        cancelReason: true,
        createdAt: true,
        updatedAt: true,
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            currency: true,
            totalCents: true,
          },
        },
        location: {
          select: { id: true, name: true, code: true },
        },
        deliveryAttempts: {
          select: {
            id: true,
            attemptNumber: true,
            outcome: true,
            failureReason: true,
            attemptedAt: true,
            nextRetryAt: true,
          },
          orderBy: { attemptNumber: "asc" },
        },
        deliveryProofs: {
          select: {
            id: true,
            method: true,
            recipientName: true,
            recipientRelation: true,
            otpVerified: true,
            capturedAt: true,
          },
          orderBy: { capturedAt: "desc" },
        },
        thirdPartyShipments: {
          select: {
            id: true,
            shipmentNumber: true,
            carrierNameSnapshot: true,
            status: true,
            serviceLevel: true,
            trackingNumber: true,
            waybillNumber: true,
            trackingUrl: true,
            dispatchedAt: true,
            deliveredAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
        runStops: {
          select: {
            id: true,
            sequence: true,
            status: true,
            etaAt: true,
            arrivedAt: true,
            completedAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!fulfillment) {
      throw new NotFoundException("Customer delivery was not found.");
    }

    return fulfillment;
  }

  async listPurchaseOrders(
    auth: AuthenticatedCustomer,
    query: PortalListPosQuery,
  ) {
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.raw.customerPurchaseOrder.findMany(
      {
        where: {
          organizationId: auth.organizationId,
          customerId: auth.customerId,
          ...(query.status ? { status: query.status } : {}),
          ...(search
            ? {
                OR: [
                  { poNumber: { contains: search, mode: "insensitive" } },
                  { internalRef: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          internalRef: true,
          poNumber: true,
          status: true,
          currency: true,
          paymentTermsDays: true,
          subtotalCents: true,
          discountTotalCents: true,
          taxCents: true,
          totalCents: true,
          invoicedAmountCents: true,
          issueDate: true,
          expiryDate: true,
          confirmedAt: true,
          cancelledAt: true,
          cancelReason: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { lines: true, orders: true, invoices: true },
          },
        },
        take: take + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      },
    );

    const hasMore = records.length > take;
    const items = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: auth.organizationId,
      customerId: auth.customerId,
      items,
      nextCursor,
    };
  }

  async getPurchaseOrder(auth: AuthenticatedCustomer, poId: string) {
    const po = await this.prismaService.raw.customerPurchaseOrder.findFirst({
      where: {
        id: poId,
        organizationId: auth.organizationId,
        customerId: auth.customerId,
      },
      select: {
        id: true,
        internalRef: true,
        poNumber: true,
        status: true,
        currency: true,
        paymentTermsDays: true,
        subtotalCents: true,
        discountTotalCents: true,
        taxCents: true,
        totalCents: true,
        invoicedAmountCents: true,
        issueDate: true,
        effectiveDate: true,
        expiryDate: true,
        notes: true,
        confirmedAt: true,
        cancelledAt: true,
        cancelReason: true,
        createdAt: true,
        updatedAt: true,
        lines: {
          select: {
            id: true,
            itemId: true,
            sku: true,
            name: true,
            description: true,
            unitOfMeasure: true,
            quantity: true,
            invoicedQuantity: true,
            unitPriceCents: true,
            discountCents: true,
            lineTotalCents: true,
            notes: true,
          },
          orderBy: { createdAt: "asc" },
        },
        orders: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalCents: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
        invoices: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalCents: true,
            paidAmountCents: true,
            issuedAt: true,
            dueAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!po) {
      throw new NotFoundException("Customer purchase order was not found.");
    }

    return po;
  }

  async submitPurchaseOrder(
    auth: AuthenticatedCustomer,
    input: SubmitPortalPoInput,
    ipAddress?: string,
  ) {
    if (!input.lines || input.lines.length === 0) {
      throw new BadRequestException(
        "A purchase order must contain at least one line item.",
      );
    }

    const customer = await this.prismaService.raw.customer.findFirst({
      where: {
        id: auth.customerId,
        organizationId: auth.organizationId,
        status: CustomerStatus.ACTIVE,
      },
      select: {
        id: true,
        currency: true,
        paymentTermsDays: true,
      },
    });

    if (!customer) {
      throw new NotFoundException("Active customer profile was not found.");
    }

    const itemIds = [...new Set(input.lines.map((l) => l.itemId))];
    const items = await this.prismaService.raw.item.findMany({
      where: {
        id: { in: itemIds },
        organizationId: auth.organizationId,
        status: ItemStatus.ACTIVE,
      },
      select: {
        id: true,
        sku: true,
        name: true,
        description: true,
        unitOfMeasure: true,
        salePriceCents: true,
        variantKind: true,
      },
    });
    const itemMap = new Map(items.map((it) => [it.id, it]));

    for (const line of input.lines) {
      const it = itemMap.get(line.itemId);
      if (!it) {
        throw new BadRequestException(
          `Item "${line.itemId}" is unavailable in this organization.`,
        );
      }
      if (it.variantKind === ItemVariantKind.TEMPLATE) {
        throw new BadRequestException(
          `Item "${it.sku}" is a template item. Select a concrete SKU.`,
        );
      }
    }

    let subtotalCents = 0;
    const calculatedLines = input.lines.map((l) => {
      const it = itemMap.get(l.itemId)!;
      const unitPriceCents = Math.max(0, it.salePriceCents);
      const lineTotalCents = l.quantity * unitPriceCents;
      subtotalCents += lineTotalCents;

      return {
        itemId: it.id,
        sku: it.sku,
        name: it.name,
        description: l.description?.trim() || it.description || it.name,
        unitOfMeasure: l.unitOfMeasure?.trim() || it.unitOfMeasure || "unit",
        quantity: l.quantity,
        unitPriceCents,
        discountCents: 0,
        lineTotalCents,
      };
    });

    const internalRef = generateDocNumber("CPO");
    const created = await this.prismaService.raw.$transaction(async (tx) => {
      const po = await tx.customerPurchaseOrder.create({
        data: {
          organizationId: auth.organizationId,
          internalRef,
          poNumber: input.poNumber.trim(),
          status: CustomerPoStatus.RECEIVED,
          customerId: customer.id,
          currency: customer.currency,
          paymentTermsDays: customer.paymentTermsDays,
          issueDate: input.issueDate ? new Date(input.issueDate) : new Date(),
          expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
          subtotalCents,
          discountTotalCents: 0,
          taxCents: 0,
          totalCents: subtotalCents,
          notes: input.notes?.trim() || null,
          metadata: {
            submittedVia: "customer_portal",
            customerAccountId: auth.customerAccountId,
          } as Prisma.InputJsonValue,
          lines: {
            create: calculatedLines.map((cl) => ({
              organizationId: auth.organizationId,
              itemId: cl.itemId,
              sku: cl.sku,
              name: cl.name,
              description: cl.description,
              unitOfMeasure: cl.unitOfMeasure,
              quantity: cl.quantity,
              unitPriceCents: cl.unitPriceCents,
              discountCents: cl.discountCents,
              lineTotalCents: cl.lineTotalCents,
            })),
          },
        },
        select: {
          id: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          action: "customer_portal.purchase_order_submitted",
          resourceType: "CustomerPurchaseOrder",
          resourceId: po.id,
          metadata: {
            customerId: auth.customerId,
            customerAccountId: auth.customerAccountId,
            poNumber: input.poNumber.trim(),
            totalCents: subtotalCents,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return po;
    });

    this.analyticsService.captureDomainEvent({
      event: "customer_portal.purchase_order_submitted",
      distinctId: `customer:${auth.customerId}`,
      organizationId: auth.organizationId,
      properties: {
        customerAccountId: auth.customerAccountId,
        customerId: auth.customerId,
        poId: created.id,
        totalCents: subtotalCents,
      },
    });

    return this.getPurchaseOrder(auth, created.id);
  }

  async cancelPurchaseOrder(
    auth: AuthenticatedCustomer,
    poId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const existing =
      await this.prismaService.raw.customerPurchaseOrder.findFirst({
        where: {
          id: poId,
          organizationId: auth.organizationId,
          customerId: auth.customerId,
        },
        include: {
          orders: {
            where: { status: { not: OrderStatus.CANCELLED } },
            select: { id: true },
          },
        },
      });

    if (!existing) {
      throw new NotFoundException("Customer purchase order was not found.");
    }

    if (existing.status !== CustomerPoStatus.RECEIVED) {
      throw new BadRequestException(
        `Only unconfirmed RECEIVED purchase orders can be cancelled by the customer (current status: ${existing.status}).`,
      );
    }

    if (existing.invoicedAmountCents > 0 || existing.orders.length > 0) {
      throw new BadRequestException(
        "Purchase orders with linked orders or invoices cannot be cancelled via self-service.",
      );
    }

    await this.prismaService.raw.$transaction(async (tx) => {
      await tx.customerPurchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: CustomerPoStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: reason?.trim() || "Cancelled by customer in portal",
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          action: "customer_portal.purchase_order_cancelled",
          resourceType: "CustomerPurchaseOrder",
          resourceId: existing.id,
          metadata: {
            customerId: auth.customerId,
            customerAccountId: auth.customerAccountId,
            reason: reason?.trim() || null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getPurchaseOrder(auth, existing.id);
  }

  private sanitizePortalAddonGroups(groups: EffectiveAddonGroup[]) {
    return groups
      .filter((g) => g.isEnabled)
      .map((g) => ({
        id: g.id,
        code: g.code,
        name: g.name,
        description: g.description,
        selectionMode: g.selectionMode,
        minSelections: g.minSelections,
        maxSelections: g.maxSelections,
        isRequired: g.isRequired,
        includedFreeSelections: g.includedFreeSelections,
        sortOrder: g.sortOrder,
        options: g.options
          .filter((o) => o.isEnabled)
          .map((o) => ({
            id: o.id,
            code: o.code,
            name: o.name,
            description: o.description,
            priceDeltaCents: o.priceDeltaCents,
            chargeScope: o.chargeScope,
            maxQuantity: o.maxQuantity,
            isDefault: o.isDefault,
            sortOrder: o.sortOrder,
          })),
      }));
  }

  private sanitizePortalSelectedAddons(addons: ResolvedSelectedAddon[]) {
    return addons.map((a) => ({
      addonGroupId: a.addonGroupId,
      addonOptionId: a.addonOptionId,
      groupCode: a.groupCode,
      groupName: a.groupName,
      optionCode: a.optionCode,
      optionName: a.optionName,
      quantity: a.quantity,
      freeQuantity: a.freeQuantity,
      billableQuantity: a.billableQuantity,
      chargeScope: a.chargeScope,
      unitPriceDeltaCents: a.unitPriceDeltaCents,
      totalPriceDeltaCents: a.totalPriceDeltaCents,
    }));
  }

  async listCatalogItems(
    auth: AuthenticatedCustomer,
    query: PortalListCatalogQuery,
  ) {
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.raw.item.findMany({
      where: {
        organizationId: auth.organizationId,
        status: ItemStatus.ACTIVE,
        type: query.type ?? ItemType.SELLABLE,
        ...(query.variantKind ? { variantKind: query.variantKind } : {}),
        ...(search
          ? {
              OR: [
                { sku: { contains: search, mode: "insensitive" } },
                { name: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        sku: true,
        name: true,
        description: true,
        type: true,
        variantKind: true,
        parentItemId: true,
        unitOfMeasure: true,
        salePriceCents: true,
        currency: true,
        variantAttributes: {
          select: {
            option: { select: { id: true, code: true, name: true } },
            optionValue: {
              select: { id: true, code: true, label: true, swatchHex: true },
            },
          },
        },
        variants: {
          where: { status: ItemStatus.ACTIVE },
          select: {
            id: true,
            sku: true,
            name: true,
            salePriceCents: true,
            currency: true,
            variantAttributes: {
              select: {
                option: { select: { id: true, code: true, name: true } },
                optionValue: {
                  select: {
                    id: true,
                    code: true,
                    label: true,
                    swatchHex: true,
                  },
                },
              },
            },
          },
          orderBy: { sku: "asc" },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });

    const hasMore = records.length > take;
    const items = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: auth.organizationId,
      items,
      nextCursor,
    };
  }

  async getCatalogItem(auth: AuthenticatedCustomer, itemId: string) {
    const item = await this.prismaService.raw.item.findFirst({
      where: {
        id: itemId,
        organizationId: auth.organizationId,
        status: ItemStatus.ACTIVE,
      },
      select: {
        id: true,
        sku: true,
        name: true,
        description: true,
        type: true,
        variantKind: true,
        parentItemId: true,
        parentItem: {
          select: { id: true, sku: true, name: true, salePriceCents: true },
        },
        unitOfMeasure: true,
        salePriceCents: true,
        currency: true,
        packs: {
          where: { isActive: true },
          select: {
            id: true,
            code: true,
            name: true,
            unitOfMeasure: true,
            unitsPerPack: true,
          },
          orderBy: { unitsPerPack: "asc" },
        },
        variantAttributes: {
          select: {
            option: { select: { id: true, code: true, name: true } },
            optionValue: {
              select: { id: true, code: true, label: true, swatchHex: true },
            },
          },
        },
        variants: {
          where: { status: ItemStatus.ACTIVE },
          select: {
            id: true,
            sku: true,
            name: true,
            salePriceCents: true,
            currency: true,
            variantAttributes: {
              select: {
                option: { select: { id: true, code: true, name: true } },
                optionValue: {
                  select: {
                    id: true,
                    code: true,
                    label: true,
                    swatchHex: true,
                  },
                },
              },
            },
          },
          orderBy: { sku: "asc" },
        },
      },
    });

    if (!item) {
      throw new NotFoundException("Catalog item was not found.");
    }

    const effectiveAddons = this.addonsService
      ? await this.prismaService.raw.$transaction((tx) =>
          this.addonsService!.resolveEffectiveAddonsForItemInTx(
            tx,
            auth.organizationId,
            item.id,
          ),
        )
      : [];

    return {
      organizationId: auth.organizationId,
      item: {
        ...item,
        addonGroups: this.sanitizePortalAddonGroups(effectiveAddons),
      },
    };
  }

  async checkOrderAvailability(
    auth: AuthenticatedCustomer,
    input: PortalCheckAvailabilityInput,
  ) {
    const result = await this.requireOrderPlanning().evaluateAvailability(
      this.toSyntheticOrgTenant(auth),
      {
        locationId: input.locationId,
        customerId: auth.customerId,
        orderType: input.orderType ?? OrderType.PREORDER,
        promoCodes: input.promoCodes,
        targetSlotStart: input.targetSlotStart ?? null,
        lines: input.lines.map((l) => ({
          itemId: l.itemId,
          quantity: l.quantity,
          packId: l.packId ?? null,
          servicePlanId: l.servicePlanId ?? null,
          isCustom: Boolean(l.isCustom),
          customizationSpecs: l.customizationSpecs ?? null,
          customNotes: l.customNotes ?? null,
          requestedDueAt: l.requestedDueAt ?? null,
          addonSelections: l.addonSelections,
        })),
      },
      { isPortalCaller: true },
    );

    const mapCustomerReadiness = (
      status: string,
    ): "READY_FROM_STOCK" | "MADE_TO_ORDER" | "MATERIAL_CONSTRAINED" | "NEEDS_REVIEW" => {
      if (status === "READY_FROM_STOCK") return "READY_FROM_STOCK";
      if (status === "MATERIAL_CONSTRAINED") return "MATERIAL_CONSTRAINED";
      if (status === "NEEDS_ENGINEERING_REVIEW") return "NEEDS_REVIEW";
      return "MADE_TO_ORDER";
    };

    const mapSlotState = (
      state: string,
    ): "OPEN" | "LIMITED" | "FULL" | "CUTOFF_PASSED" => {
      if (state === "CAPACITY_CONSTRAINED" || state === "FULL") return "FULL";
      if (state === "CUTOFF_PASSED") return "CUTOFF_PASSED";
      if (state === "LIMITED") return "LIMITED";
      return "OPEN";
    };

    return {
      organizationId: auth.organizationId,
      location: result.location,
      quote: {
        ...result.quote,
        lines: result.quote.lines.map((ql) => ({
          ...ql,
          selectedAddons: this.sanitizePortalSelectedAddons(
            ql.selectedAddons ?? [],
          ),
        })),
      },
      summary: {
        overallStatus: result.summary.slotBlocked
          ? "CAPACITY_CONSTRAINED"
          : !result.summary.allMaterialsReady
            ? "MATERIAL_CONSTRAINED"
            : result.summary.hasProductionNeeded
              ? "MADE_TO_ORDER"
              : "READY_FROM_STOCK",
        hasProductionNeeded: result.summary.hasProductionNeeded,
        allMaterialsReady: result.summary.allMaterialsReady,
        slotBlocked: result.summary.slotBlocked,
      },
      lines: result.lines.map((l) => ({
        lineIndex: l.lineIndex,
        itemId: l.itemId,
        sku: l.sku,
        name: l.name,
        isCustom: l.isCustom,
        quantity: l.quantity,
        unitsPerPack: l.unitsPerPack,
        requestedBaseQty: l.requestedBaseQty,
        inStockQty: l.reservableFromStockQty,
        productionRequiredQty: l.productionRequiredQty,
        addonsTotalCents: l.addonsTotalCents,
        selectedAddons: this.sanitizePortalSelectedAddons(
          l.selectedAddons ?? [],
        ),
        readinessStatus: mapCustomerReadiness(l.readinessStatus),
        materialReady: l.materialReady,
      })),
      targetSlot: result.targetSlot
        ? {
            slotStart: result.targetSlot.slotStart,
            slotEnd: result.targetSlot.slotEnd,
            state: mapSlotState(result.targetSlot.state),
          }
        : null,
    };
  }

  async listAvailableSlots(
    auth: AuthenticatedCustomer,
    query: PortalListSlotsQuery,
  ) {
    const res = await this.requireOrderPlanning().getAvailableSlots(
      this.toSyntheticOrgTenant(auth),
      {
        locationId: query.locationId,
        orderType: query.orderType ?? OrderType.PREORDER,
        from: query.from,
        to: query.to,
        requiredUnits: query.requiredUnits,
      },
    );

    return {
      organizationId: auth.organizationId,
      location: res.location,
      slotIntervalMinutes: res.policy.slotIntervalMinutes,
      cutoffLeadMinutes: res.policy.cutoffLeadMinutes,
      slots: res.slots.map((s) => ({
        slotStart: s.slotStart,
        slotEnd: s.slotEnd,
        state:
          s.state === "CAPACITY_CONSTRAINED" || s.state === "FULL"
            ? ("FULL" as const)
            : s.state,
      })),
    };
  }

  async submitCustomOrPreorder(
    auth: AuthenticatedCustomer,
    input: SubmitPortalCustomPreorderInput,
    ipAddress?: string,
  ) {
    const tracking =
      await this.requireOrderPlanning().createOrConfirmCustomPreorder(
        this.toSyntheticOrgTenant(auth),
        {
          locationId: input.locationId,
          customerId: auth.customerId,
          orderType:
            input.orderType === "CUSTOM" ? OrderType.CUSTOM : OrderType.PREORDER,
          promoCodes: input.promoCodes,
          notes: input.notes ?? null,
          scheduledTargetAt: input.scheduledTargetAt ?? null,
          slotWindowStart: input.slotWindowStart ?? null,
          slotWindowEnd: input.slotWindowEnd ?? null,
          autoPlanProduction: true,
          autoAssignOperators: true,
          fulfillmentType: input.fulfillmentType ?? FulfillmentType.PREORDER,
          deliveryMode: input.deliveryMode ?? null,
          deliveryAddressLine1: input.deliveryAddressLine1 ?? null,
          deliveryAddressLine2: input.deliveryAddressLine2 ?? null,
          deliveryCity: input.deliveryCity ?? null,
          deliveryState: input.deliveryState ?? null,
          deliveryPostalCode: input.deliveryPostalCode ?? null,
          deliveryCountry: input.deliveryCountry ?? null,
          deliveryInstructions: input.deliveryInstructions ?? null,
          pickupInstructions: input.pickupInstructions ?? null,
          overrideCapacity: false,
          lines: input.lines.map((l) => ({
            itemId: l.itemId,
            quantity: l.quantity,
            packId: l.packId ?? null,
            servicePlanId: l.servicePlanId ?? null,
            isCustom: Boolean(l.isCustom),
            customizationSpecs: l.customizationSpecs ?? null,
            customNotes: l.customNotes ?? null,
            requestedDueAt: l.requestedDueAt ?? null,
            addonSelections: l.addonSelections,
          })),
        },
        {
          isPortalCaller: true,
          channel: OrderChannel.PORTAL,
          customerAccountId: auth.customerAccountId,
        },
        ipAddress,
      );

    return this.sanitizePortalTracking(tracking);
  }

  async getOrderTracking(auth: AuthenticatedCustomer, orderId: string) {
    const tracking = await this.requireOrderPlanning().getOrderTrackingTimeline(
      this.toSyntheticOrgTenant(auth),
      orderId,
      { restrictCustomerId: auth.customerId },
    );

    return this.sanitizePortalTracking(tracking);
  }

  private sanitizePortalTracking(
    tracking: Awaited<
      ReturnType<OrderPlanningService["getOrderTrackingTimeline"]>
    >,
  ) {
    return {
      order: tracking.order,
      lines: tracking.lines.map((l) => ({
        id: l.id,
        sku: l.sku,
        name: l.name,
        isCustom: l.isCustom,
        customizationSpecs: l.customizationSpecs,
        customNotes: l.customNotes,
        quantity: l.quantity,
        orderedBaseQty: l.orderedBaseQty,
        reservedBaseQty: l.reservedBaseQty,
        fulfilledBaseQty: l.fulfilledBaseQty,
        productionRequiredBaseQty: l.productionRequiredBaseQty,
        requestedDueAt: l.requestedDueAt,
        addonsTotalCents: l.addonsTotalCents,
        addons: (l.addons ?? []).map((a) => ({
          id: a.id,
          groupCode: a.groupCode,
          groupName: a.groupName,
          optionCode: a.optionCode,
          optionName: a.optionName,
          quantity: a.quantity,
          chargeScope: a.chargeScope,
          unitPriceDeltaCents: a.unitPriceDeltaCents,
          totalPriceDeltaCents: a.totalPriceDeltaCents,
        })),
      })),
      slotWindow: tracking.capacityReservations
        .filter((r) => r.status !== "RELEASED")
        .slice(0, 1)
        .map((r) => ({
          status: r.status,
          slotStart: r.slotStart,
          slotEnd: r.slotEnd,
        }))[0] ?? null,
      production: tracking.production,
      fulfillment: tracking.fulfillment
        ? {
            id: tracking.fulfillment.id,
            fulfillmentNumber: tracking.fulfillment.fulfillmentNumber,
            type: tracking.fulfillment.type,
            status: tracking.fulfillment.status,
            deliveryStage: tracking.fulfillment.deliveryStage,
            trackingCode: tracking.fulfillment.trackingCode,
            depositRequiredCents: tracking.fulfillment.depositRequiredCents,
            depositStatus: tracking.fulfillment.depositStatus,
            scheduledFulfillmentAt:
              tracking.fulfillment.scheduledFulfillmentAt,
            readyAt: tracking.fulfillment.readyAt,
            deliveredAt: tracking.fulfillment.deliveredAt,
            completedAt: tracking.fulfillment.completedAt,
          }
        : null,
    };
  }
}
