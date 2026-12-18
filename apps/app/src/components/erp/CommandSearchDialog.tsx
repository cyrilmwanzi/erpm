import { useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  Building2,
  CheckSquare,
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
import { useWorkspace } from '@/lib/store';

export function CommandSearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state } = useWorkspace();
  const navigate = useNavigate();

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

  const go = (to: string) => {
    onOpenChange(false);
    void navigate({ to });
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <Command className="bg-popover text-popover-foreground">
        <CommandInput placeholder="Search SKU, order ID, transfer, branch, or staff..." />
        <CommandList className="max-h-[380px]">
          <CommandEmpty>No matching Scace records found.</CommandEmpty>
          <CommandGroup heading="Catalog Items & Services">
            {state.items.map((item) => (
              <CommandItem
                key={item.id}
                value={`${item.id} ${item.sku} ${item.name} ${item.category}`}
                onSelect={() =>
                  go(item.type === 'service' ? `/services/${item.id}` : `/items/${item.id}`)
                }
              >
                <Package className="mr-2 size-4 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground mr-2">{item.id}</span>
                <span className="truncate font-medium">{item.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Orders & Transfers">
            {state.orders.map((order) => (
              <CommandItem
                key={order.id}
                value={`${order.id} ${order.customerName} ${order.status}`}
                onSelect={() => go(`/orders/${order.id}`)}
              >
                <ReceiptText className="mr-2 size-4 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground mr-2">{order.id}</span>
                <span className="truncate">{order.customerName}</span>
              </CommandItem>
            ))}
            {state.transfers.map((trf) => (
              <CommandItem
                key={trf.id}
                value={`${trf.id} ${trf.manifestId} ${trf.fromBranchId} ${trf.toBranchId}`}
                onSelect={() => go(`/manifests/${trf.manifestId}`)}
              >
                <ArrowLeftRight className="mr-2 size-4 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground mr-2">{trf.id}</span>
                <span className="truncate">
                  {trf.fromBranchId} → {trf.toBranchId}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Purchase Orders, Branches & Staff">
            {state.purchaseOrders.map((po) => (
              <CommandItem
                key={po.id}
                value={`${po.id} ${po.supplierId} ${po.branchId}`}
                onSelect={() => go(`/purchase-orders/${po.id}`)}
              >
                <Truck className="mr-2 size-4 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground mr-2">{po.id}</span>
                <span className="truncate">Inbound to {po.branchId}</span>
              </CommandItem>
            ))}
            {state.branches.map((branch) => (
              <CommandItem
                key={branch.id}
                value={`${branch.id} ${branch.name} ${branch.city}`}
                onSelect={() => go(`/branches/${branch.id}`)}
              >
                <Building2 className="mr-2 size-4 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground mr-2">{branch.id}</span>
                <span className="truncate">{branch.name}</span>
              </CommandItem>
            ))}
            {state.staff.map((person) => (
              <CommandItem
                key={person.id}
                value={`${person.id} ${person.name} ${person.role}`}
                onSelect={() => go(`/staff/${person.id}`)}
              >
                <Users className="mr-2 size-4 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground mr-2">{person.id}</span>
                <span className="truncate">
                  {person.name} · {person.role}
                </span>
              </CommandItem>
            ))}
            {state.tasks.slice(0, 5).map((task) => (
              <CommandItem
                key={task.id}
                value={`${task.id} ${task.title}`}
                onSelect={() => go('/tasks')}
              >
                <CheckSquare className="mr-2 size-4 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground mr-2">{task.id}</span>
                <span className="truncate">{task.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Automation & Settings">
            <CommandItem
              value="workflows automation policies schedules temporal rules"
              onSelect={() => go('/workflows')}
            >
              <Workflow className="mr-2 size-4 text-muted-foreground" />
              <span className="truncate font-medium">Workflows &amp; Automation</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
