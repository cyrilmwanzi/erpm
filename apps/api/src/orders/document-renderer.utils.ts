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
  const safeCents =
    typeof cents === "number" && Number.isFinite(cents) ? cents : 0;
  const amount = (safeCents / 100).toFixed(2);
  return `${code} ${amount}`;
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
): string {
  const sig = branding.signature;
  if (!sig.name && !sig.title && !sig.imageUrl) return "";
  const safeSigImg = sanitizeDocumentAssetUrl(sig.imageUrl);
  return `<div style="min-width:170px;text-align:right;">
    ${
      safeSigImg
        ? `<img src="${escapeHtml(safeSigImg)}" alt="Authorized Signature" style="max-height:42px;max-width:160px;object-fit:contain;margin-left:auto;display:block;" />`
        : sig.name
          ? `<div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:20px;color:#2f2f2f;line-height:1.1;">${escapeHtml(sig.name)}</div>`
          : `<div style="height:26px;"></div>`
    }
    <div style="border-top:1px solid #555;margin:6px 0 4px;"></div>
    <div style="font-size:11px;color:#555;">${escapeHtml(sig.title || "Authorized Signature")}</div>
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
  };
}

function renderEditorialBarHtml(doc: NormalizedEditorialDoc): string {
  const brandName = doc.organization.companyName || doc.organization.name;
  const orgMetaLines = buildOrgMetaLines(doc.organization, doc.branding);
  const custLines = buildCustomerLines(doc.customer);
  const bankEntries = getBankEntries(doc.branding);
  const terms = doc.branding.termsAndConditions || (doc.notes ? doc.notes : null);
  const logoHtml = renderLogoHtml(doc.branding, brandName, 38, true);
  const sigHtml = renderSignatureHtml(doc.branding);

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

  const paymentLines: string[] = [
    ...bankEntries.map(([k, v]) => `<div><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</div>`),
    ...doc.paymentMeta.map(([k, v]) => `<div><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</div>`),
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(doc.title)} ${escapeHtml(doc.documentNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; background: #ebebeb; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #2d2d2d; }
    .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; padding: 48px 52px; box-shadow: 0 8px 28px rgba(0,0,0,0.06); }
    .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 28px; margin-bottom: 30px; }
    .brand-name { font-size: 18px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #1f1f1f; }
    .brand-slogan { font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #6e6e6e; margin-top: 3px; }
    .org-meta { margin-top: 14px; font-size: 11px; line-height: 1.6; color: #3a3a3a; }
    .top-right { min-width: 220px; padding-top: 40px; font-size: 11px; line-height: 1.55; color: #4a4a4a; }
    .date-line { color: #757575; margin-bottom: 6px; }
    .doc-no { font-size: 14px; font-weight: 700; color: #1f1f1f; margin-bottom: 14px; font-variant-numeric: tabular-nums; }
    .party-heading { font-weight: 700; color: #1f1f1f; font-size: 11px; letter-spacing: 0.04em; margin-bottom: 3px; }
    .shell { display: grid; grid-template-columns: 12px 1fr; gap: 28px; margin-bottom: 26px; }
    .accent-bar { background: #383838; min-height: 280px; }
    h1 { margin: 0 0 24px; font-size: 38px; font-weight: 800; letter-spacing: 0.03em; color: #2b2b2b; line-height: 1; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th { text-align: left; text-transform: uppercase; font-size: 10px; letter-spacing: 0.06em; padding: 9px 6px; border-bottom: 2px solid #2b2b2b; color: #2b2b2b; }
    td { padding: 13px 6px; border-bottom: 1px solid #d9d9d9; vertical-align: top; }
    tbody tr:last-child td { border-bottom: 2px solid #2b2b2b; }
    .qty { white-space: nowrap; width: 78px; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .item-desc { color: #2d2d2d; line-height: 1.45; }
    .item-sku { font-size: 10px; color: #757575; margin-top: 2px; }
    .summary-wrap { display: flex; justify-content: flex-end; margin-top: 10px; }
    .summary-box { min-width: 240px; text-align: right; }
    .summary-top { display: flex; justify-content: flex-end; gap: 24px; padding: 8px 6px 10px; border-bottom: 2px solid #2b2b2b; font-size: 10.5px; font-variant-numeric: tabular-nums; }
    .summary-label { font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #2b2b2b; margin-bottom: 3px; }
    .grand { font-size: 20px; font-weight: 700; padding: 10px 6px 4px; color: #1f1f1f; font-variant-numeric: tabular-nums; }
    .sub-total { font-size: 11px; color: #555; padding: 2px 6px; font-variant-numeric: tabular-nums; }
    .foot-grid { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; margin-top: 30px; }
    .payment-block { font-size: 11px; line-height: 1.6; color: #3d3d3d; }
    .section-eyebrow { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #888; margin-bottom: 5px; }
    hr.bottom-rule { border: 0; border-top: 2px solid #383838; margin: 22px 0 14px; }
    .terms-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #2b2b2b; margin-bottom: 6px; }
    .terms-body { font-size: 11px; color: #555; line-height: 1.55; white-space: pre-wrap; }
    @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; padding: 24px; max-width: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        ${logoHtml}
        <div class="brand-name">${escapeHtml(brandName)}</div>
        ${doc.branding.brand.slogan ? `<div class="brand-slogan">${escapeHtml(doc.branding.brand.slogan)}</div>` : ""}
        <div class="org-meta">${orgMetaLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}</div>
      </div>
      <div class="top-right">
        <div class="date-line">${escapeHtml(formatLongDate(doc.dateIso))}</div>
        <div class="doc-no">NO# ${escapeHtml(doc.documentNumber)}</div>
        ${doc.secondaryMeta.map((m) => `<div>${escapeHtml(m)}</div>`).join("")}
        <div style="margin-top:10px;">
          <div class="party-heading">${escapeHtml(doc.partyHeading)}</div>
          ${custLines.map((l, idx) => `<div${idx === 0 ? ' style="font-weight:700;color:#1f1f1f;"' : ""}>${escapeHtml(l)}</div>`).join("")}
        </div>
      </div>
    </div>

    <div class="shell">
      <div class="accent-bar"></div>
      <div>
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
              <div>
                <div class="summary-label">SUBTOTAL</div>
                <div>${escapeHtml(formatMoney(doc.subtotalCents, doc.currency))}</div>
              </div>
              ${doc.discountTotalCents > 0 ? `<div><div class="summary-label">DISCOUNT</div><div>-${escapeHtml(formatMoney(doc.discountTotalCents, doc.currency))}</div></div>` : ""}
              <div>
                <div class="summary-label">TAX</div>
                <div>${escapeHtml(formatMoney(doc.taxCents, doc.currency))}</div>
              </div>
            </div>
            <div class="grand">${escapeHtml(formatMoney(doc.totalCents, doc.currency))}</div>
            <div class="sub-total">${escapeHtml(doc.amountPaidLabel)}: ${escapeHtml(formatMoney(doc.amountPaidCents, doc.currency))}</div>
            ${doc.balanceLabel && doc.balanceCents !== undefined ? `<div class="sub-total"><strong>${escapeHtml(doc.balanceLabel)}:</strong> ${escapeHtml(formatMoney(doc.balanceCents, doc.currency))}</div>` : ""}
          </div>
        </div>

        <div class="foot-grid">
          <div class="payment-block">
            ${paymentLines.length > 0 ? `<div class="section-eyebrow">PAYMENT OPTIONS</div>${paymentLines.join("")}` : `<div class="section-eyebrow">STATUS</div><div>${escapeHtml(doc.status)}</div>`}
          </div>
          ${sigHtml}
        </div>
      </div>
    </div>

    ${terms || (doc.notes && doc.branding.termsAndConditions) ? `<hr class="bottom-rule" />` : ""}
    ${terms ? `<div class="terms-title">TERMS &amp; CONDITIONS</div><div class="terms-body">${escapeHtml(terms)}</div>` : ""}
    ${doc.notes && doc.branding.termsAndConditions ? `<div class="terms-body" style="margin-top:10px;"><strong>Notes:</strong> ${escapeHtml(doc.notes)}</div>` : ""}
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
  const sigHtml = renderSignatureHtml(doc.branding);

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
    body { margin: 0; padding: 28px; background: #e8e8e8; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #2f2f2f; }
    .sheet { max-width: 820px; margin: 0 auto; background: #fcfcfc; padding: 52px 54px; box-shadow: 0 8px 28px rgba(0,0,0,0.06); }
    .head { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-bottom: 34px; }
    .head-left { padding-top: 12px; font-size: 12px; line-height: 1.65; color: #555; }
    .brand-name { font-size: 14px; font-weight: 700; color: #222; }
    .slogan { font-size: 11px; color: #777; margin-bottom: 10px; }
    .inv-no { margin-top: 10px; font-variant-numeric: tabular-nums; color: #3a3a3a; }
    .date-bold { margin-top: 8px; font-weight: 700; color: #222; }
    .head-right { text-align: right; }
    h1 { margin: 0 0 22px; font-size: 40px; font-weight: 700; color: #353535; letter-spacing: -0.02em; line-height: 1; }
    .to-label { font-size: 11.5px; font-weight: 700; color: #2f2f2f; margin-bottom: 2px; }
    .cust-lines { font-size: 11.5px; line-height: 1.55; color: #666; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th { padding: 12px 6px; border-top: 1px solid #999; border-bottom: 1px solid #999; text-align: left; font-size: 11.5px; font-weight: 700; color: #2f2f2f; }
    td { padding: 15px 6px; border-bottom: 1px solid #e5e5e5; vertical-align: top; color: #444; }
    tbody tr:last-child td { border-bottom: 1px solid #999; }
    .chev { color: #777; margin-right: 10px; font-size: 13px; }
    .desc-body { display: inline-block; max-width: 90%; vertical-align: top; line-height: 1.45; }
    .item-sku { display: block; font-size: 10px; color: #888; margin-top: 2px; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .totals { width: 290px; margin-left: auto; margin-top: 14px; font-size: 11.5px; }
    .t-row { display: flex; justify-content: space-between; padding: 6px 4px; font-variant-numeric: tabular-nums; }
    .t-rule { border-top: 1px solid #999; margin: 8px 0; }
    .t-grand { font-size: 13.5px; font-weight: 700; color: #222; padding-top: 6px; }
    .foot { display: grid; grid-template-columns: 1.3fr 0.7fr; gap: 28px; align-items: end; margin-top: 38px; }
    .accent-title { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700; color: #2f2f2f; margin-bottom: 8px; }
    .accent-title::before { content: ""; width: 2px; height: 14px; background: #444; display: inline-block; }
    .kv-wrap { font-size: 11px; color: #555; line-height: 1.65; margin-bottom: 18px; }
    .kv { display: grid; grid-template-columns: 108px 10px 1fr; gap: 4px; }
    .terms-body { font-size: 11px; color: #555; line-height: 1.55; white-space: pre-wrap; }
    @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; padding: 24px; max-width: none; } }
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
        <div class="inv-no">${escapeHtml(doc.numberLabel)} : <strong>${escapeHtml(doc.documentNumber)}</strong></div>
        ${doc.secondaryMeta.map((m) => `<div>${escapeHtml(m)}</div>`).join("")}
        <div class="date-bold">${escapeHtml(formatLongDate(doc.dateIso))}</div>
      </div>
      <div class="head-right">
        <h1>${doc.kind === "invoice" ? "Invoice" : "Receipt"}</h1>
        <div class="to-label">${doc.kind === "invoice" ? "Invoice to" : "Received from"}</div>
        <div class="cust-lines">
          ${custLines.map((l, idx) => `<div${idx === 0 ? ' style="font-weight:700;color:#222;"' : ""}>${escapeHtml(l)}</div>`).join("")}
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

    <div class="totals">
      <div class="t-row"><strong>${doc.kind === "invoice" ? "Subtotal" : "Order Subtotal"}</strong><span>${escapeHtml(formatMoney(doc.subtotalCents, doc.currency))}</span></div>
      ${doc.discountTotalCents > 0 ? `<div class="t-row" style="color:#666;"><span>Discounts</span><span>-${escapeHtml(formatMoney(doc.discountTotalCents, doc.currency))}</span></div>` : ""}
      <div class="t-row" style="color:#666;"><span>Tax</span><span>${escapeHtml(formatMoney(doc.taxCents, doc.currency))}</span></div>
      <div class="t-rule"></div>
      <div class="t-row t-grand"><span>${doc.kind === "invoice" ? "Total Amount" : "Total Paid"}</span><span>${escapeHtml(formatMoney(doc.totalCents, doc.currency))}</span></div>
      <div class="t-row" style="color:#555;"><span>${escapeHtml(doc.amountPaidLabel)}</span><span>${escapeHtml(formatMoney(doc.amountPaidCents, doc.currency))}</span></div>
      ${doc.balanceLabel && doc.balanceCents !== undefined ? `<div class="t-row"><strong>${escapeHtml(doc.balanceLabel)}</strong><strong>${escapeHtml(formatMoney(doc.balanceCents, doc.currency))}</strong></div>` : ""}
    </div>

    <div class="foot">
      <div>
        ${methodRows.length > 0 ? `<div class="accent-title">Payment Method</div><div class="kv-wrap">${methodRows.join("")}</div>` : ""}
        ${terms ? `<div class="accent-title">Payment Terms</div><div class="terms-body">${escapeHtml(terms)}</div>` : ""}
        ${doc.notes && doc.branding.termsAndConditions ? `<div class="terms-body" style="margin-top:8px;"><strong>Notes:</strong> ${escapeHtml(doc.notes)}</div>` : ""}
      </div>
      <div>${sigHtml}</div>
    </div>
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
    .replace(/[^\x20-\x7E]/g, "?");
  return normalized
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function truncateText(text: string, maxChars: number): string {
  const safe = String(text ?? "");
  if (safe.length <= maxChars) return safe;
  return `${safe.slice(0, Math.max(0, maxChars - 3))}...`;
}

function wrapText(text: string, maxChars: number): string[] {
  const normalized = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return [];
  const words = normalized.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
      let rest = word.length > maxChars ? word.slice(maxChars) : "";
      while (rest.length > 0) {
        lines.push(current);
        current = rest.slice(0, maxChars);
        rest = rest.slice(maxChars);
      }
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (word.length <= maxChars) {
        current = word;
      } else {
        let rest = word;
        while (rest.length > maxChars) {
          lines.push(rest.slice(0, maxChars));
          rest = rest.slice(maxChars);
        }
        current = rest;
      }
    }
  }
  if (current) lines.push(current);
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

  private ensureSpace(neededHeight: number): void {
    if (this.y - neededHeight < 52) {
      this.pages.push([]);
      this.y = 760;
    }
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
    const approxWidth = content.length * size * 0.52;
    const x = Math.max(this.margin, Math.round(rightX - approxWidth));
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

function renderEditorialBarPdf(doc: NormalizedEditorialDoc): Buffer {
  const pdf = new PdfPageBuilder();
  const brandName = doc.organization.companyName || doc.organization.name;
  const orgMeta = buildOrgMetaLines(doc.organization, doc.branding);
  const custLines = buildCustomerLines(doc.customer);
  const bankEntries = getBankEntries(doc.branding);

  pdf.text(44, 772, truncateText(brandName.toUpperCase(), 34), {
    size: 14,
    bold: true,
    gray: 0.12,
  });
  let leftY = 758;
  if (doc.branding.brand.slogan) {
    pdf.text(44, leftY, truncateText(doc.branding.brand.slogan.toUpperCase(), 42), {
      size: 7.5,
      gray: 0.42,
    });
    leftY -= 14;
  }
  for (const line of orgMeta.slice(0, 5)) {
    pdf.text(44, leftY, truncateText(line, 44), { size: 8.5, gray: 0.25 });
    leftY -= 12;
  }

  let rightY = 740;
  pdf.text(350, rightY, formatLongDate(doc.dateIso), { size: 8.5, gray: 0.45 });
  rightY -= 14;
  pdf.text(350, rightY, `NO# ${doc.documentNumber}`, {
    size: 10.5,
    bold: true,
    gray: 0.12,
  });
  rightY -= 14;
  for (const m of doc.secondaryMeta.slice(0, 3)) {
    pdf.text(350, rightY, truncateText(m, 34), { size: 8.5, gray: 0.35 });
    rightY -= 11;
  }
  rightY -= 4;
  pdf.text(350, rightY, doc.partyHeading, { size: 8.5, bold: true, gray: 0.15 });
  rightY -= 12;
  for (const line of custLines.slice(0, 4)) {
    pdf.text(350, rightY, truncateText(line, 34), { size: 8.5, gray: 0.3 });
    rightY -= 11;
  }

  const barTop = Math.min(leftY, rightY) - 18;
  const barHeight = Math.max(240, Math.min(440, barTop - 150));
  pdf.rect(44, barTop - barHeight, 10, barHeight, 0.22);

  pdf.setCursorY(barTop - 26);
  pdf.text(72, pdf.cursorY(), doc.title, { size: 28, bold: true, gray: 0.17 });
  pdf.advance(28);

  pdf.tableRow(
    [
      { text: "QTY", x: 72 },
      { text: "DESCRIPTION", x: 132 },
      { text: "PRICE", x: 455, align: "right" },
      { text: "TOTAL", x: 551, align: "right" },
    ],
    { size: 8, bold: true, gap: 10, gray: 0.15 },
  );
  pdf.line(72, pdf.cursorY(), 551, pdf.cursorY(), 1.5, 0.18);
  pdf.advance(14);

  for (const line of doc.lines) {
    pdf.tableRow(
      [
        {
          text: `${line.quantity}${line.unitOfMeasure ? ` ${line.unitOfMeasure}` : ""}`,
          x: 72,
          bold: true,
        },
        { text: line.description || line.sku || "Item", x: 132, maxChars: 42 },
        { text: formatMoney(line.unitPriceCents, doc.currency), x: 455, align: "right" },
        { text: formatMoney(line.lineTotalCents, doc.currency), x: 551, align: "right" },
      ],
      { size: 9, gap: 18, gray: 0.2 },
    );
  }
  pdf.line(72, pdf.cursorY() + 6, 551, pdf.cursorY() + 6, 1.5, 0.18);
  pdf.advance(12);

  pdf.tableRow(
    [
      { text: "SUBTOTAL", x: 350, bold: true },
      { text: "TAX", x: 465, bold: true },
    ],
    { size: 7.5, gap: 11, gray: 0.18 },
  );
  pdf.tableRow(
    [
      { text: formatMoney(doc.subtotalCents, doc.currency), x: 350 },
      { text: formatMoney(doc.taxCents, doc.currency), x: 465 },
    ],
    { size: 8.5, gap: 10, gray: 0.25 },
  );
  pdf.line(340, pdf.cursorY(), 551, pdf.cursorY(), 1.5, 0.18);
  pdf.advance(18);
  pdf.rightText(551, pdf.cursorY(), formatMoney(doc.totalCents, doc.currency), {
    size: 14,
    bold: true,
    gray: 0.12,
  });
  pdf.advance(14);
  pdf.rightText(
    551,
    pdf.cursorY(),
    `${doc.amountPaidLabel}: ${formatMoney(doc.amountPaidCents, doc.currency)}`,
    { size: 8.5, gray: 0.35 },
  );
  if (doc.balanceLabel && doc.balanceCents !== undefined) {
    pdf.advance(12);
    pdf.rightText(
      551,
      pdf.cursorY(),
      `${doc.balanceLabel}: ${formatMoney(doc.balanceCents, doc.currency)}`,
      { size: 8.5, bold: true, gray: 0.2 },
    );
  }

  pdf.advance(24);
  const footY = pdf.cursorY();
  const paymentRows = [
    ...bankEntries.map(([k, v]) => `${k}: ${v}`),
    ...doc.paymentMeta.map(([k, v]) => `${k}: ${v}`),
  ];
  if (paymentRows.length > 0) {
    pdf.text(72, footY, "PAYMENT OPTIONS", { size: 7.5, bold: true, gray: 0.5 });
    let py = footY - 12;
    for (const r of paymentRows.slice(0, 5)) {
      pdf.text(72, py, truncateText(r, 48), { size: 8.5, gray: 0.2 });
      py -= 12;
    }
    pdf.setCursorY(Math.min(pdf.cursorY(), py));
  }

  if (doc.branding.signature.name || doc.branding.signature.title) {
    if (doc.branding.signature.name) {
      pdf.rightText(551, footY - 6, doc.branding.signature.name, {
        size: 13,
        italic: true,
        gray: 0.2,
      });
    }
    pdf.line(415, footY - 12, 551, footY - 12, 0.75, 0.35);
    pdf.rightText(
      551,
      footY - 23,
      doc.branding.signature.title || "Authorized Signature",
      { size: 8, gray: 0.4 },
    );
  }

  const terms = doc.branding.termsAndConditions || doc.notes;
  if (terms) {
    pdf.advance(24);
    pdf.line(44, pdf.cursorY(), 551, pdf.cursorY(), 1.5, 0.22);
    pdf.advance(14);
    pdf.nextLine("TERMS & CONDITIONS", { size: 8.5, bold: true, gap: 12, gray: 0.18 });
    for (const tLine of wrapText(terms, 96).slice(0, 6)) {
      pdf.nextLine(tLine, { size: 8, gap: 11, gray: 0.35 });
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

  pdf.text(44, 766, truncateText(brandName, 36), { size: 10.5, bold: true, gray: 0.15 });
  let ly = 753;
  if (doc.branding.brand.slogan) {
    pdf.text(44, ly, truncateText(doc.branding.brand.slogan, 42), { size: 8.5, gray: 0.45 });
    ly -= 12;
  }
  for (const l of orgMeta.slice(0, 2)) {
    pdf.text(44, ly, truncateText(l, 42), { size: 8.5, gray: 0.4 });
    ly -= 11;
  }
  ly -= 6;
  pdf.text(44, ly, `${doc.numberLabel} : ${doc.documentNumber}`, { size: 9, gray: 0.25 });
  ly -= 13;
  pdf.text(44, ly, formatLongDate(doc.dateIso), { size: 9, bold: true, gray: 0.15 });
  ly -= 12;

  pdf.rightText(551, 760, doc.kind === "invoice" ? "Invoice" : "Receipt", {
    size: 26,
    bold: true,
    gray: 0.2,
  });
  let ry = 736;
  pdf.rightText(551, ry, doc.kind === "invoice" ? "Invoice to" : "Received from", {
    size: 8.5,
    bold: true,
    gray: 0.2,
  });
  ry -= 12;
  for (const c of custLines.slice(0, 4)) {
    pdf.rightText(551, ry, truncateText(c, 36), { size: 8.5, gray: 0.4 });
    ry -= 11;
  }

  pdf.setCursorY(Math.min(ly, ry) - 24);
  pdf.line(44, pdf.cursorY() + 10, 551, pdf.cursorY() + 10, 0.75, 0.6);
  pdf.tableRow(
    [
      { text: "Description", x: 44 },
      { text: "QTY", x: 355, align: "right" },
      { text: "Rate", x: 455, align: "right" },
      { text: "Amount", x: 551, align: "right" },
    ],
    { size: 9, bold: true, gap: 12, gray: 0.18 },
  );
  pdf.line(44, pdf.cursorY() + 6, 551, pdf.cursorY() + 6, 0.75, 0.6);
  pdf.advance(12);

  for (const line of doc.lines) {
    pdf.tableRow(
      [
        { text: `>  ${line.description || line.sku || "Item"}`, x: 44, maxChars: 48 },
        { text: String(line.quantity ?? 0), x: 355, align: "right" },
        { text: formatMoney(line.unitPriceCents, doc.currency), x: 455, align: "right" },
        { text: formatMoney(line.lineTotalCents, doc.currency), x: 551, align: "right" },
      ],
      { size: 9, gap: 19, gray: 0.28 },
    );
  }
  pdf.line(44, pdf.cursorY() + 6, 551, pdf.cursorY() + 6, 0.75, 0.6);
  pdf.advance(14);

  pdf.tableRow(
    [
      { text: doc.kind === "invoice" ? "Subtotal" : "Order Subtotal", x: 345, bold: true },
      { text: formatMoney(doc.subtotalCents, doc.currency), x: 551, align: "right" },
    ],
    { size: 9, gap: 14, gray: 0.25 },
  );
  pdf.tableRow(
    [
      { text: "Tax", x: 345 },
      { text: formatMoney(doc.taxCents, doc.currency), x: 551, align: "right" },
    ],
    { size: 9, gap: 12, gray: 0.4 },
  );
  pdf.line(345, pdf.cursorY(), 551, pdf.cursorY(), 0.75, 0.6);
  pdf.advance(15);
  pdf.tableRow(
    [
      { text: doc.kind === "invoice" ? "Total Amount" : "Total Paid", x: 345, bold: true },
      { text: formatMoney(doc.totalCents, doc.currency), x: 551, align: "right", bold: true },
    ],
    { size: 10.5, gap: 15, gray: 0.14 },
  );
  pdf.tableRow(
    [
      { text: doc.amountPaidLabel, x: 345 },
      { text: formatMoney(doc.amountPaidCents, doc.currency), x: 551, align: "right" },
    ],
    { size: 8.5, gap: 12, gray: 0.4 },
  );
  if (doc.balanceLabel && doc.balanceCents !== undefined) {
    pdf.tableRow(
      [
        { text: doc.balanceLabel, x: 345, bold: true },
        { text: formatMoney(doc.balanceCents, doc.currency), x: 551, align: "right", bold: true },
      ],
      { size: 9, gap: 14, gray: 0.2 },
    );
  }

  pdf.advance(28);
  const footY = pdf.cursorY();
  const methodRows = [
    ...bankEntries.map(([k, v]) => `${k} : ${v}`),
    ...doc.paymentMeta.map(([k, v]) => `${k} : ${v}`),
  ];
  let py = footY;
  if (methodRows.length > 0) {
    pdf.rect(44, py - 2, 2, 11, 0.25);
    pdf.text(51, py, "Payment Method", { size: 9, bold: true, gray: 0.18 });
    py -= 14;
    for (const r of methodRows.slice(0, 5)) {
      pdf.text(44, py, truncateText(r, 50), { size: 8.5, gray: 0.35 });
      py -= 12;
    }
    py -= 8;
  }

  const terms = doc.branding.termsAndConditions || doc.notes;
  if (terms) {
    pdf.rect(44, py - 2, 2, 11, 0.25);
    pdf.text(51, py, "Payment Terms", { size: 9, bold: true, gray: 0.18 });
    py -= 14;
    for (const t of wrapText(terms, 58).slice(0, 5)) {
      pdf.text(44, py, t, { size: 8, gray: 0.38 });
      py -= 11;
    }
  }

  if (doc.branding.signature.name || doc.branding.signature.title) {
    if (doc.branding.signature.name) {
      pdf.rightText(551, footY - 8, doc.branding.signature.name, {
        size: 13,
        italic: true,
        gray: 0.2,
      });
    }
    pdf.line(415, footY - 14, 551, footY - 14, 0.75, 0.35);
    pdf.rightText(
      551,
      footY - 25,
      doc.branding.signature.title || "Signature",
      { size: 8, gray: 0.4 },
    );
  }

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

  pdf.text(44, 770, "INVOICE", { size: 20, bold: true });
  pdf.text(44, 750, `Status: ${doc.status || "DRAFT"}`, { size: 10, bold: true });

  pdf.rightText(551, 772, `Invoice #: ${doc.invoiceNumber || "-"}`, { size: 10, bold: true });
  let topY = 758;
  if (doc.orderNumber) {
    pdf.rightText(551, topY, `Order #: ${doc.orderNumber}`, { size: 9.5 });
    topY -= 14;
  }
  if (doc.customerPoNumber) {
    pdf.rightText(551, topY, `PO #: ${doc.customerPoNumber}`, { size: 9.5 });
    topY -= 14;
  }
  if (doc.paymentTermsDays !== undefined && doc.paymentTermsDays !== null && doc.paymentTermsDays > 0) {
    pdf.rightText(551, topY, `Terms: Net ${doc.paymentTermsDays} Days`, { size: 9.5 });
    topY -= 14;
  }
  pdf.rightText(551, topY, `Issued: ${formatDateLabel(doc.issuedAt)}`, { size: 9.5 });
  topY -= 14;
  pdf.rightText(551, topY, `Due: ${formatDateLabel(doc.dueAt)}`, { size: 9.5 });
  topY -= 14;
  if (doc.paidAt) {
    pdf.rightText(551, topY, `Paid: ${formatDateLabel(doc.paidAt)}`, { size: 9.5 });
    topY -= 14;
  }

  pdf.advance(Math.max(46, pdf.cursorY() - topY + 2));
  pdf.divider(4, 14, 1.2);

  pdf.tableRow(
    [
      { text: "FROM", x: 44 },
      { text: "BILL TO", x: 310 },
    ],
    { size: 8.5, bold: true, gap: 13 },
  );

  const fromLines = [
    orgName,
    branding.brand.slogan || null,
    ...buildOrgMetaLines(org, branding),
  ].filter((v): v is string => Boolean(v));
  const billLines = buildCustomerLines(doc.customer);

  const maxPartyLines = Math.max(fromLines.length, billLines.length);
  for (let i = 0; i < maxPartyLines; i += 1) {
    pdf.tableRow(
      [
        { text: fromLines[i] ?? "", x: 44, maxChars: 42 },
        { text: billLines[i] ?? "", x: 310, maxChars: 42 },
      ],
      { size: 9.5, gap: 13 },
    );
  }

  pdf.divider(6, 12, 0.75);
  pdf.tableRow(
    [
      { text: "DESCRIPTION", x: 44 },
      { text: "QTY", x: 315, align: "right" },
      { text: "UNIT PRICE", x: 400, align: "right" },
      { text: "DISC", x: 470, align: "right" },
      { text: "TOTAL", x: 551, align: "right" },
    ],
    { size: 8.5, bold: true, gap: 12 },
  );
  pdf.divider(0, 10, 0.5);

  for (const line of lines) {
    const desc = line?.description || line?.sku || "Item";
    const label = line?.sku ? `${desc} [${line.sku}]` : desc;
    pdf.tableRow(
      [
        { text: label, x: 44, maxChars: 42 },
        { text: String(line?.quantity ?? 0), x: 315, align: "right" },
        { text: formatMoney(line?.unitPriceCents ?? 0, currency), x: 400, align: "right" },
        { text: formatMoney(line?.discountCents ?? 0, currency), x: 470, align: "right" },
        { text: formatMoney(line?.lineTotalCents ?? 0, currency), x: 551, align: "right" },
      ],
      { size: 9.5, gap: 16 },
    );
  }

  pdf.divider(6, 14, 0.75);
  const summaryRows: Array<[string, string, boolean?]> = [
    ["Subtotal", formatMoney(doc.subtotalCents, currency)],
    ["Discounts", `-${formatMoney(doc.discountTotalCents, currency)}`],
    ["Tax", formatMoney(doc.taxCents, currency)],
    ["Invoice Total", formatMoney(doc.totalCents, currency), true],
    ["Cash Paid", formatMoney(doc.paidAmountCents, currency)],
    ["Balance Due", formatMoney(doc.balanceDueCents, currency), true],
  ];

  for (const [label, val, bold] of summaryRows) {
    pdf.tableRow(
      [
        { text: label, x: 350 },
        { text: val, x: 551, align: "right" },
      ],
      { size: bold ? 10.5 : 9.5, bold, gap: 16 },
    );
  }

  const bankEntries = getBankEntries(branding);
  if (
    bankEntries.length > 0 ||
    branding.termsAndConditions ||
    doc.notes ||
    branding.signature.name
  ) {
    pdf.divider(8, 12, 0.5);
    for (const [k, v] of bankEntries) {
      pdf.nextLine(`${k}: ${v}`, { size: 8.5, gap: 12 });
    }
    if (branding.termsAndConditions) {
      for (const tLine of wrapText(`Terms: ${branding.termsAndConditions}`, 92)) {
        pdf.nextLine(tLine, { size: 8.5, gap: 12 });
      }
    }
    if (doc.notes) {
      for (const noteLine of wrapText(`Notes: ${doc.notes}`, 90)) {
        pdf.nextLine(noteLine, { size: 9, gap: 12 });
      }
    }
    if (branding.signature.name || branding.signature.title) {
      pdf.advance(10);
      if (branding.signature.name) {
        pdf.rightText(551, pdf.cursorY(), branding.signature.name, { size: 12, italic: true });
      }
      pdf.line(420, pdf.cursorY() - 5, 551, pdf.cursorY() - 5, 0.75, 0.35);
      pdf.rightText(
        551,
        pdf.cursorY() - 16,
        branding.signature.title || "Authorized Signature",
        { size: 8, gray: 0.4 },
      );
    }
  }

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

  pdf.nextLine("PAYMENT RECEIPT", { size: 18, bold: true, gap: 20 });
  pdf.nextLine(orgName, { size: 11, bold: true, gap: 14 });
  if (branding.brand.slogan) {
    pdf.nextLine(branding.brand.slogan, { size: 8.5, gray: 0.4, gap: 12 });
  }
  if (doc.locationName) {
    pdf.nextLine(
      `Location: ${doc.locationName}${doc.locationCode ? ` (${doc.locationCode})` : ""}`,
      { size: 9.5, gap: 13 },
    );
  }
  if (branding.brand.taxId || org.taxId) {
    pdf.nextLine(`Tax ID: ${branding.brand.taxId || org.taxId}`, { size: 9, gap: 13 });
  }

  pdf.divider(4, 12, 1);
  pdf.tableRow(
    [
      { text: `Receipt #: ${doc.receiptNumber || "-"}`, x: 44 },
      { text: `Issued: ${formatDateTimeLabel(doc.issuedAt)}`, x: 551, align: "right" },
    ],
    { size: 9.5, bold: true, gap: 14 },
  );
  pdf.tableRow(
    [
      { text: `Payment #: ${doc.paymentNumber || "-"}`, x: 44 },
      { text: `Method: ${doc.paymentMethod || "-"}`, x: 551, align: "right" },
    ],
    { size: 9.5, gap: 14 },
  );
  pdf.tableRow(
    [
      { text: `Order #: ${doc.orderNumber || "-"} (${doc.channel || "POS"})`, x: 44 },
      { text: doc.invoiceNumber ? `Invoice #: ${doc.invoiceNumber}` : "", x: 551, align: "right" },
    ],
    { size: 9.5, gap: 14 },
  );
  pdf.nextLine(`Customer: ${truncateText(customerName, 75)}`, { size: 9.5, gap: 14 });

  pdf.divider(4, 12, 0.75);
  pdf.tableRow(
    [
      { text: "ITEM", x: 44 },
      { text: "QTY", x: 340, align: "right" },
      { text: "UNIT PRICE", x: 445, align: "right" },
      { text: "TOTAL", x: 551, align: "right" },
    ],
    { size: 8.5, bold: true, gap: 12 },
  );
  pdf.divider(0, 10, 0.5);

  for (const line of lines) {
    const desc = line?.description || line?.sku || "Item";
    const label = line?.sku ? `${desc} [${line.sku}]` : desc;
    pdf.tableRow(
      [
        { text: label, x: 44, maxChars: 48 },
        { text: String(line?.quantity ?? 0), x: 340, align: "right" },
        { text: formatMoney(line?.unitPriceCents ?? 0, currency), x: 445, align: "right" },
        { text: formatMoney(line?.lineTotalCents ?? 0, currency), x: 551, align: "right" },
      ],
      { size: 9.5, gap: 15 },
    );
  }

  pdf.divider(6, 12, 0.75);
  const totals: Array<[string, string, boolean?]> = [
    ["Order Subtotal", formatMoney(doc.subtotalCents, currency)],
    ["Discounts", `-${formatMoney(doc.discountTotalCents, currency)}`],
    ["Tax", formatMoney(doc.taxCents, currency)],
    ["Order Total", formatMoney(doc.totalCents, currency), true],
    ...(tenders.length > 1
      ? tenders.map(
          (t) =>
            [
              `${t?.label || "Tender"}${t?.reference ? ` (${t.reference})` : ""}`,
              formatMoney(t?.amountCents ?? 0, currency),
            ] as [string, string],
        )
      : []),
    ...(doc.mpesaReceiptNumber
      ? [["M-Pesa Receipt #", doc.mpesaReceiptNumber] as [string, string]]
      : doc.reference
        ? [["Reference", doc.reference] as [string, string]]
        : []),
    ...(doc.phoneNumber ? [["Phone", doc.phoneNumber] as [string, string]] : []),
    ["Amount Applied", formatMoney(doc.amountAppliedCents, currency)],
    ["Cash Tendered", formatMoney(doc.cashTenderedCents, currency)],
    ["Change Given", formatMoney(doc.changeGivenCents, currency), true],
    ...(doc.refundedAmountCents && doc.refundedAmountCents > 0
      ? [
          [
            `Refunded (${doc.refundStatus ?? "PARTIALLY_REFUNDED"})`,
            `-${formatMoney(doc.refundedAmountCents, currency)}`,
          ] as [string, string],
        ]
      : []),
  ];

  for (const [label, val, bold] of totals) {
    pdf.tableRow(
      [
        { text: label, x: 340 },
        { text: val, x: 551, align: "right" },
      ],
      { size: bold ? 10.5 : 9.5, bold, gap: 15 },
    );
  }

  if (doc.notes) {
    const noteLines = wrapText(`Notes: ${doc.notes}`, 90);
    if (noteLines.length > 0) {
      pdf.divider(8, 12, 0.5);
      for (const noteLine of noteLines) {
        pdf.nextLine(noteLine, { size: 9, gap: 12 });
      }
    }
  }

  if (branding.termsAndConditions) {
    pdf.divider(6, 10, 0.5);
    for (const tLine of wrapText(branding.termsAndConditions, 92)) {
      pdf.nextLine(tLine, { size: 8.5, gray: 0.35, gap: 11 });
    }
  }

  return pdf.toBuffer();
}
