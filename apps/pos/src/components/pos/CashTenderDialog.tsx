import { useEffect, useState } from 'react';
import { Banknote } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { cn, formatKsh, roundCurrency } from '@/src/lib/utils';

interface CashTenderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
  registerName: string;
  totalDue: number;
  onConfirm: (amountTendered: number) => Promise<void>;
}

export function CashTenderDialog({
  open,
  onOpenChange,
  orderNumber,
  registerName,
  totalDue,
  onConfirm,
}: CashTenderDialogProps) {
  const defaultSuggested = totalDue <= 650 && totalDue >= 600 ? 650 : Math.ceil(totalDue / 50) * 50;
  const [rawAmount, setRawAmount] = useState(defaultSuggested.toFixed(2));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      const nextDefault = totalDue <= 650 && totalDue >= 600 ? 650 : Math.ceil(totalDue / 50) * 50;
      setRawAmount(nextDefault.toFixed(2));
    }
  }, [open, totalDue]);

  const parsedAmount = Number(rawAmount.replace(/[^0-9.]/g, '')) || 0;
  const changeDue = roundCurrency(Math.max(0, parsedAmount - totalDue));
  const isSufficient = parsedAmount + 0.001 >= totalDue;

  const quickPresets = Array.from(
    new Set([
      roundCurrency(totalDue),
      Math.ceil(totalDue / 50) * 50,
      Math.ceil(totalDue / 100) * 100,
      Math.max(1000, Math.ceil(totalDue / 500) * 500),
    ]),
  ).slice(0, 4);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSufficient) return;
    setSubmitting(true);
    try {
      await onConfirm(parsedAmount);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cash Tender</DialogTitle>
          <DialogDescription>
            {orderNumber} · {registerName} Drawer
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          <div className="p-3 rounded border border-border bg-surface-low flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Amount Due</span>
            <span className="font-display text-[15px] font-semibold text-foreground tabular-nums">
              {formatKsh(totalDue)}
            </span>
          </div>

          <div>
            <Label htmlFor="cash-amount" className="block mb-1.5">
              Cash Amount Received (Ksh)
            </Label>
            <Input
              id="cash-amount"
              type="text"
              inputMode="decimal"
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value)}
              className="h-11 font-display text-lg font-semibold tabular-nums"
            />
            <div className="grid grid-cols-4 gap-2 mt-2">
              {quickPresets.map((preset) => {
                const selected = Math.abs(parsedAmount - preset) < 0.01;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRawAmount(preset.toFixed(2))}
                    className={cn(
                      'py-1.5 rounded border font-mono-tabular text-xs transition-colors cursor-pointer whitespace-nowrap',
                      selected
                        ? 'border-primary bg-card text-primary font-semibold'
                        : 'border-border bg-surface-low text-foreground hover:border-primary',
                    )}
                  >
                    {formatKsh(preset)}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={cn(
              'p-4 rounded border flex items-center justify-between',
              isSufficient
                ? 'border-border bg-success-container text-on-success-container'
                : 'border-destructive/40 bg-destructive/10 text-destructive',
            )}
          >
            <div>
              <p className="text-xs font-medium">
                {isSufficient ? 'Change Due to Customer' : 'Insufficient Cash Received'}
              </p>
              <p className="text-xs opacity-90">
                {isSufficient
                  ? 'Drawer opens automatically on confirm'
                  : `Short by ${formatKsh(totalDue - parsedAmount)}`}
              </p>
            </div>
            <span className="font-display text-lg font-semibold tabular-nums">
              {isSufficient ? formatKsh(changeDue) : formatKsh(0)}
            </span>
          </div>

          <DialogFooter className="-mx-6 -mb-6 mt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!isSufficient || submitting}>
              <Banknote className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Processing...' : 'Complete Cash Sale'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
