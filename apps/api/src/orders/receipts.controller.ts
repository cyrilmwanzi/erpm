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
  Res,
} from "@nestjs/common";
import { CustomerPaymentStatus } from "@scace/db";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import {
  renderReceiptHtml,
  renderReceiptPdf,
} from "./document-renderer.utils.js";
import {
  DOCUMENT_HTML_CSP,
  documentTemplateQuerySchema,
} from "./document-templates.utils.js";
import { InvoicesPaymentsService } from "./invoices-payments.service.js";

const listPaymentsQuerySchema = z.object({
  orderId: z.string().trim().min(1).optional(),
  salesInvoiceId: z.string().trim().min(1).optional(),
  customerId: z.string().trim().min(1).optional(),
  status: z
    .enum([CustomerPaymentStatus.COMPLETED, CustomerPaymentStatus.VOIDED])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listReceiptsQuerySchema = z.object({
  orderId: z.string().trim().min(1).optional(),
  salesInvoiceId: z.string().trim().min(1).optional(),
  customerId: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const refundReceiptLineSchema = z.object({
  orderLineId: z.string().trim().min(1).optional(),
  sku: z.string().trim().min(1).optional(),
  quantity: z.number().int().min(1).max(1_000_000),
  disposition: z.enum(["RESTOCK", "DAMAGED"]).default("RESTOCK"),
});

const refundReceiptSchema = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
  managerPin: z.string().trim().min(4).max(12),
  refundMethod: z
    .enum(["ORIGINAL", "CASH", "MPESA_MANUAL", "AIRTEL_MONEY", "CARD"])
    .optional(),
  lines: z.array(refundReceiptLineSchema).min(1).max(200).optional(),
});

function sanitizeFilenameSegment(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]/g, "_") || "receipt";
}

@Controller("api/v1")
@RequireActiveOrganization()
export class ReceiptsController {
  constructor(
    @Inject(InvoicesPaymentsService)
    private readonly invoicesPaymentsService: InvoicesPaymentsService,
  ) {}

  @Get("payments")
  @RequiredOrgPermissions({ payment: ["read"] })
  async listPayments(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listPaymentsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid payment query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.invoicesPaymentsService.listPayments(tenant, parsed.data);
  }

  @Get("payments/:paymentId")
  @RequiredOrgPermissions({ payment: ["read"] })
  async getPayment(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("paymentId") paymentId: string,
  ) {
    return this.invoicesPaymentsService.getPayment(tenant, paymentId);
  }

  @Get("receipts")
  @RequiredOrgPermissions({ receipt: ["read"] })
  async listReceipts(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listReceiptsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid receipt query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.invoicesPaymentsService.listReceipts(tenant, parsed.data);
  }

  @Get("receipts/:receiptId")
  @RequiredOrgPermissions({ receipt: ["read"] })
  async getReceipt(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("receiptId") receiptId: string,
  ) {
    return this.invoicesPaymentsService.getReceipt(tenant, receiptId);
  }

  @Get("receipts/:receiptId/html")
  @RequiredOrgPermissions({ receipt: ["read"] })
  async getReceiptHtml(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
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
    const doc = await this.invoicesPaymentsService.buildReceiptPrintableDocument(
      tenant,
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
  @RequiredOrgPermissions({ receipt: ["read"] })
  async getReceiptPdf(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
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
    const doc = await this.invoicesPaymentsService.buildReceiptPrintableDocument(
      tenant,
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
  @RequiredOrgPermissions({ receipt: ["read"] })
  async getOrderReceiptHtml(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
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
      await this.invoicesPaymentsService.buildLatestReceiptPrintableDocumentForOrder(
        tenant,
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
  @RequiredOrgPermissions({ receipt: ["read"] })
  async getOrderReceiptPdf(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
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
      await this.invoicesPaymentsService.buildLatestReceiptPrintableDocumentForOrder(
        tenant,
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

  @Post("receipts/:receiptId/refund")
  @RequiredOrgPermissions({ payment: ["void"] })
  async refundReceipt(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("receiptId") receiptId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = refundReceiptSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid receipt refund payload.",
        issues: parsed.error.issues,
      });
    }

    return this.invoicesPaymentsService.refundReceipt(
      tenant,
      receiptId,
      parsed.data,
      req.ip,
    );
  }
}
