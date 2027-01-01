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
  computeKraTaxBuckets,
  validateKraEndpointUrl,
} from "../kra-security.utils.js";

function formatEtimsDate14(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
  );
}

function formatEtimsDate8(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;
}

export class DirectEtimsAdapter implements KraProviderAdapter {
  readonly providerType = KraProviderType.DIRECT_ETIMS;

  private shouldUseSandboxSimulation(ctx: KraAdapterContext): boolean {
    if (ctx.environment !== KraEnvironment.SANDBOX) {
      return false;
    }
    const key = ctx.apiKey?.trim() ?? "";
    const cmc = ctx.cmcKey?.trim() ?? "";
    if (!key && !cmc) {
      return true;
    }
    return key.startsWith("sbx_sim_") || cmc.startsWith("SIM_");
  }

  private resolveBaseUrl(ctx: KraAdapterContext): string {
    const env = getEnv();
    const raw =
      ctx.baseUrlOverride ??
      (ctx.environment === KraEnvironment.PRODUCTION
        ? env.KRA_ETIMS_PROD_URL
        : env.KRA_ETIMS_SANDBOX_URL);
    return validateKraEndpointUrl(
      raw,
      ctx.allowPrivateUrls,
      ctx.environment === KraEnvironment.PRODUCTION,
    );
  }

  private async postJson<T extends Record<string, unknown>>(
    ctx: KraAdapterContext,
    path: string,
    payload: Record<string, unknown>,
  ): Promise<T> {
    const baseUrl = this.resolveBaseUrl(ctx);
    const targetUrl = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    await assertSafeResolvedKraTarget(targetUrl, ctx.allowPrivateUrls);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
      tin: ctx.kraPin,
      bhfId: ctx.branchId,
    };
    if (ctx.cmcKey) headers.cmcKey = ctx.cmcKey;
    if (ctx.apiKey) headers["X-API-Key"] = ctx.apiKey;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ctx.requestTimeoutMs);
    try {
      const response = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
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
          `Direct eTIMS request failed (HTTP ${response.status}).`,
          {
            code: `ETIMS_HTTP_${response.status}`,
            retryable,
            statusCode: response.status,
            rawResponse: parsed,
          },
        );
      }

      const resultCd = String(parsed.resultCd ?? "000");
      if (resultCd !== "000") {
        const resultMsg = String(parsed.resultMsg ?? "eTIMS rejected request.");
        const retryable = resultCd === "901" || resultCd === "999";
        throw new KraProviderError(`eTIMS ${resultCd}: ${resultMsg}`, {
          code: `ETIMS_${resultCd}`,
          retryable,
          statusCode: response.status,
          rawResponse: parsed,
        });
      }

      return parsed as T;
    } catch (err) {
      if (err instanceof KraProviderError) throw err;
      const message =
        err instanceof Error && err.name === "AbortError"
          ? `Direct eTIMS request timed out after ${ctx.requestTimeoutMs}ms.`
          : err instanceof Error
            ? `Direct eTIMS network error: ${err.message}`
            : "Direct eTIMS unreachable.";
      throw new KraProviderError(message, {
        code: "ETIMS_UNREACHABLE",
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
    const payload = {
      tin: ctx.kraPin,
      bhfId: input.branchId,
      dvcSrlNo: input.deviceSerialNumber,
    };

    if (this.shouldUseSandboxSimulation(ctx)) {
      const digest = createHash("sha256")
        .update(`${ctx.kraPin}:${input.branchId}:${input.deviceSerialNumber}`)
        .digest("hex")
        .toUpperCase();
      return {
        success: true,
        sdcId: `KRA-SBX-${digest.slice(0, 6)}`,
        mrcNo: `MRC-${input.branchId}-${digest.slice(6, 12)}`,
        cmcKey: ctx.cmcKey ?? `SIM_CMC_${digest.slice(12, 28)}`,
        branchId: input.branchId,
        detail:
          "Verified OSCU device initialization via KRA eTIMS Sandbox simulation.",
        mode: "sandbox_simulated",
        rawResponse: {
          resultCd: "000",
          resultMsg: "It is succeeded",
          simulated: true,
        },
      };
    }

    const res = await this.postJson<Record<string, unknown>>(
      ctx,
      "/selectInitOsdcInfo",
      payload,
    );
    const info =
      (res.data as { info?: Record<string, unknown> } | undefined)?.info ?? {};
    return {
      success: true,
      sdcId: String(info.sdcId ?? `ETIMS-${input.branchId}`),
      mrcNo: String(info.mrcNo ?? input.deviceSerialNumber),
      cmcKey: info.cmcKey ? String(info.cmcKey) : ctx.cmcKey,
      branchId: String(info.bhfId ?? input.branchId),
      detail: String(res.resultMsg ?? "Direct eTIMS OSCU device initialized."),
      mode: "live",
      rawResponse: res,
    };
  }

  async syncItem(
    ctx: KraAdapterContext,
    input: KraItemSyncInput,
  ): Promise<KraItemSyncResult> {
    const payload = {
      tin: ctx.kraPin,
      bhfId: ctx.branchId,
      itemCd: input.sku,
      itemClsCd: input.kraItemClassCode,
      itemTyCd: input.kraItemTypeCode,
      itemNm: input.name.slice(0, 200),
      itemStdNm: input.name.slice(0, 200),
      orgnNatCd: input.kraOriginNationCode,
      pkgUnitCd: input.kraPackagingUnitCode,
      qtyUnitCd: input.kraQuantityUnitCode,
      taxTyCd: input.kraTaxCode,
      bcd: input.barcode ?? null,
      dftPrc: Number((input.unitPriceCents / 100).toFixed(2)),
      useYn: input.active ? "Y" : "N",
      regrId: "scace-erp",
      regrNm: "Scace ERP",
      modrId: "scace-erp",
      modrNm: "Scace ERP",
    };

    if (this.shouldUseSandboxSimulation(ctx)) {
      return {
        registeredItemCode: input.sku,
        syncedAt: new Date(),
        mode: "sandbox_simulated",
        rawResponse: { resultCd: "000", resultMsg: "Item saved", payload },
      };
    }

    const res = await this.postJson<Record<string, unknown>>(
      ctx,
      "/saveItem",
      payload,
    );
    return {
      registeredItemCode: String(
        (res.data as { itemCd?: string } | undefined)?.itemCd ?? input.sku,
      ),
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

    const buckets = computeKraTaxBuckets(
      input.lines.map((line) => ({
        taxCode: line.taxCode,
        lineTotalCents: line.lineTotalCents,
      })),
    );

    const etimsPayload: Record<string, unknown> = {
      tin: ctx.kraPin,
      bhfId: ctx.branchId,
      invcNo: input.invoiceSequenceNo,
      orgInvcNo: isCreditNote ? (input.originalInvoiceSequenceNo ?? 0) : 0,
      custTin: input.customerPin || null,
      custNm: input.customerName || "Walk-in Customer",
      salesTyCd: "N",
      rcptTyCd: isCreditNote ? "R" : "S",
      pmtTyCd: input.paymentMethodCode,
      salesSttsCd: isCreditNote ? "05" : "02",
      cfmDt: formatEtimsDate14(input.issuedAt),
      salesDt: formatEtimsDate8(input.issuedAt),
      totItemCnt: input.lines.length,
      taxblAmtA: buckets.taxblAmtA,
      taxblAmtB: buckets.taxblAmtB,
      taxblAmtC: buckets.taxblAmtC,
      taxblAmtD: buckets.taxblAmtD,
      taxblAmtE: buckets.taxblAmtE,
      taxRtA: buckets.taxRtA,
      taxRtB: buckets.taxRtB,
      taxRtC: buckets.taxRtC,
      taxRtD: buckets.taxRtD,
      taxRtE: buckets.taxRtE,
      taxAmtA: buckets.taxAmtA,
      taxAmtB: buckets.taxAmtB,
      taxAmtC: buckets.taxAmtC,
      taxAmtD: buckets.taxAmtD,
      taxAmtE: buckets.taxAmtE,
      totTaxblAmt: buckets.totTaxblAmt,
      totTaxAmt: buckets.totTaxAmt,
      totAmt: buckets.totAmt,
      prchrAcptcYn: "N",
      remark: input.remark ?? input.documentNumber,
      regrId: "scace-erp",
      regrNm: "Scace ERP",
      modrId: "scace-erp",
      modrNm: "Scace ERP",
      receipt: {
        custTin: input.customerPin || null,
        rcptPbctDt: formatEtimsDate14(input.issuedAt),
        prchrAcptcYn: "N",
      },
      itemList: input.lines.map((line, index) => {
        const lineBucket = computeKraTaxBuckets([
          { taxCode: line.taxCode, lineTotalCents: line.lineTotalCents },
        ]);
        return {
          itemSeq: index + 1,
          itemCd: line.itemCode,
          itemClsCd: line.itemClassCode,
          itemNm: line.itemName.slice(0, 200),
          pkgUnitCd: line.packagingUnitCode,
          pkg: 1,
          qtyUnitCd: line.quantityUnitCode,
          qty: Math.abs(line.quantity),
          prc: Number((Math.abs(line.unitPriceCents) / 100).toFixed(2)),
          splyAmt: lineBucket.totTaxblAmt,
          dcRt: 0,
          dcAmt: Number((Math.abs(line.discountCents) / 100).toFixed(2)),
          taxTyCd: line.taxCode,
          taxblAmt: lineBucket.totTaxblAmt,
          taxAmt: lineBucket.totTaxAmt,
          totAmt: lineBucket.totAmt,
        };
      }),
    };

    if (this.shouldUseSandboxSimulation(ctx)) {
      const hash = createHash("sha256")
        .update(`${ctx.kraPin}:${input.branchId}:${input.idempotencyKey}`)
        .digest("hex")
        .toUpperCase();
      const sdcId = `KRA-SBX-${hash.slice(0, 6)}`;
      const mrcNo = `MRC-${input.branchId}-${hash.slice(6, 12)}`;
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
        requestPayload: etimsPayload,
        responsePayload: {
          resultCd: "000",
          resultMsg: "It is succeeded",
          simulated: true,
          data: {
            curRcptNo: input.invoiceSequenceNo,
            totRcptNo: input.invoiceSequenceNo,
            intrlData: internalData,
            rcptSign: receiptSignature,
            sdcId,
            mrcNo,
          },
        },
      };
    }

    const res = await this.postJson<Record<string, unknown>>(
      ctx,
      "/saveTrnsSalesOsdc",
      etimsPayload,
    );
    const data = (res.data as Record<string, unknown> | undefined) ?? {};
    const sdcId = String(data.sdcId ?? `SDC-${input.branchId}`);
    const mrcNo = String(
      data.mrcNo ?? ctx.deviceSerialNumber ?? `MRC-${input.branchId}`,
    );
    const curRcptNo = String(data.curRcptNo ?? input.invoiceSequenceNo);
    const internalData = String(data.intrlData ?? "");
    const receiptSignature = String(data.rcptSign ?? "");
    const cuInvoiceNumber = String(
      data.cuInvoiceNo ?? `${sdcId}/${curRcptNo}`,
    );
    const baseVerifyHost =
      ctx.environment === KraEnvironment.PRODUCTION
        ? "https://etims.kra.go.ke"
        : "https://etims-sbx.kra.go.ke";
    const verificationUrl = String(
      data.qrCodeUrl ??
        `${baseVerifyHost}/common/link/etims/receipt/indexEtimsReceiptData?Data=${encodeURIComponent(
          `${ctx.kraPin}${input.branchId}${receiptSignature}`,
        )}`,
    );

    return {
      cuInvoiceNumber,
      sdcId,
      mrcNo,
      internalData,
      receiptSignature,
      qrCodePayload: verificationUrl,
      verificationUrl,
      fiscalizedAt: new Date(),
      mode: "live",
      requestPayload: etimsPayload,
      responsePayload: res,
    };
  }

  async syncStockMovement(
    ctx: KraAdapterContext,
    input: KraStockMovementInput,
  ): Promise<KraStockMovementResult> {
    const sarTyCd = input.quantityDelta >= 0 ? "02" : "11";
    const buckets = computeKraTaxBuckets([
      {
        taxCode: input.taxCode,
        lineTotalCents: Math.round(
          Math.abs(input.quantityDelta) * input.unitCostCents,
        ),
      },
    ]);

    const payload: Record<string, unknown> = {
      tin: ctx.kraPin,
      bhfId: input.branchId,
      sarNo: input.movementId,
      orgSarNo: 0,
      regTyCd: "M",
      sarTyCd,
      ocrnDt: formatEtimsDate8(input.occurredAt),
      totItemCnt: 1,
      totTaxblAmt: buckets.totTaxblAmt,
      totTaxAmt: buckets.totTaxAmt,
      totAmt: buckets.totAmt,
      remark: input.remark ?? input.movementType,
      regrId: "scace-erp",
      regrNm: "Scace ERP",
      modrId: "scace-erp",
      modrNm: "Scace ERP",
      itemList: [
        {
          itemSeq: 1,
          itemCd: input.itemCode,
          itemClsCd: input.itemClassCode,
          itemNm: input.itemName.slice(0, 200),
          pkgUnitCd: input.packagingUnitCode,
          pkg: 1,
          qtyUnitCd: input.quantityUnitCode,
          qty: Math.abs(input.quantityDelta),
          prc: Number((input.unitCostCents / 100).toFixed(2)),
          splyAmt: buckets.totTaxblAmt,
          taxTyCd: input.taxCode,
          taxblAmt: buckets.totTaxblAmt,
          taxAmt: buckets.totTaxAmt,
          totAmt: buckets.totAmt,
        },
      ],
    };

    if (this.shouldUseSandboxSimulation(ctx)) {
      return {
        sarNo: input.movementId,
        syncedAt: new Date(),
        mode: "sandbox_simulated",
        requestPayload: payload,
        responsePayload: {
          resultCd: "000",
          resultMsg: "Stock IO saved",
          simulated: true,
        },
      };
    }

    const res = await this.postJson<Record<string, unknown>>(
      ctx,
      "/insertStockIO",
      payload,
    );
    await this.postJson<Record<string, unknown>>(ctx, "/saveStockMaster", {
      tin: ctx.kraPin,
      bhfId: input.branchId,
      itemCd: input.itemCode,
      rsdQty: input.resultingOnHandQty,
      regrId: "scace-erp",
      regrNm: "Scace ERP",
      modrId: "scace-erp",
      modrNm: "Scace ERP",
    });

    return {
      sarNo: input.movementId,
      syncedAt: new Date(),
      mode: "live",
      requestPayload: payload,
      responsePayload: res,
    };
  }
}
