import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Paperclip,
  Search,
  Truck,
} from 'lucide-react';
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
import type { DeliveryOrder, ShiftSession } from '@/src/types/pos';

interface DeliveriesViewProps {
  shift: ShiftSession;
  deliveries: DeliveryOrder[];
  onBackToRegister: () => void;
  onInspectDelivery: (deliveryId: string) => void;
  onQuickAcceptDelivery: (order: DeliveryOrder) => Promise<void>;
}

type DeliveryStatusFilter =
  | 'All'
  | 'Pending QC Sign-Off'
  | 'Discrepancy Flagged'
  | 'Posted to Branch';

export function DeliveriesView({
  shift,
  deliveries,
  onBackToRegister,
  onInspectDelivery,
  onQuickAcceptDelivery,
}: DeliveriesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeliveryStatusFilter>('All');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let flagged = 0;
    let posted = 0;
    for (const d of deliveries) {
      if (d.status === 'Posted to Branch') posted += 1;
      else if (d.status === 'Discrepancy Flagged') flagged += 1;
      else pending += 1;
    }
    return { all: deliveries.length, pending, flagged, posted };
  }, [deliveries]);

  const filteredDeliveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.poNumber.toLowerCase().includes(q) ||
        d.grnNumber.toLowerCase().includes(q) ||
        d.supplierName.toLowerCase().includes(q) ||
        d.batchRef.toLowerCase().includes(q)
      );
    });
  }, [deliveries, statusFilter, searchQuery]);

  const handleQuickAccept = async (order: DeliveryOrder) => {
    setAcceptingId(order.id);
    try {
      await onQuickAcceptDelivery(order);
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">Supplier Deliveries</h1>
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
              placeholder="Search PO, GRN, or supplier..."
              className="h-8 pl-8 text-xs bg-surface-low focus:bg-card"
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onBackToRegister}>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Register</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 p-6 flex flex-col gap-5 overflow-y-auto">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-display text-2xl font-semibold text-foreground">
              Incoming Receiving Queue
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Inspect deliveries, upload delivery notes or damage photos, and post accepted units to{' '}
              {shift.branchName}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="font-mono-tabular">
              {counts.pending + counts.flagged} awaiting sign-off
            </span>
          </div>
        </div>

        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as DeliveryStatusFilter)}
        >
          <TabsList>
            <TabsTrigger value="All">All Deliveries ({counts.all})</TabsTrigger>
            <TabsTrigger value="Pending QC Sign-Off">Pending QC ({counts.pending})</TabsTrigger>
            <TabsTrigger value="Discrepancy Flagged">
              Discrepancy Flagged ({counts.flagged})
            </TabsTrigger>
            <TabsTrigger value="Posted to Branch">Posted ({counts.posted})</TabsTrigger>
          </TabsList>
        </Tabs>

        {filteredDeliveries.length === 0 ? (
          <div className="min-h-[260px] rounded-md border border-dashed border-border bg-card flex flex-col items-center justify-center p-8 text-center">
            <Truck className="w-8 h-8 text-muted-foreground mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No matching deliveries</p>
            <p className="text-xs text-muted-foreground mt-1">
              Clear your search filter or switch tabs to review other shipments.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>PO / GRN</TableHead>
                <TableHead>SUPPLIER</TableHead>
                <TableHead>DELIVERED</TableHead>
                <TableHead className="text-right">UNITS / SKUS</TableHead>
                <TableHead className="text-right">ACCEPTED VALUE</TableHead>
                <TableHead className="text-center">DOCS</TableHead>
                <TableHead>STATUS</TableHead>
                <TableHead className="text-right">ACTION</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDeliveries.map((del) => {
                const totalUnits = del.lines.reduce((acc, l) => acc + l.deliveredQty, 0);
                const acceptedVal = del.lines.reduce(
                  (acc, l) => acc + l.passedQty * l.unitPrice,
                  0,
                );
                const isPosted = del.status === 'Posted to Branch';
                const attCount = del.attachmentsCount ?? 0;

                return (
                  <TableRow key={del.id}>
                    <TableCell>
                      <p className="font-mono-tabular text-xs font-semibold text-foreground">
                        {del.poNumber}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-muted-foreground">
                        {del.grnNumber}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="text-[13px] font-medium text-foreground">{del.supplierName}</p>
                      <p className="font-mono-tabular text-[11px] text-muted-foreground">
                        Batch {del.batchRef}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono-tabular text-xs text-muted-foreground">
                        {del.deliveredAt}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono-tabular text-xs text-foreground tabular-nums">
                        {totalUnits} units · {del.lines.length} SKUs
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono-tabular text-xs font-medium text-foreground tabular-nums">
                        {formatKsh(acceptedVal)}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-xs text-muted-foreground">
                        <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{attCount}</span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                          isPosted
                            ? 'bg-success-container text-on-success-container'
                            : del.status === 'Discrepancy Flagged'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-info-container text-on-info-container',
                        )}
                      >
                        {del.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onInspectDelivery(del.id)}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isPosted ? 'View QC' : 'Inspect & QC'}</span>
                        </Button>
                        {!isPosted && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={acceptingId === del.id}
                            onClick={() => void handleQuickAccept(del)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Accept Delivery</span>
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </main>
    </div>
  );
}
