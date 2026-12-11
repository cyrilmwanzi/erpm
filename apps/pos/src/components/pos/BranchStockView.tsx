import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, ClipboardCheck, PackagePlus, Search } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import {
  cn,
  formatKsh,
  getProductEffectiveStock,
  getProductPriceSummary,
} from '@/src/lib/utils';
import type {
  NewStockRequest,
  Product,
  ScaceBranchInfo,
  ScaceStockTransfer,
  ShiftSession,
  StockRequest,
} from '@/src/types/pos';
import { RequestStockSheet } from './RequestStockSheet';

interface BranchStockViewProps {
  shift: ShiftSession;
  products: Product[];
  stockRequests: StockRequest[];
  pendingDeliveriesCount: number;
  locations?: ScaceBranchInfo[];
  activeLocationId?: string | null;
  incomingTransfers?: ScaceStockTransfer[];
  onBackToRegister: () => void;
  onOpenDeliveries: () => void;
  onAddToSale: (productId: string) => Promise<void>;
  onSubmitStockRequest: (req: NewStockRequest) => Promise<void>;
  onReceiveTransfer?: (transfer: ScaceStockTransfer) => Promise<void>;
}

type StockFilter = 'All' | 'In Stock' | 'Low Stock' | 'Out of Stock';

export function BranchStockView({
  shift,
  products,
  stockRequests,
  pendingDeliveriesCount,
  locations = [],
  activeLocationId = null,
  incomingTransfers = [],
  onBackToRegister,
  onOpenDeliveries,
  onAddToSale,
  onSubmitStockRequest,
  onReceiveTransfer,
}: BranchStockViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('All');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedSku, setSelectedSku] = useState<string | undefined>(undefined);
  const [receivingTransferId, setReceivingTransferId] = useState<string | null>(null);

  const activeBranch = useMemo(
    () => locations.find((l) => l.id === activeLocationId) ?? null,
    [locations, activeLocationId],
  );

  const secondaryBranches = useMemo(
    () => locations.filter((l) => l.id !== activeLocationId).slice(0, 2),
    [locations, activeLocationId],
  );

  const counts = useMemo(() => {
    const all = products.length;
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const p of products) {
      const effectiveStock = getProductEffectiveStock(p);
      if (p.isService || effectiveStock > 10) inStock += 1;
      else if (effectiveStock > 0) lowStock += 1;
      else outOfStock += 1;
    }
    return { all, inStock, lowStock, outOfStock };
  }, [products]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const effectiveStock = getProductEffectiveStock(p);
      const statusOk =
        stockFilter === 'All' ||
        (stockFilter === 'In Stock' && (p.isService || effectiveStock > 10)) ||
        (stockFilter === 'Low Stock' && !p.isService && effectiveStock > 0 && effectiveStock <= 10) ||
        (stockFilter === 'Out of Stock' && !p.isService && effectiveStock <= 0);
      if (!statusOk) return false;
      if (!q) return true;
      const baseMatch =
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q);
      if (baseMatch) return true;
      return Boolean(
        p.variants?.some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            v.barcode.toLowerCase().includes(q) ||
            v.label.toLowerCase().includes(q),
        ),
      );
    });
  }, [products, stockFilter, searchQuery]);

  const openRequestForSku = (sku?: string) => {
    setSelectedSku(sku);
    setSheetOpen(true);
  };

  const handleReceive = async (transfer: ScaceStockTransfer) => {
    if (!onReceiveTransfer) return;
    setReceivingTransferId(transfer.id);
    try {
      await onReceiveTransfer(transfer);
    } finally {
      setReceivingTransferId(null);
    }
  };

  const activeBranchHeader = `${(activeBranch?.code || activeBranch?.name || shift.branchName).toUpperCase()} (HERE)`;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">Branch Stock Lookup</h1>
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
              placeholder="Scan SKU or search item..."
              className="h-8 pl-8 text-xs bg-surface-low focus:bg-card"
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onBackToRegister}>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Register</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 p-6 flex flex-col gap-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-display text-2xl font-semibold text-foreground">
              Live Inventory Across Branches
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {shift.branchName} on-hand counts &amp; nearby branch availability
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onOpenDeliveries}>
              <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Receive Deliveries{pendingDeliveriesCount > 0 ? ` (${pendingDeliveriesCount})` : ''}
              </span>
            </Button>
            <Button type="button" size="sm" onClick={() => openRequestForSku()}>
              <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Request Stock</span>
            </Button>
          </div>
        </div>

        <Tabs value={stockFilter} onValueChange={(v) => setStockFilter(v as StockFilter)}>
          <TabsList>
            <TabsTrigger value="All">All SKUs ({counts.all})</TabsTrigger>
            <TabsTrigger value="In Stock">In Stock ({counts.inStock})</TabsTrigger>
            <TabsTrigger value="Low Stock">Low Stock ({counts.lowStock})</TabsTrigger>
            <TabsTrigger value="Out of Stock">Out of Stock ({counts.outOfStock})</TabsTrigger>
          </TabsList>
        </Tabs>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>SKU</TableHead>
              <TableHead>ITEM NAME</TableHead>
              <TableHead className="text-right">PRICE</TableHead>
              <TableHead className="text-right">{activeBranchHeader}</TableHead>
              {secondaryBranches.map((loc) => (
                <TableHead key={loc.id} className="text-right">
                  {(loc.code || loc.name).toUpperCase()}
                </TableHead>
              ))}
              <TableHead>STATUS</TableHead>
              <TableHead className="text-right">ACTION</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6 + secondaryBranches.length}
                  className="text-center py-8 text-xs text-muted-foreground"
                >
                  No SKUs match the active filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((product) => {
                const effectiveStock = getProductEffectiveStock(product);
                const priceSummary = getProductPriceSummary(product);
                const isOut = !product.isService && effectiveStock <= 0;
                const isLow = !product.isService && effectiveStock > 0 && effectiveStock <= 10;

                return (
                  <TableRow key={product.id}>
                    <TableCell>
                      <span className="font-mono-tabular text-xs text-muted-foreground">
                        {product.sku}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="min-w-0">
                        <span className="text-[13px] text-foreground block">{product.name}</span>
                        {product.variants && product.variants.length > 0 && (
                          <span className="text-[11px] text-muted-foreground block">
                            {product.variants
                              .map((v) => `${v.label}: ${v.stockCount}`)
                              .join(' · ')}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="text-[13px] text-foreground tabular-nums whitespace-nowrap">
                        {priceSummary.hasRange
                          ? `From ${formatKsh(priceSummary.minPrice)}`
                          : formatKsh(priceSummary.minPrice)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span
                        className={cn(
                          'font-mono-tabular text-xs',
                          isOut
                            ? 'text-destructive font-semibold'
                            : isLow
                              ? 'text-warning font-semibold'
                              : 'text-foreground',
                        )}
                      >
                        {product.isService ? '—' : effectiveStock}
                      </span>
                    </TableCell>
                    {secondaryBranches.map((loc, idx) => {
                      const locStock =
                        product.locationStocks?.find((s) => s.locationId === loc.id)?.availableQty ??
                        (idx === 0
                          ? product.variants?.length
                            ? product.variants.reduce((sum, v) => sum + v.hqStock, 0)
                            : product.hqStock
                          : product.variants?.length
                            ? product.variants.reduce((sum, v) => sum + v.whStock, 0)
                            : product.whStock);
                      return (
                        <TableCell key={loc.id} className="text-right">
                          <span className="font-mono-tabular text-xs text-muted-foreground">
                            {product.isService ? '—' : locStock}
                          </span>
                        </TableCell>
                      );
                    })}
                    <TableCell>
                      {product.isService ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-info-container text-on-info-container text-[11px] font-medium whitespace-nowrap">
                          Service
                        </span>
                      ) : isOut ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-destructive/15 text-destructive text-[11px] font-medium whitespace-nowrap">
                          Out of Stock
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-warning-container text-on-warning-container text-[11px] font-medium whitespace-nowrap">
                          Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-success-container text-on-success-container text-[11px] font-medium whitespace-nowrap">
                          In Stock
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {isOut ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openRequestForSku(product.sku)}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          Request Stock
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onAddToSale(product.id)}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          Add to Sale
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {incomingTransfers.length > 0 && (
          <section className="pt-2 flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Incoming Branch Transfers ({incomingTransfers.length})
            </h3>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>TRANSFER #</TableHead>
                  <TableHead>FROM BRANCH</TableHead>
                  <TableHead>ITEMS</TableHead>
                  <TableHead>PRIORITY</TableHead>
                  <TableHead>STATUS</TableHead>
                  <TableHead className="text-right">ACTION</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {incomingTransfers.map((transfer) => {
                  const statusUpper = transfer.status.toUpperCase();
                  const canReceive =
                    Boolean(onReceiveTransfer) &&
                    (statusUpper === 'IN_TRANSIT' ||
                      statusUpper === 'DISPATCHED' ||
                      statusUpper === 'PARTIALLY_RECEIVED' ||
                      statusUpper === 'APPROVED');
                  const totalUnits = transfer.lines.reduce(
                    (sum, line) => sum + (line.dispatchedQty ?? line.quantity),
                    0,
                  );

                  return (
                    <TableRow key={transfer.id}>
                      <TableCell>
                        <span className="font-mono-tabular text-xs font-medium text-foreground">
                          {transfer.transferNumber}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">
                          {transfer.fromLocationName}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-foreground">
                          {transfer.lines.length} SKUs · {totalUnits} units
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">{transfer.priority}</span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-info-container text-on-info-container text-[11px] font-medium whitespace-nowrap">
                          {transfer.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        {canReceive ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={receivingTransferId === transfer.id}
                            onClick={() => void handleReceive(transfer)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {receivingTransferId === transfer.id
                                ? 'Receiving...'
                                : 'Receive Transfer'}
                            </span>
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </section>
        )}

        {stockRequests.length > 0 && (
          <section className="pt-2 flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent Replenishment Requests ({stockRequests.length})
            </h3>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>REQUEST ID</TableHead>
                  <TableHead>SKU &amp; ITEM</TableHead>
                  <TableHead>SOURCE</TableHead>
                  <TableHead className="text-right">QTY</TableHead>
                  <TableHead>PRIORITY</TableHead>
                  <TableHead>NEEDED BY</TableHead>
                  <TableHead>STATUS</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stockRequests.map((req) => (
                  <TableRow key={req.id}>
                    <TableCell>
                      <span className="font-mono-tabular text-xs text-muted-foreground">
                        {req.requestId}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-medium text-foreground">
                        {req.sku} · {req.productName}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground">{req.sourceWarehouse}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono-tabular text-xs text-foreground">
                        {req.quantity}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                          req.priority === 'Urgent'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-surface-container text-muted-foreground',
                        )}
                      >
                        {req.priority}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono-tabular text-xs text-muted-foreground">
                        {req.neededBy}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-info-container text-on-info-container text-[11px] font-medium whitespace-nowrap">
                        {req.status}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        )}
      </main>

      <RequestStockSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        products={products}
        shift={shift}
        locations={locations}
        activeLocationId={activeLocationId}
        initialSku={selectedSku}
        nextRequestSeq={stockRequests.length}
        onSubmit={onSubmitStockRequest}
      />
    </div>
  );
}
