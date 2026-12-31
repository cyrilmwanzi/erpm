import { useMemo, useState } from 'react';
import { AlertTriangle, FileText, PauseCircle, Printer, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@scace/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@scace/ui/select';
import { cn, formatKsh, roundCurrency } from '@/src/lib/utils';
import type {
  Customer,
  NewPreorderRequest,
  Preorder,
  PrintJob,
  Product,
  Receipt,
  ReceiptRefundLineInput,
  RecordPreorderPaymentRequest,
  ShiftSession,
  UpdatePreorderRequest,
} from '@/src/types/pos';
import { PreordersPanel } from './PreordersPanel';

interface ReceiptsViewProps {
  shift: ShiftSession;
  receipts: Receipt[];
  preorders?: Preorder[];
  customers?: Customer[];
  products?: Product[];
  printJobs?: PrintJob[];
  heldCount: number;
  requireManagerPin: boolean;
  onOpenHeldOrders: () => void;
  onReprintReceipt: (receipt: Receipt) => Promise<void>;
  onRefundReceipt: (
    receiptId: string,
    managerPin?: string,
    options?: {
      reason?: string;
      refundMethod?: 'ORIGINAL' | 'CASH' | 'MPESA_MANUAL' | 'AIRTEL_MONEY' | 'CARD';
      lines?: ReceiptRefundLineInput[];
    },
  ) => Promise<void>;
  onPrintZReport: () => Promise<void>;
  onCreatePreorder?: (req: NewPreorderRequest) => Promise<void>;
  onCreateCustomer?: (input: {
    name: string;
    phone?: string;
    email?: string;
    accountType: 'Retail' | 'Corporate';
  }) => Promise<Customer>;
  onUpdatePreorder?: (req: UpdatePreorderRequest) => Promise<void>;
  onRecordPreorderPayment?: (req: RecordPreorderPaymentRequest) => Promise<void>;
  onSendPreorderToProduction?: (preorder: Preorder) => Promise<void>;
  onCompletePreorderPickup?: (preorder: Preorder) => Promise<void>;
  onLoadItemAddons?: (
    itemId: string,
  ) => Promise<{ addonGroups: import('@/src/types/pos').ScaceAddonGroup[]; addons: import('@/src/types/pos').ProductAddon[] }>;
  requireFullPaymentForPickup?: boolean;
  onRetryPrintJob?: (jobId: string) => Promise<void>;
  onOpenSlipForJob?: (job: PrintJob) => void;
  onDismissPrintJob?: (jobId: string) => Promise<void>;
}

type OrdersViewMode = 'receipts' | 'preorders';
type TenderFilter = 'All' | 'Mobile' | 'Cash';

export function ReceiptsView({
  shift,
  receipts,
  preorders = [],
  customers = [],
  products = [],
  printJobs = [],
  heldCount,
  requireManagerPin: _requireManagerPin,
  onOpenHeldOrders,
  onReprintReceipt,
  onRefundReceipt,
  onPrintZReport,
  onCreatePreorder,
  onCreateCustomer,
  onUpdatePreorder,
  onRecordPreorderPayment,
  onSendPreorderToProduction,
  onCompletePreorderPickup,
  onLoadItemAddons,
  requireFullPaymentForPickup = true,
  onRetryPrintJob,
  onOpenSlipForJob,
  onDismissPrintJob,
}: ReceiptsViewProps) {
  const [viewMode, setViewMode] = useState<OrdersViewMode>('receipts');
  const [searchQuery, setSearchQuery] = useState('');
  const [tenderFilter, setTenderFilter] = useState<TenderFilter>('All');
  const [refundTarget, setRefundTarget] = useState<Receipt | null>(null);
  const [refundMode, setRefundMode] = useState<'full' | 'partial'>('full');
  const [refundReason, setRefundReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<
    'ORIGINAL' | 'CASH' | 'MPESA_MANUAL' | 'AIRTEL_MONEY' | 'CARD'
  >('ORIGINAL');
  const [lineSelections, setLineSelections] = useState<
    Record<string, { qty: number; disposition: 'RESTOCK' | 'DAMAGED' }>
  >({});
  const [managerPin, setManagerPin] = useState('');
  const [refundError, setRefundError] = useState('');
  const [refunding, setRefunding] = useState(false);

  const previouslyRefundedByKey = useMemo(() => {
    const map = new Map<string, number>();
    if (!refundTarget?.refunds) return map;
    for (const rf of refundTarget.refunds) {
      for (const l of rf.lines) {
        if (l.orderLineId) {
          map.set(l.orderLineId, (map.get(l.orderLineId) ?? 0) + l.quantity);
        }
        if (l.sku) {
          map.set(`sku:${l.sku}`, (map.get(`sku:${l.sku}`) ?? 0) + l.quantity);
        }
      }
    }
    return map;
  }, [refundTarget]);

  const getLineKey = (item: Receipt['items'][number], idx: number) =>
    item.orderLineId || `${item.sku || item.productId}-${idx}`;

  const getRemainingQty = (item: Receipt['items'][number]) => {
    const prev =
      (item.orderLineId ? previouslyRefundedByKey.get(item.orderLineId) : undefined) ??
      (item.sku ? previouslyRefundedByKey.get(`sku:${item.sku}`) : undefined) ??
      0;
    return Math.max(0, item.quantity - prev);
  };

  const estimatedRefundAmount = useMemo(() => {
    if (!refundTarget) return 0;
    const remainingTotal = Math.max(
      0,
      roundCurrency(refundTarget.totalAmount - (refundTarget.refundedAmount ?? 0)),
    );
    if (refundMode === 'full') return remainingTotal;
    const sum = refundTarget.items.reduce((acc, item, idx) => {
      const key = getLineKey(item, idx);
      const sel = lineSelections[key];
      if (!sel || sel.qty <= 0 || item.quantity <= 0) return acc;
      return acc + roundCurrency((item.lineTotal * sel.qty) / item.quantity);
    }, 0);
    return Math.min(remainingTotal, roundCurrency(sum));
  }, [refundTarget, refundMode, lineSelections]);

  const counts = useMemo(() => {
    const all = receipts.length;
    const mobile = receipts.filter((r) => r.tenderMethod.includes('M-Pesa') || r.tenderMethod.includes('Airtel')).length;
    const cash = receipts.filter((r) => r.tenderMethod === 'Cash').length;
    const gross = receipts
      .filter((r) => r.status !== 'Refunded')
      .reduce((acc, r) => acc + r.totalAmount, 0);
    return { all, mobile, cash, gross };
  }, [receipts]);

  const activePreordersCount = useMemo(
    () => preorders.filter((p) => p.status !== 'Completed' && p.status !== 'Cancelled').length,
    [preorders],
  );

  const failedPrintJobs = useMemo(
    () => printJobs.filter((job) => job.status === 'failed'),
    [printJobs],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      const tenderOk =
        tenderFilter === 'All' ||
        (tenderFilter === 'Mobile' && (r.tenderMethod.includes('M-Pesa') || r.tenderMethod.includes('Airtel'))) ||
        (tenderFilter === 'Cash' && r.tenderMethod === 'Cash');
      if (!tenderOk) return false;
      if (!q) return true;
      return (
        r.receiptNumber.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        (r.paymentCode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [receipts, tenderFilter, searchQuery]);

  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setRefundError('');
    if (managerPin.trim().length < 4) {
      setRefundError('Manager PIN (4+ digits) is required to authorize this refund.');
      return;
    }
    let selectedLines: ReceiptRefundLineInput[] | undefined;
    if (refundMode === 'partial') {
      const built: ReceiptRefundLineInput[] = [];
      refundTarget.items.forEach((item, idx) => {
        const key = getLineKey(item, idx);
        const sel = lineSelections[key];
        if (!sel || sel.qty <= 0) return;
        built.push({
          ...(item.orderLineId ? { orderLineId: item.orderLineId } : {}),
          ...(item.sku ? { sku: item.sku } : {}),
          quantity: sel.qty,
          disposition: sel.disposition,
        });
      });
      if (built.length === 0) {
        setRefundError('Select at least one item quantity to refund.');
        return;
      }
      selectedLines = built;
    }
    setRefunding(true);
    try {
      await onRefundReceipt(
        refundTarget.id,
        managerPin.trim() || undefined,
        {
          reason: refundReason.trim() || undefined,
          refundMethod,
          ...(selectedLines ? { lines: selectedLines } : {}),
        },
      );
      setRefundTarget(null);
      setManagerPin('');
      setRefundReason('');
      setLineSelections({});
      setRefundMode('full');
    } catch (err) {
      setRefundError(err instanceof Error ? err.message : 'Refund failed');
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">Receipts &amp; Orders</h1>
          <span className="font-mono-tabular text-xs px-2 py-0.5 rounded bg-surface-container text-muted-foreground">
            {shift.branchName} · {shift.registerName.replace('Register ', 'Reg ')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search
              className="w-4 h-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                viewMode === 'preorders'
                  ? 'Search order #, customer, or spec...'
                  : 'Search receipt # or customer...'
              }
              className="h-8 pl-8 text-xs bg-surface-low focus:bg-card"
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onOpenHeldOrders}>
            <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Held Orders ({heldCount})</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 p-6 flex flex-col gap-4 overflow-y-auto">
        <div className="border-b border-border pb-3 flex items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Orders view mode"
            className="inline-flex h-9 items-center justify-center rounded-md bg-muted p-1 text-muted-foreground"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'receipts'}
              onClick={() => setViewMode('receipts')}
              className={cn(
                'inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1 text-xs font-medium transition-all cursor-pointer',
                viewMode === 'receipts'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Receipts ({counts.all})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'preorders'}
              onClick={() => setViewMode('preorders')}
              className={cn(
                'inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1 text-xs font-medium transition-all cursor-pointer',
                viewMode === 'preorders'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Preorders &amp; Custom Orders ({activePreordersCount})
            </button>
          </div>
        </div>

        {viewMode === 'preorders' ? (
          <PreordersPanel
            preorders={preorders}
            customers={customers}
            products={products}
            searchQuery={searchQuery}
            requireFullPaymentForPickup={requireFullPaymentForPickup}
            onLoadItemAddons={onLoadItemAddons}
            onCreateCustomer={onCreateCustomer}
            onCreatePreorder={onCreatePreorder ?? (async () => undefined)}
            onUpdatePreorder={onUpdatePreorder ?? (async () => undefined)}
            onRecordPayment={onRecordPreorderPayment ?? (async () => undefined)}
            onSendToProduction={onSendPreorderToProduction}
            onCompletePickup={onCompletePreorderPickup}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="font-display text-2xl font-semibold text-foreground">
                  Completed Sales &amp; Receipts
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                  {counts.all} sales today · {formatKsh(counts.gross)} gross · Cash &amp; Mobile
                </p>
              </div>
              <Button type="button" size="sm" onClick={onPrintZReport}>
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Shift Z-Report</span>
              </Button>
            </div>

            {failedPrintJobs.length > 0 && (
              <section
                aria-label="Failed thermal print queue"
                className="rounded-md border border-warning/40 bg-warning-container/60 p-3 flex flex-col gap-2"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-on-warning-container">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {failedPrintJobs.length} failed thermal{' '}
                    {failedPrintJobs.length === 1 ? 'print job' : 'print jobs'} awaiting retry
                  </span>
                </div>
                <div className="divide-y divide-border/70 rounded border border-border bg-card">
                  {failedPrintJobs.map((job) => (
                    <div
                      key={job.id}
                      className="px-3 py-2 flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground">
                          <span className="font-mono-tabular">{job.referenceNumber}</span> ·{' '}
                          {job.jobType} ({job.paperWidth})
                        </p>
                        <p className="text-[11px] text-destructive truncate">
                          {job.lastError || 'Printer dispatch error'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onRetryPrintJob && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void onRetryPrintJob(job.id)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            <span>Retry</span>
                          </Button>
                        )}
                        {onOpenSlipForJob && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onOpenSlipForJob(job)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <Printer className="w-3 h-3" aria-hidden="true" />
                            <span>Open Slip</span>
                          </Button>
                        )}
                        {onDismissPrintJob && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void onDismissPrintJob(job.id)}
                            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                          >
                            Dismiss
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <Tabs value={tenderFilter} onValueChange={(v) => setTenderFilter(v as TenderFilter)}>
              <TabsList>
                <TabsTrigger value="All">All Receipts ({counts.all})</TabsTrigger>
                <TabsTrigger value="Cash">Cash ({counts.cash})</TabsTrigger>
                <TabsTrigger value="Mobile">Mobile ({counts.mobile})</TabsTrigger>
              </TabsList>
            </Tabs>

            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>RECEIPT #</TableHead>
                  <TableHead>TIME</TableHead>
                  <TableHead>CUSTOMER</TableHead>
                  <TableHead>ITEMS</TableHead>
                  <TableHead>TENDER</TableHead>
                  <TableHead className="text-right">TOTAL</TableHead>
                  <TableHead>STATUS</TableHead>
                  <TableHead className="text-right">ACTION</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-xs text-muted-foreground">
                      No receipts match the current filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((receipt) => {
                    const isMobile =
                      receipt.tenderMethod.includes('M-Pesa') ||
                      receipt.tenderMethod.includes('Airtel');
                    const isRefunded = receipt.status === 'Refunded';

                    return (
                      <TableRow key={receipt.id}>
                        <TableCell>
                          <span className="font-mono-tabular text-xs text-muted-foreground">
                            {receipt.receiptNumber}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono-tabular text-xs text-muted-foreground">
                            {receipt.timeLabel}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-[13px] text-foreground">{receipt.customerName}</span>
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <span className="font-mono-tabular text-xs text-muted-foreground block">
                              {receipt.itemCount} {receipt.itemCount === 1 ? 'item' : 'items'}
                            </span>
                            {receipt.items.some((i) => i.variantLabel || (i.addons && i.addons.length > 0)) && (
                              <span className="text-[11px] text-muted-foreground block truncate max-w-[180px]">
                                {receipt.items
                                  .filter((i) => i.variantLabel || (i.addons && i.addons.length > 0))
                                  .map((i) =>
                                    [
                                      i.variantLabel,
                                      i.addons && i.addons.length > 0
                                        ? `+${i.addons.length} addon${i.addons.length === 1 ? '' : 's'}`
                                        : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' '),
                                  )
                                  .join(' · ')}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-0.5">
                            <span
                              className={cn(
                                'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                                isMobile
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-surface-container text-muted-foreground',
                              )}
                            >
                              {receipt.tenderMethod}
                            </span>
                            {receipt.paymentCode && (
                              <span className="font-mono-tabular text-[11px] text-muted-foreground">
                                Code: {receipt.paymentCode}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="text-[13px] text-foreground tabular-nums whitespace-nowrap">
                            {formatKsh(receipt.totalAmount)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                              isRefunded || receipt.status === 'Partially Refunded'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-success-container text-on-success-container',
                            )}
                          >
                            {receipt.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onReprintReceipt(receipt)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              <Printer className="w-3 h-3" aria-hidden="true" />
                              <span>Reprint</span>
                            </Button>
                            {!isRefunded && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setRefundTarget(receipt);
                                  setRefundMode(receipt.status === 'Partially Refunded' ? 'partial' : 'full');
                                  setRefundReason('');
                                  setRefundMethod('ORIGINAL');
                                  const init: Record<string, { qty: number; disposition: 'RESTOCK' | 'DAMAGED' }> = {};
                                  receipt.items.forEach((item, idx) => {
                                    init[getLineKey(item, idx)] = { qty: 0, disposition: 'RESTOCK' };
                                  });
                                  setLineSelections(init);
                                  setManagerPin('');
                                  setRefundError('');
                                }}
                                className="h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                <span>{receipt.status === 'Partially Refunded' ? 'Refund More' : 'Refund'}</span>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </>
        )}
      </main>

      <Dialog open={refundTarget !== null} onOpenChange={(o) => !o && setRefundTarget(null)}>
        <DialogContent className="sm:max-w-lg p-4 gap-3">
          <DialogHeader className="gap-1">
            <DialogTitle>Authorize Refund</DialogTitle>
            <DialogDescription>
              {refundTarget?.receiptNumber} · {refundTarget ? formatKsh(refundTarget.totalAmount) : ''}
              {refundTarget?.refundedAmount ? ` (Already refunded ${formatKsh(refundTarget.refundedAmount)})` : ''}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmRefund} className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 max-h-[65vh] overflow-y-auto pr-0.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRefundMode('full')}
                className={cn(
                  'py-1.5 rounded text-xs font-medium cursor-pointer transition-colors',
                  refundMode === 'full'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                Full Remaining Refund
              </button>
              <button
                type="button"
                onClick={() => setRefundMode('partial')}
                className={cn(
                  'py-1.5 rounded text-xs font-medium cursor-pointer transition-colors',
                  refundMode === 'partial'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                Partial (Select Items)
              </button>
            </div>

            {refundMode === 'partial' && refundTarget && (
              <div className="border border-border rounded divide-y divide-border bg-surface-low max-h-56 overflow-y-auto">
                {refundTarget.items.map((item, idx) => {
                  const key = getLineKey(item, idx);
                  const remaining = getRemainingQty(item);
                  const sel = lineSelections[key] ?? { qty: 0, disposition: 'RESTOCK' as const };
                  return (
                    <div key={key} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground truncate">{item.name}</p>
                        <p className="text-[11px] text-muted-foreground font-mono-tabular">
                          {remaining} of {item.quantity} refundable · {formatKsh(item.unitPrice)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Input
                          type="number"
                          min="0"
                          max={remaining}
                          value={sel.qty}
                          disabled={remaining === 0}
                          onChange={(e) => {
                            const next = Math.max(0, Math.min(remaining, Math.floor(Number(e.target.value) || 0)));
                            setLineSelections((prev) => ({
                              ...prev,
                              [key]: { ...sel, qty: next },
                            }));
                          }}
                          aria-label={`Refund quantity for ${item.name}`}
                          className="h-7 w-14 text-xs font-mono-tabular px-2"
                        />
                        <button
                          type="button"
                          disabled={remaining === 0 || sel.qty === 0}
                          onClick={() =>
                            setLineSelections((prev) => ({
                              ...prev,
                              [key]: {
                                ...sel,
                                disposition: sel.disposition === 'RESTOCK' ? 'DAMAGED' : 'RESTOCK',
                              },
                            }))
                          }
                          className={cn(
                            'h-7 px-2 rounded text-[10px] font-medium cursor-pointer disabled:opacity-40',
                            sel.disposition === 'RESTOCK'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container',
                          )}
                        >
                          {sel.disposition === 'RESTOCK' ? 'Restock' : 'Damaged'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="refund-method">Refund Method</Label>
                <Select
                  value={refundMethod}
                  onValueChange={(v) => setRefundMethod(v as typeof refundMethod)}
                >
                  <SelectTrigger id="refund-method" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ORIGINAL">Original Tender</SelectItem>
                    <SelectItem value="CASH">Cash</SelectItem>
                    <SelectItem value="MPESA_MANUAL">M-Pesa</SelectItem>
                    <SelectItem value="AIRTEL_MONEY">Airtel Money</SelectItem>
                    <SelectItem value="CARD">Card</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Estimated Refund</Label>
                <div className="h-9 rounded border border-border bg-surface-low px-3 flex items-center font-mono-tabular text-sm font-semibold text-foreground">
                  {formatKsh(estimatedRefundAmount)}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="refund-reason">Reason (optional)</Label>
              <Input
                id="refund-reason"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="e.g. Damaged packaging, customer returned item"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manager-pin">Supervisor Approval PIN (required)</Label>
              <Input
                id="manager-pin"
                type="password"
                value={managerPin}
                onChange={(e) => setManagerPin(e.target.value)}
                placeholder="Enter Manager PIN"
                className="font-mono-tabular"
                required
              />
            </div>

            {refundError && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                {refundError}
              </p>
            )}

            </div>

            <DialogFooter className="p-3">
              <Button type="button" variant="outline" onClick={() => setRefundTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={refunding || estimatedRefundAmount <= 0}>
                {refunding
                  ? 'Refunding...'
                  : refundMode === 'partial'
                    ? `Refund ${formatKsh(estimatedRefundAmount)}`
                    : 'Confirm Full Refund'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
