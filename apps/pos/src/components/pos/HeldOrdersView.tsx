import { ArrowLeft, PauseCircle, Trash2 } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { formatKsh } from '@/src/lib/utils';
import type { HeldOrder, ShiftSession } from '@/src/types/pos';

interface HeldOrdersViewProps {
  shift: ShiftSession;
  heldOrders: HeldOrder[];
  onBackToRegister: () => void;
  onResumeOrder: (heldId: string) => Promise<void>;
  onDiscardOrder: (heldId: string) => Promise<void>;
}

export function HeldOrdersView({
  shift,
  heldOrders,
  onBackToRegister,
  onResumeOrder,
  onDiscardOrder,
}: HeldOrdersViewProps) {
  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">Held Orders &amp; Parked Carts</h1>
          <span className="font-mono-tabular text-xs px-2 py-0.5 rounded bg-surface-container text-muted-foreground">
            {shift.branchName} · {shift.registerName.replace('Register ', 'Reg ')}
          </span>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onBackToRegister}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Register</span>
        </Button>
      </header>

      <main className="flex-1 p-6 flex flex-col gap-4 overflow-y-auto">
        <div>
          <h2 className="font-display text-2xl font-semibold text-foreground">
            Parked Sales on {shift.registerName}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {heldOrders.length} held {heldOrders.length === 1 ? 'order' : 'orders'} · Stock reservations stay active until shift close
          </p>
        </div>

        {heldOrders.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-card p-12 flex flex-col items-center justify-center text-center">
            <PauseCircle className="w-8 h-8 text-muted-foreground mb-2" />
            <p className="text-sm font-medium text-foreground">No parked orders right now</p>
            <p className="text-xs text-muted-foreground mt-1">
              Use Hold Sale on the register cart to park an active order for later.
            </p>
            <Button type="button" size="sm" className="mt-4" onClick={onBackToRegister}>
              Return to Register
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
            {heldOrders.map((order) => (
              <article
                key={order.id}
                className="h-full bg-card border border-border rounded-md p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between border-b border-border pb-2.5 gap-2">
                    <div className="min-w-0">
                      <span className="font-mono-tabular text-xs text-muted-foreground">
                        {order.orderNumber}
                      </span>
                      <h3 className="font-display text-[15px] font-semibold text-foreground mt-0.5 truncate">
                        {order.customerName}
                      </h3>
                    </div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-warning-container text-on-warning-container text-[11px] font-medium shrink-0">
                      {order.parkedAt}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    {order.items.map((item, idx) => (
                      <div key={`${item.lineKey || item.productId}-${idx}`} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs text-foreground block truncate">
                            {item.quantity}× {item.name}
                          </span>
                          {(item.variantLabel || (item.addons && item.addons.length > 0)) && (
                            <span className="text-[10px] text-muted-foreground block truncate pl-2">
                              {[
                                item.variantLabel,
                                item.addons && item.addons.length > 0
                                  ? item.addons.map((a) => `+ ${a.name}`).join(', ')
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                        </div>
                        <span className="font-mono-tabular text-xs text-muted-foreground shrink-0">
                          {formatKsh(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-border flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Cart Total</span>
                    <span className="font-display text-[15px] font-semibold text-foreground tabular-nums">
                      {formatKsh(order.totalAmount)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1"
                      onClick={() => onResumeOrder(order.id)}
                    >
                      Resume Sale
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Discard held order ${order.orderNumber}`}
                      onClick={() => onDiscardOrder(order.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
