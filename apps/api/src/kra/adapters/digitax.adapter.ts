import { createHash } from "node:crypto";
import { KraDocumentType, KraEnvironment, KraProviderType } from "@scace/db";
import { getEnv } from "../../config/env.js";
import type {
  KraAdapterContext,
  KraInitDeviceInput,
  KraInitDeviceResult,
  KraItemSyncInput,
  KraItemSyncResult,
  KraProviderAdapter,
  KraSaleOrCreditInput,
  KraSaleOrCreditResult,
  KraStockMovementInput,
  KraStockMovementResult,
} from "../kra-provider.types.js";
import { KraProviderError } from "../kra-provider.types.js";
import {
  assertSafeResolvedKraTarget,
  getKraTaxRatePercent,
  validateKraEndpointUrl,
} from "../kra-security.utils.js";

export class DigiTaxAdapter implements KraProviderAdapter {
  readonly providerType = KraProviderType.DIGITAX;

  private shouldUseSandboxSimulation(ctx: KraAdapterContext): boolean {
    if (ctx.environment !== KraEnvironment.SANDBOX) {
      return false;
    }
    const key = ctx.apiKey?.trim() ?? "";
    if (!key) {
      return true;
    }
    return key.startsWith("sbx_sim_") || key.startsWith("SIM_");
  }

  private resolveBaseUrl(ctx: KraAdapterContext): string {
    const env = getEnv();
    const raw = ctx.baseUrlOverride ?? env.KRA_DIGITAX_BASE_URL;
    return validateKraEndpointUrl(
      raw,
      ctx.allowPrivateUrls,
      ctx.environment === KraEnvironment.PRODUCTION,
    );
  }

  private async requestJson<T extends Record<string, unknown>>(
    ctx: KraAdapterContext,
    method: "GET" | "POST",
    path: string,
    payload?: Record<string, unknown>,
  ): Promise<T> {
    const baseUrl = this.resolveBaseUrl(ctx);
    const targetUrl = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    await assertSafeResolvedKraTarget(targetUrl, ctx.allowPrivateUrls);

    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };
    if (ctx.apiKey) {
      headers["X-API-Key"] = ctx.apiKey;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ctx.requestTimeoutMs);
    try {
      const response = await fetch(targetUrl, {
        method,
        headers,
        body: payload ? JSON.stringify(payload) : undefined,
        signal: controller.signal,
      });
      const text = await response.text();
      let parsed: Record<string, unknown> = {};
      if (text) {
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = { rawText: text };
        }
      }

      if (!response.ok) {
        const retryable = response.status >= 500 || response.status === 429;
        throw new KraProviderError(
          `DigiTax request failed (HTTP ${response.status}): ${String(
            parsed.message ?? parsed.error ?? "Unknown error",
          )}`,
          {
            code: `DIGITAX_HTTP_${response.status}`,
            retryable,
            statusCode: response.status,
            rawResponse: parsed,
          },
        );
      }

      return parsed as T;
    } catch (err) {
      if (err instanceof KraProviderError) throw err;
      const message =
        err instanceof Error && err.name === "AbortError"
          ? `DigiTax request timed out after ${ctx.requestTimeoutMs}ms.`
          : err instanceof Error
            ? `DigiTax network error: ${err.message}`
            : "DigiTax API unreachable.";
      throw new KraProviderError(message, {
        code: "DIGITAX_UNREACHABLE",
        retryable: true,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async testAndInitDevice(
    ctx: KraAdapterContext,
    input: KraInitDeviceInput,
  ): Promise<KraInitDeviceResult> {
    if (this.shouldUseSandboxSimulation(ctx)) {
      const hash = createHash("sha256")
        .update(`digitax:${ctx.kraPin}:${input.branchId}:${input.deviceSerialNumber}`)
        .digest("hex")
        .toUpperCase();
      return {
        success: true,
        sdcId: `DGTX-${hash.slice(0, 8)}`,
        mrcNo: `DMRC-${input.branchId}-${hash.slice(8, 12)}`,
        cmcKey: null,
        branchId: input.branchId,
        detail: "Verified DigiTax branch & KRA TIN via Sandbox simulation.",
        mode: "sandbox_simulated",
        rawResponse: {
          status: "active",
          simulated: true,
          kra_pin: ctx.kraPin,
          branch_id: input.branchId,
        },
      };
    }

    const res = await this.requestJson<Record<string, unknown>>(
      ctx,
      "GET",
      "/ke/v2/branches",
    );
    return {
      success: true,
      sdcId: String(res.sdc_id ?? `DGTX-${input.branchId}`),
      mrcNo: String(res.mrc_no ?? input.deviceSerialNumber),
      cmcKey: null,
      branchId: input.branchId,
      detail: "Connected to DigiTax KRA eTIMS gateway.",
      mode: "live",
      rawResponse: res,
    };
  }

  async syncItem(
    ctx: KraAdapterContext,
    input: KraItemSyncInput,
  ): Promise<KraItemSyncResult> {
    const payload = {
      item_bar_code: input.barcode ?? null,
      item_class_code: input.kraItemClassCode,
      item_type_code: Number(input.kraItemTypeCode) || 2,
      item_name: input.name,
      origin_nation_code: input.kraOriginNationCode,
      package_unit_code: input.kraPackagingUnitCode,
      quantity_unit_code: input.kraQuantityUnitCode,
      tax_type_code: input.kraTaxCode,
      default_unit_price: Number((input.unitPriceCents / 100).toFixed(2)),
      sku: input.sku,
      is_active: input.active,
    };

    if (this.shouldUseSandboxSimulation(ctx)) {
      return {
        registeredItemCode: input.sku,
        syncedAt: new Date(),
        mode: "sandbox_simulated",
        rawResponse: { id: `dgtx_item_${input.sku}`, simulated: true, ...payload },
      };
    }

    const res = await this.requestJson<Record<string, unknown>>(
      ctx,
      "POST",
      "/ke/v2/items",
      payload,
    );
    return {
      registeredItemCode: String(res.etims_item_code ?? res.id ?? input.sku),
      syncedAt: new Date(),
      mode: "live",
      rawResponse: res,
    };
  }

  async submitSaleOrCreditNote(
    ctx: KraAdapterContext,
    input: KraSaleOrCreditInput,
  ): Promise<KraSaleOrCreditResult> {
    const isCreditNote =
      input.documentType === KraDocumentType.CREDIT_NOTE_INVOICE_VOID ||
      input.documentType === KraDocumentType.CREDIT_NOTE_RECEIPT_REFUND;

    const payload = {
      branch_id: input.branchId,
      receipt_type_code: isCreditNote ? "R" : "S",
      trader_invoice_number: input.documentNumber,
      original_cu_invoice_number: isCreditNote ? input.originalCuInvoiceNo ?? null : null,
      customer_tin: input.customerPin ?? null,
      customer_name: input.customerName ?? "Walk-in Customer",
      payment_type_code: input.paymentMethodCode,
      currency: input.currency,
      date_time: input.issuedAt.toISOString(),
      idempotency_key: input.idempotencyKey,
      items: input.lines.map((line) => ({
        item_code: line.itemCode,
        item_class_code: line.itemClassCode,
        name: line.itemName,
        quantity: Math.abs(line.quantity),
        unit_price: Number((Math.abs(line.unitPriceCents) / 100).toFixed(2)),
        discount: Number((Math.abs(line.discountCents) / 100).toFixed(2)),
        total_amount: Number((Math.abs(line.lineTotalCents) / 100).toFixed(2)),
        tax_type_code: line.taxCode,
        tax_rate_percent: getKraTaxRatePercent(line.taxCode),
        packaging_unit_code: line.packagingUnitCode,
        quantity_unit_code: line.quantityUnitCode,
      })),
    };

    if (this.shouldUseSandboxSimulation(ctx)) {
      const hash = createHash("sha256")
        .update(`dgtx:${ctx.kraPin}:${input.idempotencyKey}`)
        .digest("hex")
        .toUpperCase();
      const sdcId = `DGTX-${hash.slice(0, 6)}`;
      const mrcNo = `DMRC-${input.branchId}-${hash.slice(6, 12)}`;
      const cuInvoiceNumber = `${sdcId}/${input.invoiceSequenceNo}`;
      const internalData = hash.slice(0, 24);
      const receiptSignature = hash.slice(24, 40);
      const verificationUrl = `https://etims-sbx.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=${encodeURIComponent(
        `${ctx.kraPin}${input.branchId}${receiptSignature}`,
      )}`;

      return {
        cuInvoiceNumber,
        sdcId,
        mrcNo,
        internalData,
        receiptSignature,
        qrCodePayload: verificationUrl,
        verificationUrl,
        fiscalizedAt: new Date(),
        mode: "sandbox_simulated",
        requestPayload: payload,
        responsePayload: {
          simulated: true,
          cu_invoice_number: cuInvoiceNumber,
          sdc_id: sdcId,
          mrc_no: mrcNo,
          internal_data: internalData,
          receipt_signature: receiptSignature,
          qr_code_url: verificationUrl,
        },
      };
    }

    const res = await this.requestJson<Record<string, unknown>>(
      ctx,
      "POST",
      "/ke/v2/sales",
      payload,
    );
    const receiptSignature = String(
      res.receipt_signature ?? res.receiptSignature ?? "",
    );
    const cuInvoiceNumber = String(
      res.cu_invoice_number ?? res.cuInvoiceNumber ?? input.documentNumber,
    );
    const verificationUrl = String(
      res.qr_code_url ??
        res.etims_url ??
        `https://etims.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=${encodeURIComponent(
          `${ctx.kraPin}${input.branchId}${receiptSignature}`,
        )}`,
    );

    return {
      cuInvoiceNumber,
      sdcId: String(res.sdc_id ?? `DGTX-${input.branchId}`),
      mrcNo: String(res.mrc_no ?? ctx.deviceSerialNumber ?? input.branchId),
      internalData: String(res.internal_data ?? ""),
      receiptSignature,
      qrCodePayload: verificationUrl,
      verificationUrl,
      fiscalizedAt: new Date(),
      mode: "live",
      requestPayload: payload,
      responsePayload: res,
    };
  }

  async syncStockMovement(
    ctx: KraAdapterContext,
    input: KraStockMovementInput,
  ): Promise<KraStockMovementResult> {
    const payload = {
      branch_id: input.branchId,
      movement_id: input.movementId,
      movement_type: input.movementType,
      item_code: input.itemCode,
      quantity_delta: input.quantityDelta,
      resulting_on_hand_qty: input.resultingOnHandQty,
      unit_cost: Number((input.unitCostCents / 100).toFixed(2)),
      reference: input.referenceNumber ?? null,
      occurred_at: input.occurredAt.toISOString(),
    };

    if (this.shouldUseSandboxSimulation(ctx)) {
      return {
        sarNo: input.movementId,
        syncedAt: new Date(),
        mode: "sandbox_simulated",
        requestPayload: payload,
        responsePayload: { simulated: true, status: "recorded" },
      };
    }

    const res = await this.requestJson<Record<string, unknown>>(
      ctx,
      "POST",
      "/ke/v2/stock-adjustments",
      payload,
    );
    return {
      sarNo: String(res.id ?? input.movementId),
      syncedAt: new Date(),
      mode: "live",
      requestPayload: payload,
      responsePayload: res,
    };
  }
}
