import { useEffect, useState } from 'react';
import { AlertTriangle, FileDown, FileText, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { ReceiptBarcodeSvg } from '@/src/components/pos/ReceiptBarcodeSvg';
import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { cn, formatKsh } from '@/src/lib/utils';
import type { Receipt, TerminalSettings, ZReportSummary } from '@/src/types/pos';

interface ThermalReceiptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receipt: Receipt | null;
  zReport: ZReportSummary | null;
  settings: TerminalSettings;
  fallbackReason?: string | null;
  onNativePrint?: () => Promise<void>;
  onLoadCloudReceiptHtml?: (cloudReceiptId: string) => Promise<string>;
  onDownloadCloudReceiptPdf?: (cloudReceiptId: string, receiptNumber: string) => Promise<void>;
}

export function ThermalReceiptDialog({
  open,
  onOpenChange,
  receipt,
  zReport,
  settings,
  fallbackReason,
  onNativePrint,
  onLoadCloudReceiptHtml,
  onDownloadCloudReceiptPdf,
}: ThermalReceiptDialogProps) {
  const [viewTab, setViewTab] = useState<'thermal' | 'cloud-html'>('thermal');
  const [cloudHtml, setCloudHtml] = useState<string | null>(null);
  const [loadingCloudHtml, setLoadingCloudHtml] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [printingNative, setPrintingNative] = useState(false);

  const cloudReceiptId = receipt?.cloudReceiptId ?? null;

  useEffect(() => {
    if (!open) {
      setViewTab('thermal');
      setCloudHtml(null);
      return;
    }
    setViewTab('thermal');
    setCloudHtml(null);
  }, [open, receipt?.id]);

  const handleOpenCloudHtml = async () => {
    setViewTab('cloud-html');
    if (!cloudReceiptId || !onLoadCloudReceiptHtml || cloudHtml) return;
    setLoadingCloudHtml(true);
    try {
      const html = await onLoadCloudReceiptHtml(cloudReceiptId);
      setCloudHtml(html);
    } catch {
      setCloudHtml('<p style="font-family:sans-serif;padding:16px;">Unable to load official Scace HTML receipt.</p>');
    } finally {
      setLoadingCloudHtml(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!cloudReceiptId || !onDownloadCloudReceiptPdf || !receipt) return;
    setDownloadingPdf(true);
    try {
      await onDownloadCloudReceiptPdf(cloudReceiptId, receipt.receiptNumber);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleBrowserPrint = () => {
    if (viewTab !== 'thermal') {
      setViewTab('thermal');
      setTimeout(() => window.print(), 50);
      return;
    }
    window.print();
  };

  const handleNativePrint = async () => {
    if (!onNativePrint) return;
    setPrintingNative(true);
    try {
      await onNativePrint();
    } finally {
      setPrintingNative(false);
    }
  };

  const paperWidth = settings.receiptPaperWidth === '58mm' ? '58mm' : '80mm';
  const isCompact = paperWidth === '58mm';
  const businessName = settings.receiptBusinessName?.trim() || 'SCACE POS';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-print-slip-dialog="true" className="sm:max-w-[460px] p-4 gap-3">
        <style media="print">{`@page { size: ${paperWidth} auto; margin: 0; }`}</style>
        <DialogHeader className="print-slip-chrome gap-1">
          <DialogTitle>
            {zReport ? 'Shift Z-Report Slip' : `Thermal Receipt ${receipt?.receiptNumber ?? ''}`}
          </DialogTitle>
          <DialogDescription>
            {paperWidth} ESC/POS Format · {settings.branchLocation}
          </DialogDescription>
        </DialogHeader>

        {cloudReceiptId && onLoadCloudReceiptHtml && (
          <div className="print-slip-chrome flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Receipt preview format"
              className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 flex-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewTab === 'thermal'}
                onClick={() => setViewTab('thermal')}
                className={cn(
                  'py-1 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                  viewTab === 'thermal'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Thermal Slip ({paperWidth})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewTab === 'cloud-html'}
                onClick={() => void handleOpenCloudHtml()}
                className={cn(
                  'py-1 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                  viewTab === 'cloud-html'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Official Cloud Receipt
              </button>
            </div>
            {onDownloadCloudReceiptPdf && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={downloadingPdf}
                onClick={() => void handleDownloadPdf()}
                className="h-7 px-2.5 text-[11px]"
              >
                <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{downloadingPdf ? 'PDF...' : 'PDF'}</span>
              </Button>
            )}
          </div>
        )}

        {fallbackReason && (
          <div
            role="status"
            className="print-slip-chrome rounded border border-warning/40 bg-warning-container px-3 py-2 flex items-start gap-2 text-xs text-on-warning-container"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{fallbackReason}</span>
          </div>
        )}

        {viewTab === 'cloud-html' && cloudReceiptId ? (
          <div className="print-slip-chrome p-3 rounded-md bg-surface-low flex justify-center max-h-[65vh] overflow-y-auto">
            {loadingCloudHtml ? (
              <div className="h-[360px] w-full flex items-center justify-center text-xs text-muted-foreground">
                <FileText className="w-4 h-4 mr-2" aria-hidden="true" />
                Loading sanitized Scace receipt...
              </div>
            ) : (
              <iframe
                title={`Official Receipt ${receipt?.receiptNumber ?? ''}`}
                sandbox=""
                srcDoc={cloudHtml ?? ''}
                className="w-full h-[420px] bg-white border border-border rounded"
              />
            )}
          </div>
        ) : (
          <div className="print-slip-scroll-wrap p-3 rounded-md bg-surface-low flex justify-center max-h-[65vh] overflow-y-auto">
            <div
              id="thermal-receipt-print-area"
              data-paper-width={paperWidth}
              className={cn(
                'bg-card border border-border rounded p-4 font-mono-tabular text-[11px] text-foreground leading-relaxed',
                isCompact ? 'w-[232px]' : 'w-[300px]',
              )}
            >
              <div className="receipt-block text-center border-b border-dashed border-border pb-2 mb-2">
                {settings.receiptShowLogo && (
                  <div className="w-7 h-7 mx-auto mb-1 rounded bg-primary text-primary-foreground flex items-center justify-center">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                      <path d="M4 7l8-4 8 4-8 4-8-4z" />
                      <path d="M4 12l8 4 8-4" />
                      <path d="M4 17l8 4 8-4" />
                    </svg>
                  </div>
                )}
                <p className="text-sm font-bold tracking-tight break-words">{businessName}</p>
                {settings.receiptHeaderSubtitle?.trim() && (
                  <p className="text-[10px] text-muted-foreground break-words">
                    {settings.receiptHeaderSubtitle}
                  </p>
                )}
                {settings.receiptAddressLine?.trim() && (
                  <p className="text-[10px] text-muted-foreground break-words">
                    {settings.receiptAddressLine}
                  </p>
                )}
                {(settings.receiptPhone?.trim() || settings.receiptTaxPin?.trim()) && (
                  <p className="text-[10px] text-muted-foreground break-words">
                    {[settings.receiptPhone?.trim(), settings.receiptTaxPin?.trim()]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <p className="mt-1">
                  {settings.branchLocation} · {settings.registerNumber}
                </p>
                {receipt && (
                  <>
                    <p className="mt-1">
                      Receipt {receipt.receiptNumber} · {receipt.timeLabel}
                    </p>
                    {settings.receiptShowCashier && <p>Cashier: {receipt.cashierName}</p>}
                    {settings.receiptShowCustomer && <p>Customer: {receipt.customerName}</p>}
                  </>
                )}
                {zReport && (
                  <>
                    <p className="mt-1 font-semibold">SHIFT Z-REPORT ({zReport.shiftId})</p>
                    <p>Opened: {zReport.openedAt}</p>
                    <p>Generated: {zReport.generatedAt}</p>
                    <p>Cashier: {zReport.cashierName}</p>
                  </>
                )}
              </div>

              {receipt && (
                <>
                  <div className="space-y-1.5 border-b border-dashed border-border pb-2 mb-2">
                    {receipt.items.map((item, idx) => (
                      <div key={`${item.lineKey || item.productId}-${idx}`} className="receipt-block">
                        <p className="font-medium break-words">{item.name}</p>
                        {item.variantLabel && (
                          <p className="text-[10px] text-muted-foreground pl-2 break-words">
                            Variant: {item.variantLabel}
                          </p>
                        )}
                        {item.addons &&
                          item.addons.map((addon) => (
                            <div
                              key={addon.addonId}
                              className="flex justify-between text-[10px] text-muted-foreground pl-2"
                            >
                              <span className="truncate">+ {addon.name}</span>
                              <span className="tabular-nums shrink-0">+{formatKsh(addon.price)}</span>
                            </div>
                          ))}
                        <div className="flex justify-between text-muted-foreground">
                          <span>
                            {item.quantity} × {formatKsh(item.unitPrice)}
                          </span>
                          <span className="text-foreground tabular-nums">
                            {formatKsh(item.lineTotal)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="receipt-block space-y-1 border-b border-dashed border-border pb-2 mb-2">
                    {settings.receiptShowTaxBreakdown && (
                      <>
                        <div className="flex justify-between">
                          <span>Subtotal</span>
                          <span className="tabular-nums">{formatKsh(receipt.subtotal)}</span>
                        </div>
                        {receipt.discountAmount > 0 && (
                          <div className="flex justify-between">
                            <span>Discount</span>
                            <span className="tabular-nums">-{formatKsh(receipt.discountAmount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>Sales Tax</span>
                          <span className="tabular-nums">{formatKsh(receipt.taxAmount)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between font-bold text-xs pt-1 border-t border-border">
                      <span>TOTAL</span>
                      <span className="tabular-nums">{formatKsh(receipt.totalAmount)}</span>
                    </div>
                  </div>

                  <div className="receipt-block space-y-0.5 text-muted-foreground">
                    <div className="flex justify-between">
                      <span>Tender</span>
                      <span className="text-foreground">{receipt.tenderMethod}</span>
                    </div>
                    {receipt.tenders && receipt.tenders.length > 1 && (
                      <div className="space-y-0.5 pt-0.5 pb-0.5 border-t border-dashed border-border">
                        {receipt.tenders.map((t, idx) => (
                          <div key={`${t.channel}-${idx}`} className="flex justify-between text-[10px]">
                            <span className="truncate">
                              {t.label}
                              {t.reference ? ` (${t.reference})` : ''}
                            </span>
                            <span className="text-foreground tabular-nums shrink-0">
                              {formatKsh(t.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Tendered</span>
                      <span className="text-foreground tabular-nums">
                        {formatKsh(receipt.amountTendered)}
                      </span>
                    </div>
                    {receipt.changeDue > 0 && (
                      <div className="flex justify-between">
                        <span>Change</span>
                        <span className="text-foreground tabular-nums">
                          {formatKsh(receipt.changeDue)}
                        </span>
                      </div>
                    )}
                    {receipt.mpesaPhone && (
                      <div className="flex justify-between">
                        <span>Mobile Ref</span>
                        <span className="text-foreground">{receipt.mpesaPhone}</span>
                      </div>
                    )}
                    {receipt.paymentCode && (
                      <div className="flex justify-between">
                        <span>Payment Code</span>
                        <span className="text-foreground">{receipt.paymentCode}</span>
                      </div>
                    )}
                    {receipt.refundedAmount !== undefined && receipt.refundedAmount > 0 && (
                      <div className="flex justify-between pt-1 mt-1 border-t border-dashed border-border text-destructive font-semibold">
                        <span>
                          Refunded ({receipt.refundStatus === 'REFUNDED' ? 'Full' : 'Partial'})
                        </span>
                        <span className="tabular-nums">-{formatKsh(receipt.refundedAmount)}</span>
                      </div>
                    )}
                  </div>

                  {settings.receiptShowBarcode && (
                    <div className="receipt-block">
                      <ReceiptBarcodeSvg value={receipt.receiptNumber.replace(/^#/, '')} />
                    </div>
                  )}

                  {receipt.kraFiscal && receipt.kraFiscal.status !== 'SKIPPED' && (
                    <div className="receipt-block border-t border-dashed border-border mt-2 pt-2 space-y-0.5 text-[10px]">
                      <p className="text-center font-bold tracking-wide text-foreground">
                        {receipt.kraFiscal.status === 'FISCALIZED'
                          ? 'KRA eTIMS CONTROL UNIT'
                          : 'KRA eTIMS VERIFICATION PENDING'}
                      </p>
                      {receipt.kraFiscal.status === 'FISCALIZED' ? (
                        <>
                          {receipt.kraFiscal.cuInvoiceNumber && (
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">CU Inv No</span>
                              <span className="font-semibold text-foreground break-all text-right">
                                {receipt.kraFiscal.cuInvoiceNumber}
                              </span>
                            </div>
                          )}
                          {receipt.kraFiscal.sdcId && (
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">SDC ID</span>
                              <span className="text-foreground text-right">{receipt.kraFiscal.sdcId}</span>
                            </div>
                          )}
                          {receipt.kraFiscal.mrcNo && (
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">MRC No</span>
                              <span className="text-foreground text-right">{receipt.kraFiscal.mrcNo}</span>
                            </div>
                          )}
                          {receipt.kraFiscal.receiptSignature && (
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">Signature</span>
                              <span className="text-foreground break-all text-right">
                                {receipt.kraFiscal.receiptSignature}
                              </span>
                            </div>
                          )}
                          {(receipt.kraFiscal.verificationUrl || receipt.kraFiscal.qrCodePayload) && (
                            <div className="flex flex-col items-center gap-1 pt-2">
                              <div className="p-1.5 bg-white border border-border rounded-[1px]">
                                <QRCodeSVG
                                  value={
                                    receipt.kraFiscal.verificationUrl ||
                                    receipt.kraFiscal.qrCodePayload ||
                                    `https://verify.scace-pos.local/r/${encodeURIComponent(receipt.receiptNumber)}`
                                  }
                                  size={74}
                                />
                              </div>
                              <span className="text-[9px] text-muted-foreground">
                                Verify on KRA eTIMS
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="text-center text-muted-foreground">
                          Queued ({receipt.kraFiscal.status}) for KRA sync
                        </p>
                      )}
                    </div>
                  )}

                  {settings.receiptShowQrCode &&
                    !(
                      receipt.kraFiscal?.status === 'FISCALIZED' &&
                      (receipt.kraFiscal.verificationUrl || receipt.kraFiscal.qrCodePayload)
                    ) && (
                      <div className="receipt-block flex flex-col items-center gap-1 pt-2.5">
                        <div className="p-1.5 bg-white border border-border rounded-[1px]">
                          <QRCodeSVG
                            value={`https://verify.scace-pos.local/r/${encodeURIComponent(receipt.receiptNumber)}`}
                            size={68}
                          />
                        </div>
                      </div>
                    )}
                </>
              )}

              {zReport && (
                <div className="receipt-block space-y-1.5">
                  <div className="flex justify-between">
                    <span>Paid Sales</span>
                    <span>{zReport.totalSalesCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Refunded</span>
                    <span>{zReport.refundedCount}</span>
                  </div>
                  <div className="flex justify-between border-t border-dashed border-border pt-1.5">
                    <span>Mobile Total</span>
                    <span>{formatKsh(zReport.mpesaTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cash Total</span>
                    <span>{formatKsh(zReport.cashTotal)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-xs border-t border-border pt-1.5">
                    <span>GROSS SALES</span>
                    <span>{formatKsh(zReport.grossSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Opening Float</span>
                    <span>{formatKsh(zReport.openingFloat)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>EXPECTED DRAWER</span>
                    <span>{formatKsh(zReport.expectedDrawerBalance)}</span>
                  </div>
                </div>
              )}

              <div className="receipt-block text-center text-muted-foreground mt-3 pt-2 border-t border-dashed border-border space-y-1">
                <p className="text-foreground font-medium">
                  {settings.receiptFooterMessage?.trim() || 'Thank you for your business'}
                </p>
                {settings.receiptPromoLine?.trim() && (
                  <p className="text-[10px] leading-snug break-words">{settings.receiptPromoLine}</p>
                )}
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="print-slip-chrome p-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {onNativePrint && (
            <Button
              type="button"
              variant="secondary"
              disabled={printingNative}
              onClick={() => void handleNativePrint()}
            >
              {printingNative ? 'Sending...' : 'Send ESC/POS'}
            </Button>
          )}
          <Button type="button" onClick={handleBrowserPrint}>
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print {paperWidth} Slip</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
