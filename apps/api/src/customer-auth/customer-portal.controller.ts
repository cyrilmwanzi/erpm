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
  Res,
} from "@nestjs/common";
import {
  CustomerOtpChannel,
  CustomerPoStatus,
  DeliveryMode,
  DeliveryStage,
  FulfillmentStatus,
  FulfillmentType,
  ItemType,
  ItemVariantKind,
  OrderStatus,
  OrderType,
  SalesInvoiceStatus,
} from "@scace/db";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { addonSelectionInputSchema } from "../addons/addons.controller.js";
import {
  renderInvoiceHtml,
  renderInvoicePdf,
  renderReceiptHtml,
  renderReceiptPdf,
} from "../orders/document-renderer.utils.js";
import {
  DOCUMENT_HTML_CSP,
  documentTemplateQuerySchema,
} from "../orders/document-templates.utils.js";
import {
  CurrentCustomer,
  RequireCustomerAuth,
  type AuthenticatedCustomer,
} from "./customer-auth.decorators.js";
import { CustomerPortalService } from "./customer-portal.service.js";

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  companyName: z.string().trim().max(200).nullable().optional(),
  taxId: z.string().trim().max(64).nullable().optional(),
  billingAddressLine1: z.string().trim().max(200).nullable().optional(),
  billingAddressLine2: z.string().trim().max(200).nullable().optional(),
  billingCity: z.string().trim().max(120).nullable().optional(),
  billingState: z.string().trim().max(120).nullable().optional(),
  billingPostalCode: z.string().trim().max(40).nullable().optional(),
  billingCountry: z.string().trim().max(120).nullable().optional(),
  shippingAddressLine1: z.string().trim().max(200).nullable().optional(),
  shippingAddressLine2: z.string().trim().max(200).nullable().optional(),
  shippingCity: z.string().trim().max(120).nullable().optional(),
  shippingState: z.string().trim().max(120).nullable().optional(),
  shippingPostalCode: z.string().trim().max(40).nullable().optional(),
  shippingCountry: z.string().trim().max(120).nullable().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z.string().min(8).max(128),
});

const requestContactOtpSchema = z.object({
  channel: z.enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE]),
  identifier: z.string().trim().min(3).max(200),
});

const verifyContactOtpSchema = z.object({
  channel: z.enum([CustomerOtpChannel.EMAIL, CustomerOtpChannel.PHONE]),
  identifier: z.string().trim().min(3).max(200),
  code: z.string().trim().min(4).max(12),
});

const listOrdersQuerySchema = z.object({
  status: z
    .enum([
      OrderStatus.DRAFT,
      OrderStatus.CONFIRMED,
      OrderStatus.FULFILLED,
      OrderStatus.COMPLETED,
      OrderStatus.CANCELLED,
    ])
    .optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listInvoicesQuerySchema = z.object({
  status: z
    .enum([
      SalesInvoiceStatus.DRAFT,
      SalesInvoiceStatus.ISSUED,
      SalesInvoiceStatus.PARTIALLY_PAID,
      SalesInvoiceStatus.PAID,
      SalesInvoiceStatus.VOID,
    ])
    .optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listReceiptsQuerySchema = z.object({
  orderId: z.string().trim().min(1).optional(),
  salesInvoiceId: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listDeliveriesQuerySchema = z.object({
  status: z
    .enum([
      FulfillmentStatus.PENDING,
      FulfillmentStatus.IN_PROGRESS,
      FulfillmentStatus.READY,
      FulfillmentStatus.COMPLETED,
      FulfillmentStatus.CANCELLED,
    ])
    .optional(),
  deliveryStage: z
    .enum([
      DeliveryStage.NONE,
      DeliveryStage.PENDING_DISPATCH,
      DeliveryStage.ASSIGNED,
      DeliveryStage.PICKED_UP,
      DeliveryStage.IN_TRANSIT,
      DeliveryStage.OUT_FOR_DELIVERY,
      DeliveryStage.ATTEMPT_FAILED,
      DeliveryStage.RESCHEDULED,
      DeliveryStage.DELIVERED,
      DeliveryStage.RETURNED,
      DeliveryStage.CANCELLED,
    ])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listPosQuerySchema = z.object({
  status: z
    .enum([
      CustomerPoStatus.RECEIVED,
      CustomerPoStatus.CONFIRMED,
      CustomerPoStatus.PARTIALLY_INVOICED,
      CustomerPoStatus.INVOICED,
      CustomerPoStatus.COMPLETED,
      CustomerPoStatus.CANCELLED,
      CustomerPoStatus.REJECTED,
    ])
    .optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: "Must be a valid ISO date or datetime string.",
  });

const submitPoSchema = z.object({
  poNumber: z.string().trim().min(1).max(120),
  issueDate: dateStringSchema.nullable().optional(),
  expiryDate: dateStringSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(1_000_000),
        description: z.string().trim().max(500).nullable().optional(),
        unitOfMeasure: z.string().trim().max(40).nullable().optional(),
      }),
    )
    .min(1)
    .max(500),
});

const cancelPoSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const listCatalogQuerySchema = z.object({
  type: z
    .enum([
      ItemType.SELLABLE,
      ItemType.RAW_MATERIAL,
      ItemType.CONSUMABLE,
      ItemType.SERVICE,
    ])
    .optional(),
  variantKind: z
    .enum([
      ItemVariantKind.STANDARD,
      ItemVariantKind.TEMPLATE,
      ItemVariantKind.VARIANT,
    ])
    .optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const portalPlannedLineSchema = z.object({
  itemId: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(1_000_000),
  packId: z.string().trim().min(1).nullable().optional(),
  servicePlanId: z.string().trim().min(1).nullable().optional(),
  isCustom: z.boolean().optional(),
  customizationSpecs: z.record(z.string(), z.unknown()).nullable().optional(),
  customNotes: z.string().trim().max(2000).nullable().optional(),
  requestedDueAt: dateStringSchema.nullable().optional(),
  addonSelections: z.array(addonSelectionInputSchema).max(50).optional(),
});

const portalCheckAvailabilitySchema = z.object({
  locationId: z.string().trim().min(1),
  orderType: z
    .enum([OrderType.STANDARD, OrderType.CUSTOM, OrderType.PREORDER])
    .optional(),
  promoCodes: z.array(z.string().trim().min(1).max(64)).max(10).optional(),
  targetSlotStart: dateStringSchema.nullable().optional(),
  lines: z.array(portalPlannedLineSchema).min(1).max(100),
});

const portalSlotsQuerySchema = z.object({
  locationId: z.string().trim().min(1),
  orderType: z
    .enum([OrderType.STANDARD, OrderType.CUSTOM, OrderType.PREORDER])
    .optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  requiredUnits: z.coerce.number().int().min(0).max(1_000_000).optional(),
});

const portalSubmitOrderSchema = z.object({
  locationId: z.string().trim().min(1),
  orderType: z.enum([OrderType.CUSTOM, OrderType.PREORDER]),
  promoCodes: z.array(z.string().trim().min(1).max(64)).max(10).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  scheduledTargetAt: dateStringSchema.nullable().optional(),
  slotWindowStart: dateStringSchema.nullable().optional(),
  slotWindowEnd: dateStringSchema.nullable().optional(),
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
  lines: z.array(portalPlannedLineSchema).min(1).max(100),
});

function sanitizeFilenameSegment(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]/g, "_") || "document";
}

@Controller("api/v1/customer-portal")
@RequireCustomerAuth()
export class CustomerPortalController {
  constructor(
    @Inject(CustomerPortalService)
    private readonly customerPortalService: CustomerPortalService,
  ) {}

  @Get("catalog")
  async listCatalog(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Query() query: unknown,
  ) {
    const parsed = listCatalogQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid catalog query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.listCatalogItems(customer, parsed.data);
  }

  @Get("catalog/:itemId")
  async getCatalogItem(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("itemId") itemId: string,
  ) {
    return this.customerPortalService.getCatalogItem(customer, itemId);
  }

  @Get("profile")
  async getProfile(@CurrentCustomer() customer: AuthenticatedCustomer) {
    return this.customerPortalService.getProfile(customer);
  }

  @Patch("profile")
  async updateProfile(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateProfileSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer profile update payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.updateProfile(
      customer,
      parsed.data,
      req.ip,
    );
  }

  @Post("profile/change-password")
  async changePassword(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid password change payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.changePassword(
      customer,
      parsed.data,
      req.ip,
    );
  }

  @Post("profile/contact/request-otp")
  async requestContactOtp(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = requestContactOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid contact verification OTP request.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.requestContactOtp(
      customer,
      parsed.data,
      req.ip,
    );
  }

  @Post("profile/contact/verify-otp")
  async verifyContactOtp(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = verifyContactOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid contact verification OTP payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.verifyContactOtp(
      customer,
      parsed.data,
      req.ip,
    );
  }

  @Get("orders")
  async listOrders(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Query() query: unknown,
  ) {
    const parsed = listOrdersQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer orders query.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.listOrders(customer, parsed.data);
  }

  @Get("orders/:orderId")
  async getOrder(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("orderId") orderId: string,
  ) {
    return this.customerPortalService.getOrder(customer, orderId);
  }

  @Get("invoices")
  async listInvoices(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Query() query: unknown,
  ) {
    const parsed = listInvoicesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer invoices query.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.listInvoices(customer, parsed.data);
  }

  @Get("invoices/:invoiceId")
  async getInvoice(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("invoiceId") invoiceId: string,
  ) {
    return this.customerPortalService.getInvoice(customer, invoiceId);
  }

  @Get("invoices/:invoiceId/html")
  async getInvoiceHtml(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("invoiceId") invoiceId: string,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const parsedQuery = documentTemplateQuerySchema.safeParse(query ?? {});
    if (!parsedQuery.success) {
      throw new BadRequestException({
        message: "Invalid document template parameter.",
        issues: parsedQuery.error.issues,
      });
    }
    const doc = await this.customerPortalService.buildInvoicePrintableDocument(
      customer,
      invoiceId,
    );
    const html = renderInvoiceHtml(doc, { template: parsedQuery.data.template });
    return reply
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Cache-Control", "private, no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Content-Security-Policy", DOCUMENT_HTML_CSP)
      .send(html);
  }

  @Get("invoices/:invoiceId/pdf")
  async getInvoicePdf(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("invoiceId") invoiceId: string,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const parsedQuery = documentTemplateQuerySchema.safeParse(query ?? {});
    if (!parsedQuery.success) {
      throw new BadRequestException({
        message: "Invalid document template parameter.",
        issues: parsedQuery.error.issues,
      });
    }
    const doc = await this.customerPortalService.buildInvoicePrintableDocument(
      customer,
      invoiceId,
    );
    const pdfBuffer = renderInvoicePdf(doc, {
      template: parsedQuery.data.template,
    });
    const safeName = sanitizeFilenameSegment(doc.invoiceNumber);
    return reply
      .header("Content-Type", "application/pdf")
      .header(
        "Content-Disposition",
        `attachment; filename="invoice-${safeName}.pdf"`,
      )
      .header("Content-Length", String(pdfBuffer.byteLength))
      .header("Cache-Control", "private, no-store")
      .header("X-Content-Type-Options", "nosniff")
      .send(pdfBuffer);
  }

  @Get("receipts")
  async listReceipts(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Query() query: unknown,
  ) {
    const parsed = listReceiptsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer receipts query.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.listReceipts(customer, parsed.data);
  }

  @Get("receipts/:receiptId")
  async getReceipt(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("receiptId") receiptId: string,
  ) {
    return this.customerPortalService.getReceipt(customer, receiptId);
  }

  @Get("receipts/:receiptId/html")
  async getReceiptHtml(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("receiptId") receiptId: string,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const parsedQuery = documentTemplateQuerySchema.safeParse(query ?? {});
    if (!parsedQuery.success) {
      throw new BadRequestException({
        message: "Invalid document template parameter.",
        issues: parsedQuery.error.issues,
      });
    }
    const doc = await this.customerPortalService.buildReceiptPrintableDocument(
      customer,
      receiptId,
    );
    const html = renderReceiptHtml(doc, { template: parsedQuery.data.template });
    return reply
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Cache-Control", "private, no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Content-Security-Policy", DOCUMENT_HTML_CSP)
      .send(html);
  }

  @Get("receipts/:receiptId/pdf")
  async getReceiptPdf(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("receiptId") receiptId: string,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const parsedQuery = documentTemplateQuerySchema.safeParse(query ?? {});
    if (!parsedQuery.success) {
      throw new BadRequestException({
        message: "Invalid document template parameter.",
        issues: parsedQuery.error.issues,
      });
    }
    const doc = await this.customerPortalService.buildReceiptPrintableDocument(
      customer,
      receiptId,
    );
    const pdfBuffer = renderReceiptPdf(doc, {
      template: parsedQuery.data.template,
    });
    const safeName = sanitizeFilenameSegment(doc.receiptNumber);
    return reply
      .header("Content-Type", "application/pdf")
      .header(
        "Content-Disposition",
        `attachment; filename="receipt-${safeName}.pdf"`,
      )
      .header("Content-Length", String(pdfBuffer.byteLength))
      .header("Cache-Control", "private, no-store")
      .header("X-Content-Type-Options", "nosniff")
      .send(pdfBuffer);
  }

  @Get("orders/:orderId/receipt/html")
  async getOrderReceiptHtml(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("orderId") orderId: string,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const parsedQuery = documentTemplateQuerySchema.safeParse(query ?? {});
    if (!parsedQuery.success) {
      throw new BadRequestException({
        message: "Invalid document template parameter.",
        issues: parsedQuery.error.issues,
      });
    }
    const doc =
      await this.customerPortalService.buildLatestReceiptPrintableDocumentForOrder(
        customer,
        orderId,
      );
    const html = renderReceiptHtml(doc, { template: parsedQuery.data.template });
    return reply
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Cache-Control", "private, no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Content-Security-Policy", DOCUMENT_HTML_CSP)
      .send(html);
  }

  @Get("orders/:orderId/receipt/pdf")
  async getOrderReceiptPdf(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("orderId") orderId: string,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const parsedQuery = documentTemplateQuerySchema.safeParse(query ?? {});
    if (!parsedQuery.success) {
      throw new BadRequestException({
        message: "Invalid document template parameter.",
        issues: parsedQuery.error.issues,
      });
    }
    const doc =
      await this.customerPortalService.buildLatestReceiptPrintableDocumentForOrder(
        customer,
        orderId,
      );
    const pdfBuffer = renderReceiptPdf(doc, {
      template: parsedQuery.data.template,
    });
    const safeName = sanitizeFilenameSegment(doc.receiptNumber);
    return reply
      .header("Content-Type", "application/pdf")
      .header(
        "Content-Disposition",
        `attachment; filename="receipt-${safeName}.pdf"`,
      )
      .header("Content-Length", String(pdfBuffer.byteLength))
      .header("Cache-Control", "private, no-store")
      .header("X-Content-Type-Options", "nosniff")
      .send(pdfBuffer);
  }

  @Get("deliveries")
  async listDeliveries(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Query() query: unknown,
  ) {
    const parsed = listDeliveriesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer deliveries query.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.listDeliveries(customer, parsed.data);
  }

  @Get("deliveries/:fulfillmentId")
  async getDelivery(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("fulfillmentId") fulfillmentId: string,
  ) {
    return this.customerPortalService.getDelivery(customer, fulfillmentId);
  }

  @Get("purchase-orders")
  async listPurchaseOrders(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Query() query: unknown,
  ) {
    const parsed = listPosQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid customer purchase orders query.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.listPurchaseOrders(customer, parsed.data);
  }

  @Get("purchase-orders/:poId")
  async getPurchaseOrder(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("poId") poId: string,
  ) {
    return this.customerPortalService.getPurchaseOrder(customer, poId);
  }

  @Post("purchase-orders")
  async submitPurchaseOrder(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = submitPoSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid purchase order submission payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.submitPurchaseOrder(
      customer,
      parsed.data,
      req.ip,
    );
  }

  @Post("purchase-orders/:poId/cancel")
  async cancelPurchaseOrder(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("poId") poId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = cancelPoSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid purchase order cancellation payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.cancelPurchaseOrder(
      customer,
      poId,
      parsed.data.reason,
      req.ip,
    );
  }

  @Post("availability")
  async checkAvailability(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
  ) {
    const parsed = portalCheckAvailabilitySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid portal availability payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.checkOrderAvailability(
      customer,
      parsed.data,
    );
  }

  @Get("slots")
  async listAvailableSlots(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Query() query: unknown,
  ) {
    const parsed = portalSlotsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid portal slots query.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.listAvailableSlots(customer, parsed.data);
  }

  @Post("orders")
  async submitCustomOrPreorder(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = portalSubmitOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid custom order or preorder payload.",
        issues: parsed.error.issues,
      });
    }

    return this.customerPortalService.submitCustomOrPreorder(
      customer,
      parsed.data,
      req.ip,
    );
  }

  @Get("orders/:orderId/tracking")
  async getOrderTracking(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param("orderId") orderId: string,
  ) {
    return this.customerPortalService.getOrderTracking(customer, orderId);
  }
}
