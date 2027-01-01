import {
  normalizeOrganizationDocumentSettings,
  resolveDocumentTemplate,
  sanitizeDocumentAssetUrl,
  type DocumentTemplateId,
  type NormalizedOrganizationDocumentSettings,
} from "./document-templates.utils.js";
import type {
  AppliedManualDiscount,
  PosTenderSnapshot,
  ReceiptRefundEntry,
} from "./manager-pin.utils.js";
import { generateQrMatrix, renderQrSvg } from "./qr-matrix.utils.js";

export interface PrintableKraFiscalInfo {
  status: string;
  provider?: string | null;
  environment?: string | null;
  cuInvoiceNumber?: string | null;
  sdcId?: string | null;
  mrcNo?: string | null;
  internalData?: string | null;
  receiptSignature?: string | null;
  qrCodePayload?: string | null;
  verificationUrl?: string | null;
  originalCuInvoiceNo?: string | null;
  fiscalizedAt?: string | null;
  lastErrorMessage?: string | null;
}

export interface PrintableLineItem {
  orderLineId?: string | null;
  sku?: string | null;
  description: string;
  unitOfMeasure?: string | null;
  quantity: number;
  unitPriceCents: number;
  discountCents: number;
  lineTotalCents: number;
  variantAttributes?: unknown;
  selectedAddons?: unknown[];
}

export interface PrintableParty {
  name: string;
  companyName?: string | null;
  code?: string | null;
  email?: string | null;
  phone?: string | null;
  taxId?: string | null;
  addressLines?: string[];
}

export interface PrintableInvoiceDocument {
  invoiceNumber: string;
  orderNumber?: string | null;
  customerPoNumber?: string | null;
  paymentTermsDays?: number | null;
  status: string;
  currency: string;
  issuedAt: string | null;
  dueAt: string | null;
  paidAt: string | null;
  subtotalCents: number;
  discountTotalCents: number;
  taxCents: number;
  totalCents: number;
  paidAmountCents: number;
  balanceDueCents: number;
  notes?: string | null;
  organization: PrintableParty;
  customer: PrintableParty | null;
  lines: PrintableLineItem[];
  branding?: NormalizedOrganizationDocumentSettings | null;
  kraFiscal?: PrintableKraFiscalInfo | null;
}

export interface PrintableReceiptDocument {
  receiptNumber: string;
  paymentNumber: string;
  orderNumber: string;
  invoiceNumber?: string | null;
  channel: string;
  paymentMethod: string;
  reference?: string | null;
  mpesaReceiptNumber?: string | null;
  phoneNumber?: string | null;
  currency: string;
  issuedAt: string;
  locationName?: string | null;
  locationCode?: string | null;
  subtotalCents: number;
  discountTotalCents: number;
  taxCents: number;
  totalCents: number;
  amountAppliedCents: number;
  cashTenderedCents: number;
  changeGivenCents: number;
  notes?: string | null;
  organization: PrintableParty;
  customer: PrintableParty | null;
  lines: PrintableLineItem[];
  tenders?: PosTenderSnapshot[];
  manualDiscounts?: AppliedManualDiscount[];
  refundedAmountCents?: number;
  refundStatus?: "NONE" | "PARTIALLY_REFUNDED" | "REFUNDED";
  refunds?: ReceiptRefundEntry[];
  managerApprovedByUserId?: string | null;
  branding?: NormalizedOrganizationDocumentSettings | null;
  kraFiscal?: PrintableKraFiscalInfo | null;
}

export interface RenderDocumentOptions {
  template?: DocumentTemplateId | null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatMoney(cents: number, currency: string): string {
  const code = (currency || "USD").toUpperCase();
  const displayCode = code === "KES" ? "Ksh" : code;
  const safeCents =
    typeof cents === "number" && Number.isFinite(cents) ? cents : 0;
  const amount = (safeCents / 100).toFixed(2);
  return `${displayCode} ${amount}`;
}

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

function formatDateTimeLabel(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
}

function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function getEffectiveBranding(
  raw: NormalizedOrganizationDocumentSettings | null | undefined,
): NormalizedOrganizationDocumentSettings {
  return normalizeOrganizationDocumentSettings(raw ?? null);
}

function getBankEntries(
  branding: NormalizedOrganizationDocumentSettings,
): Array<[string, string]> {
  const b = branding.bankDetails;
  const rows: Array<[string, string]> = [];
  if (b.bankName) rows.push(["Bank", b.bankName]);
  if (b.accountName) rows.push(["Account Name", b.accountName]);
  if (b.accountNumber) rows.push(["Account No", b.accountNumber]);
  if (b.sortCode) rows.push(["Sort Code", b.sortCode]);
  if (b.branchOrSwift) rows.push(["Branch / SWIFT", b.branchOrSwift]);
  if (b.mpesaInstructions) rows.push(["M-Pesa", b.mpesaInstructions]);
  return rows;
}

function buildOrgMetaLines(
  org: PrintableParty,
  branding: NormalizedOrganizationDocumentSettings,
): string[] {
  const addresses =
    branding.brand.addressLines.length > 0
      ? branding.brand.addressLines
      : (org.addressLines ?? []);
  const phone = branding.brand.phone || org.phone;
  const email = branding.brand.email || org.email;
  const taxId = branding.brand.taxId || org.taxId;
  return [
    ...addresses,
    phone ? `P: ${phone}` : null,
    email || null,
    branding.brand.website || null,
    taxId ? `Tax ID: ${taxId}` : null,
  ].filter((v): v is string => Boolean(v && v.trim().length > 0));
}

function buildCustomerLines(customer: PrintableParty | null): string[] {
  if (!customer) return ["Walk-in / Retail Customer"];
  return [
    customer.companyName
      ? `${customer.companyName} (${customer.name})`
      : customer.name,
    customer.code ? `Code: ${customer.code}` : null,
    ...(customer.addressLines ?? []),
    customer.email || null,
    customer.phone || null,
    customer.taxId ? `Tax ID: ${customer.taxId}` : null,
  ].filter((v): v is string => Boolean(v && v.trim().length > 0));
}

function renderLogoHtml(
  branding: NormalizedOrganizationDocumentSettings,
  altName: string,
  maxHeightPx = 38,
  editorialFallback = false,
): string {
  const safeLogo = sanitizeDocumentAssetUrl(branding.brand.logoUrl);
  if (safeLogo) {
    return `<img src="${escapeHtml(safeLogo)}" alt="${escapeHtml(altName)}" style="max-height:${maxHeightPx}px;max-width:160px;object-fit:contain;display:block;margin-bottom:8px;" />`;
  }
  if (editorialFallback) {
    return `<svg width="26" height="24" viewBox="0 0 32 28" fill="none" aria-hidden="true" style="display:block;margin-bottom:8px;"><path d="M8 3H24L30 11L16 26L2 11L8 3Z" stroke="#9b4b63" stroke-width="1.8"/></svg>`;
  }
  return "";
}

function renderSignatureHtml(
  branding: NormalizedOrganizationDocumentSettings,
  options?: { centered?: boolean; fallbackTitle?: string },
): string {
  const sig = branding.signature;
  if (!sig.name && !sig.title && !sig.imageUrl) return "";
  const safeSigImg = sanitizeDocumentAssetUrl(sig.imageUrl);
  const align = options?.centered ? "center" : "right";
  const imgMargin = options?.centered ? "0 auto" : "0 0 0 auto";
  const label = sig.title || options?.fallbackTitle || "Signature";
  return `<div style="min-width:170px;text-align:${align};">
    ${
      safeSigImg
        ? `<img src="${escapeHtml(safeSigImg)}" alt="Authorized Signature" style="max-height:42px;max-width:160px;object-fit:contain;margin:${imgMargin};display:block;" />`
        : sig.name
          ? `<div style="font-family:'Brush Script MT','Segoe Script','Snell Roundhand','Apple Chancery',Georgia,serif;font-style:italic;font-size:22px;color:#333;line-height:1.15;padding-bottom:2px;">${escapeHtml(sig.name)}</div>`
          : `<div style="height:26px;"></div>`
    }
    <div style="border-top:1px solid #555;margin:4px 0 5px;"></div>
    <div style="font-size:10.5px;color:#555;letter-spacing:0.01em;">${escapeHtml(label)}</div>
  </div>`;
}

function resolveKraQrValue(kra: PrintableKraFiscalInfo): string | null {
  if (kra.verificationUrl && kra.verificationUrl.trim().length > 0) {
    return kra.verificationUrl.trim();
  }
  if (kra.qrCodePayload && kra.qrCodePayload.trim().length > 0) {
    return kra.qrCodePayload.trim();
  }
  if (kra.cuInvoiceNumber && kra.cuInvoiceNumber.trim().length > 0) {
    return `https://etims.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=${encodeURIComponent(kra.cuInvoiceNumber.trim())}`;
  }
  return null;
}

function renderKraFiscalHtml(
  kra: PrintableKraFiscalInfo | null | undefined,
  compact = false,
): string {
  if (!kra || kra.status === "SKIPPED") return "";
  const isFiscalized = kra.status === "FISCALIZED";
  const qrValue = isFiscalized ? resolveKraQrValue(kra) : null;
  const qrSvg = qrValue ? renderQrSvg(qrValue, compact ? 76 : 86) : "";

  const metaLines: Array<[string, string]> = [];
  if (kra.cuInvoiceNumber) metaLines.push(["CU Invoice No", kra.cuInvoiceNumber]);
  if (kra.sdcId) metaLines.push(["SCU / SDC ID", kra.sdcId]);
  if (kra.mrcNo) metaLines.push(["MRC No", kra.mrcNo]);
  if (kra.receiptSignature) metaLines.push(["CU Signature", kra.receiptSignature]);
  if (kra.internalData) metaLines.push(["Internal Data", kra.internalData]);
  if (kra.originalCuInvoiceNo) metaLines.push(["Original CU No", kra.originalCuInvoiceNo]);

  if (compact) {
    return `<div style="margin-top:12px;padding-top:10px;border-top:1px dashed #9ca3af;font-size:10.5px;line-height:1.45;color:#1f2937;">
      <div style="font-weight:700;text-align:center;letter-spacing:0.04em;margin-bottom:6px;">
        ${isFiscalized ? "KRA eTIMS CONTROL UNIT" : "KRA eTIMS VERIFICATION PENDING"}
      </div>
      ${
        isFiscalized
          ? `${metaLines
              .map(
                ([k, v]) =>
                  `<div style="display:flex;justify-content:space-between;gap:8px;word-break:break-all;"><span>${escapeHtml(k)}:</span><strong>${escapeHtml(v)}</strong></div>`,
              )
              .join("")}
            ${
              qrSvg
                ? `<div style="display:flex;flex-direction:column;align-items:center;margin-top:8px;">
                    <div style="padding:4px;border:1px solid #d1d5db;background:#ffffff;">${qrSvg}</div>
                    <div style="font-size:9.5px;color:#4b5563;margin-top:4px;">Scan to verify on KRA eTIMS</div>
                  </div>`
                : ""
            }`
          : `<div style="text-align:center;color:#6b7280;">Provisional document queued for KRA CU fiscalization (${escapeHtml(kra.status)}).</div>`
      }
    </div>`;
  }

  return `<div style="margin-top:20px;padding:12px 14px;border:1px solid #d4d4d4;display:flex;justify-content:space-between;align-items:center;gap:16px;background:#fafafa;">
    <div style="font-size:10px;line-height:1.55;color:#374151;min-width:0;flex:1;">
      <div style="font-size:9.5px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#111827;margin-bottom:4px;">
        ${isFiscalized ? "KRA eTIMS Control Unit Verification" : "KRA eTIMS Verification Pending"}
      </div>
      ${
        isFiscalized
          ? metaLines
              .map(
                ([k, v]) =>
                  `<div style="word-break:break-all;"><strong style="color:#1f2937;">${escapeHtml(k)}:</strong> <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(v)}</span></div>`,
              )
              .join("")
          : `<div>Status: <strong>${escapeHtml(kra.status)}</strong> — Provisional tax verification queued for automatic eTIMS sync.</div>`
      }
      ${kra.verificationUrl ? `<div style="margin-top:3px;font-size:9px;color:#6b7280;word-break:break-all;">${escapeHtml(kra.verificationUrl)}</div>` : ""}
    </div>
    ${
      qrSvg
        ? `<div style="flex-shrink:0;text-align:center;">
            <div style="padding:4px;border:1px solid #d4d4d4;background:#ffffff;display:inline-block;">${qrSvg}</div>
          </div>`
        : ""
    }
  </div>`;
}

interface NormalizedEditorialDoc {
  kind: "invoice" | "receipt";
  title: string;
  numberLabel: string;
  documentNumber: string;
  secondaryMeta: string[];
  dateIso: string | null;
  status: string;
  partyHeading: string;
  currency: string;
  organization: PrintableParty;
  customer: PrintableParty | null;
  lines: PrintableLineItem[];
  subtotalCents: number;
  discountTotalCents: number;
  taxCents: number;
  totalCents: number;
  amountPaidLabel: string;
  amountPaidCents: number;
  balanceLabel?: string;
  balanceCents?: number;
  paymentMeta: Array<[string, string]>;
  notes?: string | null;
  branding: NormalizedOrganizationDocumentSettings;
  kraFiscal?: PrintableKraFiscalInfo | null;
}

function toNormalizedInvoice(
  doc: PrintableInvoiceDocument,
): NormalizedEditorialDoc {
  return {
    kind: "invoice",
    title: "INVOICE",
    numberLabel: "Invoice No",
    documentNumber: doc.invoiceNumber,
    secondaryMeta: [
      doc.orderNumber ? `Order #: ${doc.orderNumber}` : null,
      doc.customerPoNumber ? `PO #: ${doc.customerPoNumber}` : null,
      doc.paymentTermsDays && doc.paymentTermsDays > 0
        ? `Terms: Net ${doc.paymentTermsDays} Days`
        : null,
      doc.dueAt ? `Due: ${formatDateLabel(doc.dueAt)}` : null,
    ].filter((v): v is string => Boolean(v)),
    dateIso: doc.issuedAt,
    status: doc.status,
    partyHeading: "TO:",
    currency: doc.currency,
    organization: doc.organization,
    customer: doc.customer,
    lines: doc.lines,
    subtotalCents: doc.subtotalCents,
    discountTotalCents: doc.discountTotalCents,
    taxCents: doc.taxCents,
    totalCents: doc.totalCents,
    amountPaidLabel: "Paid",
    amountPaidCents: doc.paidAmountCents,
    balanceLabel: "Balance Due",
    balanceCents: doc.balanceDueCents,
    paymentMeta: [],
    notes: doc.notes,
    branding: getEffectiveBranding(doc.branding),
    kraFiscal: doc.kraFiscal ?? null,
  };
}

function toNormalizedReceipt(
  doc: PrintableReceiptDocument,
): NormalizedEditorialDoc {
  const paymentMeta: Array<[string, string]> = [
    ["Method", doc.paymentMethod],
    ["Payment #", doc.paymentNumber],
  ];
  if (doc.mpesaReceiptNumber) {
    paymentMeta.push(["M-Pesa Receipt", doc.mpesaReceiptNumber]);
  } else if (doc.reference) {
    paymentMeta.push(["Reference", doc.reference]);
  }
  if (doc.phoneNumber) paymentMeta.push(["Phone", doc.phoneNumber]);
  if (doc.refundedAmountCents && doc.refundedAmountCents > 0) {
    paymentMeta.push([
      `Refunded (${doc.refundStatus ?? "PARTIAL"})`,
      `-${formatMoney(doc.refundedAmountCents, doc.currency)}`,
    ]);
  }
  return {
    kind: "receipt",
    title: "RECEIPT",
    numberLabel: "Receipt No",
    documentNumber: doc.receiptNumber,
    secondaryMeta: [
      `Order #: ${doc.orderNumber}`,
      doc.invoiceNumber ? `Invoice #: ${doc.invoiceNumber}` : null,
      doc.locationName
        ? `Location: ${doc.locationName}${doc.locationCode ? ` (${doc.locationCode})` : ""}`
        : null,
    ].filter((v): v is string => Boolean(v)),
    dateIso: doc.issuedAt,
    status: "PAID",
    partyHeading: "RECEIVED FROM:",
    currency: doc.currency,
    organization: doc.organization,
    customer: doc.customer,
    lines: doc.lines,
    subtotalCents: doc.subtotalCents,
    discountTotalCents: doc.discountTotalCents,
    taxCents: doc.taxCents,
    totalCents: doc.totalCents,
    amountPaidLabel: "Amount Applied",
    amountPaidCents: doc.amountAppliedCents,
    balanceLabel: doc.changeGivenCents > 0 ? "Change Given" : undefined,
    balanceCents: doc.changeGivenCents > 0 ? doc.changeGivenCents : undefined,
    paymentMeta,
    notes: doc.notes,
    branding: getEffectiveBranding(doc.branding),
    kraFiscal: doc.kraFiscal ?? null,
  };
}

function renderEditorialBarHtml(doc: NormalizedEditorialDoc): string {
  const brandName = doc.organization.companyName || doc.organization.name;
  const orgMetaLines = buildOrgMetaLines(doc.organization, doc.branding);
  const custLines = buildCustomerLines(doc.customer);
  const bankEntries = getBankEntries(doc.branding);
  const terms = doc.branding.termsAndConditions || (doc.notes ? doc.notes : null);
  const logoHtml = renderLogoHtml(doc.branding, brandName, 36, true);
  const sigHtml = renderSignatureHtml(doc.branding, {
    centered: true,
    fallbackTitle: "Authorized Signature",
  });
  const showPaid = doc.kind === "receipt" || doc.amountPaidCents > 0;
  const showBalance =
    doc.balanceLabel !== undefined &&
    doc.balanceCents !== undefined &&
    (doc.kind === "receipt"
      ? doc.balanceCents > 0
      : doc.amountPaidCents > 0 && doc.balanceCents !== doc.totalCents);

  const rowsHtml = doc.lines
    .map(
      (line) => `
      <tr>
        <td class="qty"><strong>${line.quantity}${line.unitOfMeasure ? ` ${escapeHtml(line.unitOfMeasure)}` : ""}</strong></td>
        <td>
          <div class="item-desc">${escapeHtml(line.description)}</div>
          ${line.sku ? `<div class="item-sku">SKU: ${escapeHtml(line.sku)}</div>` : ""}
        </td>
        <td class="num">${escapeHtml(formatMoney(line.unitPriceCents, doc.currency))}</td>
        <td class="num">${escapeHtml(formatMoney(line.lineTotalCents, doc.currency))}</td>
      </tr>`,
    )
    .join("\n");

  const bankHtml =
    bankEntries.length > 0
      ? `<div class="pay-sub">BANK DETAILS</div>${bankEntries
          .map(
            ([k, v]) =>
              `<div class="pay-line"><strong>${escapeHtml(k.toUpperCase())}: ${escapeHtml(v)}</strong></div>`,
          )
          .join("")}`
      : "";
  const metaPayHtml = doc.paymentMeta
    .map(
      ([k, v]) =>
        `<div class="pay-line"><strong>${escapeHtml(k.toUpperCase())}:</strong> ${escapeHtml(v)}</div>`,
    )
    .join("");
  const hasPaymentBlock = Boolean(bankHtml || metaPayHtml);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(doc.title)} ${escapeHtml(doc.documentNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; background: #e9e9e9; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #2d2d2d; }
    .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; padding: 52px 58px 48px; }
    .top { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 36px; align-items: start; margin-bottom: 26px; }
    .brand-name { font-size: 19px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: #252525; line-height: 1.15; }
    .brand-slogan { font-size: 9.5px; letter-spacing: 0.14em; text-transform: uppercase; color: #6e6e6e; margin-top: 4px; }
    .org-meta { margin-top: 16px; font-size: 10.5px; line-height: 1.6; color: #363636; }
    .org-meta .org-addr { font-weight: 700; text-transform: uppercase; letter-spacing: 0.01em; color: #2b2b2b; }
    .top-right { padding-top: 64px; font-size: 10.5px; line-height: 1.55; color: #4a4a4a; }
    .date-line { color: #7a7a7a; margin-bottom: 8px; }
    .doc-no { font-size: 13.5px; font-weight: 700; color: #252525; margin-bottom: 14px; font-variant-numeric: tabular-nums; }
    .secondary-meta { font-size: 10px; color: #5c5c5c; line-height: 1.5; margin-bottom: 10px; }
    .party-heading { font-weight: 700; color: #252525; font-size: 10.5px; letter-spacing: 0.03em; margin-bottom: 3px; }
    .cust-name { font-weight: 700; text-transform: uppercase; color: #252525; }
    .shell { display: grid; grid-template-columns: 11px 1fr; gap: 30px; align-items: stretch; }
    .accent-bar { background: #363636; }
    .main-col { padding-top: 2px; padding-bottom: 8px; }
    h1 { margin: 0 0 28px; font-size: 38px; font-weight: 800; letter-spacing: 0.03em; color: #303030; line-height: 1; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { text-align: left; text-transform: uppercase; font-size: 9.5px; letter-spacing: 0.05em; padding: 8px 6px 9px; border-bottom: 1.6px solid #2b2b2b; color: #2b2b2b; }
    td { padding: 14px 6px; border-bottom: 1px solid #d4d4d4; vertical-align: top; }
    tbody tr:last-child td { border-bottom: 1.6px solid #2b2b2b; }
    .qty { white-space: nowrap; width: 78px; color: #262626; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; color: #2b2b2b; }
    .item-desc { color: #333333; line-height: 1.5; }
    .item-sku { font-size: 9.5px; color: #7a7a7a; margin-top: 2px; }
    .summary-wrap { display: flex; justify-content: flex-end; margin-top: 12px; }
    .summary-box { min-width: 220px; }
    .summary-top { display: flex; justify-content: flex-end; gap: 28px; padding: 6px 4px 12px; border-bottom: 1.6px solid #2b2b2b; font-size: 10px; font-variant-numeric: tabular-nums; }
    .summary-col { text-align: center; min-width: 68px; }
    .summary-label { font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #2b2b2b; margin-bottom: 4px; }
    .grand { text-align: right; font-size: 18px; font-weight: 700; padding: 14px 4px 4px; color: #222222; font-variant-numeric: tabular-nums; }
    .sub-total { text-align: right; font-size: 10.5px; color: #555; padding: 2px 4px; font-variant-numeric: tabular-nums; }
    .foot-grid { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; margin-top: 46px; padding-bottom: 10px; }
    .payment-block { font-size: 10px; line-height: 1.6; color: #3a3a3a; }
    .section-eyebrow { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #8c8c8c; margin-bottom: 6px; }
    .pay-sub { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #2b2b2b; margin-bottom: 2px; }
    .pay-line { color: #2d2d2d; }
    hr.bottom-rule { border: 0; border-top: 1.6px solid #363636; margin: 14px 0 14px; }
    .terms-title { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #2b2b2b; margin-bottom: 6px; }
    .terms-body { font-size: 10px; color: #555555; line-height: 1.55; white-space: pre-wrap; max-width: 68ch; }
    @media print { body { background: #ffffff; padding: 0; } .sheet { padding: 28px 32px; max-width: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        ${logoHtml}
        <div class="brand-name">${escapeHtml(brandName)}</div>
        ${doc.branding.brand.slogan ? `<div class="brand-slogan">${escapeHtml(doc.branding.brand.slogan)}</div>` : ""}
        ${
          orgMetaLines.length > 0
            ? `<div class="org-meta">${orgMetaLines
                .map(
                  (l, idx) =>
                    `<div${idx < doc.branding.brand.addressLines.length ? ' class="org-addr"' : ""}>${escapeHtml(l)}</div>`,
                )
                .join("")}</div>`
            : ""
        }
      </div>
      <div class="top-right">
        <div class="date-line">${escapeHtml(formatLongDate(doc.dateIso))}</div>
        <div class="doc-no">NO# ${escapeHtml(doc.documentNumber)}</div>
        ${doc.secondaryMeta.length > 0 ? `<div class="secondary-meta">${doc.secondaryMeta.map((m) => `<div>${escapeHtml(m)}</div>`).join("")}</div>` : ""}
        <div>
          <div class="party-heading">${escapeHtml(doc.partyHeading)}</div>
          ${custLines.map((l, idx) => `<div${idx === 0 ? ' class="cust-name"' : ""}>${escapeHtml(l)}</div>`).join("")}
        </div>
      </div>
    </div>

    <div class="shell">
      <div class="accent-bar"></div>
      <div class="main-col">
        <h1>${escapeHtml(doc.title)}</h1>
        <table>
          <thead>
            <tr>
              <th>QTY</th>
              <th>ITEMS DESCRIPTION</th>
              <th class="num">PRICE</th>
              <th class="num">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="summary-wrap">
          <div class="summary-box">
            <div class="summary-top">
              <div class="summary-col">
                <div class="summary-label">SUBTOTAL</div>
                <div>${escapeHtml(formatMoney(doc.subtotalCents, doc.currency))}</div>
              </div>
              ${doc.discountTotalCents > 0 ? `<div class="summary-col"><div class="summary-label">DISCOUNT</div><div>-${escapeHtml(formatMoney(doc.discountTotalCents, doc.currency))}</div></div>` : ""}
              <div class="summary-col">
                <div class="summary-label">TAX</div>
                <div>${escapeHtml(formatMoney(doc.taxCents, doc.currency))}</div>
              </div>
            </div>
            <div class="grand">${escapeHtml(formatMoney(doc.totalCents, doc.currency))}</div>
            ${showPaid ? `<div class="sub-total">${escapeHtml(doc.amountPaidLabel)}: ${escapeHtml(formatMoney(doc.amountPaidCents, doc.currency))}</div>` : ""}
            ${showBalance ? `<div class="sub-total"><strong>${escapeHtml(doc.balanceLabel!)}:</strong> ${escapeHtml(formatMoney(doc.balanceCents!, doc.currency))}</div>` : ""}
          </div>
        </div>

        ${
          hasPaymentBlock || sigHtml
            ? `<div class="foot-grid">
                <div class="payment-block">
                  ${hasPaymentBlock ? `<div class="section-eyebrow">PAYMENT OPTIONS</div>${bankHtml}${metaPayHtml}` : ""}
                </div>
                ${sigHtml}
              </div>`
            : ""
        }
        ${renderKraFiscalHtml(doc.kraFiscal, false)}
      </div>
    </div>

    ${terms ? `<hr class="bottom-rule" /><div class="terms-title">TERMS &amp; CONDITIONS</div><div class="terms-body">${escapeHtml(terms)}</div>` : ""}
    ${doc.notes && doc.branding.termsAndConditions ? `<div class="terms-body" style="margin-top:8px;"><strong>Notes:</strong> ${escapeHtml(doc.notes)}</div>` : ""}
  </div>
</body>
</html>`;
}

function renderModernExecutiveHtml(doc: NormalizedEditorialDoc): string {
  const brandName = doc.organization.companyName || doc.organization.name;
  const orgMetaLines = buildOrgMetaLines(doc.organization, doc.branding);
  const custLines = buildCustomerLines(doc.customer);
  const bankEntries = getBankEntries(doc.branding);
  const terms = doc.branding.termsAndConditions || (doc.notes ? doc.notes : null);
  const logoHtml = renderLogoHtml(doc.branding, brandName, 36, false);
  const sigHtml = renderSignatureHtml(doc.branding, {
    centered: true,
    fallbackTitle: "Signature",
  });
  const showPaid = doc.kind === "receipt" || doc.amountPaidCents > 0;
  const showBalance =
    doc.balanceLabel !== undefined &&
    doc.balanceCents !== undefined &&
    (doc.kind === "receipt"
      ? doc.balanceCents > 0
      : doc.amountPaidCents > 0 && doc.balanceCents !== doc.totalCents);

  const rowsHtml = doc.lines
    .map(
      (line) => `
      <tr>
        <td>
          <span class="chev" aria-hidden="true">&rsaquo;</span>
          <span class="desc-body">
            <span>${escapeHtml(line.description)}</span>
            ${line.sku ? `<span class="item-sku">SKU: ${escapeHtml(line.sku)}</span>` : ""}
          </span>
        </td>
        <td class="num">${line.quantity}${line.unitOfMeasure ? ` ${escapeHtml(line.unitOfMeasure)}` : ""}</td>
        <td class="num">${escapeHtml(formatMoney(line.unitPriceCents, doc.currency))}</td>
        <td class="num">${escapeHtml(formatMoney(line.lineTotalCents, doc.currency))}</td>
      </tr>`,
    )
    .join("\n");

  const methodRows = [
    ...bankEntries.map(([k, v]) => `<div class="kv"><span>${escapeHtml(k)}</span><span>:</span><span>${escapeHtml(v)}</span></div>`),
    ...doc.paymentMeta.map(([k, v]) => `<div class="kv"><span>${escapeHtml(k)}</span><span>:</span><span>${escapeHtml(v)}</span></div>`),
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(doc.title)} ${escapeHtml(doc.documentNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; background: #e8e8e8; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #333333; }
    .sheet { max-width: 820px; margin: 0 auto; background: #fbfbfb; padding: 56px 58px 52px; }
    .head { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-bottom: 38px; align-items: start; }
    .head-left { padding-top: 28px; font-size: 11.5px; line-height: 1.65; color: #555555; }
    .brand-name { font-size: 13px; font-weight: 500; color: #3a3a3a; }
    .slogan { font-size: 10.5px; color: #777777; margin-bottom: 6px; }
    .inv-no { margin-top: 16px; font-variant-numeric: tabular-nums; color: #3a3a3a; font-size: 11.5px; }
    .secondary-meta { margin-top: 4px; font-size: 10.5px; color: #666666; line-height: 1.5; }
    .date-bold { margin-top: 16px; font-weight: 700; color: #2b2b2b; font-size: 11.5px; }
    .head-right { text-align: right; }
    h1 { margin: 0 0 28px; font-size: 42px; font-weight: 700; color: #353535; letter-spacing: -0.02em; line-height: 1; }
    .to-label { font-size: 11.5px; font-weight: 700; color: #2f2f2f; margin-bottom: 2px; }
    .cust-lines { font-size: 11px; line-height: 1.6; color: #666666; }
    .cust-name { font-weight: 700; text-transform: uppercase; color: #2f2f2f; font-size: 11.5px; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { padding: 13px 6px; border-top: 1px solid #9a9a9a; border-bottom: 1px solid #9a9a9a; text-align: left; font-size: 11.5px; font-weight: 700; color: #2f2f2f; }
    td { padding: 16px 6px; border-bottom: none; vertical-align: top; color: #4d4d4d; }
    tbody tr:first-child td { padding-top: 20px; }
    tbody tr:last-child td { padding-bottom: 22px; border-bottom: 1px solid #9a9a9a; }
    .chev { color: #666666; margin-right: 12px; font-size: 13px; }
    .desc-body { display: inline-block; max-width: 90%; vertical-align: top; line-height: 1.5; }
    .item-sku { display: block; font-size: 9.5px; color: #888888; margin-top: 2px; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .totals-band { padding: 14px 6px 12px; font-size: 11.5px; }
    .t-row { display: flex; justify-content: flex-end; align-items: baseline; gap: 48px; padding: 5px 0; font-variant-numeric: tabular-nums; }
    .t-row .t-label { text-align: right; min-width: 140px; }
    .t-row .t-val { text-align: right; min-width: 105px; }
    .t-rule { border-top: 1px solid #9a9a9a; margin: 2px 0 0; }
    .totals-grand-band { padding: 12px 6px 6px; font-size: 12px; }
    .t-grand { font-weight: 700; color: #2b2b2b; }
    .foot { display: grid; grid-template-columns: 1.35fr 0.65fr; gap: 36px; align-items: end; margin-top: 48px; }
    .accent-title { display: flex; align-items: center; gap: 8px; font-size: 11.5px; font-weight: 700; color: #2f2f2f; margin-bottom: 8px; }
    .accent-title::before { content: ""; width: 2px; height: 14px; background: #444444; display: inline-block; }
    .kv-sub { font-size: 10.5px; color: #444444; margin-bottom: 4px; }
    .kv-wrap { font-size: 10.5px; color: #555555; line-height: 1.65; margin-bottom: 20px; padding-left: 10px; }
    .kv { display: grid; grid-template-columns: 108px 10px 1fr; gap: 4px; }
    .terms-body { font-size: 10.5px; color: #555555; line-height: 1.55; white-space: pre-wrap; padding-left: 10px; }
    .sig-wrap { display: flex; justify-content: flex-end; padding-bottom: 18px; }
    @media print { body { background: #ffffff; padding: 0; } .sheet { background: #ffffff; padding: 28px 32px; max-width: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div class="head-left">
        ${logoHtml}
        <div class="brand-name">${escapeHtml(brandName)}</div>
        ${doc.branding.brand.slogan ? `<div class="slogan">${escapeHtml(doc.branding.brand.slogan)}</div>` : ""}
        ${orgMetaLines.slice(0, 3).map((l) => `<div>${escapeHtml(l)}</div>`).join("")}
        <div class="inv-no">${escapeHtml(doc.numberLabel)} &nbsp;:&nbsp; ${escapeHtml(doc.documentNumber)}</div>
        ${doc.secondaryMeta.length > 0 ? `<div class="secondary-meta">${doc.secondaryMeta.map((m) => `<div>${escapeHtml(m)}</div>`).join("")}</div>` : ""}
        <div class="date-bold">${escapeHtml(formatLongDate(doc.dateIso))}</div>
      </div>
      <div class="head-right">
        <h1>${doc.kind === "invoice" ? "Invoice" : "Receipt"}</h1>
        <div class="to-label">${doc.kind === "invoice" ? "Invoice to" : "Received from"}</div>
        <div class="cust-lines">
          ${custLines.map((l, idx) => `<div${idx === 0 ? ' class="cust-name"' : ""}>${escapeHtml(l)}</div>`).join("")}
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">QTY</th>
          <th class="num">Rate</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals-band">
      <div class="t-row"><span class="t-label"><strong>${doc.kind === "invoice" ? "Amount Due" : "Order Subtotal"}</strong></span><span class="t-val"><strong>${escapeHtml(formatMoney(doc.subtotalCents, doc.currency))}</strong></span></div>
      ${doc.discountTotalCents > 0 ? `<div class="t-row" style="color:#666;"><span class="t-label">Discounts</span><span class="t-val">-${escapeHtml(formatMoney(doc.discountTotalCents, doc.currency))}</span></div>` : ""}
      <div class="t-row" style="color:#4d4d4d;"><span class="t-label">Tax</span><span class="t-val">${escapeHtml(formatMoney(doc.taxCents, doc.currency))}</span></div>
    </div>
    <div class="t-rule"></div>
    <div class="totals-grand-band">
      <div class="t-row t-grand"><span class="t-label">${doc.kind === "invoice" ? "Total Amount Due" : "Total Paid"}</span><span class="t-val">${escapeHtml(formatMoney(doc.totalCents, doc.currency))}</span></div>
      ${showPaid ? `<div class="t-row" style="color:#666;font-size:10.5px;"><span class="t-label">${escapeHtml(doc.amountPaidLabel)}</span><span class="t-val">${escapeHtml(formatMoney(doc.amountPaidCents, doc.currency))}</span></div>` : ""}
      ${showBalance ? `<div class="t-row" style="font-size:11px;"><span class="t-label"><strong>${escapeHtml(doc.balanceLabel!)}</strong></span><span class="t-val"><strong>${escapeHtml(formatMoney(doc.balanceCents!, doc.currency))}</strong></span></div>` : ""}
    </div>

    ${
      methodRows.length > 0 || terms || sigHtml
        ? `<div class="foot">
            <div>
              ${
                methodRows.length > 0
                  ? `<div class="accent-title">Payment Method</div><div class="kv-wrap">${bankEntries.length > 0 ? `<div class="kv-sub">Bank Details</div>` : ""}${methodRows.join("")}</div>`
                  : ""
              }
              ${terms ? `<div class="accent-title">Payment Terms</div><div class="terms-body">${escapeHtml(terms)}</div>` : ""}
              ${doc.notes && doc.branding.termsAndConditions ? `<div class="terms-body" style="margin-top:8px;"><strong>Notes:</strong> ${escapeHtml(doc.notes)}</div>` : ""}
            </div>
            <div class="sig-wrap">${sigHtml}</div>
          </div>`
        : ""
    }
    ${renderKraFiscalHtml(doc.kraFiscal, false)}
  </div>
</body>
</html>`;
}

export function renderInvoiceHtml(
  doc: PrintableInvoiceDocument,
  options?: RenderDocumentOptions,
): string {
  const branding = getEffectiveBranding(doc.branding);
  const template = resolveDocumentTemplate(
    "invoice",
    branding,
    options?.template,
  );
  if (template === "editorial_bar") {
    return renderEditorialBarHtml(toNormalizedInvoice(doc));
  }
  if (template === "modern_executive") {
    return renderModernExecutiveHtml(toNormalizedInvoice(doc));
  }

  const orgName = doc.organization.companyName || doc.organization.name;
  const logoHtml = renderLogoHtml(branding, orgName, 34, false);
  const sigHtml = renderSignatureHtml(branding);
  const bankEntries = getBankEntries(branding);
  const orgLines = [
    orgName,
    branding.brand.slogan || null,
    ...buildOrgMetaLines(doc.organization, branding),
  ].filter((v): v is string => Boolean(v && v.trim().length > 0));

  const customerLines = buildCustomerLines(doc.customer);

  const rowsHtml = doc.lines
    .map(
      (line) => `
        <tr>
          <td>
            <div class="item-title">${escapeHtml(line.description)}</div>
            ${line.sku ? `<div class="item-sku">SKU: ${escapeHtml(line.sku)}</div>` : ""}
          </td>
          <td class="num">${line.quantity}${line.unitOfMeasure ? ` ${escapeHtml(line.unitOfMeasure)}` : ""}</td>
          <td class="num">${escapeHtml(formatMoney(line.unitPriceCents, doc.currency))}</td>
          <td class="num">${escapeHtml(formatMoney(line.discountCents, doc.currency))}</td>
          <td class="num">${escapeHtml(formatMoney(line.lineTotalCents, doc.currency))}</td>
        </tr>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Invoice ${escapeHtml(doc.invoiceNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #111827; margin: 0; padding: 32px; background: #f9fafb; }
    .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 36px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 20px; margin-bottom: 24px; }
    h1 { margin: 0 0 6px; font-size: 28px; letter-spacing: -0.02em; }
    .badge { display: inline-block; padding: 4px 10px; font-size: 12px; font-weight: 700; border-radius: 4px; background: #f3f4f6; color: #111827; border: 1px solid #d1d5db; }
    .meta { text-align: right; font-size: 13px; line-height: 1.6; color: #374151; }
    .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 28px; }
    .party-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280; margin-bottom: 6px; }
    .party-lines { font-size: 13px; line-height: 1.55; color: #1f2937; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #6b7280; border-bottom: 1px solid #d1d5db; padding: 10px 8px; }
    td { padding: 12px 8px; border-bottom: 1px solid #f3f4f6; font-size: 13px; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .item-title { font-weight: 600; color: #111827; }
    .item-sku { font-size: 12px; color: #6b7280; margin-top: 2px; }
    .totals { width: 320px; margin-left: auto; font-size: 13px; }
    .total-row { display: flex; justify-content: space-between; padding: 6px 0; color: #374151; }
    .total-row.grand { border-top: 2px solid #111827; border-bottom: 1px solid #e5e7eb; padding: 10px 0; margin-top: 6px; font-size: 15px; font-weight: 700; color: #111827; }
    .total-row.due { font-weight: 700; color: #111827; padding-top: 8px; }
    .notes { margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #4b5563; line-height: 1.5; display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; }
    @media print { body { background: #ffffff; padding: 0; } .sheet { border: none; border-radius: 0; padding: 16px; max-width: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        ${logoHtml}
        <h1>INVOICE</h1>
        <span class="badge">${escapeHtml(doc.status)}</span>
      </div>
      <div class="meta">
        <div><strong>Invoice #:</strong> ${escapeHtml(doc.invoiceNumber)}</div>
        ${doc.orderNumber ? `<div><strong>Order #:</strong> ${escapeHtml(doc.orderNumber)}</div>` : ""}
        ${doc.customerPoNumber ? `<div><strong>Customer PO #:</strong> ${escapeHtml(doc.customerPoNumber)}</div>` : ""}
        ${doc.paymentTermsDays !== undefined && doc.paymentTermsDays !== null && doc.paymentTermsDays > 0 ? `<div><strong>Terms:</strong> Net ${doc.paymentTermsDays} Days</div>` : ""}
        <div><strong>Issued:</strong> ${escapeHtml(formatDateLabel(doc.issuedAt))}</div>
        <div><strong>Due:</strong> ${escapeHtml(formatDateLabel(doc.dueAt))}</div>
        ${doc.paidAt ? `<div><strong>Paid:</strong> ${escapeHtml(formatDateLabel(doc.paidAt))}</div>` : ""}
      </div>
    </div>

    <div class="parties">
      <div>
        <div class="party-label">From</div>
        <div class="party-lines">${orgLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}</div>
      </div>
      <div>
        <div class="party-label">Bill To</div>
        <div class="party-lines">${customerLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item / Description</th>
          <th class="num">Qty</th>
          <th class="num">Unit Price</th>
          <th class="num">Discount</th>
          <th class="num">Line Total</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="total-row"><span>Subtotal</span><span>${escapeHtml(formatMoney(doc.subtotalCents, doc.currency))}</span></div>
      <div class="total-row"><span>Discounts</span><span>-${escapeHtml(formatMoney(doc.discountTotalCents, doc.currency))}</span></div>
      <div class="total-row"><span>Tax</span><span>${escapeHtml(formatMoney(doc.taxCents, doc.currency))}</span></div>
      <div class="total-row grand"><span>Total</span><span>${escapeHtml(formatMoney(doc.totalCents, doc.currency))}</span></div>
      <div class="total-row"><span>Cash Paid</span><span>${escapeHtml(formatMoney(doc.paidAmountCents, doc.currency))}</span></div>
      <div class="total-row due"><span>Balance Due</span><span>${escapeHtml(formatMoney(doc.balanceDueCents, doc.currency))}</span></div>
    </div>

    ${
      doc.notes || bankEntries.length > 0 || branding.termsAndConditions || sigHtml
        ? `<div class="notes">
            <div>
              ${bankEntries.length > 0 ? `<div style="margin-bottom:8px;"><strong>Payment Details:</strong><br/>${bankEntries.map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`).join("<br/>")}</div>` : ""}
              ${branding.termsAndConditions ? `<div style="margin-bottom:8px;"><strong>Terms &amp; Conditions:</strong> ${escapeHtml(branding.termsAndConditions)}</div>` : ""}
              ${doc.notes ? `<div><strong>Notes:</strong> ${escapeHtml(doc.notes)}</div>` : ""}
            </div>
            ${sigHtml}
          </div>`
        : ""
    }
    ${renderKraFiscalHtml(doc.kraFiscal, false)}
  </div>
</body>
</html>`;
}

export function renderReceiptHtml(
  doc: PrintableReceiptDocument,
  options?: RenderDocumentOptions,
): string {
  const branding = getEffectiveBranding(doc.branding);
  const template = resolveDocumentTemplate(
    "receipt",
    branding,
    options?.template,
  );
  if (template === "editorial_bar") {
    return renderEditorialBarHtml(toNormalizedReceipt(doc));
  }
  if (template === "modern_executive") {
    return renderModernExecutiveHtml(toNormalizedReceipt(doc));
  }

  const orgName = doc.organization.companyName || doc.organization.name;
  const safeLogo = sanitizeDocumentAssetUrl(branding.brand.logoUrl);
  const customerName = doc.customer
    ? doc.customer.companyName
      ? `${doc.customer.companyName} (${doc.customer.name})`
      : doc.customer.name
    : "Walk-in Customer";

  const rowsHtml = doc.lines
    .map(
      (line) => `
        <tr>
          <td>
            <div class="item-title">${escapeHtml(line.description)}</div>
            <div class="item-sub">${line.quantity} x ${escapeHtml(formatMoney(line.unitPriceCents, doc.currency))}${line.sku ? ` · ${escapeHtml(line.sku)}` : ""}</div>
          </td>
          <td class="num">${escapeHtml(formatMoney(line.lineTotalCents, doc.currency))}</td>
        </tr>`,
    )
    .join("\n");

  const footerText =
    branding.termsAndConditions || "Thank you for your business";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Receipt ${escapeHtml(doc.receiptNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; color: #111827; margin: 0; padding: 24px; background: #f3f4f6; }
    .ticket { max-width: 420px; margin: 0 auto; background: #ffffff; border: 1px dashed #9ca3af; padding: 24px; }
    .center { text-align: center; }
    .org { font-size: 16px; font-weight: 700; margin-bottom: 4px; }
    .sub { font-size: 12px; color: #4b5563; line-height: 1.45; }
    .divider { border-top: 1px dashed #9ca3af; margin: 14px 0; }
    .meta { font-size: 12px; line-height: 1.55; }
    .meta-row { display: flex; justify-content: space-between; gap: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    td { padding: 6px 0; vertical-align: top; }
    .num { text-align: right; white-space: nowrap; }
    .item-title { font-weight: 600; }
    .item-sub { font-size: 11px; color: #6b7280; }
    .summary { font-size: 12px; line-height: 1.6; }
    .summary-row { display: flex; justify-content: space-between; }
    .summary-row.bold { font-weight: 700; font-size: 14px; margin-top: 4px; }
    .footer { text-align: center; font-size: 11px; color: #6b7280; margin-top: 16px; }
    @media print { body { background: #ffffff; padding: 0; } .ticket { border: none; max-width: 80mm; padding: 8px; } }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="center">
      ${safeLogo ? `<img src="${escapeHtml(safeLogo)}" alt="${escapeHtml(orgName)}" style="max-height:36px;max-width:140px;object-fit:contain;margin:0 auto 8px;display:block;" />` : ""}
      <div class="org">${escapeHtml(orgName)}</div>
      ${branding.brand.slogan ? `<div class="sub">${escapeHtml(branding.brand.slogan)}</div>` : ""}
      ${doc.locationName ? `<div class="sub">${escapeHtml(doc.locationName)}${doc.locationCode ? ` (${escapeHtml(doc.locationCode)})` : ""}</div>` : ""}
      ${branding.brand.phone || doc.organization.phone ? `<div class="sub">Tel: ${escapeHtml(branding.brand.phone || doc.organization.phone || "")}</div>` : ""}
      ${branding.brand.taxId || doc.organization.taxId ? `<div class="sub">Tax ID: ${escapeHtml(branding.brand.taxId || doc.organization.taxId || "")}</div>` : ""}
    </div>

    <div class="divider"></div>

    <div class="meta">
      <div class="meta-row"><span>Receipt #:</span><strong>${escapeHtml(doc.receiptNumber)}</strong></div>
      <div class="meta-row"><span>Payment #:</span><span>${escapeHtml(doc.paymentNumber)}</span></div>
      <div class="meta-row"><span>Order #:</span><span>${escapeHtml(doc.orderNumber)}</span></div>
      ${doc.invoiceNumber ? `<div class="meta-row"><span>Invoice #:</span><span>${escapeHtml(doc.invoiceNumber)}</span></div>` : ""}
      <div class="meta-row"><span>Channel:</span><span>${escapeHtml(doc.channel)}</span></div>
      <div class="meta-row"><span>Customer:</span><span>${escapeHtml(customerName)}</span></div>
      <div class="meta-row"><span>Issued:</span><span>${escapeHtml(formatDateTimeLabel(doc.issuedAt))}</span></div>
    </div>

    <div class="divider"></div>

    <table>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="divider"></div>

    <div class="summary">
      <div class="summary-row"><span>Order Subtotal</span><span>${escapeHtml(formatMoney(doc.subtotalCents, doc.currency))}</span></div>
      <div class="summary-row"><span>Discounts</span><span>-${escapeHtml(formatMoney(doc.discountTotalCents, doc.currency))}</span></div>
      <div class="summary-row"><span>Tax</span><span>${escapeHtml(formatMoney(doc.taxCents, doc.currency))}</span></div>
      <div class="summary-row bold"><span>Order Total</span><span>${escapeHtml(formatMoney(doc.totalCents, doc.currency))}</span></div>
      <div class="divider"></div>
      <div class="summary-row"><span>Payment Method</span><span>${escapeHtml(doc.paymentMethod)}</span></div>
      ${doc.tenders && doc.tenders.length > 1 ? doc.tenders.map((t) => `<div class="summary-row"><span>${escapeHtml(t.label)}${t.reference ? ` (${escapeHtml(t.reference)})` : ""}</span><span>${escapeHtml(formatMoney(t.amountCents, doc.currency))}</span></div>`).join("") : ""}
      ${doc.mpesaReceiptNumber ? `<div class="summary-row"><span>M-Pesa Receipt #</span><strong>${escapeHtml(doc.mpesaReceiptNumber)}</strong></div>` : doc.reference ? `<div class="summary-row"><span>Reference</span><span>${escapeHtml(doc.reference)}</span></div>` : ""}
      ${doc.phoneNumber ? `<div class="summary-row"><span>Phone</span><span>${escapeHtml(doc.phoneNumber)}</span></div>` : ""}
      <div class="summary-row"><span>Amount Applied</span><span>${escapeHtml(formatMoney(doc.amountAppliedCents, doc.currency))}</span></div>
      <div class="summary-row"><span>Cash Tendered</span><span>${escapeHtml(formatMoney(doc.cashTenderedCents, doc.currency))}</span></div>
      <div class="summary-row bold"><span>Change Given</span><span>${escapeHtml(formatMoney(doc.changeGivenCents, doc.currency))}</span></div>
      ${doc.refundedAmountCents && doc.refundedAmountCents > 0 ? `<div class="divider"></div><div class="summary-row"><span>Refunded (${escapeHtml(doc.refundStatus ?? "PARTIALLY_REFUNDED")})</span><span>-${escapeHtml(formatMoney(doc.refundedAmountCents, doc.currency))}</span></div>` : ""}
    </div>

    ${doc.notes ? `<div class="divider"></div><div class="sub">${escapeHtml(doc.notes)}</div>` : ""}
    ${renderKraFiscalHtml(doc.kraFiscal, true)}
    <div class="footer">${escapeHtml(footerText)}</div>
  </div>
</body>
</html>`;
}

// ==========================================
// Pure TypeScript PDF 1.4 Generator (Zero Native Dependencies)
// ==========================================

function toPdfAscii(text: string): string {
  const normalized = String(text ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u00B7\u2022]/g, "-")
    .replace(/[^\x20-\x7E]/g, "?");
  return normalized
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function measureHelveticaWidth(text: string, size: number, bold = false): number {
  const str = String(text ?? "");
  let units = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i]!;
    if ("ilI.,:;!|'".includes(ch)) {
      units += 0.27;
    } else if ("fjrt()[]- ".includes(ch)) {
      units += 0.33;
    } else if ("mwMW".includes(ch)) {
      units += 0.8;
    } else if (ch >= "A" && ch <= "Z") {
      units += 0.67;
    } else if (ch >= "0" && ch <= "9") {
      units += 0.556;
    } else if (ch === "%" || ch === "@" || ch === "&") {
      units += 0.78;
    } else {
      units += 0.51;
    }
  }
  return units * size * (bold ? 1.05 : 1);
}

function truncateText(text: string, maxChars: number): string {
  const safe = String(text ?? "");
  if (safe.length <= maxChars) return safe;
  return `${safe.slice(0, Math.max(0, maxChars - 3))}...`;
}

function wrapTextByWidth(
  text: string,
  maxWidthPt: number,
  size: number,
  bold = false,
): string[] {
  const rawParagraphs = String(text ?? "").split(/\r?\n/);
  const lines: string[] = [];

  for (const para of rawParagraphs) {
    const normalized = para.replace(/\s+/g, " ").trim();
    if (!normalized) continue;
    const words = normalized.split(" ");
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureHelveticaWidth(candidate, size, bold) <= maxWidthPt) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = "";
      }
      if (measureHelveticaWidth(word, size, bold) <= maxWidthPt) {
        current = word;
      } else {
        // Hard-break a single overlong token
        let chunk = "";
        for (const ch of word) {
          const next = chunk + ch;
          if (chunk && measureHelveticaWidth(next, size, bold) > maxWidthPt) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

class PdfPageBuilder {
  private readonly pages: string[][] = [[]];
  private y = 760;
  private readonly pageWidth = 595;
  private readonly margin = 44;

  private currentOps(): string[] {
    return this.pages[this.pages.length - 1]!;
  }

  ensureSpace(neededHeight: number): boolean {
    if (this.y - neededHeight < 52) {
      this.pages.push([]);
      this.y = 760;
      return true;
    }
    return false;
  }

  text(
    x: number,
    y: number,
    content: string,
    opts?: { size?: number; bold?: boolean; italic?: boolean; gray?: number },
  ): void {
    const size = opts?.size ?? 10;
    const font = opts?.bold ? "/F2" : opts?.italic ? "/F3" : "/F1";
    const color =
      typeof opts?.gray === "number"
        ? `${Math.max(0, Math.min(1, opts.gray)).toFixed(2)} g `
        : "0 g ";
    this.currentOps().push(
      `${color}BT ${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${toPdfAscii(content)}) Tj ET 0 g`,
    );
  }

  rightText(
    rightX: number,
    y: number,
    content: string,
    opts?: { size?: number; bold?: boolean; italic?: boolean; gray?: number },
  ): void {
    const size = opts?.size ?? 10;
    const width = measureHelveticaWidth(content, size, Boolean(opts?.bold));
    const x = Math.max(8, Math.round((rightX - width) * 100) / 100);
    this.text(x, y, content, opts);
  }

  centerText(
    centerX: number,
    y: number,
    content: string,
    opts?: { size?: number; bold?: boolean; italic?: boolean; gray?: number },
  ): void {
    const size = opts?.size ?? 10;
    const width = measureHelveticaWidth(content, size, Boolean(opts?.bold));
    const x = Math.max(8, Math.round((centerX - width / 2) * 100) / 100);
    this.text(x, y, content, opts);
  }

  line(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width = 0.75,
    gray = 0,
  ): void {
    const g = Math.max(0, Math.min(1, gray)).toFixed(2);
    this.currentOps().push(`${g} G ${width} w ${x1} ${y1} m ${x2} ${y2} l S 0 G`);
  }

  dashedLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width = 0.75,
    gray = 0.61,
    dash = 2.5,
    gap = 2.5,
  ): void {
    const g = Math.max(0, Math.min(1, gray)).toFixed(2);
    this.currentOps().push(
      `${g} G ${width} w [${dash} ${gap}] 0 d ${x1} ${y1} m ${x2} ${y2} l S [] 0 d 0 G`,
    );
  }

  colorLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    rgb: [number, number, number],
    width = 1.1,
  ): void {
    const [r, g, b] = rgb.map((c) => Math.max(0, Math.min(1, c)).toFixed(2));
    this.currentOps().push(`${r} ${g} ${b} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S 0 G`);
  }

  gemIcon(x: number, topY: number, size = 18): void {
    const rgb: [number, number, number] = [0.61, 0.29, 0.39];
    const w = size;
    const h = size * 0.88;
    const midY = topY - h * 0.34;
    const botY = topY - h;
    const tl: [number, number] = [x + w * 0.22, topY];
    const tr: [number, number] = [x + w * 0.78, topY];
    const mr: [number, number] = [x + w, midY];
    const ml: [number, number] = [x, midY];
    const b: [number, number] = [x + w * 0.5, botY];
    this.colorLine(tl[0], tl[1], tr[0], tr[1], rgb, 1);
    this.colorLine(tr[0], tr[1], mr[0], mr[1], rgb, 1);
    this.colorLine(mr[0], mr[1], b[0], b[1], rgb, 1);
    this.colorLine(b[0], b[1], ml[0], ml[1], rgb, 1);
    this.colorLine(ml[0], ml[1], tl[0], tl[1], rgb, 1);
    this.colorLine(ml[0], ml[1], mr[0], mr[1], rgb, 0.65);
  }

  rect(
    x: number,
    y: number,
    width: number,
    height: number,
    gray = 0.22,
  ): void {
    const g = Math.max(0, Math.min(1, gray)).toFixed(2);
    this.currentOps().push(`${g} g ${x} ${y} ${width} ${height} re f 0 g`);
  }

  strokeRect(
    x: number,
    y: number,
    width: number,
    height: number,
    opts?: {
      lineWidth?: number;
      strokeGray?: number;
      fillGray?: number;
      dashed?: [number, number];
      pageIndex?: number;
      prepend?: boolean;
    },
  ): void {
    const target =
      typeof opts?.pageIndex === "number"
        ? this.pages[opts.pageIndex]
        : this.currentOps();
    if (!target) return;
    const lw = opts?.lineWidth ?? 0.75;
    const sg = Math.max(0, Math.min(1, opts?.strokeGray ?? 0.61)).toFixed(2);
    const dashOpen = opts?.dashed ? `[${opts.dashed[0]} ${opts.dashed[1]}] 0 d ` : "";
    const dashClose = opts?.dashed ? " [] 0 d" : "";
    const op =
      typeof opts?.fillGray === "number"
        ? `${Math.max(0, Math.min(1, opts.fillGray)).toFixed(2)} g ${sg} G ${lw} w ${dashOpen}${x} ${y} ${width} ${height} re B${dashClose} 0 g 0 G`
        : `${sg} G ${lw} w ${dashOpen}${x} ${y} ${width} ${height} re S${dashClose} 0 G`;
    if (opts?.prepend) {
      target.unshift(op);
    } else {
      target.push(op);
    }
  }

  rectOnPage(
    pageIndex: number,
    x: number,
    y: number,
    width: number,
    height: number,
    gray = 0.22,
  ): void {
    const target = this.pages[pageIndex];
    if (!target) return;
    const g = Math.max(0, Math.min(1, gray)).toFixed(2);
    target.unshift(`${g} g ${x} ${y} ${width} ${height} re f 0 g`);
  }

  drawQrMatrix(x: number, topY: number, matrix: boolean[][], sizePt = 64): void {
    const n = matrix.length;
    if (n === 0) return;
    const quiet = 2;
    const mod = sizePt / (n + quiet * 2);
    this.strokeRect(x, topY - sizePt, sizePt, sizePt, {
      fillGray: 1,
      strokeGray: 0.84,
      lineWidth: 0.5,
    });
    const rectOps: string[] = [];
    for (let r = 0; r < n; r += 1) {
      const row = matrix[r]!;
      for (let c = 0; c < n; c += 1) {
        if (row[c]) {
          const rx = (x + (c + quiet) * mod).toFixed(2);
          const ry = (topY - (r + quiet + 1) * mod).toFixed(2);
          const mw = (mod + 0.05).toFixed(2);
          rectOps.push(`${rx} ${ry} ${mw} ${mw} re`);
        }
      }
    }
    if (rectOps.length > 0) {
      this.currentOps().push(`0.06 g ${rectOps.join(" ")} f 0 g`);
    }
  }

  currentPageIndex(): number {
    return this.pages.length - 1;
  }

  cursorY(): number {
    return this.y;
  }

  setCursorY(nextY: number): void {
    this.y = nextY;
  }

  advance(delta: number): void {
    this.y -= delta;
    this.ensureSpace(0);
  }

  nextLine(
    content: string,
    opts?: {
      x?: number;
      size?: number;
      bold?: boolean;
      italic?: boolean;
      gray?: number;
      gap?: number;
    },
  ): void {
    const size = opts?.size ?? 10;
    const gap = opts?.gap ?? size + 5;
    this.ensureSpace(gap);
    this.text(opts?.x ?? this.margin, this.y, content, {
      size,
      bold: opts?.bold,
      italic: opts?.italic,
      gray: opts?.gray,
    });
    this.y -= gap;
  }

  divider(gapBefore = 6, gapAfter = 12, width = 0.75, gray = 0): void {
    this.ensureSpace(gapBefore + gapAfter);
    this.y -= gapBefore;
    this.line(this.margin, this.y, this.pageWidth - this.margin, this.y, width, gray);
    this.y -= gapAfter;
  }

  tableRow(
    cols: Array<{
      text: string;
      x: number;
      align?: "left" | "right";
      maxChars?: number;
      bold?: boolean;
      gray?: number;
    }>,
    opts?: { size?: number; bold?: boolean; gap?: number; gray?: number },
  ): void {
    const size = opts?.size ?? 9.5;
    const gap = opts?.gap ?? 16;
    this.ensureSpace(gap);
    for (const col of cols) {
      const val = col.maxChars
        ? truncateText(col.text, col.maxChars)
        : col.text;
      const cellOpts = {
        size,
        bold: col.bold ?? opts?.bold,
        gray: col.gray ?? opts?.gray,
      };
      if (col.align === "right") {
        this.rightText(col.x, this.y, val, cellOpts);
      } else {
        this.text(col.x, this.y, val, cellOpts);
      }
    }
    this.y -= gap;
  }

  toBuffer(): Buffer {
    const objects: string[] = [];
    objects.push("<< /Type /Catalog /Pages 2 0 R >>");

    const pageObjIds = this.pages.map((_, idx) => 6 + idx * 2);
    objects.push(
      `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${this.pages.length} >>`,
    );
    objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
    objects.push(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>",
    );

    for (let i = 0; i < this.pages.length; i += 1) {
      const pageObjId = 6 + i * 2;
      const contentObjId = pageObjId + 1;
      const streamBody = this.pages[i]!.join("\n");
      const streamBytes = Buffer.byteLength(streamBody, "latin1");
      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjId} 0 R >>`,
      );
      objects.push(
        `<< /Length ${streamBytes} >>\nstream\n${streamBody}\nendstream`,
      );
    }

    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [0];
    for (let i = 0; i < objects.length; i += 1) {
      offsets.push(Buffer.byteLength(pdf, "latin1"));
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }

    const xrefOffset = Buffer.byteLength(pdf, "latin1");
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += "0000000000 65535 f \n";
    for (let i = 1; i < offsets.length; i += 1) {
      const off = String(offsets[i]).padStart(10, "0");
      pdf += `${off} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    return Buffer.from(pdf, "latin1");
  }
}

function renderKraFiscalPdfSheet(
  pdf: PdfPageBuilder,
  kra: PrintableKraFiscalInfo | null | undefined,
  leftX = 44,
  rightX = 551,
): void {
  if (!kra || kra.status === "SKIPPED") return;
  const isFiscalized = kra.status === "FISCALIZED";
  const qrValue = isFiscalized ? resolveKraQrValue(kra) : null;
  const boxHeight = isFiscalized ? 76 : 42;
  pdf.ensureSpace(boxHeight + 18);
  pdf.advance(12);
  const topY = pdf.cursorY();
  const bottomY = topY - boxHeight;
  pdf.strokeRect(leftX, bottomY, rightX - leftX, boxHeight, {
    fillGray: 0.98,
    strokeGray: 0.82,
    lineWidth: 0.6,
  });

  const textWidth = rightX - leftX - (qrValue ? 90 : 20);
  let ty = topY - 13;
  pdf.text(
    leftX + 10,
    ty,
    isFiscalized
      ? "KRA eTIMS CONTROL UNIT VERIFICATION"
      : "KRA eTIMS VERIFICATION PENDING",
    { size: 7.5, bold: true, gray: 0.1 },
  );
  ty -= 12;

  if (isFiscalized) {
    const lines: string[] = [];
    if (kra.cuInvoiceNumber) lines.push(`CU Invoice No: ${kra.cuInvoiceNumber}`);
    if (kra.sdcId || kra.mrcNo) {
      lines.push(
        [
          kra.sdcId ? `SDC ID: ${kra.sdcId}` : null,
          kra.mrcNo ? `MRC: ${kra.mrcNo}` : null,
        ]
          .filter(Boolean)
          .join("  |  "),
      );
    }
    if (kra.receiptSignature) lines.push(`Signature: ${kra.receiptSignature}`);
    if (kra.originalCuInvoiceNo) {
      lines.push(`Original CU No: ${kra.originalCuInvoiceNo}`);
    }
    for (const rawLine of lines.slice(0, 4)) {
      for (const wrapped of wrapTextByWidth(rawLine, textWidth, 7.2, false).slice(0, 1)) {
        pdf.text(leftX + 10, ty, wrapped, { size: 7.2, gray: 0.25 });
        ty -= 10.5;
      }
    }
    if (qrValue) {
      const qrMatrix = generateQrMatrix(qrValue);
      pdf.drawQrMatrix(rightX - 72, topY - 6, qrMatrix, 64);
    }
  } else {
    pdf.text(
      leftX + 10,
      ty,
      `Status: ${kra.status} - Queued for automatic eTIMS fiscalization`,
      { size: 7.5, gray: 0.38 },
    );
  }

  pdf.setCursorY(bottomY - 6);
}

function renderEditorialBarPdf(doc: NormalizedEditorialDoc): Buffer {
  const pdf = new PdfPageBuilder();
  const brandName = doc.organization.companyName || doc.organization.name;
  const orgMeta = buildOrgMetaLines(doc.organization, doc.branding);
  const custLines = buildCustomerLines(doc.customer);
  const bankEntries = getBankEntries(doc.branding);
  const safeLogo = sanitizeDocumentAssetUrl(doc.branding.brand.logoUrl);
  const showPaid = doc.kind === "receipt" || doc.amountPaidCents > 0;
  const showBalance =
    doc.balanceLabel !== undefined &&
    doc.balanceCents !== undefined &&
    (doc.kind === "receipt"
      ? doc.balanceCents > 0
      : doc.amountPaidCents > 0 && doc.balanceCents !== doc.totalCents);

  // Match HTML renderLogoHtml(..., editorialFallback = true): only draw the rose-burgundy gem when no logo URL is set
  let leftY = 768;
  if (!safeLogo) {
    pdf.gemIcon(44, 792, 20);
    leftY = 758;
  }
  for (const nameLine of wrapTextByWidth(brandName.toUpperCase(), 265, 14, true)) {
    pdf.text(44, leftY, nameLine, {
      size: 14,
      bold: true,
      gray: 0.14,
    });
    leftY -= 16;
  }
  if (doc.branding.brand.slogan) {
    for (const sLine of wrapTextByWidth(doc.branding.brand.slogan.toUpperCase(), 265, 7, false)) {
      pdf.text(44, leftY + 2, sLine, {
        size: 7,
        gray: 0.43,
      });
      leftY -= 10;
    }
    leftY -= 6;
  } else {
    leftY -= 4;
  }
  const addrCount = doc.branding.brand.addressLines.length;
  orgMeta.forEach((line, idx) => {
    const isAddr = idx < addrCount;
    const textVal = isAddr ? line.toUpperCase() : line;
    for (const wrapped of wrapTextByWidth(textVal, 265, 8, isAddr)) {
      pdf.text(44, leftY, wrapped, {
        size: 8,
        bold: isAddr,
        gray: isAddr ? 0.17 : 0.25,
      });
      leftY -= 11;
    }
  });

  // Top-right metadata sits alongside the lower contact block (padding-top: 64px in HTML)
  let rightY = 724;
  pdf.text(350, rightY, formatLongDate(doc.dateIso), { size: 8, gray: 0.48 });
  rightY -= 14;
  for (const noLine of wrapTextByWidth(`NO# ${doc.documentNumber}`, 201, 10.5, true)) {
    pdf.text(350, rightY, noLine, {
      size: 10.5,
      bold: true,
      gray: 0.14,
    });
    rightY -= 13;
  }
  if (doc.secondaryMeta.length > 0) {
    rightY -= 2;
    for (const m of doc.secondaryMeta) {
      for (const wrapped of wrapTextByWidth(m, 201, 7.8, false)) {
        pdf.text(350, rightY, wrapped, { size: 7.8, gray: 0.36 });
        rightY -= 10.5;
      }
    }
  }
  rightY -= 5;
  pdf.text(350, rightY, doc.partyHeading, { size: 8, bold: true, gray: 0.15 });
  rightY -= 11;
  custLines.forEach((line, idx) => {
    const isFirst = idx === 0;
    const textVal = isFirst ? line.toUpperCase() : line;
    for (const wrapped of wrapTextByWidth(textVal, 201, 8, isFirst)) {
      pdf.text(350, rightY, wrapped, {
        size: 8,
        bold: isFirst,
        gray: isFirst ? 0.15 : 0.3,
      });
      rightY -= 10.5;
    }
  });

  const barStartPage = pdf.currentPageIndex();
  const barTop = Math.min(leftY, rightY) - 18;

  pdf.setCursorY(barTop - 28);
  pdf.text(72, pdf.cursorY(), doc.title, { size: 28, bold: true, gray: 0.18 });
  pdf.advance(28);

  pdf.tableRow(
    [
      { text: "QTY", x: 72 },
      { text: "ITEMS DESCRIPTION", x: 132 },
      { text: "PRICE", x: 460, align: "right" },
      { text: "TOTAL", x: 551, align: "right" },
    ],
    { size: 7.5, bold: true, gap: 9, gray: 0.17 },
  );
  pdf.line(72, pdf.cursorY(), 551, pdf.cursorY(), 1.2, 0.17);
  pdf.advance(15);

  doc.lines.forEach((line, idx) => {
    const descLines = wrapTextByWidth(line.description || line.sku || "Item", 242, 8.5, false);
    const skuText = line.sku ? `SKU: ${line.sku}` : null;
    const rowHeight = Math.max(14, descLines.length * 11.5 + (skuText ? 10 : 0) + 6);
    pdf.ensureSpace(rowHeight + 6);
    const rowY = pdf.cursorY();
    pdf.text(
      72,
      rowY,
      `${line.quantity}${line.unitOfMeasure ? ` ${line.unitOfMeasure}` : ""}`,
      { size: 8.5, bold: true, gray: 0.15 },
    );
    let dy = rowY;
    for (const dLine of descLines) {
      pdf.text(132, dy, dLine, { size: 8.5, gray: 0.2 });
      dy -= 11.5;
    }
    if (skuText) {
      pdf.text(132, dy + 1, skuText, { size: 7.2, gray: 0.48 });
    }
    pdf.rightText(460, rowY, formatMoney(line.unitPriceCents, doc.currency), {
      size: 8.5,
      gray: 0.18,
    });
    pdf.rightText(551, rowY, formatMoney(line.lineTotalCents, doc.currency), {
      size: 8.5,
      gray: 0.18,
    });
    pdf.advance(rowHeight);
    if (idx < doc.lines.length - 1) {
      pdf.line(72, pdf.cursorY() + 3, 551, pdf.cursorY() + 3, 0.55, 0.83);
      pdf.advance(9);
    }
  });
  pdf.line(72, pdf.cursorY() + 3, 551, pdf.cursorY() + 3, 1.2, 0.17);
  pdf.advance(16);

  const summaryCols =
    doc.discountTotalCents > 0
      ? [
          { label: "SUBTOTAL", val: formatMoney(doc.subtotalCents, doc.currency), cx: 368 },
          { label: "DISCOUNT", val: `-${formatMoney(doc.discountTotalCents, doc.currency)}`, cx: 446 },
          { label: "TAX", val: formatMoney(doc.taxCents, doc.currency), cx: 520 },
        ]
      : [
          { label: "SUBTOTAL", val: formatMoney(doc.subtotalCents, doc.currency), cx: 422 },
          { label: "TAX", val: formatMoney(doc.taxCents, doc.currency), cx: 515 },
        ];
  const ruleLeft = doc.discountTotalCents > 0 ? 330 : 378;
  pdf.ensureSpace(64);
  for (const sc of summaryCols) {
    pdf.centerText(sc.cx, pdf.cursorY(), sc.label, { size: 7, bold: true, gray: 0.18 });
    pdf.centerText(sc.cx, pdf.cursorY() - 10, sc.val, { size: 8, gray: 0.25 });
  }
  pdf.advance(18);
  pdf.line(ruleLeft, pdf.cursorY(), 551, pdf.cursorY(), 1.2, 0.17);
  pdf.advance(18);
  pdf.rightText(551, pdf.cursorY(), formatMoney(doc.totalCents, doc.currency), {
    size: 13.5,
    bold: true,
    gray: 0.14,
  });
  if (showPaid) {
    pdf.advance(13);
    pdf.rightText(
      551,
      pdf.cursorY(),
      `${doc.amountPaidLabel}: ${formatMoney(doc.amountPaidCents, doc.currency)}`,
      { size: 8, gray: 0.35 },
    );
  }
  if (showBalance) {
    pdf.advance(11);
    pdf.rightText(
      551,
      pdf.cursorY(),
      `${doc.balanceLabel!}: ${formatMoney(doc.balanceCents!, doc.currency)}`,
      { size: 8, bold: true, gray: 0.2 },
    );
  }

  const paymentLines: Array<{ text: string; boldPrefix?: string }> = [
    ...bankEntries.map(([k, v]) => ({ text: `${k.toUpperCase()}: ${v}` })),
    ...doc.paymentMeta.map(([k, v]) => ({ text: `${k.toUpperCase()}: ${v}` })),
  ];
  const hasSig = Boolean(
    doc.branding.signature.name ||
      doc.branding.signature.title ||
      sanitizeDocumentAssetUrl(doc.branding.signature.imageUrl),
  );
  if (paymentLines.length > 0 || hasSig) {
    const estimatedPayHeight =
      paymentLines.length > 0
        ? 24 + (bankEntries.length > 0 ? 11 : 0) + paymentLines.length * 11
        : 0;
    const neededFoot = Math.max(estimatedPayHeight, hasSig ? 44 : 0) + 36;
    pdf.ensureSpace(neededFoot);
    pdf.advance(34);
    const footY = pdf.cursorY();
    if (paymentLines.length > 0) {
      pdf.text(72, footY, "PAYMENT OPTIONS", { size: 7.5, bold: true, gray: 0.54 });
      let py = footY - 12;
      if (bankEntries.length > 0) {
        pdf.text(72, py, "BANK DETAILS", { size: 7.5, bold: true, gray: 0.17 });
        py -= 11;
      }
      for (const r of paymentLines) {
        for (const wrapped of wrapTextByWidth(r.text, 315, 8, true)) {
          pdf.text(72, py, wrapped, { size: 8, bold: true, gray: 0.2 });
          py -= 11;
        }
      }
      pdf.setCursorY(Math.min(pdf.cursorY(), py));
    }
    if (hasSig) {
      const sigCenter = 483;
      const sigBaseY = paymentLines.length > 0 ? Math.min(footY - 8, pdf.cursorY() + 26) : footY - 8;
      if (doc.branding.signature.name) {
        pdf.centerText(sigCenter, sigBaseY, doc.branding.signature.name, {
          size: 13,
          italic: true,
          gray: 0.2,
        });
      }
      pdf.line(415, sigBaseY - 6, 551, sigBaseY - 6, 0.75, 0.35);
      pdf.centerText(
        sigCenter,
        sigBaseY - 17,
        doc.branding.signature.title || "Authorized Signature",
        { size: 7.5, gray: 0.4 },
      );
      pdf.setCursorY(Math.min(pdf.cursorY(), sigBaseY - 22));
    }
  }

  renderKraFiscalPdfSheet(pdf, doc.kraFiscal, 72, 551);

  // Draw the charcoal vertical accent bar across every page spanned by the main body
  const barEndPage = pdf.currentPageIndex();
  const barBottom = pdf.cursorY() - 10;
  for (let p = barStartPage; p <= barEndPage; p += 1) {
    const top = p === barStartPage ? barTop : 760;
    const bottom = p === barEndPage ? barBottom : 52;
    if (top > bottom) {
      pdf.rectOnPage(p, 44, bottom, 9.5, top - bottom, 0.21);
    }
  }

  const terms = doc.branding.termsAndConditions || (doc.notes ? doc.notes : null);
  const separateNotes = doc.notes && doc.branding.termsAndConditions ? doc.notes : null;
  if (terms) {
    const termLines = wrapTextByWidth(terms, 495, 7.5, false);
    const noteLines = separateNotes
      ? wrapTextByWidth(`Notes: ${separateNotes}`, 495, 7.5, false)
      : [];
    pdf.ensureSpace(34 + Math.min(termLines.length, 2) * 10.5);
    pdf.advance(18);
    pdf.line(44, pdf.cursorY(), 551, pdf.cursorY(), 1.3, 0.21);
    pdf.advance(15);
    pdf.nextLine("TERMS & CONDITIONS", { size: 8, bold: true, gap: 11, gray: 0.17 });
    for (const tLine of termLines) {
      pdf.nextLine(tLine, { size: 7.5, gap: 10.5, gray: 0.36 });
    }
    if (noteLines.length > 0) {
      pdf.advance(6);
      for (const nLine of noteLines) {
        pdf.nextLine(nLine, { size: 7.5, gap: 10.5, gray: 0.36 });
      }
    }
  }

  return pdf.toBuffer();
}

function renderModernExecutivePdf(doc: NormalizedEditorialDoc): Buffer {
  const pdf = new PdfPageBuilder();
  const brandName = doc.organization.companyName || doc.organization.name;
  const orgMeta = buildOrgMetaLines(doc.organization, doc.branding);
  const custLines = buildCustomerLines(doc.customer);
  const bankEntries = getBankEntries(doc.branding);
  const showPaid = doc.kind === "receipt" || doc.amountPaidCents > 0;
  const showBalance =
    doc.balanceLabel !== undefined &&
    doc.balanceCents !== undefined &&
    (doc.kind === "receipt"
      ? doc.balanceCents > 0
      : doc.amountPaidCents > 0 && doc.balanceCents !== doc.totalCents);

  let ly = 756;
  for (const bLine of wrapTextByWidth(brandName, 260, 10, false)) {
    pdf.text(44, ly, bLine, { size: 10, gray: 0.22 });
    ly -= 13;
  }
  if (doc.branding.brand.slogan) {
    for (const sLine of wrapTextByWidth(doc.branding.brand.slogan, 260, 8, false)) {
      pdf.text(44, ly, sLine, { size: 8, gray: 0.48 });
      ly -= 11;
    }
    ly -= 3;
  }
  // Matches HTML slice(0, 3)
  for (const l of orgMeta.slice(0, 3)) {
    for (const wrapped of wrapTextByWidth(l, 260, 8, false)) {
      pdf.text(44, ly, wrapped, { size: 8, gray: 0.4 });
      ly -= 10.5;
    }
  }
  ly -= 8;
  pdf.text(44, ly, `${doc.numberLabel}  :  ${doc.documentNumber}`, { size: 8.5, gray: 0.25 });
  ly -= 12;
  for (const m of doc.secondaryMeta) {
    for (const wrapped of wrapTextByWidth(m, 260, 7.8, false)) {
      pdf.text(44, ly, wrapped, { size: 7.8, gray: 0.44 });
      ly -= 10.5;
    }
  }
  ly -= 5;
  pdf.text(44, ly, formatLongDate(doc.dateIso), { size: 8.5, bold: true, gray: 0.17 });
  ly -= 12;

  pdf.rightText(551, 764, doc.kind === "invoice" ? "Invoice" : "Receipt", {
    size: 30,
    bold: true,
    gray: 0.21,
  });
  let ry = 735;
  pdf.rightText(551, ry, doc.kind === "invoice" ? "Invoice to" : "Received from", {
    size: 8.5,
    bold: true,
    gray: 0.19,
  });
  ry -= 12;
  custLines.forEach((c, idx) => {
    const isFirst = idx === 0;
    const textVal = isFirst ? c.toUpperCase() : c;
    for (const wrapped of wrapTextByWidth(textVal, 230, 8.5, isFirst)) {
      pdf.rightText(551, ry, wrapped, {
        size: 8.5,
        bold: isFirst,
        gray: isFirst ? 0.18 : 0.42,
      });
      ry -= isFirst ? 13 : 10.5;
    }
  });

  // Table header with hairline rules top & bottom
  pdf.setCursorY(Math.min(ly, ry) - 24);
  pdf.line(44, pdf.cursorY() + 12, 551, pdf.cursorY() + 12, 0.65, 0.6);
  pdf.tableRow(
    [
      { text: "Description", x: 44 },
      { text: "QTY", x: 355, align: "right" },
      { text: "Rate", x: 455, align: "right" },
      { text: "Amount", x: 551, align: "right" },
    ],
    { size: 8.5, bold: true, gap: 10, gray: 0.19 },
  );
  pdf.line(44, pdf.cursorY() + 3, 551, pdf.cursorY() + 3, 0.65, 0.6);
  pdf.advance(16);

  // Borderless airy line items with subtle chevron prefix and SKU subtitle
  for (const line of doc.lines) {
    const descLines = wrapTextByWidth(line.description || line.sku || "Item", 252, 8.5, false);
    const skuText = line.sku ? `SKU: ${line.sku}` : null;
    const rowHeight = Math.max(20, descLines.length * 11.5 + (skuText ? 10 : 0) + 10);
    pdf.ensureSpace(rowHeight);
    const rowY = pdf.cursorY();
    pdf.text(44, rowY, ">", { size: 9.5, gray: 0.4 });
    let dy = rowY;
    for (const dLine of descLines) {
      pdf.text(58, dy, dLine, { size: 8.5, gray: 0.3 });
      dy -= 11.5;
    }
    if (skuText) {
      pdf.text(58, dy + 1, skuText, { size: 7.2, gray: 0.53 });
    }
    pdf.rightText(
      355,
      rowY,
      `${line.quantity}${line.unitOfMeasure ? ` ${line.unitOfMeasure}` : ""}`,
      { size: 8.5, gray: 0.3 },
    );
    pdf.rightText(455, rowY, formatMoney(line.unitPriceCents, doc.currency), {
      size: 8.5,
      gray: 0.3,
    });
    pdf.rightText(551, rowY, formatMoney(line.lineTotalCents, doc.currency), {
      size: 8.5,
      gray: 0.3,
    });
    pdf.advance(rowHeight);
  }
  pdf.line(44, pdf.cursorY() + 6, 551, pdf.cursorY() + 6, 0.65, 0.6);
  pdf.advance(16);

  pdf.ensureSpace(80);
  pdf.tableRow(
    [
      { text: doc.kind === "invoice" ? "Amount Due" : "Order Subtotal", x: 455, align: "right", bold: true },
      { text: formatMoney(doc.subtotalCents, doc.currency), x: 551, align: "right", bold: true },
    ],
    { size: 8.5, gap: 14, gray: 0.22 },
  );
  if (doc.discountTotalCents > 0) {
    pdf.tableRow(
      [
        { text: "Discounts", x: 455, align: "right" },
        { text: `-${formatMoney(doc.discountTotalCents, doc.currency)}`, x: 551, align: "right" },
      ],
      { size: 8.5, gap: 13, gray: 0.4 },
    );
  }
  pdf.tableRow(
    [
      { text: "Tax", x: 455, align: "right" },
      { text: formatMoney(doc.taxCents, doc.currency), x: 551, align: "right" },
    ],
    { size: 8.5, gap: 12, gray: 0.32 },
  );
  // Full-width horizontal rule spanning edge-to-edge above Total Amount Due
  pdf.line(44, pdf.cursorY() + 3, 551, pdf.cursorY() + 3, 0.65, 0.6);
  pdf.advance(15);
  pdf.tableRow(
    [
      { text: doc.kind === "invoice" ? "Total Amount Due" : "Total Paid", x: 455, align: "right", bold: true },
      { text: formatMoney(doc.totalCents, doc.currency), x: 551, align: "right", bold: true },
    ],
    { size: 9.5, gap: 14, gray: 0.17 },
  );
  if (showPaid) {
    pdf.tableRow(
      [
        { text: doc.amountPaidLabel, x: 455, align: "right" },
        { text: formatMoney(doc.amountPaidCents, doc.currency), x: 551, align: "right" },
      ],
      { size: 8, gap: 11, gray: 0.4 },
    );
  }
  if (showBalance) {
    pdf.tableRow(
      [
        { text: doc.balanceLabel!, x: 455, align: "right", bold: true },
        { text: formatMoney(doc.balanceCents!, doc.currency), x: 551, align: "right", bold: true },
      ],
      { size: 8.5, gap: 13, gray: 0.2 },
    );
  }

  const methodPairs: Array<[string, string]> = [...bankEntries, ...doc.paymentMeta];
  const terms = doc.branding.termsAndConditions || (doc.notes ? doc.notes : null);
  const separateNotes = doc.notes && doc.branding.termsAndConditions ? doc.notes : null;
  const hasSig = Boolean(
    doc.branding.signature.name ||
      doc.branding.signature.title ||
      sanitizeDocumentAssetUrl(doc.branding.signature.imageUrl),
  );

  if (methodPairs.length > 0 || terms || hasSig) {
    const estMethodH =
      methodPairs.length > 0
        ? 22 + (bankEntries.length > 0 ? 11 : 0) + methodPairs.length * 11.5
        : 0;
    const estTermLines = terms ? wrapTextByWidth(terms, 325, 7.8, false).length : 0;
    const estNoteLines = separateNotes
      ? wrapTextByWidth(`Notes: ${separateNotes}`, 325, 7.8, false).length
      : 0;
    const estTermH = terms ? 22 + estTermLines * 10.5 + estNoteLines * 10.5 : 0;
    pdf.ensureSpace(Math.max(estMethodH + estTermH, hasSig ? 48 : 0) + 34);
    pdf.advance(34);
    const footY = pdf.cursorY();
    let py = footY;

    if (methodPairs.length > 0) {
      pdf.rect(44, py - 2, 1.8, 11, 0.26);
      pdf.text(51, py, "Payment Method", { size: 8.5, bold: true, gray: 0.19 });
      py -= 13;
      if (bankEntries.length > 0) {
        pdf.text(51, py, "Bank Details", { size: 7.8, gray: 0.28 });
        py -= 11;
      }
      // 3-column aligned grid matching HTML `108px 10px 1fr`
      for (const [k, v] of methodPairs) {
        const keyLine = truncateText(k, 22);
        const valLines = wrapTextByWidth(v, 225, 7.8, false);
        if (py < 60) {
          pdf.ensureSpace(40);
          py = pdf.cursorY();
        }
        pdf.text(51, py, keyLine, { size: 7.8, gray: 0.35 });
        pdf.text(142, py, ":", { size: 7.8, gray: 0.35 });
        for (const vLine of valLines.length > 0 ? valLines : [""]) {
          pdf.text(150, py, vLine, { size: 7.8, gray: 0.35 });
          py -= 11;
        }
      }
      py -= 10;
    }

    if (terms) {
      if (py < 70) {
        pdf.ensureSpace(50);
        py = pdf.cursorY();
      }
      pdf.rect(44, py - 2, 1.8, 11, 0.26);
      pdf.text(51, py, "Payment Terms", { size: 8.5, bold: true, gray: 0.19 });
      py -= 13;
      for (const t of wrapTextByWidth(terms, 325, 7.8, false)) {
        if (py < 54) {
          pdf.ensureSpace(20);
          py = pdf.cursorY();
        }
        pdf.text(51, py, t, { size: 7.8, gray: 0.38 });
        py -= 10.5;
      }
      if (separateNotes) {
        py -= 4;
        for (const n of wrapTextByWidth(`Notes: ${separateNotes}`, 325, 7.8, false)) {
          if (py < 54) {
            pdf.ensureSpace(20);
            py = pdf.cursorY();
          }
          pdf.text(51, py, n, { size: 7.8, gray: 0.38 });
          py -= 10.5;
        }
      }
    }

    if (hasSig) {
      const sigCenter = 483;
      const sigBaseY = Math.max(68, Math.min(footY - 12, py + 24));
      if (doc.branding.signature.name) {
        pdf.centerText(sigCenter, sigBaseY, doc.branding.signature.name, {
          size: 13.5,
          italic: true,
          gray: 0.22,
        });
      }
      pdf.line(415, sigBaseY - 6, 551, sigBaseY - 6, 0.75, 0.38);
      pdf.centerText(
        sigCenter,
        sigBaseY - 17,
        doc.branding.signature.title || "Signature",
        { size: 7.5, gray: 0.42 },
      );
    }
  }

  renderKraFiscalPdfSheet(pdf, doc.kraFiscal, 44, 551);

  return pdf.toBuffer();
}

export function renderInvoicePdf(
  doc: PrintableInvoiceDocument,
  options?: RenderDocumentOptions,
): Buffer {
  const branding = getEffectiveBranding(doc.branding);
  const template = resolveDocumentTemplate(
    "invoice",
    branding,
    options?.template,
  );
  if (template === "editorial_bar") {
    return renderEditorialBarPdf(toNormalizedInvoice(doc));
  }
  if (template === "modern_executive") {
    return renderModernExecutivePdf(toNormalizedInvoice(doc));
  }

  const pdf = new PdfPageBuilder();
  const org = doc.organization ?? { name: "Organization" };
  const orgName = org.companyName || org.name || "Organization";
  const currency = doc.currency || "USD";
  const lines = Array.isArray(doc.lines) ? doc.lines : [];

  // Header matches HTML `.header`: bold INVOICE + bordered gray status badge on left, meta block on right
  pdf.text(44, 768, "INVOICE", { size: 21, bold: true, gray: 0.07 });
  const badgeText = String(doc.status || "DRAFT");
  const badgeWidth = Math.max(46, Math.ceil(measureHelveticaWidth(badgeText, 8.2, true)) + 16);
  pdf.strokeRect(44, 740, badgeWidth, 18, {
    fillGray: 0.95,
    strokeGray: 0.82,
    lineWidth: 0.75,
  });
  pdf.centerText(44 + badgeWidth / 2, 746, badgeText, {
    size: 8.2,
    bold: true,
    gray: 0.07,
  });

  pdf.rightText(551, 772, `Invoice #: ${doc.invoiceNumber || "-"}`, {
    size: 9.5,
    bold: true,
    gray: 0.2,
  });
  let topY = 758;
  if (doc.orderNumber) {
    pdf.rightText(551, topY, `Order #: ${doc.orderNumber}`, { size: 9, gray: 0.22 });
    topY -= 13;
  }
  if (doc.customerPoNumber) {
    pdf.rightText(551, topY, `Customer PO #: ${doc.customerPoNumber}`, { size: 9, gray: 0.22 });
    topY -= 13;
  }
  if (doc.paymentTermsDays !== undefined && doc.paymentTermsDays !== null && doc.paymentTermsDays > 0) {
    pdf.rightText(551, topY, `Terms: Net ${doc.paymentTermsDays} Days`, { size: 9, gray: 0.22 });
    topY -= 13;
  }
  pdf.rightText(551, topY, `Issued: ${formatDateLabel(doc.issuedAt)}`, { size: 9, gray: 0.22 });
  topY -= 13;
  pdf.rightText(551, topY, `Due: ${formatDateLabel(doc.dueAt)}`, { size: 9, gray: 0.22 });
  topY -= 13;
  if (doc.paidAt) {
    pdf.rightText(551, topY, `Paid: ${formatDateLabel(doc.paidAt)}`, { size: 9, gray: 0.22 });
    topY -= 13;
  }

  pdf.setCursorY(Math.min(726, topY - 4));
  pdf.divider(2, 16, 1.5, 0.07);

  // Parties (`FROM` / `BILL TO` muted uppercase labels)
  const fromRaw = [
    orgName,
    branding.brand.slogan || null,
    ...buildOrgMetaLines(org, branding),
  ].filter((v): v is string => Boolean(v));
  const billRaw = buildCustomerLines(doc.customer);
  const fromWrapped = fromRaw.flatMap((line) => wrapTextByWidth(line, 240, 9, false));
  const billWrapped = billRaw.flatMap((line) => wrapTextByWidth(line, 240, 9, false));

  pdf.tableRow(
    [
      { text: "FROM", x: 44 },
      { text: "BILL TO", x: 310 },
    ],
    { size: 7.8, bold: true, gap: 13, gray: 0.42 },
  );
  const maxPartyLines = Math.max(fromWrapped.length, billWrapped.length);
  for (let i = 0; i < maxPartyLines; i += 1) {
    pdf.tableRow(
      [
        { text: fromWrapped[i] ?? "", x: 44 },
        { text: billWrapped[i] ?? "", x: 310 },
      ],
      { size: 9, gap: 12.5, gray: 0.14 },
    );
  }

  // 5-column table matching HTML
  pdf.advance(10);
  pdf.tableRow(
    [
      { text: "ITEM / DESCRIPTION", x: 44 },
      { text: "QTY", x: 332, align: "right" },
      { text: "UNIT PRICE", x: 405, align: "right" },
      { text: "DISCOUNT", x: 476, align: "right" },
      { text: "LINE TOTAL", x: 551, align: "right" },
    ],
    { size: 7.8, bold: true, gap: 10, gray: 0.42 },
  );
  pdf.line(44, pdf.cursorY(), 551, pdf.cursorY(), 0.75, 0.82);
  pdf.advance(14);

  for (const line of lines) {
    const desc = line?.description || line?.sku || "Item";
    const descLines = wrapTextByWidth(desc, 228, 9, true);
    const skuText = line?.sku ? `SKU: ${line.sku}` : null;
    const qtyText = `${line?.quantity ?? 0}${line?.unitOfMeasure ? ` ${line.unitOfMeasure}` : ""}`;
    const rowHeight = Math.max(18, descLines.length * 11.5 + (skuText ? 10 : 0) + 8);
    pdf.ensureSpace(rowHeight);
    const rowY = pdf.cursorY();
    let dy = rowY;
    for (const dLine of descLines) {
      pdf.text(44, dy, dLine, { size: 9, bold: true, gray: 0.07 });
      dy -= 11.5;
    }
    if (skuText) {
      pdf.text(44, dy + 1, skuText, { size: 8, gray: 0.42 });
    }
    pdf.rightText(332, rowY, qtyText, { size: 9, gray: 0.15 });
    pdf.rightText(405, rowY, formatMoney(line?.unitPriceCents ?? 0, currency), {
      size: 9,
      gray: 0.15,
    });
    pdf.rightText(476, rowY, formatMoney(line?.discountCents ?? 0, currency), {
      size: 9,
      gray: 0.15,
    });
    pdf.rightText(551, rowY, formatMoney(line?.lineTotalCents ?? 0, currency), {
      size: 9,
      gray: 0.15,
    });
    pdf.advance(rowHeight);
    pdf.line(44, pdf.cursorY() + 4, 551, pdf.cursorY() + 4, 0.5, 0.94);
  }

  // Right-aligned totals box matching HTML `.totals`
  pdf.advance(10);
  pdf.ensureSpace(105);
  pdf.tableRow(
    [
      { text: "Subtotal", x: 340, gray: 0.22 },
      { text: formatMoney(doc.subtotalCents, currency), x: 551, align: "right", gray: 0.22 },
    ],
    { size: 9.2, gap: 15 },
  );
  pdf.tableRow(
    [
      { text: "Discounts", x: 340, gray: 0.22 },
      { text: `-${formatMoney(doc.discountTotalCents, currency)}`, x: 551, align: "right", gray: 0.22 },
    ],
    { size: 9.2, gap: 15 },
  );
  pdf.tableRow(
    [
      { text: "Tax", x: 340, gray: 0.22 },
      { text: formatMoney(doc.taxCents, currency), x: 551, align: "right", gray: 0.22 },
    ],
    { size: 9.2, gap: 10 },
  );
  pdf.line(340, pdf.cursorY() + 2, 551, pdf.cursorY() + 2, 1.5, 0.07);
  pdf.advance(15);
  pdf.tableRow(
    [
      { text: "Total", x: 340, bold: true, gray: 0.07 },
      { text: formatMoney(doc.totalCents, currency), x: 551, align: "right", bold: true, gray: 0.07 },
    ],
    { size: 11, gap: 10 },
  );
  pdf.line(340, pdf.cursorY() + 2, 551, pdf.cursorY() + 2, 0.75, 0.9);
  pdf.advance(13);
  pdf.tableRow(
    [
      { text: "Cash Paid", x: 340, gray: 0.22 },
      { text: formatMoney(doc.paidAmountCents, currency), x: 551, align: "right", gray: 0.22 },
    ],
    { size: 9.2, gap: 15 },
  );
  pdf.tableRow(
    [
      { text: "Balance Due", x: 340, bold: true, gray: 0.07 },
      { text: formatMoney(doc.balanceDueCents, currency), x: 551, align: "right", bold: true, gray: 0.07 },
    ],
    { size: 9.5, gap: 15 },
  );

  // Two-column footer matching HTML `.notes`
  const bankEntries = getBankEntries(branding);
  const hasSig = Boolean(
    branding.signature.name ||
      branding.signature.title ||
      sanitizeDocumentAssetUrl(branding.signature.imageUrl),
  );
  if (
    bankEntries.length > 0 ||
    branding.termsAndConditions ||
    doc.notes ||
    hasSig
  ) {
    const leftWidth = hasSig ? 345 : 507;
    const footerBlocks: Array<{ heading: string; lines: string[] }> = [];
    if (bankEntries.length > 0) {
      footerBlocks.push({
        heading: "Payment Details:",
        lines: bankEntries.flatMap(([k, v]) => wrapTextByWidth(`${k}: ${v}`, leftWidth, 8.2, false)),
      });
    }
    if (branding.termsAndConditions) {
      footerBlocks.push({
        heading: "Terms & Conditions:",
        lines: wrapTextByWidth(branding.termsAndConditions, leftWidth, 8.2, false),
      });
    }
    if (doc.notes) {
      footerBlocks.push({
        heading: "Notes:",
        lines: wrapTextByWidth(doc.notes, leftWidth, 8.2, false),
      });
    }
    const leftHeight = footerBlocks.reduce((acc, b) => acc + 12 + b.lines.length * 11 + 6, 0);
    pdf.ensureSpace(Math.max(leftHeight, hasSig ? 42 : 0) + 28);
    pdf.divider(10, 14, 0.75, 0.9);
    const footStartY = pdf.cursorY();
    let fy = footStartY;
    for (const block of footerBlocks) {
      if (fy < 60) {
        pdf.ensureSpace(30);
        fy = pdf.cursorY();
      }
      pdf.text(44, fy, block.heading, { size: 8.5, bold: true, gray: 0.2 });
      fy -= 11.5;
      for (const line of block.lines) {
        if (fy < 54) {
          pdf.ensureSpace(16);
          fy = pdf.cursorY();
        }
        pdf.text(44, fy, line, { size: 8.2, gray: 0.3 });
        fy -= 11;
      }
      fy -= 5;
    }
    if (hasSig) {
      const sigBaseY = Math.max(66, Math.min(footStartY - 8, fy + 22));
      if (branding.signature.name) {
        pdf.rightText(551, sigBaseY, branding.signature.name, {
          size: 12,
          italic: true,
          gray: 0.14,
        });
      }
      pdf.line(420, sigBaseY - 5, 551, sigBaseY - 5, 0.75, 0.35);
      pdf.rightText(
        551,
        sigBaseY - 16,
        branding.signature.title || "Authorized Signature",
        { size: 8, gray: 0.4 },
      );
    }
  }

  renderKraFiscalPdfSheet(pdf, doc.kraFiscal, 44, 551);

  return pdf.toBuffer();
}

export function renderReceiptPdf(
  doc: PrintableReceiptDocument,
  options?: RenderDocumentOptions,
): Buffer {
  const branding = getEffectiveBranding(doc.branding);
  const template = resolveDocumentTemplate(
    "receipt",
    branding,
    options?.template,
  );
  if (template === "editorial_bar") {
    return renderEditorialBarPdf(toNormalizedReceipt(doc));
  }
  if (template === "modern_executive") {
    return renderModernExecutivePdf(toNormalizedReceipt(doc));
  }

  // Classic Receipt: centered thermal-ticket layout matching `renderReceiptHtml`
  const pdf = new PdfPageBuilder();
  const org = doc.organization ?? { name: "Organization" };
  const orgName = org.companyName || org.name || "Organization";
  const currency = doc.currency || "USD";
  const lines = Array.isArray(doc.lines) ? doc.lines : [];
  const tenders = Array.isArray(doc.tenders) ? doc.tenders : [];
  const customerName = doc.customer
    ? doc.customer.companyName
      ? `${doc.customer.companyName} (${doc.customer.name})`
      : doc.customer.name
    : "Walk-in Customer";

  const ticketLeft = 138;
  const ticketWidth = 319;
  const innerLeft = 158;
  const innerRight = 437;
  const innerWidth = innerRight - innerLeft;
  const centerX = ticketLeft + ticketWidth / 2;
  const topBorderY = 786;

  pdf.setCursorY(topBorderY - 22);
  const pageBounds = new Map<number, { top: number; bottom: number }>();
  const touchPage = (y: number) => {
    const p = pdf.currentPageIndex();
    const existing = pageBounds.get(p);
    if (!existing) {
      pageBounds.set(p, { top: topBorderY, bottom: y });
    } else if (y < existing.bottom) {
      existing.bottom = y;
    }
  };
  const checkSpace = (needed: number) => {
    if (pdf.cursorY() - needed < 82) {
      touchPage(pdf.cursorY() - 10);
      pdf.ensureSpace(1000); // Force new page cleanly
      pdf.setCursorY(topBorderY - 22);
    }
  };
  const dashedDiv = (gapBefore = 6, gapAfter = 12) => {
    checkSpace(gapBefore + gapAfter + 4);
    pdf.advance(gapBefore);
    pdf.dashedLine(innerLeft, pdf.cursorY(), innerRight, pdf.cursorY(), 0.75, 0.61, 2.5, 2.5);
    pdf.advance(gapAfter);
    touchPage(pdf.cursorY());
  };
  const kvRow = (label: string, value: string, opts?: { bold?: boolean; boldValue?: boolean; size?: number }) => {
    const size = opts?.size ?? 8.2;
    const gap = opts?.bold ? 14 : 12;
    checkSpace(gap);
    const valText = truncateText(value, 32);
    pdf.text(innerLeft, pdf.cursorY(), label, {
      size,
      bold: opts?.bold,
      gray: opts?.bold ? 0.07 : 0.2,
    });
    pdf.rightText(innerRight, pdf.cursorY(), valText, {
      size,
      bold: opts?.bold || opts?.boldValue,
      gray: opts?.bold || opts?.boldValue ? 0.07 : 0.2,
    });
    pdf.advance(gap);
    touchPage(pdf.cursorY());
  };

  // Centered organization header
  for (const nameLine of wrapTextByWidth(orgName, innerWidth, 12, true)) {
    checkSpace(15);
    pdf.centerText(centerX, pdf.cursorY(), nameLine, { size: 12, bold: true, gray: 0.07 });
    pdf.advance(14);
  }
  if (branding.brand.slogan) {
    for (const sLine of wrapTextByWidth(branding.brand.slogan, innerWidth, 8.2, false)) {
      checkSpace(12);
      pdf.centerText(centerX, pdf.cursorY(), sLine, { size: 8.2, gray: 0.3 });
      pdf.advance(11);
    }
  }
  if (doc.locationName) {
    const loc = `${doc.locationName}${doc.locationCode ? ` (${doc.locationCode})` : ""}`;
    for (const lLine of wrapTextByWidth(loc, innerWidth, 8.2, false)) {
      checkSpace(12);
      pdf.centerText(centerX, pdf.cursorY(), lLine, { size: 8.2, gray: 0.3 });
      pdf.advance(11);
    }
  }
  const phone = branding.brand.phone || org.phone;
  if (phone) {
    checkSpace(12);
    pdf.centerText(centerX, pdf.cursorY(), `Tel: ${phone}`, { size: 8.2, gray: 0.3 });
    pdf.advance(11);
  }
  const taxId = branding.brand.taxId || org.taxId;
  if (taxId) {
    checkSpace(12);
    pdf.centerText(centerX, pdf.cursorY(), `Tax ID: ${taxId}`, { size: 8.2, gray: 0.3 });
    pdf.advance(11);
  }
  touchPage(pdf.cursorY());

  dashedDiv(4, 12);

  // Metadata rows
  kvRow("Receipt #:", doc.receiptNumber || "-", { boldValue: true });
  kvRow("Payment #:", doc.paymentNumber || "-");
  kvRow("Order #:", doc.orderNumber || "-");
  if (doc.invoiceNumber) {
    kvRow("Invoice #:", doc.invoiceNumber);
  }
  kvRow("Channel:", doc.channel || "POS");
  kvRow("Customer:", customerName);
  kvRow("Issued:", formatDateTimeLabel(doc.issuedAt));

  dashedDiv(4, 12);

  // 2-column item list matching HTML receipt ticket
  for (const line of lines) {
    const desc = line?.description || line?.sku || "Item";
    const descLines = wrapTextByWidth(desc, innerWidth - 88, 8.5, true);
    const subLine = `${line?.quantity ?? 0} x ${formatMoney(line?.unitPriceCents ?? 0, currency)}${line?.sku ? ` - ${line.sku}` : ""}`;
    const needed = descLines.length * 10.5 + 14;
    checkSpace(needed);
    const rowY = pdf.cursorY();
    let dy = rowY;
    for (const dLine of descLines) {
      pdf.text(innerLeft, dy, dLine, { size: 8.5, bold: true, gray: 0.07 });
      dy -= 10.5;
    }
    pdf.text(innerLeft, dy, truncateText(subLine, 42), { size: 7.5, gray: 0.42 });
    pdf.rightText(innerRight, rowY, formatMoney(line?.lineTotalCents ?? 0, currency), {
      size: 8.5,
      gray: 0.07,
    });
    pdf.setCursorY(dy - 12);
    touchPage(pdf.cursorY());
  }

  dashedDiv(2, 12);

  // Totals summary
  kvRow("Order Subtotal", formatMoney(doc.subtotalCents, currency));
  kvRow("Discounts", `-${formatMoney(doc.discountTotalCents, currency)}`);
  kvRow("Tax", formatMoney(doc.taxCents, currency));
  pdf.advance(2);
  kvRow("Order Total", formatMoney(doc.totalCents, currency), { bold: true, size: 9.5 });

  dashedDiv(2, 12);

  kvRow("Payment Method", doc.paymentMethod || "-");
  if (tenders.length > 1) {
    for (const t of tenders) {
      kvRow(
        `${t?.label || "Tender"}${t?.reference ? ` (${t.reference})` : ""}`,
        formatMoney(t?.amountCents ?? 0, currency),
      );
    }
  }
  if (doc.mpesaReceiptNumber) {
    kvRow("M-Pesa Receipt #", doc.mpesaReceiptNumber, { boldValue: true });
  } else if (doc.reference) {
    kvRow("Reference", doc.reference);
  }
  if (doc.phoneNumber) {
    kvRow("Phone", doc.phoneNumber);
  }
  kvRow("Amount Applied", formatMoney(doc.amountAppliedCents, currency));
  kvRow("Cash Tendered", formatMoney(doc.cashTenderedCents, currency));
  kvRow("Change Given", formatMoney(doc.changeGivenCents, currency), { bold: true, size: 9.2 });

  if (doc.refundedAmountCents && doc.refundedAmountCents > 0) {
    dashedDiv(2, 12);
    kvRow(
      `Refunded (${doc.refundStatus ?? "PARTIALLY_REFUNDED"})`,
      `-${formatMoney(doc.refundedAmountCents, currency)}`,
    );
  }

  if (doc.notes) {
    dashedDiv(4, 10);
    for (const noteLine of wrapTextByWidth(doc.notes, innerWidth, 8, false)) {
      checkSpace(11);
      pdf.text(innerLeft, pdf.cursorY(), noteLine, { size: 8, gray: 0.3 });
      pdf.advance(11);
    }
    touchPage(pdf.cursorY());
  }

  if (doc.kraFiscal && doc.kraFiscal.status !== "SKIPPED") {
    dashedDiv(4, 10);
    const isFiscalized = doc.kraFiscal.status === "FISCALIZED";
    checkSpace(isFiscalized ? 110 : 32);
    pdf.centerText(
      centerX,
      pdf.cursorY(),
      isFiscalized ? "KRA eTIMS CONTROL UNIT" : "KRA eTIMS VERIFICATION PENDING",
      { size: 8, bold: true, gray: 0.1 },
    );
    pdf.advance(12);
    if (isFiscalized) {
      if (doc.kraFiscal.cuInvoiceNumber) {
        kvRow("CU Invoice No:", doc.kraFiscal.cuInvoiceNumber, { boldValue: true, size: 7.8 });
      }
      if (doc.kraFiscal.sdcId) {
        kvRow("SCU / SDC ID:", doc.kraFiscal.sdcId, { size: 7.8 });
      }
      if (doc.kraFiscal.mrcNo) {
        kvRow("MRC No:", doc.kraFiscal.mrcNo, { size: 7.8 });
      }
      if (doc.kraFiscal.receiptSignature) {
        kvRow("CU Signature:", doc.kraFiscal.receiptSignature, { size: 7.5 });
      }
      const qrValue = resolveKraQrValue(doc.kraFiscal);
      if (qrValue) {
        checkSpace(68);
        const qrMatrix = generateQrMatrix(qrValue);
        pdf.drawQrMatrix(centerX - 28, pdf.cursorY(), qrMatrix, 56);
        pdf.advance(64);
      }
    } else {
      pdf.centerText(
        centerX,
        pdf.cursorY(),
        `Queued (${doc.kraFiscal.status}) for KRA eTIMS sync`,
        { size: 7.6, gray: 0.38 },
      );
      pdf.advance(12);
    }
    touchPage(pdf.cursorY());
  }

  const footerText = branding.termsAndConditions || "Thank you for your business";
  pdf.advance(8);
  for (const fLine of wrapTextByWidth(footerText, innerWidth, 7.8, false)) {
    checkSpace(11);
    pdf.centerText(centerX, pdf.cursorY(), fLine, { size: 7.8, gray: 0.42 });
    pdf.advance(10.5);
  }
  const bottomBorderY = pdf.cursorY() - 10;
  touchPage(bottomBorderY);

  // Draw dashed outer ticket border on every page used
  for (const [pageIndex, bounds] of pageBounds.entries()) {
    const height = Math.max(40, bounds.top - bounds.bottom);
    pdf.strokeRect(ticketLeft, bounds.bottom, ticketWidth, height, {
      strokeGray: 0.61,
      lineWidth: 0.8,
      dashed: [2.5, 2.5],
      pageIndex,
      prepend: true,
    });
  }

  return pdf.toBuffer();
}

