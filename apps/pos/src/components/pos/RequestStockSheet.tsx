import { useEffect, useMemo, useState } from 'react';
import { PackagePlus } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/src/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/src/components/ui/sheet';
import { cn } from '@/src/lib/utils';
import type { NewStockRequest, Product, ShiftSession } from '@/src/types/pos';

interface RequestStockSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  shift: ShiftSession;
  initialSku?: string;
  nextRequestSeq: number;
  onSubmit: (req: NewStockRequest) => Promise<void>;
}

export function RequestStockSheet({
  open,
  onOpenChange,
  products,
  shift,
  initialSku,
  nextRequestSeq,
  onSubmit,
}: RequestStockSheetProps) {
  const physicalProducts = useMemo(
    () => products.filter((p) => !p.isService),
    [products],
  );

  const defaultSku = useMemo(() => {
    if (initialSku && physicalProducts.some((p) => p.sku === initialSku)) {
      return initialSku;
    }
    return physicalProducts.find((p) => p.sku === 'SKU-7804')?.sku ?? physicalProducts[0]?.sku ?? '';
  }, [initialSku, physicalProducts]);

  const [priority, setPriority] = useState<'Standard' | 'Urgent'>('Urgent');
  const [requestId, setRequestId] = useState(`REQ-${3108 + nextRequestSeq}`);
  const [sourceWarehouse, setSourceWarehouse] = useState('WH-02 Austin Center');
  const [sku, setSku] = useState(defaultSku);
  const [quantity, setQuantity] = useState('12');
  const [neededBy, setNeededBy] = useState('2026-11-28');
  const [requestedBy, setRequestedBy] = useState(shift.cashierName);
  const [notes, setNotes] = useState(
    `Low floor stock on ${shift.registerName}; urgent restock needed before weekend.`,
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setRequestId(`REQ-${3108 + nextRequestSeq}`);
      setSku(defaultSku);
      setRequestedBy(shift.cashierName);
      setError('');
    }
  }, [open, nextRequestSeq, defaultSku, shift.cashierName]);

  const selectedProduct = useMemo(
    () => physicalProducts.find((p) => p.sku === sku) ?? physicalProducts[0],
    [physicalProducts, sku],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const qtyNum = Number.parseInt(quantity, 10);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Enter a valid replenishment quantity greater than 0.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        requestId,
        priority,
        sourceWarehouse,
        sku,
        quantity: qtyNum,
        neededBy,
        requestedBy,
        notes,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit stock request');
    } finally {
      setSubmitting(false);
    }
  };

  const stockBadge = selectedProduct
    ? selectedProduct.stockCount <= 0
      ? { label: '0 units · Out of Stock', cls: 'bg-destructive/15 text-destructive' }
      : selectedProduct.stockCount <= 10
        ? { label: `${selectedProduct.stockCount} units · Low Stock`, cls: 'bg-warning-container text-on-warning-container' }
        : { label: `${selectedProduct.stockCount} units · In Stock`, cls: 'bg-success-container text-on-success-container' }
    : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[500px]">
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <SheetHeader>
            <SheetTitle>Request Replenishment Stock</SheetTitle>
            <SheetDescription>
              Submit a branch transfer request to {shift.branchName}
            </SheetDescription>
          </SheetHeader>

          <form
            id="request-stock-form"
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto p-6 flex flex-col gap-4"
          >
            <div>
              <Label className="block text-xs text-muted-foreground mb-2">Priority Level</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPriority('Standard')}
                  className={cn(
                    'flex items-center gap-2 p-2.5 rounded border text-left text-xs font-medium cursor-pointer transition-colors',
                    priority === 'Standard'
                      ? 'border-primary bg-surface-low text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span
                    className={cn(
                      'w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0',
                      priority === 'Standard' ? 'border-primary' : 'border-muted-foreground',
                    )}
                  >
                    {priority === 'Standard' && <span className="w-2 h-2 rounded-full bg-primary" />}
                  </span>
                  <span>Standard (2–3 Days)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('Urgent')}
                  className={cn(
                    'flex items-center gap-2 p-2.5 rounded border text-left text-xs font-medium cursor-pointer transition-colors',
                    priority === 'Urgent'
                      ? 'border-primary bg-surface-low text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span
                    className={cn(
                      'w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0',
                      priority === 'Urgent' ? 'border-primary' : 'border-muted-foreground',
                    )}
                  >
                    {priority === 'Urgent' && <span className="w-2 h-2 rounded-full bg-primary" />}
                  </span>
                  <span>Urgent (Same-Day)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1 space-y-1">
                <Label htmlFor="req-id" className="text-xs text-muted-foreground">
                  Request ID
                </Label>
                <Input
                  id="req-id"
                  value={requestId}
                  onChange={(e) => setRequestId(e.target.value)}
                  className="h-8 text-xs font-mono-tabular"
                  required
                />
              </div>
              <div className="col-span-2 space-y-1">
                <Label className="text-xs text-muted-foreground">Source Warehouse / Branch</Label>
                <Select value={sourceWarehouse} onValueChange={setSourceWarehouse}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WH-02 Austin Center">
                      WH-02 Austin Center ({selectedProduct?.whStock ?? 0} in stock)
                    </SelectItem>
                    <SelectItem value="HQ-01 Manhattan">
                      HQ-01 Manhattan ({selectedProduct?.hqStock ?? 0} in stock)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <Label className="text-xs text-muted-foreground">Requested Item / SKU</Label>
                <Select value={sku} onValueChange={setSku}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {physicalProducts.map((p) => (
                      <SelectItem key={p.id} value={p.sku}>
                        {p.sku} · {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-1 space-y-1">
                <Label htmlFor="req-qty" className="text-xs text-muted-foreground">
                  Quantity
                </Label>
                <Input
                  id="req-qty"
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="h-8 text-xs font-mono-tabular tabular-nums"
                  required
                />
              </div>
            </div>

            {stockBadge && (
              <div className="p-3 rounded border border-border bg-surface-low flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Current On-Hand at {shift.branchName}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                    stockBadge.cls,
                  )}
                >
                  {stockBadge.label}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="req-date" className="text-xs text-muted-foreground">
                  Needed By
                </Label>
                <Input
                  id="req-date"
                  type="date"
                  value={neededBy}
                  onChange={(e) => setNeededBy(e.target.value)}
                  className="h-8 text-xs font-mono-tabular"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="req-by" className="text-xs text-muted-foreground">
                  Requested By
                </Label>
                <Input
                  id="req-by"
                  value={requestedBy}
                  onChange={(e) => setRequestedBy(e.target.value)}
                  className="h-8 text-xs"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="req-notes" className="text-xs text-muted-foreground">
                Notes for Warehouse
              </Label>
              <textarea
                id="req-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded border border-input bg-card text-xs text-foreground py-2 px-3 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {error && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                {error}
              </p>
            )}
          </form>
        </div>

        <SheetFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="request-stock-form" size="sm" disabled={submitting}>
            <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? 'Submitting...' : 'Submit Stock Request'}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
