import {
  MultiPagePdfBuilder,
  sanitizeCsvCell,
  truncatePdfText,
} from "../reports/reports-export.utils.js";

export interface PackingListLocationSummary {
  id: string;
  code: string;
  name: string;
  type: string;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
}

export interface PackingListLotEntry {
  stockLotId: string;
  lotNumber: string;
  batchCode: string | null;
  expiresAt: string | null;
  quantity: number;
  source: "ALLOCATED" | "SUGGESTED";
}

export interface PackingListLineItem {
  lineNumber: number;
  lineId: string;
  itemId: string;
  sku: string;
  name: string;
  unitOfMeasure: string;
  requestedQty: number | null;
  approvedQty: number;
  reservedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  damagedOrLostQty: number;
  remainingToDispatchQty: number;
  inTransitQty: number;
  varianceReason: string;
  varianceNotes: string | null;
  lots: PackingListLotEntry[];
}

export interface TransferPackingListManifest {
  generatedAt: string;
  organization: {
    id: string;
    name: string;
  };
  transfer: {
    id: string;
    transferNumber: string;
    status: string;
    priority: string;
    isStockReserved: boolean;
    notes: string | null;
    packingNotes: string | null;
    carrierName: string | null;
    vehicleNumber: string | null;
    trackingNumber: string | null;
    sealNumber: string | null;
    packageCount: number | null;
    totalWeightKg: number | null;
    createdAt: string;
    reservedAt: string | null;
    dispatchedAt: string | null;
    receivedAt: string | null;
    closedAt: string | null;
    cancelledAt: string | null;
  };
  transferRequest: {
    id: string;
    requestNumber: string;
    priority: string;
    neededByAt: string | null;
    reason: string | null;
  } | null;
  fromLocation: PackingListLocationSummary;
  toLocation: PackingListLocationSummary;
  totals: {
    lineCount: number;
    totalRequestedQty: number;
    totalApprovedQty: number;
    totalReservedQty: number;
    totalDispatchedQty: number;
    totalReceivedQty: number;
    totalDamagedOrLostQty: number;
    totalRemainingToDispatchQty: number;
    totalInTransitQty: number;
  };
  lines: PackingListLineItem[];
}

export function sanitizeTransferFilenamePart(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || "transfer";
}

function formatLocationAddressLines(loc: PackingListLocationSummary): string[] {
  const out: string[] = [`${loc.code} - ${loc.name} (${loc.type})`];
  const street = [loc.addressLine1, loc.addressLine2].filter(Boolean).join(", ");
  if (street) out.push(street);
  const cityLine = [loc.city, loc.state, loc.postalCode, loc.country]
    .filter(Boolean)
    .join(", ");
  if (cityLine) out.push(cityLine);
  const contact = [loc.phone, loc.email].filter(Boolean).join(" | ");
  if (contact) out.push(contact);
  return out;
}

export function renderPackingListCsv(
  manifest: TransferPackingListManifest,
): string {
  const headers = [
    "Transfer Number",
    "Request Number",
    "Status",
    "Priority",
    "From Location",
    "To Location",
    "Carrier",
    "Vehicle",
    "Tracking Number",
    "Seal Number",
    "Package Count",
    "Total Weight (kg)",
    "Line #",
    "SKU",
    "Item Name",
    "UoM",
    "Requested Qty",
    "Approved Qty",
    "Reserved Qty",
    "Dispatched Qty",
    "Received Qty",
    "Damaged/Lost Qty",
    "Remaining To Dispatch",
    "In Transit Qty",
    "Variance Reason",
    "Lot Breakdown",
    "Earliest Expiry",
    "Notes",
  ];

  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(",");
  const rows = manifest.lines.map((line) => {
    const lotBreakdown = line.lots
      .map(
        (lot) =>
          `${lot.lotNumber}:${lot.quantity}(${lot.source === "ALLOCATED" ? "alloc" : "sugg"}${lot.expiresAt ? `@${lot.expiresAt.slice(0, 10)}` : ""})`,
      )
      .join("; ");
    const earliestExpiry =
      line.lots
        .map((l) => l.expiresAt)
        .filter((d): d is string => Boolean(d))
        .sort()[0]
        ?.slice(0, 10) ?? "";

    const cells: unknown[] = [
      manifest.transfer.transferNumber,
      manifest.transferRequest?.requestNumber ?? "",
      manifest.transfer.status,
      manifest.transfer.priority,
      `${manifest.fromLocation.code} - ${manifest.fromLocation.name}`,
      `${manifest.toLocation.code} - ${manifest.toLocation.name}`,
      manifest.transfer.carrierName ?? "",
      manifest.transfer.vehicleNumber ?? "",
      manifest.transfer.trackingNumber ?? "",
      manifest.transfer.sealNumber ?? "",
      manifest.transfer.packageCount ?? "",
      manifest.transfer.totalWeightKg ?? "",
      line.lineNumber,
      line.sku,
      line.name,
      line.unitOfMeasure,
      line.requestedQty ?? "",
      line.approvedQty,
      line.reservedQty,
      line.dispatchedQty,
      line.receivedQty,
      line.damagedOrLostQty,
      line.remainingToDispatchQty,
      line.inTransitQty,
      line.varianceReason,
      lotBreakdown,
      earliestExpiry,
      line.varianceNotes ?? manifest.transfer.packingNotes ?? "",
    ];
    return cells.map((c) => sanitizeCsvCell(c)).join(",");
  });

  return [headerLine, ...rows].join("\r\n");
}

export function renderPackingListPdf(
  manifest: TransferPackingListManifest,
): Buffer {
  const pdf = new MultiPagePdfBuilder();

  // Header
  pdf.text(
    40,
    pdf.cursorY(),
    truncatePdfText(`PACKING LIST: ${manifest.transfer.transferNumber}`, 52),
    { size: 15, bold: true },
  );
  pdf.rightText(
    555,
    pdf.cursorY(),
    `Status: ${manifest.transfer.status} | Priority: ${manifest.transfer.priority}`,
    { size: 8.5, bold: true },
  );
  pdf.advance(16);

  pdf.text(
    40,
    pdf.cursorY(),
    `Organization: ${truncatePdfText(manifest.organization.name, 44)}${manifest.transferRequest ? ` | Request: ${manifest.transferRequest.requestNumber}` : ""}`,
    { size: 8.5 },
  );
  pdf.rightText(
    555,
    pdf.cursorY(),
    `Generated: ${manifest.generatedAt.slice(0, 19).replace("T", " ")}Z`,
    { size: 8 },
  );
  pdf.advance(6);
  pdf.divider(4, 10, 1.1);

  // Source & Destination blocks side-by-side
  const fromLines = formatLocationAddressLines(manifest.fromLocation);
  const toLines = formatLocationAddressLines(manifest.toLocation);
  const addressRowCount = Math.max(fromLines.length, toLines.length);

  pdf.text(40, pdf.cursorY(), "SHIP FROM (SOURCE)", { size: 8.5, bold: true });
  pdf.text(305, pdf.cursorY(), "SHIP TO (DESTINATION)", { size: 8.5, bold: true });
  pdf.advance(12);

  for (let i = 0; i < addressRowCount; i += 1) {
    pdf.ensureSpace(14);
    if (fromLines[i]) {
      pdf.text(40, pdf.cursorY(), truncatePdfText(fromLines[i]!, 46), {
        size: 8.5,
        bold: i === 0,
      });
    }
    if (toLines[i]) {
      pdf.text(305, pdf.cursorY(), truncatePdfText(toLines[i]!, 46), {
        size: 8.5,
        bold: i === 0,
      });
    }
    pdf.advance(11);
  }

  pdf.divider(4, 10, 0.7);

  // Logistics & Totals Strip
  const logisticsPairs: Array<[string, string]> = [
    ["Stock Reserved", manifest.transfer.isStockReserved ? "YES" : "NO"],
    ["Carrier / Vehicle", [manifest.transfer.carrierName, manifest.transfer.vehicleNumber].filter(Boolean).join(" / ") || "-"],
    ["Tracking / Seal", [manifest.transfer.trackingNumber, manifest.transfer.sealNumber].filter(Boolean).join(" / ") || "-"],
    ["Packages / Weight", `${manifest.transfer.packageCount ?? "-"} pkgs / ${manifest.transfer.totalWeightKg ?? "-"} kg`],
    ["Dispatched At", manifest.transfer.dispatchedAt ? manifest.transfer.dispatchedAt.slice(0, 16).replace("T", " ") + "Z" : "Pending"],
    ["Total Units (Appr / Disp / Recv)", `${manifest.totals.totalApprovedQty} / ${manifest.totals.totalDispatchedQty} / ${manifest.totals.totalReceivedQty}`],
  ];

  for (let i = 0; i < logisticsPairs.length; i += 2) {
    pdf.ensureSpace(14);
    const [k1, v1] = logisticsPairs[i]!;
    pdf.text(40, pdf.cursorY(), truncatePdfText(`${k1}: ${v1}`, 46), { size: 8.5 });
    if (logisticsPairs[i + 1]) {
      const [k2, v2] = logisticsPairs[i + 1]!;
      pdf.text(305, pdf.cursorY(), truncatePdfText(`${k2}: ${v2}`, 46), { size: 8.5 });
    }
    pdf.advance(12);
  }

  if (manifest.transfer.packingNotes || manifest.transfer.notes) {
    pdf.ensureSpace(16);
    const noteText = manifest.transfer.packingNotes ?? manifest.transfer.notes ?? "";
    pdf.text(40, pdf.cursorY(), truncatePdfText(`Notes: ${noteText}`, 95), { size: 8.5 });
    pdf.advance(12);
  }

  pdf.divider(4, 10, 0.8);

  const drawTableHeader = () => {
    pdf.text(40, pdf.cursorY(), "CHK", { size: 8, bold: true });
    pdf.text(65, pdf.cursorY(), "SKU", { size: 8, bold: true });
    pdf.text(145, pdf.cursorY(), "ITEM DESCRIPTION", { size: 8, bold: true });
    pdf.text(318, pdf.cursorY(), "UOM", { size: 8, bold: true });
    pdf.rightText(380, pdf.cursorY(), "APPR", { size: 8, bold: true });
    pdf.rightText(425, pdf.cursorY(), "DISP", { size: 8, bold: true });
    pdf.rightText(470, pdf.cursorY(), "RECV", { size: 8, bold: true });
    pdf.rightText(515, pdf.cursorY(), "VAR", { size: 8, bold: true });
    pdf.rightText(555, pdf.cursorY(), "OPEN", { size: 8, bold: true });
    pdf.advance(5);
    pdf.line(40, pdf.cursorY(), 555, pdf.cursorY(), 0.75);
    pdf.advance(11);
  };

  drawTableHeader();

  for (const line of manifest.lines) {
    const lotSummaryLines: string[] = [];
    if (line.lots.length > 0) {
      const lotChunks = line.lots.map(
        (lot) =>
          `${lot.lotNumber} (${lot.quantity}${lot.expiresAt ? `, exp ${lot.expiresAt.slice(0, 10)}` : ""})`,
      );
      lotSummaryLines.push(
        `${line.lots[0]!.source === "ALLOCATED" ? "Allocated Lots" : "Suggested FEFO/FIFO"}: ${lotChunks.join("; ")}`,
      );
    }
    if (line.varianceReason !== "NONE" || line.varianceNotes) {
      lotSummaryLines.push(
        `Variance [${line.varianceReason}]: ${line.varianceNotes ?? "Recorded on receipt"}`,
      );
    }

    const rowHeight = 14 + lotSummaryLines.length * 10;
    if (pdf.ensureSpace(rowHeight + 10)) {
      drawTableHeader();
    }

    pdf.text(40, pdf.cursorY(), "[ ]", { size: 8.5 });
    pdf.text(65, pdf.cursorY(), truncatePdfText(line.sku, 14), { size: 8.5, bold: true });
    pdf.text(145, pdf.cursorY(), truncatePdfText(line.name, 30), { size: 8.5 });
    pdf.text(318, pdf.cursorY(), truncatePdfText(line.unitOfMeasure, 7), { size: 8.5 });
    pdf.rightText(380, pdf.cursorY(), String(line.approvedQty), { size: 8.5 });
    pdf.rightText(425, pdf.cursorY(), String(line.dispatchedQty), { size: 8.5 });
    pdf.rightText(470, pdf.cursorY(), String(line.receivedQty), { size: 8.5 });
    pdf.rightText(515, pdf.cursorY(), String(line.damagedOrLostQty), { size: 8.5 });
    pdf.rightText(
      555,
      pdf.cursorY(),
      String(line.remainingToDispatchQty + line.inTransitQty),
      { size: 8.5 },
    );
    pdf.advance(12);

    for (const sub of lotSummaryLines) {
      pdf.text(65, pdf.cursorY(), truncatePdfText(sub, 88), { size: 7.5 });
      pdf.advance(10);
    }

    pdf.line(40, pdf.cursorY() + 3, 555, pdf.cursorY() + 3, 0.3);
    pdf.advance(4);
  }

  // Sign-off section
  pdf.ensureSpace(74);
  pdf.divider(8, 12, 0.9);
  pdf.text(40, pdf.cursorY(), "PHYSICAL VERIFICATION & CHAIN-OF-CUSTODY SIGN-OFF", {
    size: 8.5,
    bold: true,
  });
  pdf.advance(18);
  pdf.text(40, pdf.cursorY(), "Packed By: ________________________", { size: 8.5 });
  pdf.text(305, pdf.cursorY(), "Date/Time: ______________________", { size: 8.5 });
  pdf.advance(18);
  pdf.text(40, pdf.cursorY(), "Dispatched / Driver: ______________", { size: 8.5 });
  pdf.text(305, pdf.cursorY(), "Date/Time: ______________________", { size: 8.5 });
  pdf.advance(18);
  pdf.text(40, pdf.cursorY(), "Received By: ______________________", { size: 8.5 });
  pdf.text(305, pdf.cursorY(), "Condition / Notes: ______________", { size: 8.5 });

  return pdf.toBuffer("Scace ERP Inter-Location Packing List");
}
