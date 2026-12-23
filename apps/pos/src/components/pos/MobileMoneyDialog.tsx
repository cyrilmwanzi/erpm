import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Hash,
  Loader2,
  Phone,
  RefreshCw,
  Send,
  Smartphone,
  XCircle,
} from 'lucide-react';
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
import { cn, formatKsh, isValidPaymentCode, normalizePaymentCode } from '@/src/lib/utils';
import type {
  ScaceMpesaSimulatorOutcome,
  ScaceMpesaTransaction,
  ScacePendingMpesaCheckout,
} from '@/src/types/pos';

interface MobileMoneyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
  tillNumber: string;
  totalDue: number;
  defaultPhone?: string;
  onConfirm: (
    provider: 'M-Pesa STK' | 'Airtel Money',
    phone?: string,
    paymentCode?: string,
  ) => Promise<void>;
  onStartCloudStk?: (phone: string) => Promise<ScacePendingMpesaCheckout>;
  onPollCloudTransaction?: (transactionId: string) => Promise<ScaceMpesaTransaction>;
  onVerifyCloudStatus?: (transactionId: string) => Promise<ScaceMpesaTransaction>;
  onResendCloudStk?: (
    orderId: string,
    phone: string,
  ) => Promise<void | ScaceMpesaTransaction | { transaction?: ScaceMpesaTransaction }>;
  onCancelCloudOrder?: (orderId: string) => Promise<void>;
  onSimulateCloudCallback?: (
    transactionId: string,
    outcome: ScaceMpesaSimulatorOutcome,
  ) => Promise<void>;
  onCloudStkSettled?: (
    pending: ScacePendingMpesaCheckout,
    transaction: ScaceMpesaTransaction,
  ) => Promise<void>;
  onSwitchToCash?: () => void;
  initialPendingCheckout?: ScacePendingMpesaCheckout | null;
}

type MobileEntryMode = 'stk' | 'manual';

export function MobileMoneyDialog({
  open,
  onOpenChange,
  orderNumber,
  tillNumber,
  totalDue,
  defaultPhone,
  onConfirm,
  onStartCloudStk,
  onPollCloudTransaction,
  onVerifyCloudStatus,
  onResendCloudStk,
  onCancelCloudOrder,
  onSimulateCloudCallback,
  onCloudStkSettled,
  onSwitchToCash,
  initialPendingCheckout,
}: MobileMoneyDialogProps) {
  const [provider, setProvider] = useState<'M-Pesa STK' | 'Airtel Money'>('M-Pesa STK');
  const [entryMode, setEntryMode] = useState<MobileEntryMode>('stk');
  const [phone, setPhone] = useState(defaultPhone || '+254 712 348 910');
  const [paymentCode, setPaymentCode] = useState('');
  const [step, setStep] = useState<'input' | 'pushing' | 'pending-stk'>('input');
  const [error, setError] = useState('');

  // Cloud Async M-Pesa STK state
  const [pendingStk, setPendingStk] = useState<ScacePendingMpesaCheckout | null>(null);
  const [liveTx, setLiveTx] = useState<ScaceMpesaTransaction | null>(null);
  const [verifyingStatus, setVerifyingStatus] = useState(false);
  const [resending, setResending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [simulatingOutcome, setSimulatingOutcome] = useState<ScaceMpesaSimulatorOutcome | null>(
    null,
  );
  const [simulatorOpen, setSimulatorOpen] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialPendingCheckout) {
        setPendingStk(initialPendingCheckout);
        setLiveTx(initialPendingCheckout.transaction);
        setStep('pending-stk');
        setProvider('M-Pesa STK');
        setEntryMode('stk');
        setPhone(initialPendingCheckout.transaction.phoneNumber || defaultPhone || '+254 712 348 910');
        setError('');
        setSimulatorOpen(false);
        return;
      }
      setStep('input');
      setEntryMode('stk');
      setPaymentCode('');
      setError('');
      setPendingStk(null);
      setLiveTx(null);
      setSimulatorOpen(false);
      if (defaultPhone) {
        setPhone(defaultPhone);
      }
    }
  }, [open, defaultPhone, initialPendingCheckout]);

  // 2.5-second live polling while awaiting M-Pesa confirmation in Cloud mode
  useEffect(() => {
    if (!open || step !== 'pending-stk' || !pendingStk || !onPollCloudTransaction) {
      return;
    }
    const txId = pendingStk.transaction.id;
    let cancelled = false;

    const tick = async () => {
      try {
        const tx = await onPollCloudTransaction(txId);
        if (cancelled) return;
        setLiveTx(tx);
        const st = String(tx.status).toUpperCase();
        if (st === 'SUCCEEDED') {
          await onCloudStkSettled?.(pendingStk, tx);
          if (!cancelled) {
            onOpenChange(false);
          }
        } else if (st === 'FAILED' || st === 'CANCELLED' || st === 'EXPIRED') {
          setError(tx.failureReason || `M-Pesa payment ${st.toLowerCase()}.`);
        }
      } catch {
        // Keep polling gracefully on transient hiccups
      }
    };

    const interval = setInterval(() => {
      void tick();
    }, 2500);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [open, step, pendingStk, onPollCloudTransaction, onCloudStkSettled, onOpenChange]);

  const phoneClean = phone.replace(/\s+/g, '');
  const isPhoneValid = phoneClean.length >= 9;
  const normalizedCode = normalizePaymentCode(paymentCode);
  const isCodeValid = isValidPaymentCode(paymentCode);
  const canSubmit = entryMode === 'stk' ? isPhoneValid : isCodeValid;

  const currentTx = liveTx ?? pendingStk?.transaction ?? null;
  const txStatus = String(currentTx?.status ?? 'PENDING').toUpperCase();
  const isTerminalFailure =
    txStatus === 'FAILED' || txStatus === 'CANCELLED' || txStatus === 'EXPIRED';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (entryMode === 'manual') {
      if (!isCodeValid) {
        setError('Payment code must contain at least 3 digits.');
        return;
      }
      setStep('pushing');
      try {
        await onConfirm(provider, phone.trim() || undefined, normalizedCode);
        onOpenChange(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to record payment code');
      } finally {
        setStep('input');
      }
      return;
    }

    if (!isPhoneValid) return;

    if (onStartCloudStk && provider === 'M-Pesa STK') {
      setStep('pushing');
      try {
        const initiated = await onStartCloudStk(phone.trim());
        setPendingStk(initiated);
        setLiveTx(initiated.transaction);
        setStep('pending-stk');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to initiate M-Pesa STK push');
        setStep('input');
      }
      return;
    }

    setStep('pushing');
    await new Promise((resolve) => setTimeout(resolve, 650));
    try {
      await onConfirm(provider, phone.trim(), undefined);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete mobile checkout');
    } finally {
      setStep('input');
    }
  };

  const handleVerifyStatusNow = async () => {
    if (!currentTx || !onVerifyCloudStatus || !pendingStk) return;
    setVerifyingStatus(true);
    setError('');
    try {
      const updated = await onVerifyCloudStatus(currentTx.id);
      setLiveTx(updated);
      const st = String(updated.status).toUpperCase();
      if (st === 'SUCCEEDED') {
        await onCloudStkSettled?.(pendingStk, updated);
        onOpenChange(false);
      } else if (st === 'FAILED' || st === 'CANCELLED' || st === 'EXPIRED') {
        setError(updated.failureReason || `Transaction status: ${st}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query M-Pesa status.');
    } finally {
      setVerifyingStatus(false);
    }
  };

  const handleResendStk = async () => {
    if (!pendingStk || !onResendCloudStk) return;
    setResending(true);
    setError('');
    try {
      const resendResult = await onResendCloudStk(pendingStk.orderId, phone.trim());
      const nextTx =
        resendResult && 'id' in resendResult && typeof resendResult.id === 'string'
          ? resendResult
          : resendResult && 'transaction' in resendResult
            ? resendResult.transaction
            : undefined;
      if (nextTx?.id) {
        setPendingStk((prev) => (prev ? { ...prev, transaction: nextTx } : prev));
        setLiveTx(nextTx);
      } else if (onPollCloudTransaction) {
        const refreshed = await onPollCloudTransaction(pendingStk.transaction.id);
        setLiveTx(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend STK prompt.');
    } finally {
      setResending(false);
    }
  };

  const handleCancelAndSwitchToCash = async () => {
    if (!pendingStk) {
      onOpenChange(false);
      onSwitchToCash?.();
      return;
    }
    setCancelling(true);
    setError('');
    try {
      await onCancelCloudOrder?.(pendingStk.orderId);
      onOpenChange(false);
      onSwitchToCash?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel reserved order.');
    } finally {
      setCancelling(false);
    }
  };

  const handleSimulateOutcome = async (outcome: ScaceMpesaSimulatorOutcome) => {
    if (!currentTx || !onSimulateCloudCallback || !pendingStk) return;
    setSimulatingOutcome(outcome);
    setError('');
    try {
      await onSimulateCloudCallback(currentTx.id, outcome);
      if (onPollCloudTransaction) {
        const tx = await onPollCloudTransaction(currentTx.id);
        setLiveTx(tx);
        if (String(tx.status).toUpperCase() === 'SUCCEEDED') {
          await onCloudStkSettled?.(pendingStk, tx);
          onOpenChange(false);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulator callback failed.');
    } finally {
      setSimulatingOutcome(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {step === 'pending-stk' ? 'Awaiting M-Pesa PIN Confirmation' : 'Mobile Money Checkout'}
          </DialogTitle>
          <DialogDescription>
            {pendingStk ? pendingStk.orderNumber : orderNumber} · Till {tillNumber || '409281'}
          </DialogDescription>
        </DialogHeader>

        {step === 'pending-stk' && pendingStk ? (
          <div className="p-6 flex flex-col gap-4">
            <div className="p-3.5 rounded border border-border bg-surface-low flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-foreground">
                  {pendingStk.customerMessage || 'Check customer phone for M-Pesa PIN prompt'}
                </p>
                <p className="font-mono-tabular text-[11px] text-muted-foreground mt-0.5">
                  {currentTx?.transactionNumber || currentTx?.id} · {currentTx?.phoneNumber}
                </p>
              </div>
              <span className="font-display text-lg font-semibold text-foreground tabular-nums shrink-0">
                {formatKsh(pendingStk.totalDue)}
              </span>
            </div>

            <div
              className={cn(
                'rounded border px-3 py-2.5 flex items-center justify-between gap-2 text-xs',
                isTerminalFailure
                  ? 'border-destructive/30 bg-destructive/10 text-destructive'
                  : 'border-warning/30 bg-warning-container/60 text-on-warning-container',
              )}
            >
              <div className="flex items-center gap-2">
                {isTerminalFailure ? (
                  <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                )}
                <span className="font-medium">
                  {isTerminalFailure
                    ? `Payment ${txStatus.toLowerCase()}`
                    : 'Polling M-Pesa status every 2.5s...'}
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] font-semibold">{txStatus}</span>
            </div>

            {error && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                {error}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              {onVerifyCloudStatus && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={verifyingStatus}
                  onClick={() => void handleVerifyStatusNow()}
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{verifyingStatus ? 'Verifying...' : 'Verify Status Now'}</span>
                </Button>
              )}
              {onResendCloudStk && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={resending}
                  onClick={() => void handleResendStk()}
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{resending ? 'Sending...' : 'Resend STK'}</span>
                </Button>
              )}
            </div>

            {onSimulateCloudCallback && (
              <div className="rounded border border-border bg-surface-low/60 p-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setSimulatorOpen((prev) => !prev)}
                  className="flex items-center justify-between text-xs font-medium text-foreground cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Sandbox STK Callback Simulator</span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {simulatorOpen ? 'Hide' : 'Show'}
                  </span>
                </button>
                {simulatorOpen && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {(['SUCCESS', 'CANCELLED', 'FAILED', 'TIMEOUT'] as ScaceMpesaSimulatorOutcome[]).map(
                      (outcome) => (
                        <Button
                          key={outcome}
                          type="button"
                          variant={outcome === 'SUCCESS' ? 'default' : 'outline'}
                          size="sm"
                          disabled={simulatingOutcome !== null}
                          onClick={() => void handleSimulateOutcome(outcome)}
                          className="h-7 text-[11px]"
                        >
                          {simulatingOutcome === outcome ? 'Sending...' : `Simulate ${outcome}`}
                        </Button>
                      ),
                    )}
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="-mx-6 -mb-6 mt-1">
              <Button
                type="button"
                variant="outline"
                disabled={cancelling}
                onClick={() => void handleCancelAndSwitchToCash()}
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{cancelling ? 'Cancelling...' : 'Cancel & Switch to Cash'}</span>
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
            <div className="p-3 rounded border border-border bg-surface-low flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Total Amount Due</span>
              <span className="font-display text-lg font-semibold text-foreground tabular-nums">
                {formatKsh(totalDue)}
              </span>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">
                Select Mobile Money Provider
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setProvider('M-Pesa STK')}
                  className={cn(
                    'px-3 py-2.5 rounded flex items-center justify-between cursor-pointer transition-colors',
                    provider === 'M-Pesa STK'
                      ? 'border-2 border-primary bg-card'
                      : 'border border-border bg-card hover:border-primary',
                  )}
                >
                  <span className="text-[13px] font-medium text-foreground">M-Pesa STK</span>
                  {provider === 'M-Pesa STK' ? (
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                  ) : (
                    <Smartphone className="w-4 h-4 text-muted-foreground" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setProvider('Airtel Money')}
                  className={cn(
                    'px-3 py-2.5 rounded flex items-center justify-between cursor-pointer transition-colors',
                    provider === 'Airtel Money'
                      ? 'border-2 border-primary bg-card'
                      : 'border border-border bg-card hover:border-primary',
                  )}
                >
                  <span className="text-[13px] font-medium text-foreground">Airtel Money</span>
                  {provider === 'Airtel Money' ? (
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                  ) : (
                    <Smartphone className="w-4 h-4 text-muted-foreground" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">Confirmation Method</p>
              <div
                role="tablist"
                aria-label="Mobile payment confirmation method"
                className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryMode === 'stk'}
                  onClick={() => {
                    setEntryMode('stk');
                    setError('');
                  }}
                  className={cn(
                    'py-1.5 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                    entryMode === 'stk'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  STK Push Prompt
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryMode === 'manual'}
                  onClick={() => {
                    setEntryMode('manual');
                    setError('');
                  }}
                  className={cn(
                    'py-1.5 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                    entryMode === 'manual'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Manual Payment Code
                </button>
              </div>
            </div>

            {entryMode === 'manual' ? (
              <div className="flex flex-col gap-3">
                <div>
                  <Label htmlFor="manual-payment-code" className="block mb-1.5">
                    Manual Payment Code (min 3 digits)
                  </Label>
                  <div className="relative">
                    <Hash
                      className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <Input
                      id="manual-payment-code"
                      type="text"
                      value={paymentCode}
                      onChange={(e) => {
                        setPaymentCode(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="e.g. 4092 or MP4092"
                      className="pl-9 font-mono-tabular text-xs uppercase"
                      autoComplete="off"
                      required
                    />
                  </div>
                  <p
                    className={cn(
                      'text-xs mt-1.5',
                      paymentCode.trim().length > 0 && !isCodeValid
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                    )}
                  >
                    {paymentCode.trim().length > 0 && !isCodeValid
                      ? 'Enter at least 3 digits (letters and numbers allowed, e.g. 409 or UBK409).'
                      : 'Enter the till/transaction payment code manually with at least 3 digits.'}
                  </p>
                </div>

                <div>
                  <Label htmlFor="mpesa-phone-optional" className="block mb-1.5">
                    Customer Phone (Optional)
                  </Label>
                  <div className="relative">
                    <Phone
                      className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <Input
                      id="mpesa-phone-optional"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 712 348 910"
                      className="pl-9 font-mono-tabular text-xs"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <Label htmlFor="mpesa-phone" className="block mb-1.5">
                  Customer {provider === 'M-Pesa STK' ? 'M-Pesa' : 'Airtel Money'} Phone Number
                </Label>
                <div className="relative">
                  <Phone
                    className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    id="mpesa-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="pl-9 font-mono-tabular text-xs"
                    required
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Customer will receive a {provider} prompt on this handset to enter their PIN.
                </p>
              </div>
            )}

            {error && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                {error}
              </p>
            )}

            <DialogFooter className="-mx-6 -mb-6 mt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!canSubmit || step === 'pushing'}>
                {entryMode === 'manual' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {step === 'pushing'
                    ? entryMode === 'manual'
                      ? 'Recording...'
                      : 'Sending STK...'
                    : entryMode === 'manual'
                      ? 'Confirm Payment Code'
                      : 'Send STK Push'}
                </span>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
