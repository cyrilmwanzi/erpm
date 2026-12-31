import { useMemo, useState } from 'react';
import { ClipboardList, PackagePlus, SlidersHorizontal } from 'lucide-react';
import { Button } from '@scace/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@scace/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { cn, formatKsh } from '@/src/lib/utils';
import type {
  Customer,
  NewPreorderRequest,
  Preorder,
  Product,
  ProductAddon,
  RecordPreorderPaymentRequest,
  ScaceAddonGroup,
  UpdatePreorderRequest,
} from '@/src/types/pos';
import { PreorderCreateSheet } from './PreorderCreateSheet';
import { PreorderDetailSheet } from './PreorderDetailSheet';

interface PreordersPanelProps {
  preorders: Preorder[];
  customers: Customer[];
  products: Product[];
  searchQuery: string;
  requireFullPaymentForPickup?: boolean;
  onLoadItemAddons?: (
    itemId: string,
  ) => Promise<{ addonGroups: ScaceAddonGroup[]; addons: ProductAddon[] }>;
  onCreateCustomer?: (input: {
    name: string;
    phone?: string;
    email?: string;
    accountType: 'Retail' | 'Corporate';
  }) => Promise<Customer>;
  onCreatePreorder: (req: NewPreorderRequest) => Promise<void>;
  onUpdatePreorder: (req: UpdatePreorderRequest) => Promise<void>;
  onRecordPayment: (req: RecordPreorderPaymentRequest) => Promise<void>;
  onSendToProduction?: (preorder: Preorder) => Promise<void>;
  onCompletePickup?: (preorder: Preorder) => Promise<void>;
}

type StatusFilter = 'All' | 'Pending' | 'In Production' | 'Ready for Pickup' | 'Completed';

export function PreordersPanel({
  preorders,
  customers,
  products,
  searchQuery,
  requireFullPaymentForPickup = true,
  onLoadItemAddons,
  onCreateCustomer,
  onCreatePreorder,
  onUpdatePreorder,
  onRecordPayment,
  onSendToProduction,
  onCompletePickup,
}: PreordersPanelProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPreorderId, setSelectedPreorderId] = useState<string | null>(null);

  const selectedPreorder = useMemo(
    () => preorders.find((p) => p.id === selectedPreorderId) ?? null,
    [preorders, selectedPreorderId],
  );

  const summary = useMemo(() => {
    const active = preorders.filter(
      (p) => p.status !== 'Completed' && p.status !== 'Cancelled',
    ).length;
    const pending = preorders.filter((p) => p.status === 'Pending').length;
    const inProd = preorders.filter((p) => p.status === 'In Production').length;
    const ready = preorders.filter((p) => p.status === 'Ready for Pickup').length;
    const completed = preorders.filter((p) => p.status === 'Completed').length;
    const depositsCollected = preorders
      .filter((p) => p.status !== 'Cancelled')
      .reduce((sum, p) => sum + p.depositPaid, 0);
    const balanceDue = preorders
      .filter((p) => p.status !== 'Cancelled')
      .reduce((sum, p) => sum + p.balanceDue, 0);
    return {
      all: preorders.length,
      active,
      pending,
      inProd,
      ready,
      completed,
      depositsCollected,
      balanceDue,
    };
  }, [preorders]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return preorders.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.orderNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.specifications.toLowerCase().includes(q) ||
        p.dimensions.toLowerCase().includes(q) ||
        p.items.some((item) => item.name.toLowerCase().includes(q))
      );
    });
  }, [preorders, statusFilter, searchQuery]);

  const getStatusClass = (status: string) => {
    if (status === 'Ready for Pickup' || status === 'Completed') {
      return 'bg-success-container text-on-success-container';
    }
    if (status === 'In Production') {
      return 'bg-info-container text-on-info-container';
    }
    if (status === 'Cancelled') {
      return 'bg-surface-container text-muted-foreground';
    }
    return 'bg-warning-container text-on-warning-container';
  };

  return (
    <>
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="font-display text-2xl font-semibold text-foreground">
            Preorders &amp; Custom Orders
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {summary.active} active orders · {formatKsh(summary.depositsCollected)} deposits
            collected · {formatKsh(summary.balanceDue)} balance due
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
          <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Preorder / Custom Order</span>
        </Button>
      </div>

      <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
        <TabsList>
          <TabsTrigger value="All">All Orders ({summary.all})</TabsTrigger>
          <TabsTrigger value="Pending">Pending ({summary.pending})</TabsTrigger>
          <TabsTrigger value="In Production">In Production ({summary.inProd})</TabsTrigger>
          <TabsTrigger value="Ready for Pickup">Ready ({summary.ready})</TabsTrigger>
          <TabsTrigger value="Completed">Completed ({summary.completed})</TabsTrigger>
        </TabsList>
      </Tabs>

      {preorders.length === 0 ? (
        <div className="rounded-md border border-dashed border-border bg-card p-12 flex flex-col items-center justify-center text-center">
          <ClipboardList className="w-8 h-8 text-muted-foreground mb-2" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">No customer preorders recorded</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-md">
            Create a preorder or custom fabricated order for any customer to track custom
            dimensions, specifications, due dates, and deposit balances.
          </p>
          <Button type="button" size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
            <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create First Preorder</span>
          </Button>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>ORDER #</TableHead>
              <TableHead>CUSTOMER</TableHead>
              <TableHead>TYPE</TableHead>
              <TableHead>CUSTOM SPECS &amp; DIMENSIONS</TableHead>
              <TableHead>DUE DATE</TableHead>
              <TableHead className="text-right">TOTAL</TableHead>
              <TableHead className="text-right">DEPOSIT / BALANCE</TableHead>
              <TableHead>STATUS</TableHead>
              <TableHead className="text-right">ACTION</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-xs text-muted-foreground">
                  No preorders or custom orders match the active filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((order) => (
                <TableRow
                  key={order.id}
                  onClick={() => setSelectedPreorderId(order.id)}
                  className="cursor-pointer"
                >
                  <TableCell>
                    <span className="font-mono-tabular text-xs font-medium text-foreground whitespace-nowrap">
                      {order.orderNumber}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13px] text-foreground truncate">
                        {order.customerName}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-muted-foreground">
                        {order.items.length} {order.items.length === 1 ? 'line' : 'lines'}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {order.orderType}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs text-foreground truncate">
                        {order.specifications || order.items[0]?.name || 'Standard order'}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-muted-foreground truncate">
                        {[
                          order.dimensions,
                          (() => {
                            const addonCount = order.items.reduce(
                              (sum, i) => sum + (i.addons?.length ?? 0),
                              0,
                            );
                            return addonCount > 0
                              ? `${addonCount} ${addonCount === 1 ? 'add-on' : 'add-ons'}`
                              : '';
                          })(),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono-tabular text-xs text-muted-foreground whitespace-nowrap">
                      {order.dueDate}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="text-[13px] text-foreground tabular-nums whitespace-nowrap">
                      {formatKsh(order.totalAmount)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-col items-end">
                      <span className="font-mono-tabular text-xs text-success tabular-nums whitespace-nowrap">
                        {formatKsh(order.depositPaid)} paid
                      </span>
                      <span
                        className={cn(
                          'font-mono-tabular text-[11px] tabular-nums whitespace-nowrap',
                          order.balanceDue > 0 ? 'text-warning font-medium' : 'text-muted-foreground',
                        )}
                      >
                        {order.balanceDue > 0
                          ? `${formatKsh(order.balanceDue)} due`
                          : 'Settled'}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                        getStatusClass(order.status),
                      )}
                    >
                      {order.status}
                    </span>
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedPreorderId(order.id)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                      <span>Customize / Pay</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      <PreorderCreateSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        customers={customers}
        products={products}
        onLoadItemAddons={onLoadItemAddons}
        onCreateCustomer={onCreateCustomer}
        onSubmit={onCreatePreorder}
      />

      <PreorderDetailSheet
        preorder={selectedPreorder}
        onOpenChange={(open) => {
          if (!open) setSelectedPreorderId(null);
        }}
        products={products}
        requireFullPaymentForPickup={requireFullPaymentForPickup}
        onSaveChanges={onUpdatePreorder}
        onRecordPayment={onRecordPayment}
        onSendToProduction={onSendToProduction}
        onCompletePickup={onCompletePickup}
      />
    </>
  );
}
