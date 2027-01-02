import { useEffect, useMemo, useState } from 'react';
import { PackagePlus } from 'lucide-react';
import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { cn } from '@/src/lib/utils';
import type {
  NewStockRequest,
  Product,
  ScaceBranchInfo,
  ShiftSession,
} from '@/src/types/pos';

interface RequestStockSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  shift: ShiftSession;
  locations?: ScaceBranchInfo[];
  activeLocationId?: string | null;
  initialSku?: string;
  nextRequestSeq: number;
  onSubmit: (req: NewStockRequest) => Promise<void>;
}

function defaultNeededByDate(): string {
  return new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
}

export function RequestStockSheet({
  open,
  onOpenChange,
  products,
  shift,
  locations = [],
  activeLocationId = null,
  initialSku,
  nextRequestSeq,
  onSubmit,
}: RequestStockSheetProps) {
  const physicalProducts = useMemo(
    () => products.filter((p) => !p.isService),
    [products],
  );

  const sourceBranches = useMemo(
    () => locations.filter((l) => l.id !== activeLocationId),
    [locations, activeLocationId],
  );

  const defaultSku = useMemo(() => {
    if (initialSku && physicalProducts.some((p) => p.sku === initialSku)) {
      return initialSku;
    }
    return physicalProducts[0]?.sku ?? '';
  }, [initialSku, physicalProducts]);

  const [priority, setPriority] = useState<'Standard' | 'Urgent'>('Urgent');
  const [requestId, setRequestId] = useState(`REQ-${3108 + nextRequestSeq}`);
  const [sourceLocationId, setSourceLocationId] = useState(sourceBranches[0]?.id ?? '');
  const [sourceWarehouseFallback, setSourceWarehouseFallback] = useState('Central Warehouse');
  const [sku, setSku] = useState(defaultSku);
  const [quantity, setQuantity] = useState('12');
  const [neededBy, setNeededBy] = useState(defaultNeededByDate);
  const [requestedBy, setRequestedBy] = useState(shift.cashierName);
  const [notes, setNotes] = useState(
    `Low floor stock on ${shift.registerName}; restock requested for ${shift.branchName}.`,
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setRequestId(`REQ-${3108 + nextRequestSeq}`);
      setSku(defaultSku);
      setRequestedBy(shift.cashierName);
      setNeededBy(defaultNeededByDate());
      setSourceLocationId((prev) =>
        prev && sourceBranches.some((b) => b.id === prev) ? prev : (sourceBranches[0]?.id ?? ''),
      );
      setError('');
    }
  }, [open, nextRequestSeq, defaultSku, shift.cashierName, sourceBranches]);

  const selectedProduct = useMemo(
    () => physicalProducts.find((p) => p.sku === sku) ?? physicalProducts[0],
    [physicalProducts, sku],
  );

  const selectedSourceBranch = useMemo(
    () => sourceBranches.find((b) => b.id === sourceLocationId) ?? sourceBranches[0] ?? null,
    [sourceBranches, sourceLocationId],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const qtyNum = Number.parseInt(quantity, 10);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Enter a valid replenishment quantity greater than 0.');
      return;
    }
    if (!selectedProduct) {
      setError('Select a catalog item to request.');
      return;
    }
    if (locations.length > 0 && !selectedSourceBranch) {
      setError('No secondary branch is available to source stock from.');
      return;
    }

    const sourceLabel = selectedSourceBranch
      ? selectedSourceBranch.code
        ? `${selectedSourceBranch.code} · ${selectedSourceBranch.name}`
        : selectedSourceBranch.name
      : sourceWarehouseFallback.trim() || 'Central Warehouse';

    setSubmitting(true);
    try {
      await onSubmit({
        requestId,
        priority,
        sourceWarehouse: sourceLabel,
        fromLocationId: selectedSourceBranch?.id,
        itemId: selectedProduct.id,
        sku: selectedProduct.sku,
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
                {sourceBranches.length > 0 ? (
                  <Select
                    value={sourceLocationId}
                    onValueChange={(v) => v !== null && setSourceLocationId(v)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select source branch...">
                        {(() => {
                          const loc = sourceBranches.find((l) => l.id === sourceLocationId);
                          return loc ? (loc.code ? `${loc.code} · ${loc.name}` : loc.name) : undefined;
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {sourceBranches.map((loc) => {
                        const avail =
                          selectedProduct?.locationStocks?.find((s) => s.locationId === loc.id)
                            ?.availableQty ?? 0;
                        return (
                          <SelectItem key={loc.id} value={loc.id}>
                            {loc.code ? `${loc.code} · ${loc.name}` : loc.name} ({avail} in stock)
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                ) : locations.length > 0 ? (
                  <Input
                    value="No secondary branch configured"
                    readOnly
                    className="h-8 text-xs bg-surface-low text-muted-foreground"
                  />
                ) : (
                  <Input
                    value={sourceWarehouseFallback}
                    onChange={(e) => setSourceWarehouseFallback(e.target.value)}
                    className="h-8 text-xs"
                    required
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <Label className="text-xs text-muted-foreground">Requested Item / SKU</Label>
                <Select value={sku} onValueChange={(v) => v !== null && setSku(v)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Select catalog item...">
                      {(() => {
                        const p = physicalProducts.find((prod) => prod.sku === sku);
                        return p ? `${p.sku} · ${p.name}` : undefined;
                      })()}
                    </SelectValue>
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
          <Button
            type="submit"
            form="request-stock-form"
            size="sm"
            disabled={submitting || (locations.length > 0 && sourceBranches.length === 0)}
          >
            <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? 'Submitting...' : 'Submit Stock Request'}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
