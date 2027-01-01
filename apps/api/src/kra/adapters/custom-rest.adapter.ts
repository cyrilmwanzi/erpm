import { createHash } from "node:crypto";
import { KraEnvironment, KraProviderType } from "@scace/db";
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
  computeHmacSha256Hex,
  validateKraEndpointUrl,
} from "../kra-security.utils.js";

export class CustomRestAdapter implements KraProviderAdapter {
  readonly providerType = KraProviderType.CUSTOM_REST;

  private resolveEndpoint(ctx: KraAdapterContext): string | null {
    const env = getEnv();
    const raw =
      ctx.customEndpointUrl ??
      ctx.baseUrlOverride ??
      env.KRA_CUSTOM_REST_DEFAULT_URL;
    if (!raw) return null;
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
    const baseUrl = this.resolveEndpoint(ctx);
    if (!baseUrl) {
      throw new KraProviderError(
        "Custom REST adapter endpoint URL is not configured.",
        { code: "CUSTOM_REST_MISSING_URL", retryable: false },
      );
    }

    const targetUrl = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    await assertSafeResolvedKraTarget(targetUrl, ctx.allowPrivateUrls);

    const bodyString = JSON.stringify(payload);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-KRA-PIN": ctx.kraPin,
      "X-KRA-Branch": ctx.branchId,
      "X-KRA-Environment": ctx.environment,
    };

    if (ctx.apiKey) {
      headers.Authorization = `Bearer ${ctx.apiKey}`;
      headers["X-API-Key"] = ctx.apiKey;
    }
    if (ctx.customWebhookSecret) {
      headers["X-Scace-Signature"] = computeHmacSha256Hex(
        ctx.customWebhookSecret,
        bodyString,
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ctx.requestTimeoutMs);
    try {
      const response = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: bodyString,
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
          `Custom KRA REST adapter failed (HTTP ${response.status}).`,
          {
            code: `CUSTOM_REST_HTTP_${response.status}`,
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
          ? `Custom KRA REST request timed out after ${ctx.requestTimeoutMs}ms.`
          : err instanceof Error
            ? `Custom KRA REST network error: ${err.message}`
            : "Custom KRA REST endpoint unreachable.";
      throw new KraProviderError(message, {
        code: "CUSTOM_REST_UNREACHABLE",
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
    const endpoint = this.resolveEndpoint(ctx);
    if (!endpoint && ctx.environment === KraEnvironment.SANDBOX) {
      const digest = createHash("sha256")
        .update(`custom:${ctx.kraPin}:${input.branchId}:${input.deviceSerialNumber}`)
        .digest("hex")
        .toUpperCase();
      return {
        success: true,
        sdcId: `CREST-${digest.slice(0, 6)}`,
        mrcNo: `CMRC-${input.branchId}-${digest.slice(6, 12)}`,
        cmcKey: null,
        branchId: input.branchId,
        detail:
          "Verified Custom REST adapter in sandbox simulation (no custom URL configured yet).",
        mode: "sandbox_simulated",
        rawResponse: { ok: true, simulated: true },
      };
    }

    const res = await this.postJson<Record<string, unknown>>(
      ctx,
      "/initialize",
      {
        kraPin: ctx.kraPin,
        taxpayerName: ctx.taxpayerName,
        branchId: input.branchId,
        branchName: input.branchName ?? null,
        deviceSerialNumber: input.deviceSerialNumber,
      },
    );

    return {
      success: true,
      sdcId: String(res.sdcId ?? `CREST-${input.branchId}`),
      mrcNo: String(res.mrcNo ?? input.deviceSerialNumber),
      cmcKey: res.cmcKey ? String(res.cmcKey) : null,
      branchId: input.branchId,
      detail: String(res.message ?? "Custom KRA REST adapter initialized."),
      mode: "live",
      rawResponse: res,
    };
  }

  async syncItem(
    ctx: KraAdapterContext,
    input: KraItemSyncInput,
  ): Promise<KraItemSyncResult> {
    const res = await this.postJson<Record<string, unknown>>(ctx, "/items/sync", {
      kraPin: ctx.kraPin,
      branchId: ctx.branchId,
      item: input,
    });
    return {
      registeredItemCode: String(res.registeredItemCode ?? input.sku),
      syncedAt: new Date(),
      mode: "live",
      rawResponse: res,
    };
  }

  async submitSaleOrCreditNote(
    ctx: KraAdapterContext,
    input: KraSaleOrCreditInput,
  ): Promise<KraSaleOrCreditResult> {
    const res = await this.postJson<Record<string, unknown>>(
      ctx,
      "/documents/fiscalize",
      {
        kraPin: ctx.kraPin,
        taxpayerName: ctx.taxpayerName,
        branchId: input.branchId,
        document: input,
      },
    );

    const cuInvoiceNumber = String(
      res.cuInvoiceNumber ?? res.cu_invoice_number ?? "",
    );
    const sdcId = String(res.sdcId ?? res.sdc_id ?? `CREST-${input.branchId}`);
    const mrcNo = String(
      res.mrcNo ?? res.mrc_no ?? ctx.deviceSerialNumber ?? input.branchId,
    );
    const internalData = String(res.internalData ?? res.internal_data ?? "");
    const receiptSignature = String(
      res.receiptSignature ?? res.receipt_signature ?? "",
    );
    const verificationUrl = String(
      res.verificationUrl ??
        res.qrCodeUrl ??
        `https://etims.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=${encodeURIComponent(
          `${ctx.kraPin}${input.branchId}${receiptSignature}`,
        )}`,
    );

    if (!cuInvoiceNumber) {
      throw new KraProviderError(
        "Custom REST adapter did not return cuInvoiceNumber.",
        { code: "CUSTOM_REST_INVALID_RESPONSE", retryable: true, rawResponse: res },
      );
    }

    return {
      cuInvoiceNumber,
      sdcId,
      mrcNo,
      internalData,
      receiptSignature,
      qrCodePayload: String(res.qrCodePayload ?? verificationUrl),
      verificationUrl,
      fiscalizedAt: new Date(),
      mode: "live",
      requestPayload: {
        kraPin: ctx.kraPin,
        branchId: input.branchId,
        documentNumber: input.documentNumber,
        documentType: input.documentType,
      },
      responsePayload: res,
    };
  }

  async syncStockMovement(
    ctx: KraAdapterContext,
    input: KraStockMovementInput,
  ): Promise<KraStockMovementResult> {
    const res = await this.postJson<Record<string, unknown>>(
      ctx,
      "/stock/movements",
      {
        kraPin: ctx.kraPin,
        branchId: input.branchId,
        movement: input,
      },
    );
    return {
      sarNo: String(res.sarNo ?? input.movementId),
      syncedAt: new Date(),
      mode: "live",
      requestPayload: { movementId: input.movementId },
      responsePayload: res,
    };
  }
}
