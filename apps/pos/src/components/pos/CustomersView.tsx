import { useMemo, useState } from 'react';
import { ArrowLeft, Search, UserPlus } from 'lucide-react';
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
import { cn, formatKsh } from '@/src/lib/utils';
import type { Customer, NewCustomerRequest, ShiftSession } from '@/src/types/pos';
import { AddCustomerSheet } from './AddCustomerSheet';

interface CustomersViewProps {
  shift: ShiftSession;
  customers: Customer[];
  onBackToRegister: () => void;
  onAttachToCart: (customerName: string) => Promise<void>;
  onAddCustomer: (req: NewCustomerRequest) => Promise<void>;
}

type CustomerFilter = 'All' | 'Corporate' | 'Retail' | 'Balance Due';

export function CustomersView({
  shift,
  customers,
  onBackToRegister,
  onAttachToCart,
  onAddCustomer,
}: CustomersViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('All');
  const [sheetOpen, setSheetOpen] = useState(false);

  const isCorporateCustomer = (accountType: string) => {
    const normalized = accountType.trim().toLowerCase();
    return normalized === 'corporate' || normalized === 'business' || normalized === 'enterprise';
  };

  const counts = useMemo(() => {
    const all = customers.length;
    const corporate = customers.filter((c) => isCorporateCustomer(c.accountType)).length;
    const retail = customers.filter((c) => !isCorporateCustomer(c.accountType)).length;
    const balanceDue = customers.filter((c) => c.balanceDue > 0).length;
    const creditPool = customers.reduce((sum, c) => sum + c.creditLimit, 0);
    return { all, corporate, retail, balanceDue, creditPool };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      const corporate = isCorporateCustomer(c.accountType);
      const filterOk =
        filter === 'All' ||
        (filter === 'Corporate' && corporate) ||
        (filter === 'Retail' && !corporate) ||
        (filter === 'Balance Due' && c.balanceDue > 0);
      if (!filterOk) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.accountId.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [customers, filter, searchQuery]);

  const getTierBadgeClass = (tier: string) => {
    if (tier === 'Enterprise') return 'bg-violet-100 text-violet-900';
    if (tier === 'Corporate') return 'bg-info-container text-on-info-container';
    return 'bg-surface-container text-muted-foreground';
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">Customers &amp; Accounts</h1>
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
              placeholder="Search customer, phone, or ID..."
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
              Customer Directory
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
              {counts.all} active accounts · {formatKsh(counts.creditPool)} credit limit pool
            </p>
          </div>
          <Button type="button" size="sm" onClick={() => setSheetOpen(true)}>
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Customer</span>
          </Button>
        </div>

        <Tabs value={filter} onValueChange={(v) => setFilter(v as CustomerFilter)}>
          <TabsList>
            <TabsTrigger value="All">All Accounts ({counts.all})</TabsTrigger>
            <TabsTrigger value="Corporate">Corporate ({counts.corporate})</TabsTrigger>
            <TabsTrigger value="Retail">Retail ({counts.retail})</TabsTrigger>
            <TabsTrigger value="Balance Due">Balance Due ({counts.balanceDue})</TabsTrigger>
          </TabsList>
        </Tabs>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>ACCOUNT ID</TableHead>
              <TableHead>CUSTOMER NAME</TableHead>
              <TableHead>PHONE</TableHead>
              <TableHead>TIER</TableHead>
              <TableHead className="text-right">LIFETIME SPEND</TableHead>
              <TableHead className="text-right">BALANCE DUE</TableHead>
              <TableHead className="text-right">ACTION</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                  No customer accounts match the active filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((cust) => (
                <TableRow key={cust.id}>
                  <TableCell>
                    <span className="font-mono-tabular text-xs text-muted-foreground">
                      {cust.accountId}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-[13px] text-foreground">{cust.name}</span>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono-tabular text-xs text-muted-foreground whitespace-nowrap">
                      {cust.phone}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                        getTierBadgeClass(cust.priceTier),
                      )}
                    >
                      {cust.priceTier}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="text-[13px] text-foreground tabular-nums whitespace-nowrap">
                      {formatKsh(cust.lifetimeSpend)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <span
                      className={cn(
                        'font-mono-tabular text-xs tabular-nums whitespace-nowrap',
                        cust.balanceDue > 0 ? 'text-warning font-semibold' : 'text-muted-foreground',
                      )}
                    >
                      {formatKsh(cust.balanceDue)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onAttachToCart(cust.name)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      Attach to Cart
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </main>

      <AddCustomerSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        nextAccountSeq={customers.length}
        onSubmit={onAddCustomer}
      />
    </div>
  );
}
