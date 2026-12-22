import { useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  Building2,
  CheckSquare,
  Loader2,
  Package,
  ReceiptText,
  Truck,
  Users,
  Workflow,
} from 'lucide-react';
import * as React from 'react';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { hasErpPermission } from '@/lib/permissions';
import { type CommandSearchResults, searchWorkspaceRecords } from '@/lib/workspace-api';

const EMPTY_RESULTS: CommandSearchResults = {
  items: [],
  orders: [],
  transfers: [],
  purchaseOrders: [],
  branches: [],
  staff: [],
  tasks: [],
};

export function CommandSearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { session, organization } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [results, setResults] = React.useState<CommandSearchResults>(EMPTY_RESULTS);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open || !isSessionAuthenticated(session) || !organization?.id) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void searchWorkspaceRecords(session, query, organization.id)
        .then((res) => {
          if (!cancelled) setResults(res);
        })
        .catch(() => {
          if (!cancelled) setResults(EMPTY_RESULTS);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, session, organization?.id]);

  const go = (to: string) => {
    onOpenChange(false);
    void navigate({ to });
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <Command shouldFilter={false} className="bg-popover text-popover-foreground">
        <CommandInput
          value={query}
          onValueChange={setQuery}
          placeholder="Search SKU, order, transfer, PO, branch, or staff..."
        />
        <CommandList className="max-h-[380px]">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              <span>Searching workspace...</span>
            </div>
          ) : null}
          <CommandEmpty>No matching Scace records found.</CommandEmpty>
          {results.items.length > 0 && (
            <CommandGroup heading="Catalog Items & Services">
              {results.items.map((item) => (
                <CommandItem
                  key={item.id}
                  value={item.id}
                  onSelect={() => go(item.isService ? `/services/${item.id}` : `/items/${item.id}`)}
                >
                  <Package className="mr-2 size-4 text-muted-foreground" />
                  <span className="font-mono text-xs text-muted-foreground mr-2">{item.sku}</span>
                  <span className="truncate font-medium">{item.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {(results.orders.length > 0 || results.transfers.length > 0) && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Orders & Transfers">
                {results.orders.map((order) => (
                  <CommandItem
                    key={order.id}
                    value={order.id}
                    onSelect={() => go(`/orders/${order.id}`)}
                  >
                    <ReceiptText className="mr-2 size-4 text-muted-foreground" />
                    <span className="font-mono text-xs text-muted-foreground mr-2">
                      {order.orderNumber}
                    </span>
                    <span className="truncate">{order.customerName}</span>
                  </CommandItem>
                ))}
                {results.transfers.map((trf) => (
                  <CommandItem
                    key={trf.id}
                    value={trf.id}
                    onSelect={() => go(`/manifests/${trf.id}`)}
                  >
                    <ArrowLeftRight className="mr-2 size-4 text-muted-foreground" />
                    <span className="font-mono text-xs text-muted-foreground mr-2">
                      {trf.transferNumber}
                    </span>
                    <span className="truncate">
                      {trf.from} → {trf.to}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
          {(results.purchaseOrders.length > 0 ||
            results.branches.length > 0 ||
            results.staff.length > 0 ||
            results.tasks.length > 0) && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Purchase Orders, Branches, Staff & Tasks">
                {results.purchaseOrders.map((po) => (
                  <CommandItem
                    key={po.id}
                    value={po.id}
                    onSelect={() => go(`/purchase-orders/${po.id}`)}
                  >
                    <Truck className="mr-2 size-4 text-muted-foreground" />
                    <span className="font-mono text-xs text-muted-foreground mr-2">
                      {po.poNumber}
                    </span>
                    <span className="truncate">
                      {po.supplierName} → {po.branchName}
                    </span>
                  </CommandItem>
                ))}
                {results.branches.map((branch) => (
                  <CommandItem
                    key={branch.id}
                    value={branch.id}
                    onSelect={() => go(`/branches/${branch.id}`)}
                  >
                    <Building2 className="mr-2 size-4 text-muted-foreground" />
                    <span className="font-mono text-xs text-muted-foreground mr-2">
                      {branch.code}
                    </span>
                    <span className="truncate">{branch.name}</span>
                  </CommandItem>
                ))}
                {results.staff.map((person) => (
                  <CommandItem
                    key={person.id}
                    value={person.id}
                    onSelect={() => go(`/staff/${person.id}`)}
                  >
                    <Users className="mr-2 size-4 text-muted-foreground" />
                    <span className="truncate">
                      {person.name} · {person.role}
                    </span>
                  </CommandItem>
                ))}
                {results.tasks.slice(0, 5).map((task) => (
                  <CommandItem key={task.id} value={task.id} onSelect={() => go('/tasks')}>
                    <CheckSquare className="mr-2 size-4 text-muted-foreground" />
                    <span className="font-mono text-xs text-muted-foreground mr-2">
                      {task.itemNumber}
                    </span>
                    <span className="truncate">{task.title}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
          {hasErpPermission(session, { workflow: ['read'] }) && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Automation & Settings">
                <CommandItem value="workflows" onSelect={() => go('/workflows')}>
                  <Workflow className="mr-2 size-4 text-muted-foreground" />
                  <span className="truncate font-medium">Workflows &amp; Automation</span>
                </CommandItem>
              </CommandGroup>
            </>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
