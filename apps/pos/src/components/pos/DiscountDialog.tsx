import { useEffect, useState, type FormEvent } from 'react';
import { Percent, ShieldCheck, Trash2 } from 'lucide-react';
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
import type { ManualDiscount } from '@/src/types/pos';

interface DiscountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'cart' | 'line';
  title: string;
  baseAmount: number;
  baseUnitPrice?: number;
  quantity?: number;
  initialDiscount?: ManualDiscount | null;
  initialOverrideUnitPrice?: number | null;
  onApply: (payload: {
    discount: ManualDiscount | null;
    overrideUnitPrice?: number | null;
    managerPin: string;
  }) => void;
  onClear?: () => void;
}

export function DiscountDialog({
  open,
  onOpenChange,
  mode,
  title,
  baseAmount,
  baseUnitPrice,
  quantity = 1,
  initialDiscount,
  initialOverrideUnitPrice,
  onApply,
  onClear,
}: DiscountDialogProps) {
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [valueInput, setValueInput] = useState('');
  const [reason, setReason] = useState('');
  const [overrideInput, setOverrideInput] = useState('');
  const [managerPin, setManagerPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setDiscountType(initialDiscount?.type ?? 'PERCENT');
    setValueInput(initialDiscount && initialDiscount.value > 0 ? String(initialDiscount.value) : '');
    setReason(initialDiscount?.reason ?? '');
    setOverrideInput(
      typeof initialOverrideUnitPrice === 'number' ? String(initialOverrideUnitPrice) : '',
    );
    setManagerPin('');
    setError('');
  }, [open, initialDiscount, initialOverrideUnitPrice]);

  const parsedOverride =
    mode === 'line' && overrideInput.trim() !== '' ? Number(overrideInput) : null;
  const effectiveUnitPrice =
    parsedOverride !== null && Number.isFinite(parsedOverride) && parsedOverride >= 0
      ? parsedOverride
      : baseUnitPrice ?? 0;
  const effectiveBase =
    mode === 'line' && parsedOverride !== null && Number.isFinite(parsedOverride) && parsedOverride >= 0
      ? roundCurrency(effectiveUnitPrice * quantity)
      : baseAmount;

  const parsedValue = Number(valueInput);
  const hasDiscountValue = valueInput.trim() !== '' && Number.isFinite(parsedValue) && parsedValue > 0;
  const previewDiscount = hasDiscountValue
    ? discountType === 'PERCENT'
      ? roundCurrency((effectiveBase * Math.min(100, parsedValue)) / 100)
      : roundCurrency(Math.min(effectiveBase, parsedValue))
    : 0;
  const previewFinal = Math.max(0, roundCurrency(effectiveBase - previewDiscount));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const hasOverride = mode === 'line' && overrideInput.trim() !== '';
    if (hasOverride && (parsedOverride === null || !Number.isFinite(parsedOverride) || parsedOverride < 0)) {
      setError('Enter a valid non-negative override unit price.');
      return;
    }
    if (hasDiscountValue) {
      if (discountType === 'PERCENT' && (parsedValue <= 0 || parsedValue > 100)) {
        setError('Percentage discount must be between 0 and 100.');
        return;
      }
      if (discountType === 'FIXED' && parsedValue > effectiveBase) {
        setError(`Fixed discount cannot exceed ${formatKsh(effectiveBase)}.`);
        return;
      }
    }
    if (!hasDiscountValue && !hasOverride) {
      setError(
        mode === 'line'
          ? 'Enter a discount value or a unit price override.'
          : 'Enter a discount value.',
      );
      return;
    }
    if (managerPin.trim().length < 4) {
      setError('Manager PIN (4+ digits) is required to authorize this adjustment.');
      return;
    }

    onApply({
      discount: hasDiscountValue
        ? {
            type: discountType,
            value: roundCurrency(parsedValue),
            reason: reason.trim() || undefined,
          }
        : null,
      ...(mode === 'line' ? { overrideUnitPrice: hasOverride ? roundCurrency(parsedOverride!) : null } : {}),
      managerPin: managerPin.trim(),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Percent className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>{mode === 'cart' ? 'Cart Discount' : 'Line Discount / Override'}</span>
          </DialogTitle>
          <DialogDescription className="truncate">{title}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {mode === 'line' && (
            <div className="space-y-1.5">
              <Label htmlFor="override-unit-price">
                Override Unit Price (optional · Base {formatKsh(baseUnitPrice ?? 0)})
              </Label>
              <Input
                id="override-unit-price"
                type="number"
                min="0"
                step="0.01"
                value={overrideInput}
                onChange={(e) => setOverrideInput(e.target.value)}
                placeholder={`Leave blank to keep ${formatKsh(baseUnitPrice ?? 0)}`}
                className="font-mono-tabular"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Discount Type</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDiscountType('PERCENT')}
                className={cn(
                  'py-1.5 rounded text-xs font-medium cursor-pointer transition-colors',
                  discountType === 'PERCENT'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                Percent (%)
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('FIXED')}
                className={cn(
                  'py-1.5 rounded text-xs font-medium cursor-pointer transition-colors',
                  discountType === 'FIXED'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                Fixed (KES)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="discount-value">
              {discountType === 'PERCENT' ? 'Discount Percentage (%)' : 'Discount Amount (KES)'}
            </Label>
            <Input
              id="discount-value"
              type="number"
              min="0"
              max={discountType === 'PERCENT' ? 100 : effectiveBase}
              step="0.01"
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              placeholder={discountType === 'PERCENT' ? 'e.g. 10' : 'e.g. 250'}
              className="font-mono-tabular"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="discount-reason">Reason (optional)</Label>
            <Input
              id="discount-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Damaged box, loyal customer"
            />
          </div>

          <div className="rounded bg-surface-low border border-border px-3 py-2.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Preview ({formatKsh(effectiveBase)}
              {previewDiscount > 0 ? ` - ${formatKsh(previewDiscount)}` : ''})
            </span>
            <span className="font-mono-tabular font-semibold text-foreground">
              {formatKsh(previewFinal)}
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="discount-manager-pin" className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>Manager PIN (required)</span>
            </Label>
            <Input
              id="discount-manager-pin"
              type="password"
              value={managerPin}
              onChange={(e) => setManagerPin(e.target.value)}
              placeholder="Enter Supervisor PIN"
              className="font-mono-tabular"
              required
            />
          </div>

          {error && (
            <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
              {error}
            </p>
          )}

          <DialogFooter className="-mx-6 -mb-6 mt-1 flex items-center justify-between gap-2">
            {onClear && (initialDiscount || typeof initialOverrideUnitPrice === 'number') ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClear();
                  onOpenChange(false);
                }}
                className="text-destructive hover:text-destructive mr-auto"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Apply Adjustment</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
