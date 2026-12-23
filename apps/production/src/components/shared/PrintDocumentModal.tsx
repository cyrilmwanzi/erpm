import { Printer, X } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";

export type PrintableDocType =
  | "batch-traveler"
  | "lot-label"
  | "qa-sheet"
  | "manifest";

export interface PrintableDocument {
  type: PrintableDocType;
  title: string;
  docCode: string;
  facilityLabel: string;
  subtitle?: string;
  meta: { label: string; value: string }[];
  tableTitle?: string;
  columns?: string[];
  rows?: string[][];
  checklist?: { label: string; detail?: string; status: string }[];
  notes?: string;
  barcodeValue?: string;
  allergens?: string[];
  signatures?: string[];
}

const DOC_BADGE: Record<PrintableDocType, string> = {
  "batch-traveler": "BATCH TRAVELER / EBR",
  "lot-label": "LOT TRACEABILITY LABEL",
  "qa-sheet": "QA INSPECTION / COA",
  manifest: "DISPATCH / VAN MANIFEST",
};

/**
 * Deterministic SVG barcode stripes (pure visual code-128 style bars derived from docCode).
 */
function BarcodeStrip({ value }: { value: string }) {
  const bars: number[] = [];
  for (let i = 0; i < Math.max(24, value.length * 4); i++) {
    const code = value.charCodeAt(i % Math.max(1, value.length));
    const width = ((code + i * 7) % 3) + 1;
    bars.push(width);
  }
  let x = 0;
  return (
    <div className="inline-flex flex-col items-center gap-1 rounded-[4px] border border-foreground/20 bg-white px-4 py-2.5">
      <svg viewBox={`0 0 ${bars.reduce((s, w) => s + w + 1.5, 0)} 44`} className="h-11 w-56">
        {bars.map((w, idx) => {
          const rectX = x;
          x += w + 1.5;
          return <rect key={idx} x={rectX} y={0} width={w} height={44} fill="#111827" />;
        })}
      </svg>
      <div className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#111827]">
        {value}
      </div>
    </div>
  );
}

export function PrintDocumentModal({
  doc,
  open,
  onOpenChange,
}: {
  doc: PrintableDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!doc) return null;

  const isLabel = doc.type === "lot-label";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader className="no-print">
          <DialogTitle className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-primary" />
            Print Preview · {doc.docCode}
          </DialogTitle>
          <DialogDescription>
            Formatted for clean desktop or thermal/PDF printing using your system print dialog.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto rounded-[6px] border border-border bg-surface-container/60 p-4">
          <div
            id="scace-print-root"
            className={`mx-auto rounded-[4px] border border-border bg-white p-6 text-[#1a1b23] space-y-5 ${
              isLabel ? "max-w-md" : "max-w-full"
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b-2 border-[#1a1b23] pb-3">
              <div className="flex items-start gap-3">
                <img
                  src="/assets/aistudio/logo_bb241547.jpeg"
                  alt="Scace"
                  className="h-8 w-8 rounded-[4px] object-cover bg-black shrink-0 mt-0.5 border border-black"
                />
                <div>
                  <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#0037b0]">
                    {doc.facilityLabel} · {DOC_BADGE[doc.type]}
                  </div>
                  <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#1a1b23]">
                    {doc.title}
                  </h2>
                  {doc.subtitle && (
                    <p className="text-[11px] text-[#434655] mt-0.5">{doc.subtitle}</p>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-sm font-bold text-[#1a1b23]">{doc.docCode}</div>
                <div className="font-mono text-[10px] text-[#434655]">
                  {new Date().toISOString().slice(0, 16).replace("T", " ")} UTC
                </div>
              </div>
            </div>

            {/* Meta Grid */}
            <div className={`grid gap-2.5 ${isLabel ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
              {doc.meta.map((m) => (
                <div key={m.label} className="rounded-[3px] border border-[#d6d7e4] bg-[#faf8ff] px-2.5 py-1.5">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-[#434655]">
                    {m.label}
                  </div>
                  <div className="font-mono text-xs font-semibold text-[#1a1b23] mt-0.5 break-words">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Allergens */}
            {doc.allergens && doc.allergens.length > 0 && (
              <div className="rounded-[3px] border border-[#7f2500]/40 bg-[#ffdbcf]/40 px-3 py-2 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5c1900]">
                  Declared Allergens:
                </span>
                <span className="font-mono text-xs font-bold text-[#5c1900]">
                  {doc.allergens.join(" · ")}
                </span>
              </div>
            )}

            {/* Table */}
            {doc.columns && doc.rows && doc.rows.length > 0 && (
              <div className="space-y-1.5">
                {doc.tableTitle && (
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#434655]">
                    {doc.tableTitle}
                  </div>
                )}
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-[#1a1b23] bg-[#f3f2fe]">
                      {doc.columns.map((c) => (
                        <th key={c} className="px-2 py-1.5 text-left font-mono text-[10px] font-semibold uppercase">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {doc.rows.map((row, idx) => (
                      <tr key={idx} className="border-b border-[#e2e1ed]">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className={`px-2 py-1.5 ${cIdx === 0 ? "font-mono font-semibold" : ""}`}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Checklist */}
            {doc.checklist && doc.checklist.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#434655]">
                  Verification Checklist
                </div>
                <div className="space-y-1">
                  {doc.checklist.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-3 rounded-[3px] border border-[#e2e1ed] px-2.5 py-1.5 text-xs"
                    >
                      <div>
                        <span className="font-medium text-[#1a1b23]">{item.label}</span>
                        {item.detail && <div className="text-[10px] text-[#434655]">{item.detail}</div>}
                      </div>
                      <span className="font-mono text-[10px] font-bold shrink-0">{item.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Notes */}
            {doc.notes && (
              <div className="rounded-[3px] border border-[#d6d7e4] px-3 py-2">
                <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#434655]">
                  Notes / Instructions
                </div>
                <p className="mt-0.5 text-xs text-[#1a1b23]">{doc.notes}</p>
              </div>
            )}

            {/* Barcode + Signatures */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#d6d7e4] pt-4">
              {doc.barcodeValue && <BarcodeStrip value={doc.barcodeValue} />}
              {doc.signatures && doc.signatures.length > 0 && (
                <div className="flex flex-wrap gap-5 flex-1 justify-end">
                  {doc.signatures.map((sig) => (
                    <div key={sig} className="min-w-[140px]">
                      <div className="h-7 border-b border-[#1a1b23]" />
                      <div className="mt-1 font-mono text-[9px] uppercase tracking-wider text-[#434655]">
                        {sig}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="no-print">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            <X className="h-3.5 w-3.5" />
            Close
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
