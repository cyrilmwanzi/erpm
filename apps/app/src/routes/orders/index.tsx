import { createFileRoute, Link } from '@tanstack/react-router';
import { Loader2, Plus, RefreshCw, Search } from 'lucide-react';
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
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency } from '@/lib/erp-logic';
import { type ErpOrderView, fetchOrdersListData, getApiErrorMessage } from '@/lib/orders-api';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { OrderStatus } from '@/types/erp';

export const Route = createFileRoute('/orders/')({
  component: OrdersListPage,
});

export function OrdersListPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();

  const canCreateOrder = hasErpPermission(session, { order: ['create'] });

  const [orders, setOrders] = React.useState<ErpOrderView[]>([]);
  const [currency, setCurrency] = React.useState<string>(state.settings.currency || 'USD');
  const [branchesById, setBranchesById] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [statusFilter, setStatusFilter] = React.useState<'All' | OrderStatus>('All');
  const [query, setQuery] = React.useState('');

  const loadOrders = React.useCallback(async () => {
    if (!isSessionAuthenticated(session) || !organization?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchOrdersListData(session, organization.id, {
        locationId: state.activeBranchId,
      });
      setOrders(data.orders);
      setCurrency(data.currency || state.settings.currency || 'USD');
      const branchMap: Record<string, string> = {};
      for (const b of data.branches) {
        branchMap[b.id] = b.code ?? b.name;
      }
      setBranchesById(branchMap);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, state.activeBranchId, state.settings.currency]);

  React.useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const scoped = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return `${o.orderNumber} ${o.customerName} ${o.channel} ${branchesById[o.branchId] ?? o.branchId}`
        .toLowerCase()
        .includes(q);
    });
  }, [orders, statusFilter, query, branchesById]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Orders & Fulfillment</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Wholesale B2B allocations, POS checkouts, and customer dispatch queues
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadOrders()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canCreateOrder && (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              render={<Link to="/orders/new" />}
            >
              <Plus className="size-3.5" />
              <span>Create Order</span>
            </Button>
          )}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-[6px] border border-status-error/30 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <Button variant="outline" size="xs" onClick={() => void loadOrders()}>
            Retry
          </Button>
        </div>
      ) : null}

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'All' | OrderStatus)}
          >
            <TabsList aria-label="Order fulfillment status">
              {(['All', 'Pending', 'Processing', 'Shipped', 'Fulfilled', 'Cancelled'] as const).map(
                (tab) => {
                  const count =
                    tab === 'All' ? orders.length : orders.filter((o) => o.status === tab).length;
                  return (
                    <TabsTrigger key={tab} value={tab}>
                      <span>{tab}</span>
                      <TabBadge>{count}</TabBadge>
                    </TabsTrigger>
                  );
                },
              )}
            </TabsList>
          </Tabs>
          <div className="relative w-full sm:w-72">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order #, customer, channel..."
              className="pl-8 h-8 text-xs rounded-[4px]"
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Order #</TableHead>
              <TableHead className="text-[11px] uppercase">Customer</TableHead>
              <TableHead className="text-[11px] uppercase">Channel</TableHead>
              <TableHead className="text-[11px] uppercase">Branch</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Units</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Total</TableHead>
              <TableHead className="text-[11px] uppercase">Date</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Loading orders...
                  </span>
                </TableCell>
              </TableRow>
            ) : scoped.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  No orders found for the current filters.
                </TableCell>
              </TableRow>
            ) : (
              scoped.map((order) => {
                const units = order.items.reduce((s, l) => s + l.quantity, 0);
                return (
                  <TableRow key={order.id}>
                    <TableCell className="font-mono text-xs">
                      <Link
                        to="/orders/$orderId"
                        params={{ orderId: order.id }}
                        className="text-primary font-semibold hover:underline"
                      >
                        {order.orderNumber}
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
                    <TableCell className="font-mono text-xs">
                      {branchesById[order.branchId] ?? order.branchId}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {units}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(order.totalCents / 100, order.currency || currency)}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                      {order.dueDate}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={order.status} />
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
