import { useEffect, useState, type FormEvent } from 'react';
import { Banknote, CreditCard, Plus, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@scace/ui/select';
import { cn, formatKsh, roundCurrency } from '@/src/lib/utils';
import type { PosPaymentChannel, PosSplitTenderInput } from '@/src/types/pos';

interface SplitTenderRow {
  id: string;
  channel: PosPaymentChannel;
  amount: string;
  cashTendered: string;
  reference: string;
  phoneNumber: string;
}

const CHANNEL_OPTIONS: Array<{ value: PosPaymentChannel; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'MPESA_STK', label: 'M-Pesa STK' },
  { value: 'MPESA_MANUAL', label: 'M-Pesa Manual' },
  { value: 'AIRTEL_MONEY', label: 'Airtel Money' },
  { value: 'CARD', label: 'Card' },
];

interface SplitPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
  totalDue: number;
  defaultPhone?: string;
  mpesaEnabled?: boolean;
  requiresManagerPin?: boolean;
  initialManagerPin?: string;
  onConfirm: (tenders: PosSplitTenderInput[], managerPin?: string) => Promise<void>;
}

export function SplitPaymentDialog({
  open,
  onOpenChange,
  orderNumber,
  totalDue,
  defaultPhone = '',
  mpesaEnabled = true,
  requiresManagerPin = false,
  initialManagerPin = '',
  onConfirm,
}: SplitPaymentDialogProps) {
  const [rows, setRows] = useState<SplitTenderRow[]>([]);
  const [managerPin, setManagerPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const half = roundCurrency(totalDue / 2);
    const rest = roundCurrency(totalDue - half);
    setRows([
      {
        id: 't-1',
        channel: 'CASH',
        amount: String(half),
        cashTendered: String(half),
        reference: '',
        phoneNumber: '',
      },
      {
        id: 't-2',
        channel: 'MPESA_MANUAL',
        amount: String(rest),
        cashTendered: '',
        reference: '',
        phoneNumber: defaultPhone,
      },
    ]);
    setManagerPin(initialManagerPin);
    setError('');
  }, [open, totalDue, defaultPhone, initialManagerPin]);

  const allocatedTotal = roundCurrency(
    rows.reduce((sum, r) => {
      const val = Number(r.amount);
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0),
  );
  const remaining = roundCurrency(totalDue - allocatedTotal);
  const isBalanced = Math.abs(remaining) < 0.01;
  const stkRow = rows.find((r) => r.channel === 'MPESA_STK');
  const stkCount = rows.filter((r) => r.channel === 'MPESA_STK').length;
  const stkAmount = stkRow ? roundCurrency(Number(stkRow.amount) || 0) : 0;

  const applySplitPreset = (secondChannel: PosPaymentChannel) => {
    const half = roundCurrency(totalDue / 2);
    const rest = roundCurrency(totalDue - half);
    setRows([
      {
        id: 't-1',
        channel: 'CASH',
        amount: String(half),
        cashTendered: String(half),
        reference: '',
        phoneNumber: '',
      },
      {
        id: 't-2',
        channel: secondChannel,
        amount: String(rest),
        cashTendered: '',
        reference: '',
        phoneNumber: defaultPhone,
      },
    ]);
    setError('');
  };

  const updateRow = (id: string, patch: Partial<SplitTenderRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    if (rows.length >= 6) return;
    const fill = remaining > 0 ? remaining : 0;
    setRows((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}`,
        channel: 'CARD',
        amount: fill > 0 ? String(fill) : '',
        cashTendered: '',
        reference: '',
        phoneNumber: defaultPhone,
      },
    ]);
  };

  const removeRow = (id: string) => {
    if (rows.length <= 2) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const fillRemaining = (id: string) => {
    const otherSum = rows
      .filter((r) => r.id !== id)
      .reduce((sum, r) => {
        const val = Number(r.amount);
        return sum + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0);
    const needed = Math.max(0, roundCurrency(totalDue - otherSum));
    updateRow(id, {
      amount: String(needed),
      cashTendered: rows.find((r) => r.id === id)?.channel === 'CASH' ? String(needed) : '',
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (stkCount > 1) {
      setError('Only one M-Pesa STK Push tender is allowed per split checkout.');
      return;
    }
    if (!isBalanced) {
      setError(
        remaining > 0
          ? `Allocate the remaining ${formatKsh(remaining)} before charging.`
          : `Allocated total exceeds due amount by ${formatKsh(Math.abs(remaining))}.`,
      );
      return;
    }

    const tenders: PosSplitTenderInput[] = [];
    for (const row of rows) {
      const amount = roundCurrency(Number(row.amount));
      if (!Number.isFinite(amount) || amount <= 0) {
        setError('Each payment tender must have an amount greater than 0.');
        return;
      }
      if (row.channel === 'CASH') {
        const rawTendered = row.cashTendered.trim() ? Number(row.cashTendered) : amount;
        if (!Number.isFinite(rawTendered) || rawTendered < amount) {
          setError(`Cash tendered must be at least ${formatKsh(amount)}.`);
          return;
        }
        tenders.push({
          channel: 'CASH',
          amount,
          cashTendered: roundCurrency(rawTendered),
        });
      } else if (row.channel === 'MPESA_STK') {
        if (!row.phoneNumber.trim()) {
          setError('Phone number is required for the M-Pesa STK tender.');
          return;
        }
        tenders.push({
          channel: 'MPESA_STK',
          amount,
          phoneNumber: row.phoneNumber.trim(),
        });
      } else if (row.channel === 'MPESA_MANUAL' || row.channel === 'AIRTEL_MONEY') {
        if (!row.reference.trim()) {
          setError(
            `Confirmation code is required for ${
              row.channel === 'AIRTEL_MONEY' ? 'Airtel Money' : 'M-Pesa Manual'
            }.`,
          );
          return;
        }
        tenders.push({
          channel: row.channel,
          amount,
          reference: row.reference.trim(),
        });
      } else {
        tenders.push({
          channel: 'CARD',
          amount,
          ...(row.reference.trim() ? { reference: row.reference.trim() } : {}),
        });
      }
    }

    if (requiresManagerPin && managerPin.trim().length < 4) {
      setError('Manager PIN is required because this sale has manual discounts or price overrides.');
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm(tenders, managerPin.trim() || undefined);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Split payment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl p-4 gap-3">
        <DialogHeader className="gap-1">
          <DialogTitle>Split Payment</DialogTitle>
          <DialogDescription>
            {orderNumber} · Total Due {formatKsh(totalDue)}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 max-h-[65vh] overflow-y-auto pr-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground mr-1">
                Quick split:
              </span>
              <Button
                type="button"
                variant={
                  rows.length === 2 &&
                  rows[0]?.channel === 'CASH' &&
                  rows[1]?.channel === 'MPESA_STK'
                    ? 'default'
                    : 'outline'
                }
                size="sm"
                disabled={!mpesaEnabled}
                onClick={() => applySplitPreset('MPESA_STK')}
                className="h-7 px-2.5 text-[11px]"
              >
                <Smartphone className="w-3 h-3" aria-hidden="true" />
                <span>Cash + M-Pesa STK</span>
              </Button>
              <Button
                type="button"
                variant={
                  rows.length === 2 &&
                  rows[0]?.channel === 'CASH' &&
                  rows[1]?.channel === 'MPESA_MANUAL'
                    ? 'default'
                    : 'outline'
                }
                size="sm"
                onClick={() => applySplitPreset('MPESA_MANUAL')}
                className="h-7 px-2.5 text-[11px]"
              >
                <span>Cash + M-Pesa Manual</span>
              </Button>
              <Button
                type="button"
                variant={
                  rows.length === 2 &&
                  rows[0]?.channel === 'CASH' &&
                  rows[1]?.channel === 'CARD'
                    ? 'default'
                    : 'outline'
                }
                size="sm"
                onClick={() => applySplitPreset('CARD')}
                className="h-7 px-2.5 text-[11px]"
              >
                <CreditCard className="w-3 h-3" aria-hidden="true" />
                <span>Cash + Card</span>
              </Button>
            </div>

            <div className="rounded bg-surface-low border border-border px-3 py-2 flex items-center justify-between text-xs">
              <div>
                <span className="text-muted-foreground">Allocated </span>
                <span className="font-mono-tabular font-semibold text-foreground">
                  {formatKsh(allocatedTotal)}
                </span>
                <span className="text-muted-foreground"> / {formatKsh(totalDue)}</span>
              </div>
              <span
                className={cn(
                  'font-mono-tabular font-semibold',
                  isBalanced
                    ? 'text-success'
                    : remaining > 0
                      ? 'text-foreground'
                      : 'text-destructive',
                )}
              >
                {isBalanced
                  ? 'Balanced'
                  : remaining > 0
                    ? `${formatKsh(remaining)} left`
                    : `Over by ${formatKsh(Math.abs(remaining))}`}
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {rows.map((row, idx) => {
                const amt = Number(row.amount) || 0;
                const tendered = row.cashTendered.trim() ? Number(row.cashTendered) : amt;
                const change = row.channel === 'CASH' && tendered > amt ? roundCurrency(tendered - amt) : 0;
                return (
                  <div
                    key={row.id}
                    className="rounded border border-border bg-card p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <Select
                          value={row.channel}
                          onValueChange={(v) =>
                            updateRow(row.id, {
                              channel: v as PosPaymentChannel,
                              cashTendered: v === 'CASH' ? row.amount : '',
                            })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <span className="flex items-center gap-1.5">
                              {row.channel === 'CASH' ? (
                                <Banknote className="w-3.5 h-3.5 text-muted-foreground" />
                              ) : row.channel === 'CARD' ? (
                                <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                              ) : (
                                <Smartphone className="w-3.5 h-3.5 text-muted-foreground" />
                              )}
                              <SelectValue />
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            {CHANNEL_OPTIONS.map((opt) => (
                              <SelectItem
                                key={opt.value}
                                value={opt.value}
                                disabled={opt.value === 'MPESA_STK' && !mpesaEnabled}
                              >
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-28 shrink-0">
                        <Input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={row.amount}
                          onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                          placeholder="Amount"
                          aria-label={`Tender ${idx + 1} amount`}
                          className="h-8 text-xs font-mono-tabular"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fillRemaining(row.id)}
                        className="h-8 px-2 text-[11px] shrink-0"
                      >
                        Fill
                      </Button>
                      {rows.length > 2 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          onClick={() => removeRow(row.id)}
                          aria-label={`Remove tender ${idx + 1}`}
                          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>

                    {row.channel === 'CASH' && (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 flex-1">
                          <Label htmlFor={`cash-t-${row.id}`} className="text-[11px] shrink-0">
                            Tendered
                          </Label>
                          <Input
                            id={`cash-t-${row.id}`}
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.cashTendered}
                            onChange={(e) => updateRow(row.id, { cashTendered: e.target.value })}
                            placeholder={row.amount || '0'}
                            className="h-7 text-xs font-mono-tabular"
                          />
                        </div>
                        <span className="font-mono-tabular text-[11px] text-muted-foreground shrink-0">
                          Change: <strong className="text-foreground">{formatKsh(change)}</strong>
                        </span>
                      </div>
                    )}

                    {row.channel === 'MPESA_STK' && (
                      <div className="flex flex-col gap-1">
                        <Input
                          type="tel"
                          value={row.phoneNumber}
                          onChange={(e) => updateRow(row.id, { phoneNumber: e.target.value })}
                          placeholder="Customer M-Pesa phone (e.g. 0712345678)"
                          aria-label={`Tender ${idx + 1} M-Pesa STK phone`}
                          className="h-8 text-xs font-mono-tabular"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Sends an STK PIN prompt for {formatKsh(amt)} after charging the split.
                        </p>
                      </div>
                    )}

                    {(row.channel === 'MPESA_MANUAL' ||
                      row.channel === 'AIRTEL_MONEY' ||
                      row.channel === 'CARD') && (
                      <Input
                        type="text"
                        value={row.reference}
                        onChange={(e) => updateRow(row.id, { reference: e.target.value })}
                        placeholder={
                          row.channel === 'CARD'
                            ? 'Card auth / approval code (optional)'
                            : 'Confirmation code (required)'
                        }
                        className="h-8 text-xs font-mono-tabular uppercase"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {stkCount > 0 && stkAmount > 0 && (
              <p className="text-[11px] text-muted-foreground rounded border border-primary/20 bg-primary/5 px-2.5 py-1.5">
                Other tenders record immediately, then an M-Pesa STK prompt for{' '}
                <strong className="text-foreground font-mono-tabular">{formatKsh(stkAmount)}</strong>{' '}
                is sent to the customer handset.
              </p>
            )}

            {rows.length < 6 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addRow}
                className="self-start h-8"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Payment Method</span>
              </Button>
            )}

            {requiresManagerPin && (
              <div className="space-y-1">
                <Label htmlFor="split-manager-pin" className="flex items-center gap-1.5 text-xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>Manager PIN (manual discount / override applied)</span>
                </Label>
                <Input
                  id="split-manager-pin"
                  type="password"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  placeholder="Enter Supervisor PIN"
                  className="font-mono-tabular h-9"
                  required
                />
              </div>
            )}

            {error && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-2.5 py-2">
                {error}
              </p>
            )}
          </div>

          <DialogFooter className="p-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !isBalanced}>
              {submitting
                ? 'Processing...'
                : stkCount > 0
                  ? 'Charge Split & Send STK'
                  : `Charge ${formatKsh(totalDue)}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
