export const DOCUMENT_TEMPLATE_IDS = ['classic', 'editorial_bar', 'modern_executive'] as const;

export type DocumentTemplateId = (typeof DOCUMENT_TEMPLATE_IDS)[number];

export interface DocumentTemplateOption {
  id: DocumentTemplateId;
  label: string;
  description: string;
}

export const DOCUMENT_TEMPLATE_OPTIONS: readonly DocumentTemplateOption[] = [
  {
    id: 'classic',
    label: 'Classic',
    description: 'Clean structured layout with framed header and summary card.',
  },
  {
    id: 'editorial_bar',
    label: 'Editorial Bar',
    description: 'Bold vertical charcoal accent bar with crisp horizontal rules.',
  },
  {
    id: 'modern_executive',
    label: 'Modern Executive',
    description: 'Asymmetric minimalist spacing with chevron highlights and signature.',
  },
] as const;

export const MAX_DOCUMENT_ASSET_DATA_URI_LENGTH = 260_000;

export interface OrganizationDocumentSettings {
  defaultInvoiceTemplate: DocumentTemplateId;
  defaultReceiptTemplate: DocumentTemplateId;
  brand: {
    logoUrl: string | null;
    slogan: string | null;
    website: string | null;
    phone: string | null;
    email: string | null;
    taxId: string | null;
    addressLines: string[];
  };
  bankDetails: {
    bankName: string | null;
    accountName: string | null;
    accountNumber: string | null;
    sortCode: string | null;
    branchOrSwift: string | null;
    mpesaInstructions: string | null;
  };
  termsAndConditions: string | null;
  signature: {
    name: string | null;
    title: string | null;
    imageUrl: string | null;
  };
}

export const DEFAULT_DOCUMENT_SETTINGS: OrganizationDocumentSettings = {
  defaultInvoiceTemplate: 'classic',
  defaultReceiptTemplate: 'classic',
  brand: {
    logoUrl: null,
    slogan: null,
    website: null,
    phone: null,
    email: null,
    taxId: null,
    addressLines: [],
  },
  bankDetails: {
    bankName: null,
    accountName: null,
    accountNumber: null,
    sortCode: null,
    branchOrSwift: null,
    mpesaInstructions: null,
  },
  termsAndConditions: null,
  signature: {
    name: null,
    title: null,
    imageUrl: null,
  },
};

export function isValidDocumentTemplateId(value: unknown): value is DocumentTemplateId {
  return value === 'classic' || value === 'editorial_bar' || value === 'modern_executive';
}

export function getDocumentTemplateLabel(id: DocumentTemplateId): string {
  switch (id) {
    case 'editorial_bar':
      return 'Editorial Bar';
    case 'modern_executive':
      return 'Modern Executive';
    default:
      return 'Classic';
  }
}

export function sanitizeDocumentAssetUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= MAX_DOCUMENT_ASSET_DATA_URI_LENGTH ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function validateDocumentAssetUrlInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:')) {
    if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return 'Only PNG, JPEG, WEBP, or GIF base64 image data URIs are allowed.';
    }
    if (trimmed.length > MAX_DOCUMENT_ASSET_DATA_URI_LENGTH) {
      return 'Embedded image exceeds the 260 KB limit. Use an HTTPS image URL instead.';
    }
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return 'Image URL must start with https:// or be an uploaded PNG/JPEG/WEBP/GIF image.';
    }
    return null;
  } catch {
    return 'Enter a valid https:// URL or upload an image file.';
  }
}

function cleanStr(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeClientDocumentSettings(raw: unknown): OrganizationDocumentSettings {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const b =
    obj.brand && typeof obj.brand === 'object' && !Array.isArray(obj.brand)
      ? (obj.brand as Record<string, unknown>)
      : {};
  const bank =
    obj.bankDetails && typeof obj.bankDetails === 'object' && !Array.isArray(obj.bankDetails)
      ? (obj.bankDetails as Record<string, unknown>)
      : {};
  const sig =
    obj.signature && typeof obj.signature === 'object' && !Array.isArray(obj.signature)
      ? (obj.signature as Record<string, unknown>)
      : {};

  return {
    defaultInvoiceTemplate: isValidDocumentTemplateId(obj.defaultInvoiceTemplate)
      ? obj.defaultInvoiceTemplate
      : 'classic',
    defaultReceiptTemplate: isValidDocumentTemplateId(obj.defaultReceiptTemplate)
      ? obj.defaultReceiptTemplate
      : 'classic',
    brand: {
      logoUrl: sanitizeDocumentAssetUrl(cleanStr(b.logoUrl)),
      slogan: cleanStr(b.slogan),
      website: cleanStr(b.website),
      phone: cleanStr(b.phone),
      email: cleanStr(b.email),
      taxId: cleanStr(b.taxId),
      addressLines: Array.isArray(b.addressLines)
        ? b.addressLines
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
            .slice(0, 6)
        : [],
    },
    bankDetails: {
      bankName: cleanStr(bank.bankName),
      accountName: cleanStr(bank.accountName),
      accountNumber: cleanStr(bank.accountNumber),
      sortCode: cleanStr(bank.sortCode),
      branchOrSwift: cleanStr(bank.branchOrSwift),
      mpesaInstructions: cleanStr(bank.mpesaInstructions),
    },
    termsAndConditions: cleanStr(obj.termsAndConditions),
    signature: {
      name: cleanStr(sig.name),
      title: cleanStr(sig.title),
      imageUrl: sanitizeDocumentAssetUrl(cleanStr(sig.imageUrl)),
    },
  };
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtMoney(cents: number, currency: string): string {
  const code = (currency || 'USD').toUpperCase();
  return `${code} ${(cents / 100).toFixed(2)}`;
}

/**
 * Generates an isolated sample HTML preview mirroring the selected server template
 * for Settings configuration. All dynamic inputs are escaped and image URLs sanitized.
 */
export function buildSampleDocumentPreviewHtml(
  kind: 'invoice' | 'receipt',
  template: DocumentTemplateId,
  settings: OrganizationDocumentSettings,
  organizationName: string,
  currency = 'USD',
): string {
  const orgName = esc(organizationName.trim() || 'Scace Retail Corp');
  const docTitle = kind === 'invoice' ? 'INVOICE' : 'PAYMENT RECEIPT';
  const docNumber = kind === 'invoice' ? 'INV-2026-0148' : 'RCP-2026-0892';
  const statusBadge = kind === 'invoice' ? 'ISSUED' : 'PAID';
  const logoUrl = sanitizeDocumentAssetUrl(settings.brand.logoUrl);
  const sigUrl = sanitizeDocumentAssetUrl(settings.signature.imageUrl);
  const slogan = settings.brand.slogan ? esc(settings.brand.slogan) : '';
  const contactParts = [settings.brand.email, settings.brand.phone, settings.brand.website]
    .filter((v): v is string => Boolean(v?.trim()))
    .map(esc);
  const addressHtml = settings.brand.addressLines.map(esc).join('<br/>');
  const taxHtml = settings.brand.taxId ? `Tax ID: ${esc(settings.brand.taxId)}` : '';

  const bankLines = [
    settings.bankDetails.bankName ? `Bank: ${esc(settings.bankDetails.bankName)}` : null,
    settings.bankDetails.accountName
      ? `Account Name: ${esc(settings.bankDetails.accountName)}`
      : null,
    settings.bankDetails.accountNumber
      ? `Account No: ${esc(settings.bankDetails.accountNumber)}`
      : null,
    settings.bankDetails.sortCode ? `Sort / Routing: ${esc(settings.bankDetails.sortCode)}` : null,
    settings.bankDetails.branchOrSwift
      ? `Branch / SWIFT: ${esc(settings.bankDetails.branchOrSwift)}`
      : null,
    settings.bankDetails.mpesaInstructions
      ? `M-Pesa: ${esc(settings.bankDetails.mpesaInstructions)}`
      : null,
  ].filter((v): v is string => Boolean(v));

  const termsHtml = settings.termsAndConditions
    ? esc(settings.termsAndConditions).replace(/\n/g, '<br/>')
    : 'Payment due within 14 days of invoice date. Please include document reference with remittance.';

  const logoBlock = logoUrl
    ? `<img src="${esc(logoUrl)}" alt="${orgName}" style="max-height:42px;max-width:150px;object-fit:contain;display:block;margin-bottom:6px;" />`
    : `<div style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:6px;background:#1e293b;color:#fff;font-weight:700;font-size:15px;margin-bottom:6px;">${esc((organizationName.trim()[0] || 'S').toUpperCase())}</div>`;

  const sigBlock =
    sigUrl || settings.signature.name || settings.signature.title
      ? `<div style="margin-top:16px;text-align:right;min-width:160px;margin-left:auto;">
          ${sigUrl ? `<img src="${esc(sigUrl)}" alt="Signature" style="max-height:44px;max-width:150px;object-fit:contain;margin-left:auto;display:block;" />` : `<div style="height:26px;"></div>`}
          <div style="border-top:1px solid #334155;padding-top:4px;font-size:11px;font-weight:600;color:#0f172a;">${esc(settings.signature.name || 'Authorized Signatory')}</div>
          ${settings.signature.title ? `<div style="font-size:10px;color:#64748b;">${esc(settings.signature.title)}</div>` : ''}
        </div>`
      : '';

  const sigBlockCentered = (fallbackTitle: string) =>
    sigUrl || settings.signature.name || settings.signature.title
      ? `<div style="min-width:165px;text-align:center;">
          ${
            sigUrl
              ? `<img src="${esc(sigUrl)}" alt="Authorized Signature" style="max-height:40px;max-width:155px;object-fit:contain;margin:0 auto;display:block;" />`
              : settings.signature.name
                ? `<div style="font-family:'Brush Script MT','Segoe Script','Snell Roundhand','Apple Chancery',Georgia,serif;font-style:italic;font-size:21px;color:#333;line-height:1.15;padding-bottom:2px;">${esc(settings.signature.name)}</div>`
                : `<div style="height:26px;"></div>`
          }
          <div style="border-top:1px solid #555;margin:4px 0 5px;"></div>
          <div style="font-size:10px;color:#555;letter-spacing:0.01em;">${esc(settings.signature.title || fallbackTitle)}</div>
        </div>`
      : '';

  const bankEntries: Array<[string, string]> = [];
  if (settings.bankDetails.bankName) bankEntries.push(['Bank', settings.bankDetails.bankName]);
  if (settings.bankDetails.accountName)
    bankEntries.push(['Account Name', settings.bankDetails.accountName]);
  if (settings.bankDetails.accountNumber)
    bankEntries.push(['Account No', settings.bankDetails.accountNumber]);
  if (settings.bankDetails.sortCode)
    bankEntries.push(['Sort / Routing', settings.bankDetails.sortCode]);
  if (settings.bankDetails.branchOrSwift)
    bankEntries.push(['Branch / SWIFT', settings.bankDetails.branchOrSwift]);
  if (settings.bankDetails.mpesaInstructions)
    bankEntries.push(['M-Pesa', settings.bankDetails.mpesaInstructions]);

  const orgMetaLines = [
    ...settings.brand.addressLines,
    settings.brand.phone ? `P: ${settings.brand.phone}` : null,
    settings.brand.email || null,
    settings.brand.website || null,
    settings.brand.taxId ? `Tax ID: ${settings.brand.taxId}` : null,
  ].filter((v): v is string => Boolean(v?.trim()));

  const longDate = 'December 26, 2026';

  const bankBlock =
    bankLines.length > 0
      ? `<div style="font-size:10.5px;color:#334155;line-height:1.5;">
          <div style="font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#0f172a;margin-bottom:3px;">Payment Details</div>
          ${bankLines.map((l) => `<div>${l}</div>`).join('')}
        </div>`
      : '';

  const sampleItems = [
    { desc: 'Precision Espresso Grinder (Commercial)', qty: 2, unit: 24500, total: 49000 },
    { desc: 'Ceramic Pour-Over Carafe Set', qty: 4, unit: 3200, total: 12800 },
    { desc: 'Annual Preventive Calibration', qty: 1, unit: 9500, total: 9500 },
  ];
  const subtotal = 71300;
  const tax = 5882;
  const grandTotal = subtotal + tax;

  const rowsHtml = sampleItems
    .map(
      (item) => `
      <tr>
        <td>${esc(item.desc)}</td>
        <td class="num">${item.qty}</td>
        <td class="num">${fmtMoney(item.unit, currency)}</td>
        <td class="num strong">${fmtMoney(item.total, currency)}</td>
      </tr>`,
    )
    .join('');

  const sharedFooter = `
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:18px;margin-top:20px;padding-top:12px;border-top:1px solid #e2e8f0;flex-wrap:wrap;">
      <div style="flex:1;min-width:190px;display:flex;flex-direction:column;gap:10px;">
        ${bankBlock}
        <div style="font-size:10px;color:#64748b;line-height:1.45;">
          <div style="font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#334155;margin-bottom:2px;">Terms &amp; Conditions</div>
          <div>${termsHtml}</div>
        </div>
      </div>
      ${sigBlock}
    </div>
  `;

  if (template === 'editorial_bar') {
    const editorialLogo = logoUrl
      ? `<img src="${esc(logoUrl)}" alt="${orgName}" style="max-height:36px;max-width:155px;object-fit:contain;display:block;margin-bottom:8px;" />`
      : `<svg width="26" height="24" viewBox="0 0 32 28" fill="none" aria-hidden="true" style="display:block;margin-bottom:8px;"><path d="M8 3H24L30 11L16 26L2 11L8 3Z" stroke="#9b4b63" stroke-width="1.8"/></svg>`;
    const editorialRows = sampleItems
      .map(
        (item) => `
        <tr>
          <td class="qty"><strong>${item.qty}</strong></td>
          <td><div class="item-desc">${esc(item.desc)}</div></td>
          <td class="num">${fmtMoney(item.unit, currency)}</td>
          <td class="num">${fmtMoney(item.total, currency)}</td>
        </tr>`,
      )
      .join('');
    const bankHtml =
      bankEntries.length > 0
        ? `<div class="pay-sub">BANK DETAILS</div>${bankEntries
            .map(
              ([k, v]) =>
                `<div class="pay-line"><strong>${esc(k.toUpperCase())}: ${esc(v)}</strong></div>`,
            )
            .join('')}`
        : '';
    const receiptMetaHtml =
      kind === 'receipt'
        ? `<div class="pay-line"><strong>METHOD:</strong> M-Pesa / Card</div><div class="pay-line"><strong>PAYMENT #:</strong> PAY-2026-0892</div>`
        : '';
    const hasPaymentBlock = Boolean(bankHtml || receiptMetaHtml);
    const edSig = sigBlockCentered('Authorized Signature');

    return `<!doctype html><html><head><meta charset="utf-8"/><style>
      *{box-sizing:border-box}
      body{margin:0;padding:16px;background:#e9e9e9;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;color:#2d2d2d;font-size:11px}
      .sheet{max-width:780px;margin:0 auto;background:#fff;padding:34px 36px 32px}
      .top{display:grid;grid-template-columns:1.15fr 0.85fr;gap:28px;align-items:start;margin-bottom:22px}
      .brand-name{font-size:16px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#252525;line-height:1.15}
      .brand-slogan{font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:#6e6e6e;margin-top:4px}
      .org-meta{margin-top:12px;font-size:9.5px;line-height:1.55;color:#363636}
      .org-meta .org-addr{font-weight:700;text-transform:uppercase;letter-spacing:.01em;color:#2b2b2b}
      .top-right{padding-top:46px;font-size:9.5px;line-height:1.55;color:#4a4a4a}
      .date-line{color:#7a7a7a;margin-bottom:6px}
      .doc-no{font-size:12px;font-weight:700;color:#252525;margin-bottom:10px;font-variant-numeric:tabular-nums}
      .party-heading{font-weight:700;color:#252525;font-size:9.5px;letter-spacing:.03em;margin-bottom:2px}
      .cust-name{font-weight:700;text-transform:uppercase;color:#252525}
      .shell{display:grid;grid-template-columns:10px 1fr;gap:24px;align-items:stretch}
      .accent-bar{background:#363636}
      .main-col{padding-top:2px;padding-bottom:6px}
      h1{margin:0 0 22px;font-size:32px;font-weight:800;letter-spacing:.03em;color:#303030;line-height:1}
      table{width:100%;border-collapse:collapse;font-size:10px}
      th{text-align:left;text-transform:uppercase;font-size:9px;letter-spacing:.05em;padding:7px 5px 8px;border-bottom:1.6px solid #2b2b2b;color:#2b2b2b}
      td{padding:11px 5px;border-bottom:1px solid #d4d4d4;vertical-align:top}
      tbody tr:last-child td{border-bottom:1.6px solid #2b2b2b}
      .qty{white-space:nowrap;width:54px;color:#262626}
      .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;color:#2b2b2b}
      .item-desc{color:#333;line-height:1.45}
      .summary-wrap{display:flex;justify-content:flex-end;margin-top:10px}
      .summary-box{min-width:190px}
      .summary-top{display:flex;justify-content:flex-end;gap:22px;padding:5px 4px 10px;border-bottom:1.6px solid #2b2b2b;font-size:9.5px;font-variant-numeric:tabular-nums}
      .summary-col{text-align:center;min-width:60px}
      .summary-label{font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#2b2b2b;margin-bottom:3px}
      .grand{text-align:right;font-size:16px;font-weight:700;padding:12px 4px 2px;color:#222;font-variant-numeric:tabular-nums}
      .sub-total{text-align:right;font-size:9.5px;color:#555;padding:2px 4px;font-variant-numeric:tabular-nums}
      .foot-grid{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-top:34px;padding-bottom:8px}
      .payment-block{font-size:9.5px;line-height:1.55;color:#3a3a3a}
      .section-eyebrow{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#8c8c8c;margin-bottom:5px}
      .pay-sub{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#2b2b2b;margin-bottom:2px}
      .pay-line{color:#2d2d2d}
      hr.bottom-rule{border:0;border-top:1.6px solid #363636;margin:12px 0 12px}
      .terms-title{font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#2b2b2b;margin-bottom:4px}
      .terms-body{font-size:9.5px;color:#555;line-height:1.5}
    </style></head><body><div class="sheet">
      <div class="top">
        <div>
          ${editorialLogo}
          <div class="brand-name">${orgName}</div>
          ${slogan ? `<div class="brand-slogan">${slogan}</div>` : ''}
          ${
            orgMetaLines.length > 0
              ? `<div class="org-meta">${orgMetaLines
                  .map(
                    (l, idx) =>
                      `<div${idx < settings.brand.addressLines.length ? ' class="org-addr"' : ''}>${esc(l)}</div>`,
                  )
                  .join('')}</div>`
              : ''
          }
        </div>
        <div class="top-right">
          <div class="date-line">${longDate}</div>
          <div class="doc-no">NO# ${docNumber}</div>
          <div>
            <div class="party-heading">${kind === 'invoice' ? 'TO:' : 'RECEIVED FROM:'}</div>
            <div class="cust-name">Northwind Hospitality Group</div>
            <div>accounts@northwind.example</div>
          </div>
        </div>
      </div>
      <div class="shell">
        <div class="accent-bar"></div>
        <div class="main-col">
          <h1>${kind === 'invoice' ? 'INVOICE' : 'RECEIPT'}</h1>
          <table><thead><tr><th>QTY</th><th>ITEMS DESCRIPTION</th><th class="num">PRICE</th><th class="num">TOTAL</th></tr></thead><tbody>${editorialRows}</tbody></table>
          <div class="summary-wrap"><div class="summary-box">
            <div class="summary-top">
              <div class="summary-col"><div class="summary-label">SUBTOTAL</div><div>${fmtMoney(subtotal, currency)}</div></div>
              <div class="summary-col"><div class="summary-label">TAX</div><div>${fmtMoney(tax, currency)}</div></div>
            </div>
            <div class="grand">${fmtMoney(grandTotal, currency)}</div>
            ${kind === 'receipt' ? `<div class="sub-total">Amount Applied: ${fmtMoney(grandTotal, currency)}</div>` : ''}
          </div></div>
          ${
            hasPaymentBlock || edSig
              ? `<div class="foot-grid">
                  <div class="payment-block">${hasPaymentBlock ? `<div class="section-eyebrow">PAYMENT OPTIONS</div>${bankHtml}${receiptMetaHtml}` : ''}</div>
                  ${edSig}
                </div>`
              : ''
          }
        </div>
      </div>
      <hr class="bottom-rule" />
      <div class="terms-title">TERMS &amp; CONDITIONS</div>
      <div class="terms-body">${termsHtml}</div>
    </div></body></html>`;
  }

  if (template === 'modern_executive') {
    const execLogo = logoUrl
      ? `<img src="${esc(logoUrl)}" alt="${orgName}" style="max-height:36px;max-width:155px;object-fit:contain;display:block;margin-bottom:8px;" />`
      : '';
    const execRows = sampleItems
      .map(
        (item) => `
        <tr>
          <td><span class="chev" aria-hidden="true">&rsaquo;</span><span class="desc-body">${esc(item.desc)}</span></td>
          <td class="num">${item.qty}</td>
          <td class="num">${fmtMoney(item.unit, currency)}</td>
          <td class="num">${fmtMoney(item.total, currency)}</td>
        </tr>`,
      )
      .join('');
    const methodEntries =
      kind === 'receipt'
        ? [
            ...bankEntries,
            ['Method', 'M-Pesa / Card'] as [string, string],
            ['Payment #', 'PAY-2026-0892'] as [string, string],
          ]
        : bankEntries;
    const methodRows = methodEntries.map(
      ([k, v]) =>
        `<div class="kv"><span>${esc(k)}</span><span>:</span><span>${esc(v)}</span></div>`,
    );
    const execSig = sigBlockCentered('Signature');

    return `<!doctype html><html><head><meta charset="utf-8"/><style>
      *{box-sizing:border-box}
      body{margin:0;padding:16px;background:#e8e8e8;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;color:#333;font-size:11px}
      .sheet{max-width:780px;margin:0 auto;background:#fbfbfb;padding:38px 40px 36px}
      .head{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:28px;align-items:start}
      .head-left{padding-top:20px;font-size:10.5px;line-height:1.6;color:#555}
      .brand-name{font-size:12px;font-weight:500;color:#3a3a3a}
      .slogan{font-size:9.5px;color:#777;margin-bottom:4px}
      .inv-no{margin-top:12px;font-variant-numeric:tabular-nums;color:#3a3a3a;font-size:10.5px}
      .date-bold{margin-top:12px;font-weight:700;color:#2b2b2b;font-size:10.5px}
      .head-right{text-align:right}
      h1{margin:0 0 22px;font-size:36px;font-weight:700;color:#353535;letter-spacing:-.02em;line-height:1}
      .to-label{font-size:10.5px;font-weight:700;color:#2f2f2f;margin-bottom:2px}
      .cust-lines{font-size:10px;line-height:1.55;color:#666}
      .cust-name{font-weight:700;text-transform:uppercase;color:#2f2f2f;font-size:10.5px;margin-bottom:4px}
      table{width:100%;border-collapse:collapse;font-size:10.5px}
      th{padding:11px 5px;border-top:1px solid #9a9a9a;border-bottom:1px solid #9a9a9a;text-align:left;font-size:10.5px;font-weight:700;color:#2f2f2f}
      td{padding:13px 5px;border-bottom:none;vertical-align:top;color:#4d4d4d}
      tbody tr:first-child td{padding-top:16px}
      tbody tr:last-child td{padding-bottom:18px;border-bottom:1px solid #9a9a9a}
      .chev{color:#666;margin-right:10px;font-size:12px}
      .desc-body{display:inline-block;max-width:88%;vertical-align:top;line-height:1.45}
      .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
      .totals-band{padding:12px 5px 10px;font-size:10.5px}
      .t-row{display:flex;justify-content:flex-end;align-items:baseline;gap:38px;padding:4px 0;font-variant-numeric:tabular-nums}
      .t-row .t-label{text-align:right;min-width:120px}
      .t-row .t-val{text-align:right;min-width:95px}
      .t-rule{border-top:1px solid #9a9a9a;margin:2px 0 0}
      .totals-grand-band{padding:10px 5px 4px;font-size:11px}
      .t-grand{font-weight:700;color:#2b2b2b}
      .foot{display:grid;grid-template-columns:1.35fr 0.65fr;gap:28px;align-items:end;margin-top:34px}
      .accent-title{display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:700;color:#2f2f2f;margin-bottom:6px}
      .accent-title::before{content:"";width:2px;height:13px;background:#444;display:inline-block}
      .kv-sub{font-size:9.5px;color:#444;margin-bottom:3px}
      .kv-wrap{font-size:9.5px;color:#555;line-height:1.6;margin-bottom:14px;padding-left:9px}
      .kv{display:grid;grid-template-columns:92px 8px 1fr;gap:3px}
      .terms-body{font-size:9.5px;color:#555;line-height:1.5;padding-left:9px}
      .sig-wrap{display:flex;justify-content:flex-end;padding-bottom:12px}
    </style></head><body><div class="sheet">
      <div class="head">
        <div class="head-left">
          ${execLogo}
          <div class="brand-name">${orgName}</div>
          ${slogan ? `<div class="slogan">${slogan}</div>` : ''}
          ${orgMetaLines
            .slice(0, 3)
            .map((l) => `<div>${esc(l)}</div>`)
            .join('')}
          <div class="inv-no">${kind === 'invoice' ? 'Invoice No' : 'Receipt No'} &nbsp;:&nbsp; ${docNumber}</div>
          <div class="date-bold">${longDate}</div>
        </div>
        <div class="head-right">
          <h1>${kind === 'invoice' ? 'Invoice' : 'Receipt'}</h1>
          <div class="to-label">${kind === 'invoice' ? 'Invoice to' : 'Received from'}</div>
          <div class="cust-lines">
            <div class="cust-name">Northwind Hospitality Group</div>
            <div>accounts@northwind.example</div>
          </div>
        </div>
      </div>
      <table><thead><tr><th>Description</th><th class="num">QTY</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${execRows}</tbody></table>
      <div class="totals-band">
        <div class="t-row"><span class="t-label"><strong>${kind === 'invoice' ? 'Amount Due' : 'Order Subtotal'}</strong></span><span class="t-val"><strong>${fmtMoney(subtotal, currency)}</strong></span></div>
        <div class="t-row" style="color:#4d4d4d;"><span class="t-label">Tax</span><span class="t-val">${fmtMoney(tax, currency)}</span></div>
      </div>
      <div class="t-rule"></div>
      <div class="totals-grand-band">
        <div class="t-row t-grand"><span class="t-label">${kind === 'invoice' ? 'Total Amount Due' : 'Total Paid'}</span><span class="t-val">${fmtMoney(grandTotal, currency)}</span></div>
        ${kind === 'receipt' ? `<div class="t-row" style="color:#666;font-size:9.5px;"><span class="t-label">Amount Applied</span><span class="t-val">${fmtMoney(grandTotal, currency)}</span></div>` : ''}
      </div>
      <div class="foot">
        <div>
          ${
            methodRows.length > 0
              ? `<div class="accent-title">Payment Method</div><div class="kv-wrap">${bankEntries.length > 0 ? '<div class="kv-sub">Bank Details</div>' : ''}${methodRows.join('')}</div>`
              : ''
          }
          <div class="accent-title">Payment Terms</div>
          <div class="terms-body">${termsHtml}</div>
        </div>
        <div class="sig-wrap">${execSig}</div>
      </div>
    </div></body></html>`;
  }

  return `<!doctype html><html><head><meta charset="utf-8"/><style>
    *{box-sizing:border-box} body{margin:0;padding:18px;background:#f8fafc;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;font-size:11.5px}
    .sheet{background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:24px}
    table{width:100%;border-collapse:collapse;margin-top:14px;border:1px solid #e2e8f0}
    th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#475569;padding:8px;background:#f8fafc;border-bottom:1px solid #cbd5e1}
    td{padding:8px;border-bottom:1px solid #e2e8f0}
    .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap} .strong{font-weight:600}
  </style></head><body><div class="sheet">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;">
      <div>${logoBlock}<div style="font-size:15px;font-weight:700;">${orgName}</div>${slogan ? `<div style="font-size:10.5px;color:#64748b;">${slogan}</div>` : ''}${contactParts.length ? `<div style="font-size:10px;color:#475569;margin-top:3px;">${contactParts.join(' &bull; ')}</div>` : ''}${addressHtml ? `<div style="font-size:10px;color:#64748b;">${addressHtml}</div>` : ''}${taxHtml ? `<div style="font-size:10px;color:#64748b;">${taxHtml}</div>` : ''}</div>
      <div style="text-align:right;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:10px 14px;min-width:155px;"><div style="font-size:11px;font-weight:700;letter-spacing:.06em;color:#334155;">${docTitle}</div><div style="font-family:monospace;font-size:12px;font-weight:700;margin-top:2px;">${docNumber}</div><div style="font-size:10px;color:#0f766e;font-weight:700;margin-top:4px;">${statusBadge}</div></div>
    </div>
    <div style="margin-top:12px;display:flex;justify-content:space-between;font-size:10.5px;">
      <div><div style="font-weight:700;color:#475569;">${kind === 'invoice' ? 'Bill To' : 'Received From'}</div><div style="font-weight:600;margin-top:2px;">Northwind Hospitality Group</div><div style="color:#64748b;">accounts@northwind.example</div></div>
      <div style="text-align:right;"><div style="color:#64748b;">Date: <strong style="color:#0f172a;">2026-12-26</strong></div>${kind === 'invoice' ? '<div style="color:#64748b;margin-top:2px;">Due: <strong style="color:#0f172a;">2027-01-09</strong></div>' : ''}</div>
    </div>
    <table><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit Price</th><th class="num">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table>
    <div style="margin-top:12px;margin-left:auto;width:220px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:10px 12px;font-size:11px;">
      <div style="display:flex;justify-content:space-between;padding:2px 0;"><span style="color:#64748b;">Subtotal</span><span class="num">${fmtMoney(subtotal, currency)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:2px 0;"><span style="color:#64748b;">Tax</span><span class="num">${fmtMoney(tax, currency)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0 0;margin-top:4px;border-top:1px solid #cbd5e1;font-weight:700;font-size:12px;"><span>${kind === 'invoice' ? 'Total Due' : 'Total Paid'}</span><span class="num">${fmtMoney(grandTotal, currency)}</span></div>
    </div>
    ${sharedFooter}
  </div></body></html>`;
}
