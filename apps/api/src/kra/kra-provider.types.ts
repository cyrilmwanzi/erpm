import type {
  KraDocumentType,
  KraEnvironment,
  KraProviderType,
  KraTaxTypeCode,
} from "@scace/db";

export class KraProviderError extends Error {
  constructor(
    message: string,
    public readonly options: {
      code: string;
      retryable: boolean;
      statusCode?: number;
      rawResponse?: unknown;
    },
  ) {
    super(message);
    this.name = "KraProviderError";
  }
}

export interface KraAdapterContext {
  organizationId: string;
  provider: KraProviderType;
  environment: KraEnvironment;
  kraPin: string;
  taxpayerName: string;
  branchId: string;
  deviceSerialNumber: string | null;
  cmcKey: string | null;
  apiKey: string | null;
  apiSecret: string | null;
  customEndpointUrl: string | null;
  customWebhookSecret: string | null;
  baseUrlOverride: string | null;
  requestTimeoutMs: number;
  allowPrivateUrls: boolean;
}

export interface KraInitDeviceInput {
  branchId: string;
  branchName?: string | null;
  deviceSerialNumber: string;
}

export interface KraInitDeviceResult {
  success: boolean;
  sdcId: string;
  mrcNo: string;
  cmcKey: string | null;
  branchId: string;
  detail: string;
  mode: "live" | "sandbox_simulated";
  rawResponse?: Record<string, unknown>;
}

export interface KraItemSyncInput {
  itemId: string;
  sku: string;
  name: string;
  description?: string | null;
  kraTaxCode: KraTaxTypeCode;
  kraItemClassCode: string;
  kraItemTypeCode: string;
  kraPackagingUnitCode: string;
  kraQuantityUnitCode: string;
  kraOriginNationCode: string;
  unitPriceCents: number;
  costPriceCents: number;
  barcode?: string | null;
  active: boolean;
}

export interface KraItemSyncResult {
  registeredItemCode: string;
  syncedAt: Date;
  mode: "live" | "sandbox_simulated";
  rawResponse?: Record<string, unknown>;
}

export interface KraSaleLineInput {
  itemId?: string | null;
  itemCode: string;
  itemClassCode: string;
  itemName: string;
  packagingUnitCode: string;
  quantityUnitCode: string;
  quantity: number;
  unitPriceCents: number;
  discountCents: number;
  lineTotalCents: number;
  taxCode: KraTaxTypeCode;
}

export interface KraSaleOrCreditInput {
  documentType:
    | typeof KraDocumentType.SALES_INVOICE
    | typeof KraDocumentType.POS_RECEIPT
    | typeof KraDocumentType.CREDIT_NOTE_INVOICE_VOID
    | typeof KraDocumentType.CREDIT_NOTE_RECEIPT_REFUND;
  documentNumber: string;
  invoiceSequenceNo: number;
  originalCuInvoiceNo?: string | null;
  originalInvoiceSequenceNo?: number | null;
  branchId: string;
  customerPin?: string | null;
  customerName?: string | null;
  paymentMethodCode: string;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  issuedAt: Date;
  lines: KraSaleLineInput[];
  idempotencyKey: string;
  remark?: string | null;
}

export interface KraSaleOrCreditResult {
  cuInvoiceNumber: string;
  sdcId: string;
  mrcNo: string;
  internalData: string;
  receiptSignature: string;
  qrCodePayload: string;
  verificationUrl: string;
  fiscalizedAt: Date;
  mode: "live" | "sandbox_simulated";
  requestPayload: Record<string, unknown>;
  responsePayload: Record<string, unknown>;
}

export interface KraStockMovementInput {
  movementId: string;
  movementType: string;
  branchId: string;
  itemId: string;
  itemCode: string;
  itemClassCode: string;
  itemName: string;
  taxCode: KraTaxTypeCode;
  packagingUnitCode: string;
  quantityUnitCode: string;
  quantityDelta: number;
  resultingOnHandQty: number;
  unitCostCents: number;
  referenceNumber?: string | null;
  remark?: string | null;
  occurredAt: Date;
  idempotencyKey: string;
}

export interface KraStockMovementResult {
  sarNo: string;
  syncedAt: Date;
  mode: "live" | "sandbox_simulated";
  requestPayload: Record<string, unknown>;
  responsePayload: Record<string, unknown>;
}

export interface KraProviderAdapter {
  readonly providerType: KraProviderType;
  testAndInitDevice(
    ctx: KraAdapterContext,
    input: KraInitDeviceInput,
  ): Promise<KraInitDeviceResult>;
  syncItem(
    ctx: KraAdapterContext,
    input: KraItemSyncInput,
  ): Promise<KraItemSyncResult>;
  submitSaleOrCreditNote(
    ctx: KraAdapterContext,
    input: KraSaleOrCreditInput,
  ): Promise<KraSaleOrCreditResult>;
  syncStockMovement(
    ctx: KraAdapterContext,
    input: KraStockMovementInput,
  ): Promise<KraStockMovementResult>;
}
