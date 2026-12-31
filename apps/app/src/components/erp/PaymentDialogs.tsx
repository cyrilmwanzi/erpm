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
import { Textarea } from '@scace/ui/textarea';
import { CheckCircle2, Loader2, Smartphone, Wallet } from 'lucide-react';
import * as React from 'react';
import { formatMoneyInputFromCents, parseMoneyToCents } from '@/lib/document-utils';
import { formatCurrency, formatCurrencyCodeLabel } from '@/lib/erp-logic';

export interface CashPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  currency: string;
  defaultAmountCents: number;
  allowPartial?: boolean;
  submitting: boolean;
  onSubmit: (payload: {
    amountCents: number;
    cashTenderedCents?: number;
    reference?: string | null;
    notes?: string | null;
  }) => Promise<void> | void;
}

export function CashPaymentDialog({
  open,
  onOpenChange,
  title,
  description,
  currency,
  defaultAmountCents,
  allowPartial = true,
  submitting,
  onSubmit,
}: CashPaymentDialogProps) {
  const [amountInput, setAmountInput] = React.useState('');
  const [tenderedInput, setTenderedInput] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      const formatted = formatMoneyInputFromCents(Math.max(0, defaultAmountCents));
      setAmountInput(formatted);
      setTenderedInput('');
      setReference('');
      setNotes('');
      setError(null);
    }
  }, [open, defaultAmountCents]);

  const amountCents = parseMoneyToCents(amountInput) ?? 0;
  const tenderedCents = parseMoneyToCents(tenderedInput);
  const changeCents =
    tenderedCents !== null && tenderedCents >= amountCents ? tenderedCents - amountCents : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseMoneyToCents(amountInput);
    if (!parsedAmount || parsedAmount <= 0) {
      setError('Enter a payment amount greater than zero.');
      return;
    }
    if (!allowPartial && parsedAmount < defaultAmountCents) {
      setError(
        `Minimum payment required is ${formatCurrency(defaultAmountCents / 100, currency)}.`,
      );
      return;
    }
    if (tenderedCents !== null && tenderedCents < parsedAmount) {
      setError('Cash tendered cannot be less than the payment amount.');
      return;
    }
    setError(null);
    await onSubmit({
      amountCents: parsedAmount,
      cashTenderedCents: tenderedCents ?? undefined,
      reference: reference.trim() || null,
      notes: notes.trim() || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle className="font-headline text-base font-bold flex items-center gap-2">
              <Wallet className="size-4 text-primary" />
              <span>{title}</span>
            </DialogTitle>
            {description ? (
              <DialogDescription className="text-xs text-muted-foreground">
                {description}
              </DialogDescription>
            ) : null}
          </DialogHeader>

          <div className="space-y-3.5 py-4">
            {error ? (
              <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg">
                {error}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cash-amount" className="text-xs">
                  Amount ({formatCurrencyCodeLabel(currency)})
                </Label>
                <Input
                  id="cash-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cash-tendered" className="text-xs">
                  Cash Tendered (opt.)
                </Label>
                <Input
                  id="cash-tendered"
                  type="number"
                  step="0.01"
                  min="0"
                  value={tenderedInput}
                  onChange={(e) => setTenderedInput(e.target.value)}
                  placeholder="Optional"
                  className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
                />
              </div>
            </div>

            {changeCents !== null ? (
              <div className="rounded-[4px] bg-surface-subtle border border-border px-3 py-2 text-xs flex items-center justify-between">
                <span className="text-muted-foreground">Change due to customer</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCurrency(changeCents / 100, currency)}
                </span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="cash-reference" className="text-xs">
                Reference (optional)
              </Label>
              <Input
                id="cash-reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Till # / receipt ref"
                className="h-8 text-xs rounded-[4px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cash-notes" className="text-xs">
                Notes (optional)
              </Label>
              <Textarea
                id="cash-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Payment notes..."
                className="text-xs rounded-[4px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={submitting}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>Record Payment</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface MpesaStkResult {
  customerMessage: string;
  checkoutRequestId: string;
  simulated?: boolean;
}

export interface MpesaStkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  currency: string;
  defaultAmountCents: number;
  defaultAccountReference?: string;
  defaultPhone?: string;
  submitting: boolean;
  onSubmit: (payload: {
    phoneNumber: string;
    amountCents?: number;
    accountReference?: string | null;
    transactionDesc?: string | null;
  }) => Promise<MpesaStkResult | null>;
}

export function MpesaStkDialog({
  open,
  onOpenChange,
  title,
  description,
  currency,
  defaultAmountCents,
  defaultAccountReference = '',
  defaultPhone = '',
  submitting,
  onSubmit,
}: MpesaStkDialogProps) {
  const [phoneNumber, setPhoneNumber] = React.useState('');
  const [amountInput, setAmountInput] = React.useState('');
  const [accountReference, setAccountReference] = React.useState('');
  const [transactionDesc, setTransactionDesc] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<MpesaStkResult | null>(null);

  React.useEffect(() => {
    if (open) {
      setPhoneNumber(defaultPhone);
      setAmountInput(formatMoneyInputFromCents(Math.max(0, defaultAmountCents)));
      setAccountReference(defaultAccountReference);
      setTransactionDesc('');
      setError(null);
      setResult(null);
    }
  }, [open, defaultAmountCents, defaultAccountReference, defaultPhone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = phoneNumber.trim();
    if (phone.length < 9) {
      setError('Enter a valid M-Pesa phone number (e.g. 2547XXXXXXXX or 07XXXXXXXX).');
      return;
    }
    const parsedAmount = parseMoneyToCents(amountInput);
    if (parsedAmount !== null && parsedAmount <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }
    setError(null);
    const res = await onSubmit({
      phoneNumber: phone,
      amountCents: parsedAmount ?? undefined,
      accountReference: accountReference.trim() || null,
      transactionDesc: transactionDesc.trim() || null,
    });
    if (res) {
      setResult(res);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {result ? (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle className="font-headline text-base font-bold flex items-center gap-2 text-status-success-fg">
                <CheckCircle2 className="size-4 text-status-success" />
                <span>M-Pesa STK Push Sent</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {result.simulated
                  ? 'Sandbox simulator mode: no real funds were charged.'
                  : 'Waiting for customer PIN confirmation on their handset.'}
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-[6px] border border-border bg-surface-subtle p-3.5 space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Customer prompt</span>
                <span className="text-right font-medium">{result.customerMessage || 'Sent'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Checkout Request ID</span>
                <span className="font-mono text-[11px] break-all text-right">
                  {result.checkoutRequestId}
                </span>
              </div>
            </div>
            <DialogFooter>
              <Button
                size="sm"
                className="rounded-[4px] h-8 text-xs"
                onClick={() => onOpenChange(false)}
              >
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)}>
            <DialogHeader>
              <DialogTitle className="font-headline text-base font-bold flex items-center gap-2">
                <Smartphone className="size-4 text-primary" />
                <span>{title}</span>
              </DialogTitle>
              {description ? (
                <DialogDescription className="text-xs text-muted-foreground">
                  {description}
                </DialogDescription>
              ) : null}
            </DialogHeader>

            <div className="space-y-3.5 py-4">
              {error ? (
                <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg">
                  {error}
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="mpesa-phone" className="text-xs">
                  Customer Phone (MSISDN)
                </Label>
                <Input
                  id="mpesa-phone"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="254712345678"
                  className="h-8 text-xs font-mono rounded-[4px]"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="mpesa-amount" className="text-xs">
                    Amount ({formatCurrencyCodeLabel(currency)})
                  </Label>
                  <Input
                    id="mpesa-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="mpesa-ref" className="text-xs">
                    Account Ref (opt.)
                  </Label>
                  <Input
                    id="mpesa-ref"
                    value={accountReference}
                    onChange={(e) => setAccountReference(e.target.value)}
                    placeholder="INV / ORD #"
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mpesa-desc" className="text-xs">
                  Description (optional)
                </Label>
                <Input
                  id="mpesa-desc"
                  value={transactionDesc}
                  onChange={(e) => setTransactionDesc(e.target.value)}
                  placeholder="Order payment"
                  className="h-8 text-xs rounded-[4px]"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px] h-8 text-xs"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="rounded-[4px] h-8 text-xs gap-1.5"
                disabled={submitting}
              >
                {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Send STK Push</span>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export interface RefundReceiptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receiptNumber: string;
  amountLabel: string;
  submitting: boolean;
  onSubmit: (payload: { reason?: string; managerPin: string }) => Promise<void> | void;
}

export function RefundReceiptDialog({
  open,
  onOpenChange,
  receiptNumber,
  amountLabel,
  submitting,
  onSubmit,
}: RefundReceiptDialogProps) {
  const [reason, setReason] = React.useState('');
  const [managerPin, setManagerPin] = React.useState('');

  React.useEffect(() => {
    if (open) {
      setReason('');
      setManagerPin('');
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPin = managerPin.trim();
    if (trimmedPin.length < 4) return;
    await onSubmit({
      reason: reason.trim() || undefined,
      managerPin: trimmedPin,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle className="font-headline text-base font-bold">
              Refund Receipt {receiptNumber}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Void and refund{' '}
              <span className="font-mono font-semibold text-foreground">{amountLabel}</span>.
              Provide a reason and a manager PIN to authorize this refund.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="refund-reason" className="text-xs">
                Refund Reason
              </Label>
              <Textarea
                id="refund-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                placeholder="Customer returned items, duplicate charge..."
                className="text-xs rounded-[4px]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-pin" className="text-xs">
                Manager PIN (required)
              </Label>
              <Input
                id="refund-pin"
                type="password"
                autoComplete="off"
                value={managerPin}
                onChange={(e) => setManagerPin(e.target.value)}
                placeholder="Enter 4+ digit manager PIN"
                className="h-8 text-xs font-mono rounded-[4px]"
                minLength={4}
                required
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={submitting}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>Confirm Refund</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
