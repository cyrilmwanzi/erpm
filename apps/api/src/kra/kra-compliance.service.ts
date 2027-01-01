import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  KraDocumentType,
  KraFailureMode,
  KraSubmissionStatus,
  KraTaxTypeCode,
  Prisma,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import { KraConfigService } from "./kra-config.service.js";
import { KraPlatformService } from "./kra-platform.service.js";
import { KraProviderRegistry } from "./kra-provider.registry.js";
import {
  KraProviderError,
  type KraSaleLineInput,
  type KraSaleOrCreditInput,
  type KraStockMovementInput,
} from "./kra-provider.types.js";
import { normalizeBranchId } from "./kra-security.utils.js";

export interface KraDocumentFiscalSummary {
  status: KraSubmissionStatus | "SKIPPED";
  provider: string | null;
  environment: string | null;
  cuInvoiceNumber: string | null;
  sdcId: string | null;
  mrcNo: string | null;
  internalData: string | null;
  receiptSignature: string | null;
  qrCodePayload: string | null;
  verificationUrl: string | null;
  originalCuInvoiceNo: string | null;
  fiscalizedAt: string | null;
  submissionId: string | null;
  lastErrorMessage: string | null;
}

function mapPaymentMethodToKraCode(method?: string | null): string {
  switch ((method ?? "").toUpperCase()) {
    case "MPESA":
    case "MOBILE_MONEY":
      return "06";
    case "CARD":
    case "CREDIT_CARD":
    case "DEBIT_CARD":
      return "05";
    case "BANK_TRANSFER":
    case "WIRE":
      return "04";
    case "CREDIT":
      return "02";
    case "CASH":
    default:
      return "01";
  }
}

function computeNextRetryAt(attemptCount: number): Date {
  const backoffSeconds = Math.min(3600, 30 * 2 ** Math.max(0, attemptCount - 1));
  return new Date(Date.now() + backoffSeconds * 1000);
}

@Injectable()
export class KraComplianceService {
  private readonly logger = new Logger(KraComplianceService.name);

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(KraPlatformService)
    private readonly platformService: KraPlatformService,
    @Inject(KraConfigService)
    private readonly configService: KraConfigService,
    @Inject(KraProviderRegistry)
    private readonly providerRegistry: KraProviderRegistry,
  ) {}

  async resolveActiveGate(organizationId: string) {
    const [entitlement, config] = await Promise.all([
      this.platformService.resolveOrganizationEntitlement(organizationId),
      this.prismaService.raw.kraConfiguration.findUnique({
        where: { organizationId },
      }),
    ]);

    if (!entitlement.platformAllowed || !config || !config.isEnabled) {
      return { active: false as const, entitlement, config };
    }
    if (!config.kraPin) {
      return { active: false as const, entitlement, config };
    }
    if (!entitlement.allowedProviders.includes(config.provider)) {
      return { active: false as const, entitlement, config };
    }

    return { active: true as const, entitlement, config };
  }

  private toFiscalSummary(
    sub: {
      id: string;
      status: KraSubmissionStatus;
      provider: string;
      environment: string;
      cuInvoiceNumber: string | null;
      sdcId: string | null;
      mrcNo: string | null;
      internalData: string | null;
      receiptSignature: string | null;
      qrCodePayload: string | null;
      verificationUrl: string | null;
      originalCuInvoiceNo: string | null;
      fiscalizedAt: Date | null;
      lastErrorMessage: string | null;
    } | null,
  ): KraDocumentFiscalSummary | null {
    if (!sub) return null;
    return {
      status: sub.status,
      provider: sub.provider,
      environment: sub.environment,
      cuInvoiceNumber: sub.cuInvoiceNumber,
      sdcId: sub.sdcId,
      mrcNo: sub.mrcNo,
      internalData: sub.internalData,
      receiptSignature: sub.receiptSignature,
      qrCodePayload: sub.qrCodePayload,
      verificationUrl: sub.verificationUrl,
      originalCuInvoiceNo: sub.originalCuInvoiceNo,
      fiscalizedAt: sub.fiscalizedAt ? sub.fiscalizedAt.toISOString() : null,
      submissionId: sub.id,
      lastErrorMessage: sub.lastErrorMessage,
    };
  }

  private async allocateInvoiceSequence(
    branchUnitId: string,
    db: Prisma.TransactionClient | typeof this.prismaService.raw = this.prismaService.raw,
  ): Promise<number> {
    const updated = await db.kraBranchUnit.update({
      where: { id: branchUnitId },
      data: { lastInvoiceSequence: { increment: 1 } },
      select: { lastInvoiceSequence: true },
    });
    return updated.lastInvoiceSequence;
  }

  async syncItem(
    organizationId: string,
    itemId: string,
    actorUserId?: string | null,
  ) {
    const gate = await this.resolveActiveGate(organizationId);
    if (!gate.active) {
      throw new BadRequestException(
        "KRA compliance is not enabled for this organization.",
      );
    }

    const item = await this.prismaService.raw.item.findFirst({
      where: { id: itemId, organizationId },
    });
    if (!item) {
      throw new NotFoundException("Item not found.");
    }

    const { context } = await this.configService.buildAdapterContext(
      organizationId,
    );
    const adapter = this.providerRegistry.getAdapter(context.provider);
    const itemClassCode = item.kraItemClassCode?.trim() || "99000000";

    const idempotencyKey = `item:${item.id}:v${item.version}:${Date.now()}`;
    try {
      const result = await adapter.syncItem(context, {
        itemId: item.id,
        sku: item.sku,
        name: item.name,
        description: item.description,
        kraTaxCode: item.kraTaxCode,
        kraItemClassCode: itemClassCode,
        kraItemTypeCode: item.kraItemTypeCode || "2",
        kraPackagingUnitCode: item.kraPackagingUnitCode || "NT",
        kraQuantityUnitCode: item.kraQuantityUnitCode || "U",
        kraOriginNationCode: item.kraOriginNationCode || "KE",
        unitPriceCents: item.salePriceCents,
        costPriceCents: item.costPriceCents,
        barcode: item.barcode,
        active: item.status === "ACTIVE",
      });

      const [updatedItem, submission] = await this.prismaService.raw.$transaction([
        this.prismaService.raw.item.update({
          where: { id: item.id },
          data: {
            kraItemClassCode: itemClassCode,
            kraRegisteredItemCode: result.registeredItemCode,
            kraLastSyncedAt: result.syncedAt,
            kraLastSyncError: null,
          },
        }),
        this.prismaService.raw.kraComplianceSubmission.create({
          data: {
            organizationId,
            kraConfigurationId: gate.config.id,
            documentType: KraDocumentType.ITEM_REGISTRATION,
            entityType: "Item",
            entityId: item.id,
            documentNumber: item.sku,
            provider: context.provider,
            environment: context.environment,
            status: KraSubmissionStatus.FISCALIZED,
            idempotencyKey,
            branchId: context.branchId,
            cuInvoiceNumber: result.registeredItemCode,
            responsePayload: (result.rawResponse ?? {}) as Prisma.InputJsonValue,
            attemptCount: 1,
            fiscalizedAt: result.syncedAt,
            createdByUserId: actorUserId ?? null,
          },
        }),
      ]);

      return {
        item: updatedItem,
        submission: this.toFiscalSummary(submission),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Item KRA sync failed.";
      const code = err instanceof KraProviderError ? err.options.code : "KRA_ITEM_SYNC_ERROR";
      const retryable = err instanceof KraProviderError ? err.options.retryable : true;

      await this.prismaService.raw.$transaction([
        this.prismaService.raw.item.update({
          where: { id: item.id },
          data: { kraLastSyncError: message.slice(0, 500) },
        }),
        this.prismaService.raw.kraComplianceSubmission.create({
          data: {
            organizationId,
            kraConfigurationId: gate.config.id,
            documentType: KraDocumentType.ITEM_REGISTRATION,
            entityType: "Item",
            entityId: item.id,
            documentNumber: item.sku,
            provider: context.provider,
            environment: context.environment,
            status: retryable
              ? KraSubmissionStatus.FAILED_RETRYABLE
              : KraSubmissionStatus.FAILED_PERMANENT,
            idempotencyKey,
            branchId: context.branchId,
            attemptCount: 1,
            nextRetryAt: retryable ? computeNextRetryAt(1) : null,
            lastErrorCode: code,
            lastErrorMessage: message.slice(0, 1000),
            createdByUserId: actorUserId ?? null,
          },
        }),
      ]);

      throw new BadRequestException(message);
    }
  }

  async syncPendingItemsBulk(
    organizationId: string,
    limit = 50,
    actorUserId?: string | null,
  ) {
    const gate = await this.resolveActiveGate(organizationId);
    if (!gate.active) {
      throw new BadRequestException(
        "KRA compliance is not enabled for this organization.",
      );
    }

    const items = await this.prismaService.raw.item.findMany({
      where: {
        organizationId,
        status: "ACTIVE",
        OR: [
          { kraLastSyncedAt: null },
          { kraLastSyncError: { not: null } },
        ],
      },
      take: limit,
      orderBy: { updatedAt: "desc" },
      select: { id: true, sku: true },
    });

    let synced = 0;
    let failed = 0;
    const errors: Array<{ itemId: string; sku: string; error: string }> = [];
    for (const item of items) {
      try {
        await this.syncItem(organizationId, item.id, actorUserId);
        synced += 1;
      } catch (err) {
        failed += 1;
        errors.push({
          itemId: item.id,
          sku: item.sku,
          error: err instanceof Error ? err.message : "Sync error",
        });
      }
    }

    return { attempted: items.length, synced, failed, errors };
  }

  async enqueueItemSyncIfEnabled(
    organizationId: string,
    itemId: string,
    actorUserId?: string | null,
  ): Promise<void> {
    try {
      const gate = await this.resolveActiveGate(organizationId);
      if (!gate.active || !gate.config.autoSyncItems) {
        return;
      }
      await this.syncItem(organizationId, itemId, actorUserId);
    } catch (err) {
      this.logger.warn(
        `Non-blocking KRA item auto-sync deferred for item ${itemId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async fiscalizeInvoice(
    organizationId: string,
    invoiceId: string,
    actorUserId?: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<KraDocumentFiscalSummary | null> {
    const gate = await this.resolveActiveGate(organizationId);
    if (!gate.active) return null;

    const db = tx ?? this.prismaService.raw;
    const idempotencyKey = `invoice:${invoiceId}`;
    const existing = await db.kraComplianceSubmission.findUnique({
      where: {
        organizationId_idempotencyKey: { organizationId, idempotencyKey },
      },
    });
    if (existing?.status === KraSubmissionStatus.FISCALIZED) {
      return this.toFiscalSummary(existing);
    }

    const invoice = await db.salesInvoice.findFirst({
      where: { id: invoiceId, organizationId },
      include: {
        lines: {
          include: {
            item: {
              select: {
                id: true,
                sku: true,
                kraTaxCode: true,
                kraItemClassCode: true,
                kraPackagingUnitCode: true,
                kraQuantityUnitCode: true,
              },
            },
          },
        },
        customer: {
          select: { id: true, name: true, taxId: true },
        },
        order: {
          select: { id: true, locationId: true },
        },
      },
    });

    if (!invoice) {
      throw new NotFoundException("Sales invoice not found for KRA fiscalization.");
    }

    const branchUnit = await this.configService.resolveBranchForLocation(
      organizationId,
      invoice.order?.locationId ?? null,
    );
    const branchId = normalizeBranchId(
      branchUnit?.branchId ?? gate.config.defaultBranchId,
    );
    const sequenceNo = branchUnit
      ? await this.allocateInvoiceSequence(branchUnit.id, db)
      : Date.now() % 1_000_000;

    const saleLines: KraSaleLineInput[] = invoice.lines.map((line) => ({
      itemId: line.itemId,
      itemCode: line.item?.sku ?? line.sku ?? line.id.slice(-8).toUpperCase(),
      itemClassCode: line.item?.kraItemClassCode?.trim() || "99000000",
      itemName: line.description,
      packagingUnitCode: line.item?.kraPackagingUnitCode || "NT",
      quantityUnitCode: line.item?.kraQuantityUnitCode || "U",
      quantity: line.quantity,
      unitPriceCents: line.unitPriceCents,
      discountCents: line.discountCents,
      lineTotalCents: line.lineTotalCents,
      taxCode: line.item?.kraTaxCode ?? KraTaxTypeCode.A,
    }));

    const payload: KraSaleOrCreditInput = {
      documentType: KraDocumentType.SALES_INVOICE,
      documentNumber: invoice.invoiceNumber,
      invoiceSequenceNo: sequenceNo,
      branchId,
      customerPin: invoice.customer?.taxId ?? null,
      customerName: invoice.customer?.name ?? "Customer",
      paymentMethodCode: mapPaymentMethodToKraCode("CREDIT"),
      currency: invoice.currency,
      subtotalCents: invoice.subtotalCents,
      discountCents: invoice.discountTotalCents,
      taxCents: invoice.taxCents,
      totalCents: invoice.totalCents,
      issuedAt: invoice.issuedAt ?? new Date(),
      lines: saleLines,
      idempotencyKey,
      remark: invoice.notes,
    };

    return this.executeSaleOrCreditSubmission({
      organizationId,
      kraConfigurationId: gate.config.id,
      failureMode: gate.config.failureMode,
      salesInvoiceId: invoice.id,
      paymentReceiptId: null,
      entityType: "SalesInvoice",
      entityId: invoice.id,
      documentNumber: invoice.invoiceNumber,
      payload,
      actorUserId,
      tx,
    });
  }

  async fiscalizeInvoiceVoidCreditNote(
    organizationId: string,
    invoiceId: string,
    reason?: string | null,
    actorUserId?: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<KraDocumentFiscalSummary | null> {
    const gate = await this.resolveActiveGate(organizationId);
    if (!gate.active) return null;

    const db = tx ?? this.prismaService.raw;
    const idempotencyKey = `invoice-void:${invoiceId}`;
    const existing = await db.kraComplianceSubmission.findUnique({
      where: {
        organizationId_idempotencyKey: { organizationId, idempotencyKey },
      },
    });
    if (existing?.status === KraSubmissionStatus.FISCALIZED) {
      return this.toFiscalSummary(existing);
    }

    const [invoice, originalSub] = await Promise.all([
      db.salesInvoice.findFirst({
        where: { id: invoiceId, organizationId },
        include: {
          lines: {
            include: {
              item: {
                select: {
                  sku: true,
                  kraTaxCode: true,
                  kraItemClassCode: true,
                  kraPackagingUnitCode: true,
                  kraQuantityUnitCode: true,
                },
              },
            },
          },
          customer: { select: { name: true, taxId: true } },
          order: { select: { locationId: true } },
        },
      }),
      db.kraComplianceSubmission.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId,
            idempotencyKey: `invoice:${invoiceId}`,
          },
        },
      }),
    ]);

    if (!invoice) return null;

    const branchUnit = await this.configService.resolveBranchForLocation(
      organizationId,
      invoice.order?.locationId ?? null,
    );
    const branchId = normalizeBranchId(
      branchUnit?.branchId ?? gate.config.defaultBranchId,
    );
    const sequenceNo = branchUnit
      ? await this.allocateInvoiceSequence(branchUnit.id, db)
      : Date.now() % 1_000_000;

    const originalSeqRaw = originalSub?.cuInvoiceNumber?.split("/").pop();
    const originalSeq =
      originalSeqRaw && /^\d+$/.test(originalSeqRaw)
        ? Number(originalSeqRaw)
        : 0;

    const payload: KraSaleOrCreditInput = {
      documentType: KraDocumentType.CREDIT_NOTE_INVOICE_VOID,
      documentNumber: `${invoice.invoiceNumber}-CR`,
      invoiceSequenceNo: sequenceNo,
      originalCuInvoiceNo: originalSub?.cuInvoiceNumber ?? null,
      originalInvoiceSequenceNo: originalSeq,
      branchId,
      customerPin: invoice.customer?.taxId ?? null,
      customerName: invoice.customer?.name ?? "Customer",
      paymentMethodCode: mapPaymentMethodToKraCode("CREDIT"),
      currency: invoice.currency,
      subtotalCents: invoice.subtotalCents,
      discountCents: invoice.discountTotalCents,
      taxCents: invoice.taxCents,
      totalCents: invoice.totalCents,
      issuedAt: new Date(),
      lines: invoice.lines.map((line) => ({
        itemId: line.itemId,
        itemCode: line.item?.sku ?? line.sku ?? line.id.slice(-8).toUpperCase(),
        itemClassCode: line.item?.kraItemClassCode?.trim() || "99000000",
        itemName: line.description,
        packagingUnitCode: line.item?.kraPackagingUnitCode || "NT",
        quantityUnitCode: line.item?.kraQuantityUnitCode || "U",
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        discountCents: line.discountCents,
        lineTotalCents: line.lineTotalCents,
        taxCode: line.item?.kraTaxCode ?? KraTaxTypeCode.A,
      })),
      idempotencyKey,
      remark: reason ?? `Credit note for voided ${invoice.invoiceNumber}`,
    };

    return this.executeSaleOrCreditSubmission({
      organizationId,
      kraConfigurationId: gate.config.id,
      failureMode: gate.config.failureMode,
      salesInvoiceId: invoice.id,
      paymentReceiptId: null,
      entityType: "SalesInvoice",
      entityId: invoice.id,
      documentNumber: `${invoice.invoiceNumber}-CR`,
      payload,
      actorUserId,
      tx,
    });
  }

  async fiscalizePosReceipt(
    organizationId: string,
    receiptId: string,
    actorUserId?: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<KraDocumentFiscalSummary | null> {
    const gate = await this.resolveActiveGate(organizationId);
    if (!gate.active) return null;

    const db = tx ?? this.prismaService.raw;
    const idempotencyKey = `receipt:${receiptId}`;
    const existing = await db.kraComplianceSubmission.findUnique({
      where: {
        organizationId_idempotencyKey: { organizationId, idempotencyKey },
      },
    });
    if (existing?.status === KraSubmissionStatus.FISCALIZED) {
      return this.toFiscalSummary(existing);
    }

    const receipt = await db.paymentReceipt.findFirst({
      where: { id: receiptId, organizationId },
      include: {
        payment: { select: { method: true } },
        customer: { select: { name: true, taxId: true } },
        order: {
          include: {
            lines: {
              include: {
                item: {
                  select: {
                    id: true,
                    sku: true,
                    kraTaxCode: true,
                    kraItemClassCode: true,
                    kraPackagingUnitCode: true,
                    kraQuantityUnitCode: true,
                  },
                },
              },
            },
          },
        },
        salesInvoice: {
          include: {
            lines: {
              include: {
                item: {
                  select: {
                    id: true,
                    sku: true,
                    kraTaxCode: true,
                    kraItemClassCode: true,
                    kraPackagingUnitCode: true,
                    kraQuantityUnitCode: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!receipt) {
      throw new NotFoundException("Payment receipt not found for KRA fiscalization.");
    }

    const branchUnit = await this.configService.resolveBranchForLocation(
      organizationId,
      receipt.order?.locationId ?? null,
    );
    const branchId = normalizeBranchId(
      branchUnit?.branchId ?? gate.config.defaultBranchId,
    );
    const sequenceNo = branchUnit
      ? await this.allocateInvoiceSequence(branchUnit.id, db)
      : Date.now() % 1_000_000;

    let lines: KraSaleLineInput[] = [];
    if (receipt.order?.lines?.length) {
      lines = receipt.order.lines.map((line) => ({
        itemId: line.itemId,
        itemCode: line.item?.sku ?? line.sku,
        itemClassCode: line.item?.kraItemClassCode?.trim() || "99000000",
        itemName: line.name,
        packagingUnitCode: line.item?.kraPackagingUnitCode || "NT",
        quantityUnitCode: line.item?.kraQuantityUnitCode || "U",
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        discountCents: line.discountCents,
        lineTotalCents: line.lineTotalCents,
        taxCode: line.item?.kraTaxCode ?? KraTaxTypeCode.A,
      }));
    } else if (receipt.salesInvoice?.lines?.length) {
      lines = receipt.salesInvoice.lines.map((line) => ({
        itemId: line.itemId,
        itemCode: line.item?.sku ?? line.sku ?? line.id.slice(-8).toUpperCase(),
        itemClassCode: line.item?.kraItemClassCode?.trim() || "99000000",
        itemName: line.description,
        packagingUnitCode: line.item?.kraPackagingUnitCode || "NT",
        quantityUnitCode: line.item?.kraQuantityUnitCode || "U",
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        discountCents: line.discountCents,
        lineTotalCents: line.lineTotalCents,
        taxCode: line.item?.kraTaxCode ?? KraTaxTypeCode.A,
      }));
    } else {
      lines = [
        {
          itemCode: receipt.receiptNumber,
          itemClassCode: "99000000",
          itemName: `Receipt ${receipt.receiptNumber}`,
          packagingUnitCode: "NT",
          quantityUnitCode: "U",
          quantity: 1,
          unitPriceCents: receipt.totalCents,
          discountCents: 0,
          lineTotalCents: receipt.totalCents,
          taxCode: KraTaxTypeCode.A,
        },
      ];
    }

    const snapshotObj =
      receipt.snapshot &&
      typeof receipt.snapshot === "object" &&
      !Array.isArray(receipt.snapshot)
        ? (receipt.snapshot as Record<string, unknown>)
        : {};
    const subtotalCents =
      typeof snapshotObj.subtotalCents === "number"
        ? snapshotObj.subtotalCents
        : receipt.order?.subtotalCents ?? receipt.totalCents;
    const taxCents =
      typeof snapshotObj.taxCents === "number"
        ? snapshotObj.taxCents
        : receipt.order?.taxCents ?? 0;
    const discountCents =
      typeof snapshotObj.discountTotalCents === "number"
        ? snapshotObj.discountTotalCents
        : receipt.order?.discountTotalCents ?? 0;

    const payload: KraSaleOrCreditInput = {
      documentType: KraDocumentType.POS_RECEIPT,
      documentNumber: receipt.receiptNumber,
      invoiceSequenceNo: sequenceNo,
      branchId,
      customerPin: receipt.customer?.taxId ?? null,
      customerName: receipt.customer?.name ?? "Walk-in Customer",
      paymentMethodCode: mapPaymentMethodToKraCode(receipt.payment?.method),
      currency: receipt.currency,
      subtotalCents,
      discountCents,
      taxCents,
      totalCents: receipt.totalCents,
      issuedAt: receipt.issuedAt,
      lines,
      idempotencyKey,
      remark: `POS Receipt ${receipt.receiptNumber}`,
    };

    const summary = await this.executeSaleOrCreditSubmission({
      organizationId,
      kraConfigurationId: gate.config.id,
      failureMode: gate.config.failureMode,
      salesInvoiceId: receipt.salesInvoiceId,
      paymentReceiptId: receipt.id,
      entityType: "PaymentReceipt",
      entityId: receipt.id,
      documentNumber: receipt.receiptNumber,
      payload,
      actorUserId,
      tx,
    });

    await this.mergeReceiptSnapshotKraFiscal(receipt.id, summary, db);
    return summary;
  }

  async fiscalizeReceiptRefundCreditNote(
    organizationId: string,
    params: {
      receiptId: string;
      refundReference: string;
      refundAmountCents: number;
      reason?: string | null;
      currency?: string;
    },
    actorUserId?: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<KraDocumentFiscalSummary | null> {
    const gate = await this.resolveActiveGate(organizationId);
    if (!gate.active) return null;

    const db = tx ?? this.prismaService.raw;
    const idempotencyKey = `receipt-refund:${params.receiptId}:${params.refundReference}`;
    const existing = await db.kraComplianceSubmission.findUnique({
      where: {
        organizationId_idempotencyKey: { organizationId, idempotencyKey },
      },
    });
    if (existing?.status === KraSubmissionStatus.FISCALIZED) {
      return this.toFiscalSummary(existing);
    }

    const [receipt, originalSub] = await Promise.all([
      db.paymentReceipt.findFirst({
        where: { id: params.receiptId, organizationId },
        include: {
          payment: { select: { method: true } },
          customer: { select: { name: true, taxId: true } },
          order: { select: { locationId: true } },
        },
      }),
      db.kraComplianceSubmission.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId,
            idempotencyKey: `receipt:${params.receiptId}`,
          },
        },
      }),
    ]);

    if (!receipt) return null;

    const branchUnit = await this.configService.resolveBranchForLocation(
      organizationId,
      receipt.order?.locationId ?? null,
    );
    const branchId = normalizeBranchId(
      branchUnit?.branchId ?? gate.config.defaultBranchId,
    );
    const sequenceNo = branchUnit
      ? await this.allocateInvoiceSequence(branchUnit.id, db)
      : Date.now() % 1_000_000;

    const originalSeqRaw = originalSub?.cuInvoiceNumber?.split("/").pop();
    const originalSeq =
      originalSeqRaw && /^\d+$/.test(originalSeqRaw)
        ? Number(originalSeqRaw)
        : 0;

    const payload: KraSaleOrCreditInput = {
      documentType: KraDocumentType.CREDIT_NOTE_RECEIPT_REFUND,
      documentNumber: `${receipt.receiptNumber}-REF`,
      invoiceSequenceNo: sequenceNo,
      originalCuInvoiceNo: originalSub?.cuInvoiceNumber ?? null,
      originalInvoiceSequenceNo: originalSeq,
      branchId,
      customerPin: receipt.customer?.taxId ?? null,
      customerName: receipt.customer?.name ?? "Walk-in Customer",
      paymentMethodCode: mapPaymentMethodToKraCode(receipt.payment?.method),
      currency: params.currency ?? receipt.currency,
      subtotalCents: params.refundAmountCents,
      discountCents: 0,
      taxCents: 0,
      totalCents: params.refundAmountCents,
      issuedAt: new Date(),
      lines: [
        {
          itemCode: receipt.receiptNumber,
          itemClassCode: "99000000",
          itemName: `Refund ${receipt.receiptNumber}`,
          packagingUnitCode: "NT",
          quantityUnitCode: "U",
          quantity: 1,
          unitPriceCents: params.refundAmountCents,
          discountCents: 0,
          lineTotalCents: params.refundAmountCents,
          taxCode: KraTaxTypeCode.B,
        },
      ],
      idempotencyKey,
      remark: params.reason ?? `POS Refund for ${receipt.receiptNumber}`,
    };

    return this.executeSaleOrCreditSubmission({
      organizationId,
      kraConfigurationId: gate.config.id,
      failureMode: gate.config.failureMode,
      salesInvoiceId: receipt.salesInvoiceId,
      paymentReceiptId: receipt.id,
      entityType: "PaymentReceipt",
      entityId: receipt.id,
      documentNumber: `${receipt.receiptNumber}-REF`,
      payload,
      actorUserId,
      tx,
    });
  }

  private async executeSaleOrCreditSubmission(params: {
    organizationId: string;
    kraConfigurationId: string;
    failureMode: KraFailureMode;
    salesInvoiceId: string | null;
    paymentReceiptId: string | null;
    entityType: string;
    entityId: string;
    documentNumber: string;
    payload: KraSaleOrCreditInput;
    actorUserId?: string | null;
    tx?: Prisma.TransactionClient;
  }): Promise<KraDocumentFiscalSummary> {
    const db = params.tx ?? this.prismaService.raw;
    const { context } = await this.configService.buildAdapterContext(
      params.organizationId,
      params.payload.branchId,
    );
    const adapter = this.providerRegistry.getAdapter(context.provider);

    try {
      const result = await adapter.submitSaleOrCreditNote(
        context,
        params.payload,
      );

      const saved = await db.kraComplianceSubmission.upsert({
        where: {
          organizationId_idempotencyKey: {
            organizationId: params.organizationId,
            idempotencyKey: params.payload.idempotencyKey,
          },
        },
        create: {
          organizationId: params.organizationId,
          kraConfigurationId: params.kraConfigurationId,
          salesInvoiceId: params.salesInvoiceId,
          paymentReceiptId: params.paymentReceiptId,
          documentType: params.payload.documentType,
          entityType: params.entityType,
          entityId: params.entityId,
          documentNumber: params.documentNumber,
          provider: context.provider,
          environment: context.environment,
          status: KraSubmissionStatus.FISCALIZED,
          idempotencyKey: params.payload.idempotencyKey,
          branchId: params.payload.branchId,
          currency: params.payload.currency,
          subtotalCents: params.payload.subtotalCents,
          taxCents: params.payload.taxCents,
          totalCents: params.payload.totalCents,
          cuInvoiceNumber: result.cuInvoiceNumber,
          sdcId: result.sdcId,
          mrcNo: result.mrcNo,
          internalData: result.internalData,
          receiptSignature: result.receiptSignature,
          qrCodePayload: result.qrCodePayload,
          verificationUrl: result.verificationUrl,
          originalCuInvoiceNo: params.payload.originalCuInvoiceNo ?? null,
          requestPayload: result.requestPayload as Prisma.InputJsonValue,
          responsePayload: result.responsePayload as Prisma.InputJsonValue,
          attemptCount: 1,
          fiscalizedAt: result.fiscalizedAt,
          createdByUserId: params.actorUserId ?? null,
        },
        update: {
          status: KraSubmissionStatus.FISCALIZED,
          cuInvoiceNumber: result.cuInvoiceNumber,
          sdcId: result.sdcId,
          mrcNo: result.mrcNo,
          internalData: result.internalData,
          receiptSignature: result.receiptSignature,
          qrCodePayload: result.qrCodePayload,
          verificationUrl: result.verificationUrl,
          requestPayload: result.requestPayload as Prisma.InputJsonValue,
          responsePayload: result.responsePayload as Prisma.InputJsonValue,
          attemptCount: { increment: 1 },
          lastErrorCode: null,
          lastErrorMessage: null,
          nextRetryAt: null,
          fiscalizedAt: result.fiscalizedAt,
        },
      });

      return this.toFiscalSummary(saved)!;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "KRA fiscalization failed.";
      const code =
        err instanceof KraProviderError ? err.options.code : "KRA_SUBMIT_ERROR";
      const retryable =
        err instanceof KraProviderError ? err.options.retryable : true;

      if (params.failureMode === KraFailureMode.STRICT_BLOCK) {
        try {
          await this.prismaService.raw.kraComplianceSubmission.upsert({
            where: {
              organizationId_idempotencyKey: {
                organizationId: params.organizationId,
                idempotencyKey: `${params.payload.idempotencyKey}:blocked:${Date.now()}`,
              },
            },
            create: {
              organizationId: params.organizationId,
              kraConfigurationId: params.kraConfigurationId,
              salesInvoiceId: params.tx ? null : params.salesInvoiceId,
              paymentReceiptId: params.tx ? null : params.paymentReceiptId,
              documentType: params.payload.documentType,
              entityType: params.entityType,
              entityId: params.entityId,
              documentNumber: params.documentNumber,
              provider: context.provider,
              environment: context.environment,
              status: KraSubmissionStatus.FAILED_PERMANENT,
              idempotencyKey: `${params.payload.idempotencyKey}:blocked:${Date.now()}`,
              branchId: params.payload.branchId,
              currency: params.payload.currency,
              subtotalCents: params.payload.subtotalCents,
              taxCents: params.payload.taxCents,
              totalCents: params.payload.totalCents,
              originalCuInvoiceNo: params.payload.originalCuInvoiceNo ?? null,
              requestPayload: {
                document: params.payload,
              } as unknown as Prisma.InputJsonValue,
              attemptCount: 1,
              lastErrorCode: code,
              lastErrorMessage: message.slice(0, 1000),
              createdByUserId: params.actorUserId ?? null,
            },
            update: {
              status: KraSubmissionStatus.FAILED_PERMANENT,
              attemptCount: { increment: 1 },
              lastErrorCode: code,
              lastErrorMessage: message.slice(0, 1000),
            },
          });
        } catch {
          // Best-effort audit record
        }

        throw new UnprocessableEntityException({
          code: "KRA_STRICT_COMPLIANCE_FAILED",
          message: `KRA strict fiscalization blocked completion for ${params.documentNumber}: ${message}`,
          providerCode: code,
        });
      }

      // ASYNC_RETRY mode: queue provisional submission for automatic retry
      const savedQueued = await db.kraComplianceSubmission.upsert({
          where: {
            organizationId_idempotencyKey: {
              organizationId: params.organizationId,
              idempotencyKey: params.payload.idempotencyKey,
            },
          },
          create: {
            organizationId: params.organizationId,
            kraConfigurationId: params.kraConfigurationId,
            salesInvoiceId: params.salesInvoiceId,
            paymentReceiptId: params.paymentReceiptId,
            documentType: params.payload.documentType,
            entityType: params.entityType,
            entityId: params.entityId,
            documentNumber: params.documentNumber,
            provider: context.provider,
            environment: context.environment,
            status: retryable
              ? KraSubmissionStatus.QUEUED
              : KraSubmissionStatus.FAILED_PERMANENT,
            idempotencyKey: params.payload.idempotencyKey,
            branchId: params.payload.branchId,
            currency: params.payload.currency,
            subtotalCents: params.payload.subtotalCents,
            taxCents: params.payload.taxCents,
            totalCents: params.payload.totalCents,
            originalCuInvoiceNo: params.payload.originalCuInvoiceNo ?? null,
            requestPayload: {
              document: params.payload,
            } as unknown as Prisma.InputJsonValue,
            attemptCount: 1,
            nextRetryAt: retryable ? computeNextRetryAt(1) : null,
            lastErrorCode: code,
            lastErrorMessage: message.slice(0, 1000),
            createdByUserId: params.actorUserId ?? null,
          },
          update: {
            status: retryable
              ? KraSubmissionStatus.QUEUED
              : KraSubmissionStatus.FAILED_PERMANENT,
            attemptCount: { increment: 1 },
            nextRetryAt: retryable ? computeNextRetryAt(2) : null,
            lastErrorCode: code,
            lastErrorMessage: message.slice(0, 1000),
          },
        });

      return this.toFiscalSummary(savedQueued)!;
    }
  }

  async recordStockMovementCompliance(
    organizationId: string,
    input: {
      movementId: string;
      movementType: string;
      locationId?: string | null;
      itemId: string;
      quantityDelta: number;
      resultingOnHandQty: number;
      unitCostCents?: number | null;
      referenceNumber?: string | null;
      remark?: string | null;
      occurredAt?: Date;
      actorUserId?: string | null;
    },
  ): Promise<void> {
    try {
      const gate = await this.resolveActiveGate(organizationId);
      if (!gate.active || !gate.config.autoSyncStock) {
        return;
      }

      const [item, branchUnit] = await Promise.all([
        this.prismaService.raw.item.findFirst({
          where: { id: input.itemId, organizationId },
          select: {
            id: true,
            sku: true,
            name: true,
            costPriceCents: true,
            kraTaxCode: true,
            kraItemClassCode: true,
            kraPackagingUnitCode: true,
            kraQuantityUnitCode: true,
          },
        }),
        this.configService.resolveBranchForLocation(
          organizationId,
          input.locationId ?? null,
        ),
      ]);
      if (!item) return;

      const branchId = normalizeBranchId(
        branchUnit?.branchId ?? gate.config.defaultBranchId,
      );
      const idempotencyKey = `stock:${input.movementId}`;
      const existing =
        await this.prismaService.raw.kraComplianceSubmission.findUnique({
          where: {
            organizationId_idempotencyKey: { organizationId, idempotencyKey },
          },
        });
      if (existing?.status === KraSubmissionStatus.FISCALIZED) return;

      const { context } = await this.configService.buildAdapterContext(
        organizationId,
        branchId,
      );
      const adapter = this.providerRegistry.getAdapter(context.provider);
      const stockPayload: KraStockMovementInput = {
        movementId: input.movementId,
        movementType: input.movementType,
        branchId,
        itemId: item.id,
        itemCode: item.sku,
        itemClassCode: item.kraItemClassCode?.trim() || "99000000",
        itemName: item.name,
        taxCode: item.kraTaxCode,
        packagingUnitCode: item.kraPackagingUnitCode || "NT",
        quantityUnitCode: item.kraQuantityUnitCode || "U",
        quantityDelta: input.quantityDelta,
        resultingOnHandQty: input.resultingOnHandQty,
        unitCostCents: input.unitCostCents ?? item.costPriceCents ?? 0,
        referenceNumber: input.referenceNumber ?? null,
        remark: input.remark ?? null,
        occurredAt: input.occurredAt ?? new Date(),
        idempotencyKey,
      };

      try {
        const res = await adapter.syncStockMovement(context, stockPayload);
        await this.prismaService.raw.kraComplianceSubmission.upsert({
          where: {
            organizationId_idempotencyKey: { organizationId, idempotencyKey },
          },
          create: {
            organizationId,
            kraConfigurationId: gate.config.id,
            documentType: KraDocumentType.STOCK_MOVEMENT,
            entityType: "StockMovement",
            entityId: input.movementId,
            documentNumber: input.referenceNumber ?? item.sku,
            provider: context.provider,
            environment: context.environment,
            status: KraSubmissionStatus.FISCALIZED,
            idempotencyKey,
            branchId,
            cuInvoiceNumber: res.sarNo,
            requestPayload: res.requestPayload as Prisma.InputJsonValue,
            responsePayload: res.responsePayload as Prisma.InputJsonValue,
            attemptCount: 1,
            fiscalizedAt: res.syncedAt,
            createdByUserId: input.actorUserId ?? null,
          },
          update: {
            status: KraSubmissionStatus.FISCALIZED,
            cuInvoiceNumber: res.sarNo,
            responsePayload: res.responsePayload as Prisma.InputJsonValue,
            fiscalizedAt: res.syncedAt,
            lastErrorCode: null,
            lastErrorMessage: null,
          },
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "KRA stock sync failed.";
        const code =
          err instanceof KraProviderError ? err.options.code : "KRA_STOCK_ERROR";
        const retryable =
          err instanceof KraProviderError ? err.options.retryable : true;

        await this.prismaService.raw.kraComplianceSubmission.upsert({
          where: {
            organizationId_idempotencyKey: { organizationId, idempotencyKey },
          },
          create: {
            organizationId,
            kraConfigurationId: gate.config.id,
            documentType: KraDocumentType.STOCK_MOVEMENT,
            entityType: "StockMovement",
            entityId: input.movementId,
            documentNumber: input.referenceNumber ?? item.sku,
            provider: context.provider,
            environment: context.environment,
            status: retryable
              ? KraSubmissionStatus.QUEUED
              : KraSubmissionStatus.FAILED_PERMANENT,
            idempotencyKey,
            branchId,
            requestPayload: {
              movement: stockPayload,
            } as unknown as Prisma.InputJsonValue,
            attemptCount: 1,
            nextRetryAt: retryable ? computeNextRetryAt(1) : null,
            lastErrorCode: code,
            lastErrorMessage: message.slice(0, 1000),
            createdByUserId: input.actorUserId ?? null,
          },
          update: {
            status: retryable
              ? KraSubmissionStatus.QUEUED
              : KraSubmissionStatus.FAILED_PERMANENT,
            attemptCount: { increment: 1 },
            nextRetryAt: retryable ? computeNextRetryAt(2) : null,
            lastErrorCode: code,
            lastErrorMessage: message.slice(0, 1000),
          },
        });
      }
    } catch (err) {
      this.logger.warn(
        `Non-blocking KRA stock movement compliance error: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async mergeReceiptSnapshotKraFiscal(
    receiptId: string,
    summary: KraDocumentFiscalSummary,
    db: Prisma.TransactionClient | typeof this.prismaService.raw = this.prismaService.raw,
  ): Promise<void> {
    try {
      const receipt = await db.paymentReceipt.findUnique({
        where: { id: receiptId },
        select: { snapshot: true },
      });
      if (!receipt) return;
      const snapshot =
        receipt.snapshot &&
        typeof receipt.snapshot === "object" &&
        !Array.isArray(receipt.snapshot)
          ? { ...(receipt.snapshot as Record<string, unknown>) }
          : {};
      snapshot.kraFiscal = summary;
      await db.paymentReceipt.update({
        where: { id: receiptId },
        data: { snapshot: snapshot as Prisma.InputJsonValue },
      });
    } catch {
      // Best-effort snapshot sync
    }
  }

  async getInvoiceKraFiscal(
    organizationId: string,
    invoiceId: string,
  ): Promise<KraDocumentFiscalSummary | null> {
    const sub =
      await this.prismaService.raw.kraComplianceSubmission.findFirst({
        where: {
          organizationId,
          salesInvoiceId: invoiceId,
          documentType: KraDocumentType.SALES_INVOICE,
        },
        orderBy: { createdAt: "desc" },
      });
    return this.toFiscalSummary(sub);
  }

  async getReceiptKraFiscal(
    organizationId: string,
    receiptId: string,
  ): Promise<KraDocumentFiscalSummary | null> {
    const sub =
      await this.prismaService.raw.kraComplianceSubmission.findFirst({
        where: {
          organizationId,
          paymentReceiptId: receiptId,
          documentType: KraDocumentType.POS_RECEIPT,
        },
        orderBy: { createdAt: "desc" },
      });
    return this.toFiscalSummary(sub);
  }

  async listSubmissions(
    organizationId: string,
    params: {
      documentType?: KraDocumentType;
      status?: KraSubmissionStatus;
      search?: string;
      limit: number;
      cursor?: string;
    },
  ) {
    const where: Prisma.KraComplianceSubmissionWhereInput = {
      organizationId,
      ...(params.documentType ? { documentType: params.documentType } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.search
        ? {
            OR: [
              { documentNumber: { contains: params.search, mode: "insensitive" } },
              { cuInvoiceNumber: { contains: params.search, mode: "insensitive" } },
              { lastErrorMessage: { contains: params.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const rows = await this.prismaService.raw.kraComplianceSubmission.findMany({
      where,
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: "desc" },
    });

    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;
    const nextCursor = hasMore ? items[items.length - 1]!.id : null;

    return { items, nextCursor };
  }

  async retrySubmission(
    organizationId: string,
    submissionId: string,
    actorUserId?: string | null,
  ) {
    const sub =
      await this.prismaService.raw.kraComplianceSubmission.findFirst({
        where: { id: submissionId, organizationId },
      });
    if (!sub) {
      throw new NotFoundException("KRA compliance submission not found.");
    }
    if (sub.status === KraSubmissionStatus.FISCALIZED) {
      return sub;
    }

    if (sub.documentType === KraDocumentType.ITEM_REGISTRATION) {
      await this.syncItem(organizationId, sub.entityId, actorUserId);
      return this.prismaService.raw.kraComplianceSubmission.findFirst({
        where: { organizationId, entityId: sub.entityId },
        orderBy: { createdAt: "desc" },
      });
    }

    if (sub.documentType === KraDocumentType.STOCK_MOVEMENT) {
      const reqObj = sub.requestPayload as {
        movement?: KraStockMovementInput;
      } | null;
      if (!reqObj?.movement) {
        throw new BadRequestException("Missing stored stock movement payload.");
      }
      const { context } = await this.configService.buildAdapterContext(
        organizationId,
        sub.branchId,
      );
      const adapter = this.providerRegistry.getAdapter(context.provider);
      try {
        const res = await adapter.syncStockMovement(context, {
          ...reqObj.movement,
          occurredAt: new Date(reqObj.movement.occurredAt),
        });
        return this.prismaService.raw.kraComplianceSubmission.update({
          where: { id: sub.id },
          data: {
            status: KraSubmissionStatus.FISCALIZED,
            cuInvoiceNumber: res.sarNo,
            responsePayload: res.responsePayload as Prisma.InputJsonValue,
            attemptCount: { increment: 1 },
            lastErrorCode: null,
            lastErrorMessage: null,
            nextRetryAt: null,
            fiscalizedAt: res.syncedAt,
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Retry failed.";
        return this.prismaService.raw.kraComplianceSubmission.update({
          where: { id: sub.id },
          data: {
            status: KraSubmissionStatus.FAILED_RETRYABLE,
            attemptCount: { increment: 1 },
            nextRetryAt: computeNextRetryAt(sub.attemptCount + 1),
            lastErrorMessage: message.slice(0, 1000),
          },
        });
      }
    }

    const reqObj = sub.requestPayload as {
      document?: KraSaleOrCreditInput;
    } | null;
    if (!reqObj?.document) {
      throw new BadRequestException(
        "Missing stored sale/credit-note payload for retry.",
      );
    }

    const { context } = await this.configService.buildAdapterContext(
      organizationId,
      sub.branchId,
    );
    const adapter = this.providerRegistry.getAdapter(context.provider);
    try {
      const result = await adapter.submitSaleOrCreditNote(context, {
        ...reqObj.document,
        issuedAt: new Date(reqObj.document.issuedAt),
      });

      const updated = await this.prismaService.raw.kraComplianceSubmission.update({
        where: { id: sub.id },
        data: {
          status: KraSubmissionStatus.FISCALIZED,
          cuInvoiceNumber: result.cuInvoiceNumber,
          sdcId: result.sdcId,
          mrcNo: result.mrcNo,
          internalData: result.internalData,
          receiptSignature: result.receiptSignature,
          qrCodePayload: result.qrCodePayload,
          verificationUrl: result.verificationUrl,
          requestPayload: result.requestPayload as Prisma.InputJsonValue,
          responsePayload: result.responsePayload as Prisma.InputJsonValue,
          attemptCount: { increment: 1 },
          lastErrorCode: null,
          lastErrorMessage: null,
          nextRetryAt: null,
          fiscalizedAt: result.fiscalizedAt,
        },
      });

      if (updated.paymentReceiptId) {
        const summary = this.toFiscalSummary(updated);
        if (summary) {
          await this.mergeReceiptSnapshotKraFiscal(
            updated.paymentReceiptId,
            summary,
          );
        }
      }

      return updated;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Retry failed.";
      const code =
        err instanceof KraProviderError ? err.options.code : "KRA_RETRY_ERROR";
      const nextAttempts = sub.attemptCount + 1;
      const exhausted = nextAttempts >= sub.maxAttempts;
      const retryable =
        !exhausted &&
        (err instanceof KraProviderError ? err.options.retryable : true);

      return this.prismaService.raw.kraComplianceSubmission.update({
        where: { id: sub.id },
        data: {
          status: retryable
            ? KraSubmissionStatus.FAILED_RETRYABLE
            : KraSubmissionStatus.FAILED_PERMANENT,
          attemptCount: nextAttempts,
          nextRetryAt: retryable ? computeNextRetryAt(nextAttempts) : null,
          lastErrorCode: code,
          lastErrorMessage: message.slice(0, 1000),
        },
      });
    }
  }

  async retryAllPending(organizationId: string, actorUserId?: string | null) {
    const rows = await this.prismaService.raw.kraComplianceSubmission.findMany({
      where: {
        organizationId,
        status: {
          in: [
            KraSubmissionStatus.PENDING,
            KraSubmissionStatus.QUEUED,
            KraSubmissionStatus.FAILED_RETRYABLE,
          ],
        },
      },
      take: 50,
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    let fiscalized = 0;
    let remaining = 0;
    for (const row of rows) {
      try {
        const res = await this.retrySubmission(
          organizationId,
          row.id,
          actorUserId,
        );
        if (res?.status === KraSubmissionStatus.FISCALIZED) {
          fiscalized += 1;
        } else {
          remaining += 1;
        }
      } catch {
        remaining += 1;
      }
    }

    return { attempted: rows.length, fiscalized, remaining };
  }

  async processDueOutboxSubmissions(limit = 20): Promise<number> {
    const now = new Date();
    const due = await this.prismaService.raw.kraComplianceSubmission.findMany({
      where: {
        status: {
          in: [
            KraSubmissionStatus.PENDING,
            KraSubmissionStatus.QUEUED,
            KraSubmissionStatus.FAILED_RETRYABLE,
          ],
        },
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
      },
      take: limit,
      orderBy: { createdAt: "asc" },
      select: { id: true, organizationId: true },
    });

    let processed = 0;
    for (const row of due) {
      try {
        await this.retrySubmission(row.organizationId, row.id, null);
        processed += 1;
      } catch (err) {
        this.logger.warn(
          `Outbox retry failed for KRA submission ${row.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
    return processed;
  }
}
