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
import { generateQrMatrix, renderQrSvg } from "./qr-matrix.utils.js";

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
  it("accepts RustFS asset URLs and https URLs while rejecting base64 data URIs and unsafe URLs", () => {
    assert.equal(
      sanitizeDocumentAssetUrl("https://cdn.example.com/logo.png"),
      "https://cdn.example.com/logo.png",
    );
    assert.equal(
      sanitizeDocumentAssetUrl("/api/v1/storage/assets/obj_abc123456"),
      "/api/v1/storage/assets/obj_abc123456",
    );
    assert.equal(
      sanitizeDocumentAssetUrl("http://localhost:4000/api/v1/storage/assets/obj_abc123456"),
      "http://localhost:4000/api/v1/storage/assets/obj_abc123456",
    );
    assert.equal(
      sanitizeDocumentAssetUrl("data:image/png;base64,iVBORw0KGgo="),
      null,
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

  it("matches exact Editorial Bar and Modern Executive structure and conditional extras", () => {
    const edHtml = renderInvoiceHtml(sampleInvoice, { template: "editorial_bar" });
    assert.ok(edHtml.includes("ITEMS DESCRIPTION"));
    assert.ok(edHtml.includes("NO# INV-2026-001"));
    assert.ok(edHtml.includes("PAYMENT OPTIONS"));
    assert.ok(edHtml.includes('<hr class="bottom-rule" />'));
    // Unpaid invoice with 0 discount hides zero Discount / Paid / Balance rows
    assert.ok(!edHtml.includes(">DISCOUNT<"));
    assert.ok(!edHtml.includes("Paid:"));
    assert.ok(!edHtml.includes("Balance Due:"));
    // Bottom rule sits outside the .shell grid so terms span full width
    assert.ok(edHtml.indexOf('<hr class="bottom-rule" />') > edHtml.indexOf("</div>\n    </div>"));

    // No uploaded logo -> Editorial Bar renders rose-burgundy gem SVG and PDF draws vector diamond
    const noLogoInvoice: PrintableInvoiceDocument = {
      ...sampleInvoice,
      branding: normalizeOrganizationDocumentSettings({
        ...sampleBranding,
        brand: { ...sampleBranding.brand, logoUrl: null },
      }),
    };
    const edNoLogoHtml = renderInvoiceHtml(noLogoInvoice, { template: "editorial_bar" });
    assert.ok(edNoLogoHtml.includes("#9b4b63"));
    const edNoLogoPdf = renderInvoicePdf(noLogoInvoice, { template: "editorial_bar" });
    assert.ok(edNoLogoPdf.toString("latin1").includes("0.61 0.29 0.39 RG"));

    const execHtml = renderInvoiceHtml(sampleInvoice, { template: "modern_executive" });
    // Keeps 4 columns with line Amount
    assert.ok(execHtml.includes("<th>Description</th>"));
    assert.ok(execHtml.includes('<th class="num">QTY</th>'));
    assert.ok(execHtml.includes('<th class="num">Rate</th>'));
    assert.ok(execHtml.includes('<th class="num">Amount</th>'));
    assert.ok(execHtml.includes("Total Amount Due"));
    assert.ok(execHtml.includes("Payment Method"));
    assert.ok(execHtml.includes("Payment Terms"));
    assert.ok(execHtml.includes('<div class="t-rule"></div>'));
    // Unpaid invoice with 0 discount hides zero Discounts / Paid / Balance Due
    assert.ok(!execHtml.includes(">Discounts<"));
    assert.ok(!execHtml.includes(">Paid<"));
    assert.ok(!execHtml.includes("Balance Due"));

    // Partial payment + discount shows conditional extra rows in both designs
    const partialInvoice: PrintableInvoiceDocument = {
      ...sampleInvoice,
      discountTotalCents: 10000,
      totalCents: 166000,
      paidAmountCents: 50000,
      balanceDueCents: 116000,
    };
    const edPartial = renderInvoiceHtml(partialInvoice, { template: "editorial_bar" });
    assert.ok(edPartial.includes(">DISCOUNT<"));
    assert.ok(edPartial.includes("Paid:"));
    assert.ok(edPartial.includes("Balance Due:"));

    const execPartial = renderInvoiceHtml(partialInvoice, { template: "modern_executive" });
    assert.ok(execPartial.includes(">Discounts<"));
    assert.ok(execPartial.includes(">Paid<"));
    assert.ok(execPartial.includes("Balance Due"));

    const kesInvoice: PrintableInvoiceDocument = {
      ...sampleInvoice,
      currency: "KES",
    };
    const kesHtml = renderInvoiceHtml(kesInvoice, { template: "modern_executive" });
    assert.ok(kesHtml.includes("Ksh 1760.00"));
    assert.ok(!kesHtml.includes("KES 1760.00"));
  });

  it("keeps PDF outputs in parity with HTML across all templates", () => {
    // Editorial Bar PDF omits gem icon when logoUrl is present, includes SKU, Terms, and separate Notes
    const edLogoPdfText = renderInvoicePdf(sampleInvoice, { template: "editorial_bar" }).toString("latin1");
    assert.ok(!edLogoPdfText.includes("0.61 0.29 0.39 RG"));
    assert.ok(edLogoPdfText.includes("SKU: SKU-1"));
    assert.ok(edLogoPdfText.includes("ITEMS DESCRIPTION"));
    assert.ok(edLogoPdfText.includes("NO# INV-2026-001"));
    assert.ok(edLogoPdfText.includes("PAYMENT OPTIONS"));
    assert.ok(edLogoPdfText.includes("TERMS & CONDITIONS"));
    assert.ok(edLogoPdfText.includes("Notes: Thank you"));
    assert.ok(!edLogoPdfText.includes("(DISCOUNT)"));
    assert.ok(!edLogoPdfText.includes("Balance Due:"));

    // Modern Executive PDF includes SKU, Terms, separate Notes, Payment Method/Terms, and Ksh for KES
    const execPdfText = renderInvoicePdf(
      { ...sampleInvoice, currency: "KES" },
      { template: "modern_executive" },
    ).toString("latin1");
    assert.ok(execPdfText.includes("SKU: SKU-1"));
    assert.ok(execPdfText.includes("Total Amount Due"));
    assert.ok(execPdfText.includes("Payment Method"));
    assert.ok(execPdfText.includes("Payment Terms"));
    assert.ok(execPdfText.includes("Notes: Thank you"));
    assert.ok(execPdfText.includes("Ksh 1760.00"));
    assert.ok(!execPdfText.includes("KES 1760.00"));
    assert.ok(!execPdfText.includes("(Discounts)"));
    assert.ok(!execPdfText.includes("(Balance Due)"));

    // Partial payment + discount displays conditional rows in both Editorial Bar and Modern Executive PDFs
    const partialInvoice: PrintableInvoiceDocument = {
      ...sampleInvoice,
      discountTotalCents: 10000,
      totalCents: 166000,
      paidAmountCents: 50000,
      balanceDueCents: 116000,
    };
    const edPartialPdf = renderInvoicePdf(partialInvoice, { template: "editorial_bar" }).toString("latin1");
    assert.ok(edPartialPdf.includes("(DISCOUNT)"));
    assert.ok(edPartialPdf.includes("Paid:"));
    assert.ok(edPartialPdf.includes("Balance Due:"));

    const execPartialPdf = renderInvoicePdf(partialInvoice, { template: "modern_executive" }).toString("latin1");
    assert.ok(execPartialPdf.includes("(Discounts)"));
    assert.ok(execPartialPdf.includes("(Paid)"));
    assert.ok(execPartialPdf.includes("(Balance Due)"));

    // Classic Invoice PDF uses bordered status badge, separate SKU line, Total label, and footer headings
    const classicInvPdf = renderInvoicePdf(sampleInvoice, { template: "classic" }).toString("latin1");
    assert.ok(classicInvPdf.includes("re B")); // Filled + bordered badge box
    assert.ok(classicInvPdf.includes("(ISSUED)"));
    assert.ok(!classicInvPdf.includes("Status: ISSUED"));
    assert.ok(classicInvPdf.includes("SKU: SKU-1"));
    assert.ok(!classicInvPdf.includes("[SKU-1]"));
    assert.ok(classicInvPdf.includes("(Total)"));
    assert.ok(!classicInvPdf.includes("Invoice Total"));
    assert.ok(classicInvPdf.includes("Payment Details:"));
    assert.ok(classicInvPdf.includes("Terms & Conditions:"));
    assert.ok(classicInvPdf.includes("Notes:"));

    // Classic Receipt PDF renders centered thermal ticket with dashed borders/dividers, Tel, qty x unitPrice, and default footer
    const defaultTermsReceipt: PrintableReceiptDocument = {
      ...sampleReceipt,
      branding: normalizeOrganizationDocumentSettings({
        ...sampleBranding,
        termsAndConditions: null,
      }),
    };
    const classicRcpPdf = renderReceiptPdf(defaultTermsReceipt, { template: "classic" }).toString("latin1");
    assert.ok(classicRcpPdf.includes("[2.5 2.5] 0 d"));
    assert.ok(classicRcpPdf.includes("Tel: +254 700 123 456"));
    assert.ok(classicRcpPdf.includes("1 x USD 1600.00 - SKU-1"));
    assert.ok(classicRcpPdf.includes("M-Pesa Receipt #"));
    assert.ok(classicRcpPdf.includes("Thank you for your business"));
  });

  it("generates ISO QR matrices/SVGs and stamps KRA CU fiscal metadata + QR blocks on invoices and receipts", () => {
    const verifyUrl =
      "https://etims-sbx.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=P051234567Z00ABC123";
    const matrix = generateQrMatrix(verifyUrl);
    assert.ok(matrix.length >= 21);
    assert.equal(matrix.length, matrix[0]?.length);

    const svg = renderQrSvg(verifyUrl, 84);
    assert.ok(svg.startsWith("<svg "));
    assert.ok(svg.includes("KRA eTIMS Verification QR Code"));
    assert.ok(svg.includes("<path d="));

    const fiscalizedInvoice: PrintableInvoiceDocument = {
      ...sampleInvoice,
      currency: "KES",
      kraFiscal: {
        status: "FISCALIZED",
        provider: "DIRECT_ETIMS",
        environment: "SANDBOX",
        cuInvoiceNumber: "KRA-SBX-ABC123/42",
        sdcId: "KRA-SBX-ABC123",
        mrcNo: "MRC-00-XYZ999",
        receiptSignature: "SIG001122334455",
        internalData: "INT99887766",
        verificationUrl: verifyUrl,
      },
    };

    for (const template of DOCUMENT_TEMPLATE_IDS) {
      const html = renderInvoiceHtml(fiscalizedInvoice, { template });
      assert.ok(html.includes("KRA-SBX-ABC123/42"));
      assert.ok(html.includes("MRC-00-XYZ999"));
      assert.ok(html.includes("KRA eTIMS Verification QR Code"));

      const pdf = renderInvoicePdf(fiscalizedInvoice, { template }).toString("latin1");
      assert.ok(pdf.includes("KRA-SBX-ABC123/42"));
      assert.ok(pdf.includes("KRA eTIMS"));
    }

    const fiscalizedReceipt: PrintableReceiptDocument = {
      ...sampleReceipt,
      currency: "KES",
      kraFiscal: fiscalizedInvoice.kraFiscal,
    };
    const rcpClassicHtml = renderReceiptHtml(fiscalizedReceipt, { template: "classic" });
    assert.ok(rcpClassicHtml.includes("KRA eTIMS CONTROL UNIT"));
    assert.ok(rcpClassicHtml.includes("KRA-SBX-ABC123/42"));
    assert.ok(rcpClassicHtml.includes("KRA eTIMS Verification QR Code"));

    const rcpClassicPdf = renderReceiptPdf(fiscalizedReceipt, { template: "classic" }).toString("latin1");
    assert.ok(rcpClassicPdf.includes("KRA eTIMS CONTROL UNIT"));
    assert.ok(rcpClassicPdf.includes("KRA-SBX-ABC123/42"));

    const queuedInvoice: PrintableInvoiceDocument = {
      ...sampleInvoice,
      kraFiscal: {
        status: "QUEUED",
        cuInvoiceNumber: null,
      },
    };
    const queuedHtml = renderInvoiceHtml(queuedInvoice, { template: "classic" });
    assert.ok(queuedHtml.includes("KRA eTIMS Verification Pending"));
    assert.ok(!queuedHtml.includes("KRA eTIMS Verification QR Code"));
  });
});

