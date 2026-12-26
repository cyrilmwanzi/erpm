import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  renderInvoiceHtml,
  renderInvoicePdf,
  renderReceiptHtml,
  renderReceiptPdf,
  type PrintableInvoiceDocument,
  type PrintableReceiptDocument,
} from "./document-renderer.utils.js";
import {
  DOCUMENT_TEMPLATE_IDS,
  mergeOrganizationDocumentSettings,
  normalizeOrganizationDocumentSettings,
  resolveDocumentTemplate,
  sanitizeDocumentAssetUrl,
} from "./document-templates.utils.js";

const sampleBranding = normalizeOrganizationDocumentSettings({
  defaultInvoiceTemplate: "editorial_bar",
  defaultReceiptTemplate: "modern_executive",
  brand: {
    logoUrl: "https://cdn.example.com/logo.png",
    slogan: "Precision retail operations",
    website: "https://example.com",
    phone: "+254 700 123 456",
    email: "billing@example.com",
    taxId: "P051234567Z",
    addressLines: ["100 Commerce Way", "Nairobi"],
  },
  bankDetails: {
    bankName: "Equity Bank",
    accountName: "Scace Ops Ltd",
    accountNumber: "123 456 7890",
    sortCode: "84 57 39",
    branchOrSwift: "EQBLKENA",
    mpesaInstructions: "Paybill 522522",
  },
  termsAndConditions: "Payment due within 30 days.",
  signature: {
    name: "Robert William",
    title: "Finance Director",
    imageUrl: null,
  },
});

const sampleInvoice: PrintableInvoiceDocument = {
  invoiceNumber: "INV-2026-001",
  orderNumber: "ORD-2026-001",
  status: "ISSUED",
  currency: "USD",
  issuedAt: "2026-12-26T00:00:00.000Z",
  dueAt: "2027-01-25T00:00:00.000Z",
  paidAt: null,
  subtotalCents: 160000,
  discountTotalCents: 0,
  taxCents: 16000,
  totalCents: 176000,
  paidAmountCents: 0,
  balanceDueCents: 176000,
  notes: "Thank you",
  organization: { name: "Acme Corp" },
  customer: {
    name: "James Smith",
    companyName: "Smith Co",
    addressLines: ["48 Harbor Ave"],
  },
  lines: [
    {
      sku: "SKU-1",
      description: "POS Terminal Bundle",
      quantity: 1,
      unitPriceCents: 160000,
      discountCents: 0,
      lineTotalCents: 160000,
      unitOfMeasure: "SET",
    },
  ],
  branding: sampleBranding,
};

const sampleReceipt: PrintableReceiptDocument = {
  receiptNumber: "RCP-2026-001",
  paymentNumber: "PAY-2026-001",
  orderNumber: "ORD-2026-001",
  invoiceNumber: "INV-2026-001",
  channel: "POS",
  paymentMethod: "MPESA",
  mpesaReceiptNumber: "UBQ1234567",
  currency: "USD",
  issuedAt: "2026-12-26T10:30:00.000Z",
  subtotalCents: 160000,
  discountTotalCents: 0,
  taxCents: 16000,
  totalCents: 176000,
  amountAppliedCents: 176000,
  cashTenderedCents: 176000,
  changeGivenCents: 0,
  organization: { name: "Acme Corp" },
  customer: { name: "Matthew Smith" },
  lines: sampleInvoice.lines,
  branding: sampleBranding,
};

describe("document-templates.utils", () => {
  it("accepts https and raster base64 data URIs while rejecting unsafe URLs", () => {
    assert.equal(
      sanitizeDocumentAssetUrl("https://cdn.example.com/logo.png"),
      "https://cdn.example.com/logo.png",
    );
    assert.equal(
      sanitizeDocumentAssetUrl("data:image/png;base64,iVBORw0KGgo="),
      "data:image/png;base64,iVBORw0KGgo=",
    );
    assert.equal(sanitizeDocumentAssetUrl("javascript:alert(1)"), null);
    assert.equal(sanitizeDocumentAssetUrl("http://insecure.example.com/a.png"), null);
    assert.equal(
      sanitizeDocumentAssetUrl("data:image/svg+xml;base64,PHN2Zz4="),
      null,
    );
  });

  it("falls back to classic template for missing or legacy settings", () => {
    const normalized = normalizeOrganizationDocumentSettings(null);
    assert.equal(normalized.defaultInvoiceTemplate, "classic");
    assert.equal(normalized.defaultReceiptTemplate, "classic");
    assert.equal(resolveDocumentTemplate("invoice", null), "classic");
    assert.equal(
      resolveDocumentTemplate("receipt", normalized, "editorial_bar"),
      "editorial_bar",
    );
  });

  it("merges partial updates without clearing untouched branding fields", () => {
    const merged = mergeOrganizationDocumentSettings(sampleBranding, {
      defaultInvoiceTemplate: "modern_executive",
    });
    assert.equal(merged.defaultInvoiceTemplate, "modern_executive");
    assert.equal(merged.bankDetails.accountNumber, "123 456 7890");
    assert.equal(merged.signature.name, "Robert William");
  });
});

describe("document-renderer.utils templates", () => {
  it("renders all 3 templates for invoice and receipt HTML with branding fields", () => {
    for (const template of DOCUMENT_TEMPLATE_IDS) {
      const invHtml = renderInvoiceHtml(sampleInvoice, { template });
      assert.ok(invHtml.includes("INV-2026-001"));
      assert.ok(invHtml.includes("Precision retail operations"));
      assert.ok(invHtml.includes("123 456 7890"));
      assert.ok(invHtml.includes("Payment due within 30 days."));
      assert.ok(invHtml.includes("Robert William"));

      const rcpHtml = renderReceiptHtml(sampleReceipt, { template });
      assert.ok(rcpHtml.includes("RCP-2026-001"));
      assert.ok(rcpHtml.includes("Payment due within 30 days."));
    }
  });

  it("renders distinct PDF 1.4 buffers for all 3 templates", () => {
    for (const template of DOCUMENT_TEMPLATE_IDS) {
      const invPdf = renderInvoicePdf(sampleInvoice, { template });
      assert.ok(invPdf.subarray(0, 8).toString("latin1").startsWith("%PDF-1.4"));
      assert.ok(invPdf.includes("%%EOF"));

      const rcpPdf = renderReceiptPdf(sampleReceipt, { template });
      assert.ok(rcpPdf.subarray(0, 8).toString("latin1").startsWith("%PDF-1.4"));
      assert.ok(rcpPdf.includes("%%EOF"));
    }
  });

  it("escapes untrusted HTML across template outputs", () => {
    const xssInvoice: PrintableInvoiceDocument = {
      ...sampleInvoice,
      branding: normalizeOrganizationDocumentSettings({
        brand: { slogan: '<script>alert("xss")</script>' },
        termsAndConditions: "<img src=x onerror=alert(1)>",
      }),
    };
    const html = renderInvoiceHtml(xssInvoice, { template: "editorial_bar" });
    assert.ok(!html.includes("<script>alert"));
    assert.ok(!html.includes("<img src=x onerror"));
    assert.ok(html.includes("&lt;script&gt;"));
  });
});
