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
      (item, idx) => `
      <tr class="${template === 'modern_executive' && idx % 2 === 1 ? 'zebra' : ''}">
        <td>${template === 'modern_executive' ? '<span style="color:#64748b;margin-right:6px;">&#8250;</span>' : ''}${esc(item.desc)}</td>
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
    return `<!doctype html><html><head><meta charset="utf-8"/><style>
      *{box-sizing:border-box} body{margin:0;padding:18px;background:#f1f5f9;font-family:Inter,Segoe UI,Arial,sans-serif;color:#111827;font-size:11.5px}
      .sheet{display:flex;background:#fff;border:1px solid #e2e8f0;min-height:480px;overflow:hidden}
      .bar{width:14px;background:#1f2937;flex-shrink:0}
      .content{flex:1;padding:24px 26px}
      table{width:100%;border-collapse:collapse;margin-top:14px}
      th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#475569;padding:8px 6px;border-top:2px solid #1f2937;border-bottom:1px solid #1f2937}
      td{padding:9px 6px;border-bottom:1px solid #e2e8f0}
      .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap} .strong{font-weight:700}
    </style></head><body><div class="sheet"><div class="bar"></div><div class="content">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;padding-bottom:14px;border-bottom:1px solid #cbd5e1;">
        <div>${logoBlock}<div style="font-size:15px;font-weight:800;letter-spacing:-.01em;">${orgName}</div>${slogan ? `<div style="font-size:10.5px;color:#64748b;margin-top:2px;">${slogan}</div>` : ''}${contactParts.length ? `<div style="font-size:10px;color:#475569;margin-top:4px;">${contactParts.join(' &bull; ')}</div>` : ''}${addressHtml ? `<div style="font-size:10px;color:#64748b;">${addressHtml}</div>` : ''}${taxHtml ? `<div style="font-size:10px;color:#64748b;">${taxHtml}</div>` : ''}</div>
        <div style="text-align:right;"><div style="font-size:20px;font-weight:800;letter-spacing:.04em;color:#1f2937;">${docTitle}</div><div style="font-family:monospace;font-size:11.5px;color:#334155;margin-top:3px;">${docNumber}</div><div style="display:inline-block;margin-top:6px;padding:2px 8px;background:#1f2937;color:#fff;font-size:9.5px;font-weight:700;letter-spacing:.05em;">${statusBadge}</div><div style="font-size:10px;color:#64748b;margin-top:6px;">Issued: 2026-12-26</div></div>
      </div>
      <div style="margin-top:12px;display:flex;justify-content:space-between;font-size:10.5px;">
        <div><div style="text-transform:uppercase;font-size:9.5px;font-weight:700;color:#64748b;">Billed To</div><div style="font-weight:700;margin-top:2px;">Northwind Hospitality Group</div><div style="color:#475569;">accounts@northwind.example</div></div>
        <div style="text-align:right;"><div style="text-transform:uppercase;font-size:9.5px;font-weight:700;color:#64748b;">${kind === 'invoice' ? 'Due Date' : 'Method'}</div><div style="font-weight:600;margin-top:2px;">${kind === 'invoice' ? '2027-01-09' : 'M-Pesa / Card'}</div></div>
      </div>
      <table><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div style="margin-top:12px;margin-left:auto;width:210px;font-size:11px;">
        <div style="display:flex;justify-content:space-between;padding:3px 0;"><span style="color:#64748b;">Subtotal</span><span class="num">${fmtMoney(subtotal, currency)}</span></div>
        <div style="display:flex;justify-content:space-between;padding:3px 0;"><span style="color:#64748b;">Tax</span><span class="num">${fmtMoney(tax, currency)}</span></div>
        <div style="display:flex;justify-content:space-between;padding:7px 0 2px;border-top:2px solid #1f2937;font-size:12.5px;font-weight:800;"><span>${kind === 'invoice' ? 'Total Due' : 'Total Paid'}</span><span class="num">${fmtMoney(grandTotal, currency)}</span></div>
      </div>
      ${sharedFooter}
    </div></div></body></html>`;
  }

  if (template === 'modern_executive') {
    return `<!doctype html><html><head><meta charset="utf-8"/><style>
      *{box-sizing:border-box} body{margin:0;padding:18px;background:#f8fafc;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;font-size:11.5px}
      .sheet{background:#fff;border:1px solid #e2e8f0;padding:28px;position:relative}
      table{width:100%;border-collapse:collapse;margin-top:16px}
      th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.08em;color:#64748b;padding:8px;border-bottom:1.5px solid #0f172a}
      td{padding:9px 8px;border-bottom:1px solid #f1f5f9}
      tr.zebra td{background:#f8fafc}
      .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap} .strong{font-weight:700}
    </style></head><body><div class="sheet">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;">
        <div><div style="font-size:24px;font-weight:300;letter-spacing:.12em;color:#0f172a;">${docTitle}</div><div style="font-size:11px;color:#475569;margin-top:4px;font-family:monospace;">${docNumber} &middot; ${statusBadge}</div><div style="width:42px;height:3px;background:#0f172a;margin-top:10px;"></div></div>
        <div style="text-align:right;">${logoUrl ? `<div style="display:flex;justify-content:flex-end;">${logoBlock}</div>` : ''}<div style="font-size:13.5px;font-weight:700;">${orgName}</div>${slogan ? `<div style="font-size:10px;color:#64748b;font-style:italic;">${slogan}</div>` : ''}${contactParts.length ? `<div style="font-size:10px;color:#475569;margin-top:3px;">${contactParts.join(' &middot; ')}</div>` : ''}${taxHtml ? `<div style="font-size:10px;color:#64748b;">${taxHtml}</div>` : ''}</div>
      </div>
      <div style="margin-top:18px;display:flex;justify-content:space-between;gap:14px;background:#f8fafc;padding:10px 14px;border-left:3px solid #0f172a;font-size:10.5px;">
        <div><span style="text-transform:uppercase;font-size:9px;letter-spacing:.08em;color:#64748b;font-weight:700;">Client</span><div style="font-weight:700;margin-top:2px;">Northwind Hospitality Group</div></div>
        <div style="text-align:right;"><span style="text-transform:uppercase;font-size:9px;letter-spacing:.08em;color:#64748b;font-weight:700;">Date</span><div style="font-weight:600;margin-top:2px;">2026-12-26</div></div>
      </div>
      <table><thead><tr><th>Item / Service</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div style="margin-top:14px;margin-left:auto;width:220px;font-size:11px;">
        <div style="display:flex;justify-content:space-between;padding:3px 0;"><span style="color:#64748b;">Subtotal</span><span class="num">${fmtMoney(subtotal, currency)}</span></div>
        <div style="display:flex;justify-content:space-between;padding:3px 0;"><span style="color:#64748b;">Tax</span><span class="num">${fmtMoney(tax, currency)}</span></div>
        <div style="display:flex;justify-content:space-between;padding:8px 10px;margin-top:4px;background:#0f172a;color:#fff;font-weight:700;"><span>${kind === 'invoice' ? 'Balance Due' : 'Amount Paid'}</span><span class="num">${fmtMoney(grandTotal, currency)}</span></div>
      </div>
      ${sharedFooter}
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
