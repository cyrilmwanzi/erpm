import { createFileRoute, Link } from '@tanstack/react-router';
import { PackageCheck, Plus, Search } from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { POStatus } from '@/types/erp';

export const Route = createFileRoute('/reception')({
  component: GoodsReceptionPage,
});

function GoodsReceptionPage() {
  const { state } = useWorkspace();
  const [statusFilter, setStatusFilter] = React.useState<'All' | POStatus>('All');
  const [query, setQuery] = React.useState('');

  const scoped = React.useMemo(
    () =>
      state.purchaseOrders.filter(
        (po) => state.activeBranchId === 'ALL' || po.branchId === state.activeBranchId,
      ),
    [state.purchaseOrders, state.activeBranchId],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped.filter((po) => {
      if (statusFilter !== 'All' && po.status !== statusFilter) return false;
      if (!q) return true;
      const sup = state.suppliers.find((s) => s.id === po.supplierId);
      return `${po.id} ${sup?.name ?? ''} ${po.branchId} ${po.dockBay}`.toLowerCase().includes(q);
    });
  }, [scoped, statusFilter, query, state.suppliers]);

  const pendingPoCount = scoped.filter(
    (p) => p.status === 'Ordered' || p.status === 'Partial',
  ).length;
  const awaitingUnits = scoped.reduce(
    (sum, p) => sum + p.items.reduce((s, l) => s + Math.max(0, l.orderedQty - l.receivedQty), 0),
    0,
  );
  const qaHoldCount = scoped.filter((p) => p.status === 'QA Hold' || p.status === 'Partial').length;
  const receivedCount = scoped.filter((p) => p.status === 'Received').length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">
            Goods Reception & Purchase Orders
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Inbound supplier dock arrivals, partial check-ins, and procurement ledger
          </p>
        </div>
        <Button
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
          render={<Link to="/purchase-orders/new" />}
        >
          <Plus className="size-3.5" />
          <span>Create Purchase Order</span>
        </Button>
      </div>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Pending Inbound POs</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{pendingPoCount}</span>
          <span className="text-[11px] text-muted-foreground">Awaiting full dock clearance</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Units Awaiting Check-In</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {awaitingUnits.toLocaleString()}
          </span>
          <span className="text-[11px] text-muted-foreground">Scheduled across dock bays</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Partial / QA Hold</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-warning-fg">
            {qaHoldCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Requires follow-up inspection</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Received This Cycle</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {receivedCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Put away into branch bins</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as 'All' | POStatus)}
          className="w-full gap-0"
        >
          <TabsList variant="line" className="px-4 bg-card">
            {(['All', 'Ordered', 'Partial', 'QA Hold', 'Received'] as const).map((tab) => {
              const count =
                tab === 'All' ? scoped.length : scoped.filter((p) => p.status === tab).length;
              return (
                <TabsTrigger key={tab} value={tab}>
                  <span>{tab}</span>
                  <TabBadge>{count}</TabBadge>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="p-3.5 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search PO #, supplier, dock bay..."
              className="pl-8 h-8 text-xs rounded-[4px] bg-card"
            />
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {filtered.length} purchase orders
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">PO Number</TableHead>
              <TableHead className="text-[11px] uppercase">Supplier</TableHead>
              <TableHead className="text-[11px] uppercase">Destination</TableHead>
              <TableHead className="text-[11px] uppercase">Dock Bay</TableHead>
              <TableHead className="text-[11px] uppercase">Expected</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Received / Ordered</TableHead>
              <TableHead className="text-[11px] uppercase text-right">PO Value</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-xs text-muted-foreground">
                  No purchase orders match the active filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((po) => {
                const sup = state.suppliers.find((s) => s.id === po.supplierId);
                const ordered = po.items.reduce((s, l) => s + l.orderedQty, 0);
                const received = po.items.reduce((s, l) => s + l.receivedQty, 0);
                const totalCost = po.items.reduce((s, l) => s + l.orderedQty * l.unitCost, 0);
                return (
                  <TableRow key={po.id}>
                    <TableCell className="font-mono text-xs">
                      <Link
                        to="/purchase-orders/$poId"
                        params={{ poId: po.id }}
                        className="text-primary font-semibold hover:underline"
                      >
                        {po.id}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {sup ? (
                        <Link
                          to="/suppliers/$supplierId"
                          params={{ supplierId: sup.id }}
                          className="hover:text-primary hover:underline"
                        >
                          {sup.name}
                        </Link>
                      ) : (
                        po.supplierId
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{po.branchId}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{po.dockBay}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {po.expectedDate}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {received} / {ordered}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(totalCost, state.settings.currency)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={po.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="xs"
                        variant={po.status === 'Received' ? 'outline' : 'default'}
                        className="rounded-[4px] gap-1 text-[11px]"
                        render={<Link to="/purchase-orders/$poId" params={{ poId: po.id }} />}
                      >
                        <PackageCheck className="size-3" />
                        <span>{po.status === 'Received' ? 'Inspect' : 'Receive Goods'}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
