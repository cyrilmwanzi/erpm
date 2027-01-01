import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { BadRequestException, UnprocessableEntityException } from "@nestjs/common";
import {
  KraAvailabilityMode,
  KraDocumentType,
  KraEnvironment,
  KraFailureMode,
  KraProviderType,
  KraSubmissionStatus,
  KraTaxTypeCode,
} from "@scace/db";
import type { BillingEnforcementService } from "../billing/billing-enforcement.service.js";
import type { PrismaService } from "../database/prisma.service.js";
import { CustomRestAdapter } from "./adapters/custom-rest.adapter.js";
import { DigiTaxAdapter } from "./adapters/digitax.adapter.js";
import { DirectEtimsAdapter } from "./adapters/direct-etims.adapter.js";
import { KraComplianceService } from "./kra-compliance.service.js";
import { KraConfigService } from "./kra-config.service.js";
import { KraPlatformService } from "./kra-platform.service.js";
import { KraProviderRegistry } from "./kra-provider.registry.js";
import {
  KraProviderError,
  type KraAdapterContext,
} from "./kra-provider.types.js";
import {
  computeHmacSha256Hex,
  computeKraTaxBuckets,
  decryptKraSecret,
  encryptKraSecret,
  extractSecretLastFour,
  maskSecretLastFour,
  normalizeAndValidateKraPin,
  normalizeBranchId,
  validateKraEndpointUrl,
} from "./kra-security.utils.js";

function makeContext(overrides: Partial<KraAdapterContext> = {}): KraAdapterContext {
  return {
    organizationId: "org_1",
    provider: KraProviderType.DIRECT_ETIMS,
    environment: KraEnvironment.SANDBOX,
    kraPin: "P051234567Z",
    taxpayerName: "Scace Demo Enterprises Ltd",
    branchId: "00",
    deviceSerialNumber: "SCACE-00-TERM1",
    cmcKey: null,
    apiKey: null,
    apiSecret: null,
    customEndpointUrl: null,
    customWebhookSecret: null,
    baseUrlOverride: null,
    allowPrivateUrls: false,
    requestTimeoutMs: 5000,
    ...overrides,
  };
}

describe("KRA Security & Tax Utilities", () => {
  it("encrypts and decrypts KRA secrets using AES-256-GCM and masks last 4 characters", () => {
    const plaintext = "cmc_super_secret_token_9876";
    const encrypted = encryptKraSecret(plaintext);
    assert.ok(encrypted.startsWith("v1:"));
    assert.notEqual(encrypted, plaintext);
    assert.equal(decryptKraSecret(encrypted), plaintext);
    assert.equal(extractSecretLastFour(plaintext), "9876");
    assert.equal(maskSecretLastFour("9876"), "****9876");
    assert.equal(maskSecretLastFour(null), null);

    // Tampered auth tag/ciphertext throws
    const tampered = `${encrypted.slice(0, -4)}0000`;
    assert.throws(() => decryptKraSecret(tampered));
  });

  it("validates KRA taxpayer PINs and 2-digit branch IDs", () => {
    assert.equal(normalizeAndValidateKraPin(" p051234567z "), "P051234567Z");
    assert.equal(normalizeAndValidateKraPin("A001234567B"), "A001234567B");
    assert.throws(() => normalizeAndValidateKraPin("X051234567Z"), BadRequestException);
    assert.throws(() => normalizeAndValidateKraPin("P05123"), BadRequestException);

    assert.equal(normalizeBranchId("01"), "01");
    assert.equal(normalizeBranchId(null), "00");
    assert.throws(() => normalizeBranchId("1"), BadRequestException);
    assert.throws(() => normalizeBranchId("HQ"), BadRequestException);
  });

  it("enforces SSRF protection on KRA webhook and adapter endpoint URLs", () => {
    assert.equal(
      validateKraEndpointUrl("https://etims.example.com/api/", false, true),
      "https://etims.example.com/api",
    );
    assert.throws(
      () => validateKraEndpointUrl("https://127.0.0.1:8080/hook", false, true),
      BadRequestException,
    );
    assert.throws(
      () => validateKraEndpointUrl("http://169.254.169.254/latest/meta-data", false, false),
      BadRequestException,
    );
    assert.throws(
      () => validateKraEndpointUrl("https://10.0.0.15/etims", false, true),
      BadRequestException,
    );
    assert.throws(
      () => validateKraEndpointUrl("https://localhost:4000/etims", false, false),
      BadRequestException,
    );
    assert.throws(
      () => validateKraEndpointUrl("http://public.example.com/etims", false, true),
      BadRequestException,
    );
    assert.throws(
      () => validateKraEndpointUrl("https://user:pass@public.example.com/etims", false, true),
      BadRequestException,
    );
    assert.throws(
      () => validateKraEndpointUrl("https://public.example.com/etims?token=1", false, true),
      BadRequestException,
    );
  });

  it("computes VAT 16% (B), special 8% (E), and exempt 0% (A/C) buckets accurately", () => {
    const summary = computeKraTaxBuckets([
      { taxCode: KraTaxTypeCode.B, lineTotalCents: 11600 }, // 116.00 -> 100 taxable + 16 VAT
      { taxCode: KraTaxTypeCode.E, lineTotalCents: 10800 }, // 108.00 -> 100 taxable + 8 VAT
      { taxCode: KraTaxTypeCode.A, lineTotalCents: 5000 }, // 50.00 exempt
    ]);

    assert.equal(summary.taxblAmtB, 100);
    assert.equal(summary.taxAmtB, 16);
    assert.equal(summary.taxblAmtE, 100);
    assert.equal(summary.taxAmtE, 8);
    assert.equal(summary.taxblAmtA, 50);
    assert.equal(summary.taxAmtA, 0);
    assert.equal(summary.totTaxblAmt, 250);
    assert.equal(summary.totTaxAmt, 24);
    assert.equal(summary.totAmt, 274);
  });

  it("computes deterministic HMAC-SHA256 signatures for Custom REST payloads", () => {
    const sig = computeHmacSha256Hex("secret-key", '{"amount":100}');
    assert.equal(sig.length, 64);
    assert.equal(sig, computeHmacSha256Hex("secret-key", '{"amount":100}'));
    assert.notEqual(sig, computeHmacSha256Hex("other-key", '{"amount":100}'));
  });
});

describe("KRA Provider Adapters (Direct eTIMS, DigiTax, Custom REST)", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("supports sandbox simulation for Direct eTIMS and DigiTax without outbound calls", async () => {
    const etims = new DirectEtimsAdapter();
    const digitax = new DigiTaxAdapter();

    const etimsInit = await etims.testAndInitDevice(makeContext(), {
      branchId: "00",
      deviceSerialNumber: "POS-TERM-1",
    });
    assert.equal(etimsInit.success, true);
    assert.equal(etimsInit.mode, "sandbox_simulated");
    assert.ok(etimsInit.sdcId?.startsWith("KRA-SBX-"));
    assert.ok(etimsInit.cmcKey?.startsWith("SIM_CMC_"));

    const digitaxSale = await digitax.submitSaleOrCreditNote(
      makeContext({ provider: KraProviderType.DIGITAX }),
      {
        documentType: KraDocumentType.POS_RECEIPT,
        documentNumber: "RCP-001",
        invoiceSequenceNo: 42,
        branchId: "00",
        paymentMethodCode: "06",
        currency: "KES",
        subtotalCents: 10000,
        discountCents: 0,
        taxCents: 1600,
        totalCents: 11600,
        issuedAt: new Date("2027-01-01T10:00:00.000Z"),
        lines: [
          {
            itemCode: "SKU-1",
            itemClassCode: "99000000",
            itemName: "Espresso Beans",
            packagingUnitCode: "NT",
            quantityUnitCode: "U",
            quantity: 1,
            unitPriceCents: 11600,
            discountCents: 0,
            lineTotalCents: 11600,
            taxCode: KraTaxTypeCode.B,
          },
        ],
        idempotencyKey: "receipt:rcp_1",
      },
    );

    assert.equal(digitaxSale.mode, "sandbox_simulated");
    assert.ok(digitaxSale.cuInvoiceNumber.endsWith("/42"));
    assert.ok(digitaxSale.verificationUrl.includes("etims-sbx.kra.go.ke"));
  });

  it("submits live signed requests for Custom REST adapter and preserves CU receipt metadata", async () => {
    const adapter = new CustomRestAdapter();
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = "";

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      capturedBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          cuInvoiceNumber: "CREST-01/1005",
          sdcId: "CREST-01",
          mrcNo: "CMRC-01",
          receiptSignature: "SIG999888",
          internalData: "INT123",
          verificationUrl: "https://etims.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=XYZ",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const secret = "webhook-hmac-secret-123";
    const result = await adapter.submitSaleOrCreditNote(
      makeContext({
        provider: KraProviderType.CUSTOM_REST,
        environment: KraEnvironment.PRODUCTION,
        customEndpointUrl: "https://kra-proxy.example.com",
        customWebhookSecret: secret,
        apiKey: "bearer-key-123",
      }),
      {
        documentType: KraDocumentType.SALES_INVOICE,
        documentNumber: "INV-2027-001",
        invoiceSequenceNo: 1005,
        branchId: "01",
        paymentMethodCode: "01",
        currency: "KES",
        subtotalCents: 20000,
        discountCents: 0,
        taxCents: 3200,
        totalCents: 23200,
        issuedAt: new Date("2027-01-01T12:00:00.000Z"),
        lines: [],
        idempotencyKey: "inv:1",
      },
    );

    assert.equal(capturedUrl, "https://kra-proxy.example.com/documents/fiscalize");
    assert.equal(capturedHeaders["X-KRA-PIN"], "P051234567Z");
    assert.equal(capturedHeaders.Authorization, "Bearer bearer-key-123");
    assert.equal(
      capturedHeaders["X-Scace-Signature"],
      computeHmacSha256Hex(secret, capturedBody),
    );
    assert.equal(result.cuInvoiceNumber, "CREST-01/1005");
    assert.equal(result.receiptSignature, "SIG999888");
  });

  it("marks 503 responses as retryable KraProviderError on Direct eTIMS live calls", async () => {
    const adapter = new DirectEtimsAdapter();
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: "Upstream unavailable" }), {
        status: 503,
      })) as typeof fetch;

    await assert.rejects(
      () =>
        adapter.testAndInitDevice(
          makeContext({
            environment: KraEnvironment.PRODUCTION,
            baseUrlOverride: "https://etims.example.com",
            apiKey: "live-key",
            cmcKey: "live-cmc",
          }),
          { branchId: "00", deviceSerialNumber: "DVC-1" },
        ),
      (err: unknown) =>
        err instanceof KraProviderError && err.options.retryable === true,
    );
  });
});

describe("KRA Platform Entitlement & Compliance Outbox Service", () => {
  it("enforces ALL_ORGS vs PLAN_GATED entitlement checks correctly", async () => {
    let platformAvailability: KraAvailabilityMode = KraAvailabilityMode.PLAN_GATED;
    let orgPlanHasKra = false;

    const fakePrisma = {
      raw: {
        platformKraConfig: {
          findUnique: async () => ({
            id: "default",
            availabilityMode: platformAvailability,
            allowedProviders: [KraProviderType.DIGITAX, KraProviderType.DIRECT_ETIMS],
            defaultProvider: KraProviderType.DIGITAX,
            defaultEnvironment: KraEnvironment.SANDBOX,
            allowOrgCustomRest: true,
            platformApiKeyEncrypted: null,
            platformApiKeyLastFour: null,
            platformEtimsBaseUrl: null,
            platformDigitaxBaseUrl: null,
            platformCustomRestUrl: null,
            updatedAt: new Date(),
          }),
        },
      },
    } as unknown as PrismaService;

    const fakeBilling = {
      evaluateOrganizationEntitlement: async () => ({
        planCode: orgPlanHasKra ? "GROWTH" : "STARTER",
        planName: orgPlanHasKra ? "Growth" : "Starter",
        features: { kraCompliance: orgPlanHasKra },
      }),
    } as unknown as BillingEnforcementService;

    const platformService = new KraPlatformService(
      fakePrisma,
      fakeBilling,
      new KraProviderRegistry(),
    );

    const gatedBlocked = await platformService.resolveOrganizationEntitlement("org_1");
    assert.equal(gatedBlocked.platformAllowed, false);
    assert.equal(gatedBlocked.planAllowsKra, false);

    orgPlanHasKra = true;
    const gatedAllowed = await platformService.resolveOrganizationEntitlement("org_1");
    assert.equal(gatedAllowed.platformAllowed, true);
    assert.equal(gatedAllowed.planAllowsKra, true);

    orgPlanHasKra = false;
    platformAvailability = KraAvailabilityMode.ALL_ORGS;
    const allOrgsAllowed = await platformService.resolveOrganizationEntitlement("org_1");
    assert.equal(allOrgsAllowed.platformAllowed, true);
  });

  it("blocks invoice/receipt in STRICT_BLOCK mode vs queues in ASYNC_RETRY mode when provider fails", async () => {
    let failureMode: KraFailureMode = KraFailureMode.STRICT_BLOCK;
    const submissionsStore = new Map<string, Record<string, unknown>>();

    const failingAdapter = {
      providerType: KraProviderType.DIGITAX,
      testAndInitDevice: async () => {
        throw new Error("Unused");
      },
      syncItem: async () => {
        throw new Error("Unused");
      },
      submitSaleOrCreditNote: async () => {
        throw new KraProviderError("KRA gateway timeout", {
          code: "DIGITAX_UNREACHABLE",
          retryable: true,
        });
      },
      syncStockMovement: async () => {
        throw new KraProviderError("Stock sync timeout", {
          code: "DIGITAX_UNREACHABLE",
          retryable: true,
        });
      },
    };

    const registry = new KraProviderRegistry();
    registry.getAdapter = () => failingAdapter;

    const prismaRaw = {
      kraConfiguration: {
        findUnique: async () => ({
          id: "kra_cfg_1",
          organizationId: "org_1",
          isEnabled: true,
          provider: KraProviderType.DIGITAX,
          environment: KraEnvironment.SANDBOX,
          failureMode,
          autoSyncItems: true,
          autoSyncStock: true,
          kraPin: "P051234567Z",
          taxpayerName: "Test Org",
          defaultBranchId: "00",
          deviceSerialNumber: "TERM-01",
        }),
      },
      kraComplianceSubmission: {
        findUnique: async ({ where }: { where: { organizationId_idempotencyKey: { organizationId: string; idempotencyKey: string } } }) =>
          submissionsStore.get(
            `${where.organizationId_idempotencyKey.organizationId}:${where.organizationId_idempotencyKey.idempotencyKey}`,
          ) ?? null,
        upsert: async ({
          where,
          create,
        }: {
          where: { organizationId_idempotencyKey: { organizationId: string; idempotencyKey: string } };
          create: Record<string, unknown>;
        }) => {
          const key = `${where.organizationId_idempotencyKey.organizationId}:${where.organizationId_idempotencyKey.idempotencyKey}`;
          const rec = {
            id: `sub_${submissionsStore.size + 1}`,
            cuInvoiceNumber: null,
            sdcId: null,
            mrcNo: null,
            internalData: null,
            receiptSignature: null,
            qrCodePayload: null,
            verificationUrl: null,
            originalCuInvoiceNo: null,
            fiscalizedAt: null,
            lastErrorMessage: null,
            ...create,
          };
          submissionsStore.set(key, rec);
          return rec;
        },
        findFirst: async () => null,
      },
      salesInvoice: {
        findFirst: async () => ({
          id: "inv_1",
          organizationId: "org_1",
          invoiceNumber: "INV-2027-001",
          currency: "KES",
          subtotalCents: 10000,
          discountTotalCents: 0,
          taxCents: 1600,
          totalCents: 11600,
          issuedAt: new Date("2027-01-01T08:00:00.000Z"),
          orderId: null,
          customer: { name: "Jane Doe", taxId: null },
          order: null,
          lines: [
            {
              description: "Arabica Roast",
              sku: "ARB-1",
              quantity: 1,
              unitPriceCents: 11600,
              discountCents: 0,
              lineTotalCents: 11600,
              item: null,
            },
          ],
        }),
      },
      payment: {
        findFirst: async () => ({ method: "CASH" }),
      },
      kraBranchUnit: {
        update: async () => ({ lastInvoiceSequence: 101 }),
      },
    };

    const fakePrisma = { raw: prismaRaw } as unknown as PrismaService;
    const fakePlatform = {
      resolveOrganizationEntitlement: async () => ({
        platformAllowed: true,
        reason: null,
        availabilityMode: KraAvailabilityMode.ALL_ORGS,
        planCode: "STARTER",
        planName: "Starter",
        planAllowsKra: true,
        allowedProviders: [KraProviderType.DIGITAX],
        defaultProvider: KraProviderType.DIGITAX,
        defaultEnvironment: KraEnvironment.SANDBOX,
        allowOrgCustomRest: true,
      }),
    } as unknown as KraPlatformService;

    const fakeConfig = {
      resolveBranchForLocation: async () => ({
        id: "branch_1",
        branchId: "00",
      }),
      buildAdapterContext: async () => ({
        config: { id: "kra_cfg_1" },
        context: makeContext({ provider: KraProviderType.DIGITAX }),
      }),
    } as unknown as KraConfigService;

    const compliance = new KraComplianceService(
      fakePrisma,
      fakePlatform,
      fakeConfig,
      registry,
    );

    // STRICT_BLOCK throws UnprocessableEntityException
    await assert.rejects(
      () => compliance.fiscalizeInvoice("org_1", "inv_1", "user_1"),
      (err: unknown) => err instanceof UnprocessableEntityException,
    );

    // ASYNC_RETRY returns QUEUED summary
    failureMode = KraFailureMode.ASYNC_RETRY;
    const queued = await compliance.fiscalizeInvoice("org_1", "inv_1", "user_1");
    assert.ok(queued);
    assert.equal(queued.status, KraSubmissionStatus.QUEUED);
    assert.equal(queued.cuInvoiceNumber, null);
    assert.equal(queued.lastErrorMessage, "KRA gateway timeout");
  });
});
