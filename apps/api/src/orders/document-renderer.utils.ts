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

  centerText(
    centerX: number,
    y: number,
    content: string,
    opts?: { size?: number; bold?: boolean; italic?: boolean; gray?: number },
  ): void {
    const size = opts?.size ?? 10;
    const approxWidth = content.length * size * 0.5;
    const x = Math.max(this.margin, Math.round(centerX - approxWidth / 2));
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

function renderEditorialBarPdf(doc: NormalizedEditorialDoc): Buffer {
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

  // Default geometric rose-burgundy gem mark above brand name
  pdf.gemIcon(44, 790, 20);
  pdf.text(44, 756, truncateText(brandName.toUpperCase(), 34), {
    size: 14,
    bold: true,
    gray: 0.14,
  });
  let leftY = 742;
  if (doc.branding.brand.slogan) {
    pdf.text(44, leftY, truncateText(doc.branding.brand.slogan.toUpperCase(), 42), {
      size: 7,
      gray: 0.43,
    });
    leftY -= 14;
  }
  const addrCount = doc.branding.brand.addressLines.length;
  orgMeta.slice(0, 5).forEach((line, idx) => {
    pdf.text(44, leftY, truncateText(line, 44), {
      size: 8,
      bold: idx < addrCount,
      gray: idx < addrCount ? 0.17 : 0.28,
    });
    leftY -= 11;
  });

  // Top-right metadata sits alongside the lower contact block
  let rightY = 720;
  pdf.text(350, rightY, formatLongDate(doc.dateIso), { size: 8, gray: 0.48 });
  rightY -= 13;
  pdf.text(350, rightY, `NO# ${doc.documentNumber}`, {
    size: 10.5,
    bold: true,
    gray: 0.14,
  });
  rightY -= 13;
  for (const m of doc.secondaryMeta.slice(0, 3)) {
    pdf.text(350, rightY, truncateText(m, 34), { size: 8, gray: 0.36 });
    rightY -= 10;
  }
  rightY -= 4;
  pdf.text(350, rightY, doc.partyHeading, { size: 8, bold: true, gray: 0.15 });
  rightY -= 11;
  custLines.slice(0, 4).forEach((line, idx) => {
    pdf.text(350, rightY, truncateText(idx === 0 ? line.toUpperCase() : line, 34), {
      size: 8,
      bold: idx === 0,
      gray: idx === 0 ? 0.15 : 0.32,
    });
    rightY -= 10.5;
  });

  const barPage = pdf.currentPageIndex();
  const barTop = Math.min(leftY, rightY) - 18;

  pdf.setCursorY(barTop - 28);
  pdf.text(72, pdf.cursorY(), doc.title, { size: 28, bold: true, gray: 0.18 });
  pdf.advance(28);

  pdf.tableRow(
    [
      { text: "QTY", x: 72 },
      { text: "ITEMS DESCRIPTION", x: 132 },
      { text: "PRICE", x: 455, align: "right" },
      { text: "TOTAL", x: 551, align: "right" },
    ],
    { size: 7.5, bold: true, gap: 9, gray: 0.17 },
  );
  pdf.line(72, pdf.cursorY(), 551, pdf.cursorY(), 1.2, 0.17);
  pdf.advance(15);

  doc.lines.forEach((line, idx) => {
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
      { size: 8.5, gap: 14, gray: 0.2 },
    );
    if (idx < doc.lines.length - 1) {
      pdf.line(72, pdf.cursorY() + 3, 551, pdf.cursorY() + 3, 0.5, 0.83);
    }
    pdf.advance(6);
  });
  pdf.line(72, pdf.cursorY() + 4, 551, pdf.cursorY() + 4, 1.2, 0.17);
  pdf.advance(14);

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

  const paymentRows = [
    ...bankEntries.map(([k, v]) => `${k.toUpperCase()}: ${v}`),
    ...doc.paymentMeta.map(([k, v]) => `${k.toUpperCase()}: ${v}`),
  ];
  const hasSig = Boolean(doc.branding.signature.name || doc.branding.signature.title);
  if (paymentRows.length > 0 || hasSig) {
    pdf.advance(34);
    const footY = pdf.cursorY();
    if (paymentRows.length > 0) {
      pdf.text(72, footY, "PAYMENT OPTIONS", { size: 7.5, bold: true, gray: 0.54 });
      let py = footY - 12;
      if (bankEntries.length > 0) {
        pdf.text(72, py, "BANK DETAILS", { size: 7.5, bold: true, gray: 0.17 });
        py -= 11;
      }
      for (const r of paymentRows.slice(0, 5)) {
        pdf.text(72, py, truncateText(r, 48), { size: 8, bold: true, gray: 0.2 });
        py -= 11;
      }
      pdf.setCursorY(Math.min(pdf.cursorY(), py));
    }
    if (hasSig) {
      const sigCenter = 483;
      if (doc.branding.signature.name) {
        pdf.centerText(sigCenter, footY - 8, doc.branding.signature.name, {
          size: 13,
          italic: true,
          gray: 0.2,
        });
      }
      pdf.line(415, footY - 14, 551, footY - 14, 0.75, 0.35);
      pdf.centerText(
        sigCenter,
        footY - 25,
        doc.branding.signature.title || "Authorized Signature",
        { size: 7.5, gray: 0.4 },
      );
      pdf.setCursorY(Math.min(pdf.cursorY(), footY - 30));
    }
  }

  // Draw the charcoal vertical accent bar ending cleanly above the full-width bottom rule
  const barBottom = pdf.cursorY() - 10;
  if (pdf.currentPageIndex() === barPage && barTop > barBottom) {
    pdf.rectOnPage(barPage, 44, barBottom, 9.5, barTop - barBottom, 0.21);
  }

  const terms = doc.branding.termsAndConditions || doc.notes;
  if (terms) {
    pdf.advance(18);
    pdf.line(44, pdf.cursorY(), 551, pdf.cursorY(), 1.3, 0.21);
    pdf.advance(15);
    pdf.nextLine("TERMS & CONDITIONS", { size: 8, bold: true, gap: 11, gray: 0.17 });
    for (const tLine of wrapText(terms, 98).slice(0, 6)) {
      pdf.nextLine(tLine, { size: 7.5, gap: 10.5, gray: 0.36 });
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

  pdf.text(44, 756, truncateText(brandName, 36), { size: 10, gray: 0.22 });
  let ly = 743;
  if (doc.branding.brand.slogan) {
    pdf.text(44, ly, truncateText(doc.branding.brand.slogan, 42), { size: 8, gray: 0.48 });
    ly -= 11;
  }
  for (const l of orgMeta.slice(0, 2)) {
    pdf.text(44, ly, truncateText(l, 42), { size: 8, gray: 0.42 });
    ly -= 10.5;
  }
  ly -= 8;
  pdf.text(44, ly, `${doc.numberLabel}  :  ${doc.documentNumber}`, { size: 8.5, gray: 0.28 });
  ly -= 12;
  for (const m of doc.secondaryMeta.slice(0, 2)) {
    pdf.text(44, ly, truncateText(m, 38), { size: 7.5, gray: 0.44 });
    ly -= 10;
  }
  ly -= 4;
  pdf.text(44, ly, formatLongDate(doc.dateIso), { size: 8.5, bold: true, gray: 0.17 });
  ly -= 12;

  pdf.rightText(551, 764, doc.kind === "invoice" ? "Invoice" : "Receipt", {
    size: 28,
    bold: true,
    gray: 0.21,
  });
  let ry = 735;
  pdf.rightText(551, ry, doc.kind === "invoice" ? "Invoice to" : "Received from", {
    size: 8.5,
    bold: true,
    gray: 0.19,
  });
  ry -= 11.5;
  custLines.slice(0, 4).forEach((c, idx) => {
    pdf.rightText(551, ry, truncateText(idx === 0 ? c.toUpperCase() : c, 36), {
      size: 8.5,
      bold: idx === 0,
      gray: idx === 0 ? 0.18 : 0.42,
    });
    ry -= idx === 0 ? 14 : 10.5;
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

  // Borderless airy line items with subtle chevron prefix
  for (const line of doc.lines) {
    pdf.tableRow(
      [
        { text: `>   ${line.description || line.sku || "Item"}`, x: 44, maxChars: 48 },
        { text: `${line.quantity}${line.unitOfMeasure ? ` ${line.unitOfMeasure}` : ""}`, x: 355, align: "right" },
        { text: formatMoney(line.unitPriceCents, doc.currency), x: 455, align: "right" },
        { text: formatMoney(line.lineTotalCents, doc.currency), x: 551, align: "right" },
      ],
      { size: 8.5, gap: 22, gray: 0.3 },
    );
  }
  pdf.line(44, pdf.cursorY() + 6, 551, pdf.cursorY() + 6, 0.65, 0.6);
  pdf.advance(16);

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

  pdf.advance(34);
  const footY = pdf.cursorY();
  const methodRows = [
    ...bankEntries.map(([k, v]) => `${k} : ${v}`),
    ...doc.paymentMeta.map(([k, v]) => `${k} : ${v}`),
  ];
  let py = footY;
  if (methodRows.length > 0) {
    pdf.rect(44, py - 2, 1.8, 11, 0.26);
    pdf.text(51, py, "Payment Method", { size: 8.5, bold: true, gray: 0.19 });
    py -= 13;
    if (bankEntries.length > 0) {
      pdf.text(51, py, "Bank Details", { size: 8, gray: 0.3 });
      py -= 11;
    }
    for (const r of methodRows.slice(0, 5)) {
      pdf.text(51, py, truncateText(r, 48), { size: 8, gray: 0.35 });
      py -= 11;
    }
    py -= 10;
  }

  const terms = doc.branding.termsAndConditions || doc.notes;
  if (terms) {
    pdf.rect(44, py - 2, 1.8, 11, 0.26);
    pdf.text(51, py, "Payment Terms", { size: 8.5, bold: true, gray: 0.19 });
    py -= 13;
    for (const t of wrapText(terms, 58).slice(0, 5)) {
      pdf.text(51, py, t, { size: 7.5, gray: 0.38 });
      py -= 10.5;
    }
  }

  if (doc.branding.signature.name || doc.branding.signature.title) {
    const sigCenter = 483;
    if (doc.branding.signature.name) {
      pdf.centerText(sigCenter, footY - 12, doc.branding.signature.name, {
        size: 13.5,
        italic: true,
        gray: 0.22,
      });
    }
    pdf.line(415, footY - 18, 551, footY - 18, 0.75, 0.38);
    pdf.centerText(
      sigCenter,
      footY - 29,
      doc.branding.signature.title || "Signature",
      { size: 7.5, gray: 0.42 },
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
