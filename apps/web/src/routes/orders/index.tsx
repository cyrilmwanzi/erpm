import { createFileRoute, Link } from '@tanstack/react-router';
import { Plus, Search } from 'lucide-react';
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
import { calculateOrderTotals, formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { OrderStatus } from '@/types/erp';

export const Route = createFileRoute('/orders/')({
  component: OrdersListPage,
});

function OrdersListPage() {
  const { state } = useWorkspace();
  const [statusFilter, setStatusFilter] = React.useState<'All' | OrderStatus>('All');
  const [query, setQuery] = React.useState('');

  const scoped = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.orders.filter((o) => {
      if (state.activeBranchId !== 'ALL' && o.branchId !== state.activeBranchId) return false;
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return `${o.id} ${o.customerName} ${o.channel} ${o.branchId}`.toLowerCase().includes(q);
    });
  }, [state.orders, state.activeBranchId, statusFilter, query]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Orders & Fulfillment</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Wholesale B2B allocations, flagship POS receipts, and online dispatch queues
          </p>
        </div>
        <Button
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
          render={<Link to="/orders/new" />}
        >
          <Plus className="size-3.5" />
          <span>Create Order</span>
        </Button>
      </div>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'All' | OrderStatus)}
          >
            <TabsList aria-label="Order fulfillment status">
              {(['All', 'Pending', 'Processing', 'Shipped', 'Fulfilled'] as const).map((tab) => {
                const branchOrders = state.orders.filter(
                  (o) => state.activeBranchId === 'ALL' || o.branchId === state.activeBranchId,
                );
                const count =
                  tab === 'All'
                    ? branchOrders.length
                    : branchOrders.filter((o) => o.status === tab).length;
                return (
                  <TabsTrigger key={tab} value={tab}>
                    <span>{tab}</span>
                    <TabBadge>{count}</TabBadge>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
          <div className="relative w-full sm:w-72">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order ID, customer, channel..."
              className="pl-8 h-8 text-xs rounded-[4px]"
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Order ID</TableHead>
              <TableHead className="text-[11px] uppercase">Customer</TableHead>
              <TableHead className="text-[11px] uppercase">Channel</TableHead>
              <TableHead className="text-[11px] uppercase">Branch</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Units</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Total</TableHead>
              <TableHead className="text-[11px] uppercase">Due Date</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {scoped.map((order) => {
              const totals = calculateOrderTotals(
                order.items,
                order.shippingFee,
                order.taxRate,
                order.discountAmount ?? 0,
              );
              const units = order.items.reduce((s, l) => s + l.quantity, 0);
              return (
                <TableRow key={order.id}>
                  <TableCell className="font-mono text-xs">
                    <Link
                      to="/orders/$orderId"
                      params={{ orderId: order.id }}
                      className="text-primary font-semibold hover:underline"
                    >
                      {order.id}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/orders/$orderId"
                      params={{ orderId: order.id }}
                      className="text-xs font-medium text-foreground hover:text-primary"
                    >
                      {order.customerName}
                    </Link>
                    <div className="text-[11px] text-muted-foreground">{order.customerEmail}</div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{order.channel}</TableCell>
                  <TableCell className="font-mono text-xs">{order.branchId}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {units}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatCurrency(totals.total, state.settings.currency)}
                  </TableCell>
                  <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                    {order.dueDate}
                  </TableCell>
                  <TableCell>
                    <StatusBadge label={order.status} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
