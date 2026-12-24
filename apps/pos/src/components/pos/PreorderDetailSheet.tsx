import { useEffect, useMemo, useState } from 'react';
import { Banknote, CheckCircle2, Factory, Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import {
  cn,
  formatKsh,
  isValidPaymentCode,
  normalizePaymentCode,
  roundCurrency,
} from '@/src/lib/utils';
import type {
  NewPreorderItemInput,
  Preorder,
  PreorderStatus,
  PreorderType,
  Product,
  RecordPreorderPaymentRequest,
  TenderMethod,
  UpdatePreorderRequest,
} from '@/src/types/pos';
import { PreorderItemCombobox } from './PreorderItemCombobox';

interface PreorderDetailSheetProps {
  preorder: Preorder | null;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  requireFullPaymentForPickup?: boolean;
  onSaveChanges: (req: UpdatePreorderRequest) => Promise<void>;
  onRecordPayment: (req: RecordPreorderPaymentRequest) => Promise<void>;
  onSendToProduction?: (preorder: Preorder) => Promise<void>;
  onCompletePickup?: (preorder: Preorder) => Promise<void>;
}

const STATUS_OPTIONS: PreorderStatus[] = [
  'Pending',
  'In Production',
  'Ready for Pickup',
  'Completed',
  'Cancelled',
];

export function PreorderDetailSheet({
  preorder,
  onOpenChange,
  products,
  requireFullPaymentForPickup = true,
  onSaveChanges,
  onRecordPayment,
  onSendToProduction,
  onCompletePickup,
}: PreorderDetailSheetProps) {
  const [orderType, setOrderType] = useState<PreorderType>('Custom Order');
  const [status, setStatus] = useState<PreorderStatus>('Pending');
  const [dueDate, setDueDate] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<NewPreorderItemInput[]>([]);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentTender, setPaymentTender] = useState<TenderMethod>('M-Pesa STK');
  const [paymentCode, setPaymentCode] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [actionBusy, setActionBusy] = useState<'production' | 'pickup' | null>(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (preorder) {
      setOrderType((preorder.orderType as PreorderType) || 'Custom Order');
      setStatus((preorder.status as PreorderStatus) || 'Pending');
      setDueDate(preorder.dueDate);
      setDimensions(preorder.dimensions);
      setSpecifications(preorder.specifications);
      setNotes(preorder.notes);
      setItems(
        preorder.items.map((item) => ({
          productId: item.productId ?? null,
          variantId: item.variantId ?? null,
          variantName: item.variantName ?? null,
          sku: item.sku,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          customDetails: item.customDetails,
          addons: item.addons,
        })),
      );
      setPaymentAmount(preorder.balanceDue > 0 ? preorder.balanceDue.toFixed(2) : '');
      setPaymentCode('');
      setPaymentNote('');
      setEditError('');
      setPaymentError('');
      setActionError('');
      setActionBusy(null);
    }
  }, [preorder]);

  const draftTotal = useMemo(
    () =>
      roundCurrency(
        items.reduce((sum, item) => sum + (item.unitPrice || 0) * (item.quantity || 0), 0),
      ),
    [items],
  );

  if (!preorder) {
    return null;
  }

  const draftBalance = Math.max(0, roundCurrency(draftTotal - preorder.depositPaid));

  const handleAddLine = () => {
    setItems((prev) => [
      ...prev,
      {
        productId: null,
        sku: `CUST-${String(prev.length + 1).padStart(2, '0')}`,
        name: '',
        quantity: 1,
        unitPrice: 0,
        customDetails: '',
      },
    ]);
  };

  const handleUpdateLine = (index: number, patch: Partial<NewPreorderItemInput>) => {
    setItems((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  const handleRemoveLine = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');
    setSaving(true);
    try {
      await onSaveChanges({
        id: preorder.id,
        orderType,
        status,
        dueDate,
        dimensions,
        specifications,
        notes,
        items,
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save order changes');
    } finally {
      setSaving(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');
    const parsed = roundCurrency(Number.parseFloat(paymentAmount.replace(/[^0-9.]/g, '')) || 0);
    if (parsed <= 0) {
      setPaymentError('Enter a payment amount greater than zero.');
      return;
    }
    const trimmedCode = paymentCode.trim();
    if (trimmedCode && !isValidPaymentCode(trimmedCode)) {
      setPaymentError('Payment code must contain at least 3 digits.');
      return;
    }
    setPaying(true);
    try {
      await onRecordPayment({
        preorderId: preorder.id,
        amount: parsed,
        tenderMethod: paymentTender,
        paymentCode: trimmedCode ? normalizePaymentCode(trimmedCode) : undefined,
        note: paymentNote,
      });
      setPaymentCode('');
      setPaymentNote('');
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to record payment');
    } finally {
      setPaying(false);
    }
  };

  return (
    <Sheet open={preorder !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-[560px]">
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <SheetHeader>
            <SheetTitle>
              {preorder.orderNumber} · {preorder.customerName}
            </SheetTitle>
            <SheetDescription>
              {preorder.customerPhone} · Created by {preorder.createdBy}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
            {/* Deposit & Balance Summary */}
            <div className="grid grid-cols-3 gap-3 rounded border border-border bg-surface-low px-4 py-3">
              <div>
                <p className="text-[11px] text-muted-foreground">Order Total</p>
                <p className="font-mono-tabular text-sm font-semibold text-foreground tabular-nums">
                  {formatKsh(draftTotal)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Deposit Paid</p>
                <p className="font-mono-tabular text-sm font-semibold text-success tabular-nums">
                  {formatKsh(preorder.depositPaid)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Remaining Balance</p>
                <p
                  className={cn(
                    'font-mono-tabular text-sm font-semibold tabular-nums',
                    draftBalance > 0 ? 'text-warning' : 'text-success',
                  )}
                >
                  {formatKsh(draftBalance)}
                </p>
              </div>
            </div>

            {/* Production Routing & Pickup Handoff */}
            {preorder.status !== 'Cancelled' && preorder.status !== 'Completed' && (
              <div className="rounded border border-border bg-card p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      Production &amp; Pickup Status
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {preorder.status}
                      {preorder.planningStatus
                        ? ` · ${preorder.planningStatus.replace(/_/g, ' ')}`
                        : ''}
                      {preorder.batches && preorder.batches.length > 0
                        ? ` · ${preorder.batches.length} ${preorder.batches.length === 1 ? 'batch' : 'batches'}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {onSendToProduction &&
                      preorder.status === 'Pending' &&
                      (!preorder.batches || preorder.batches.length === 0) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionBusy !== null}
                          onClick={async () => {
                            setActionError('');
                            setActionBusy('production');
                            try {
                              await onSendToProduction(preorder);
                            } catch (err) {
                              setActionError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to send order to production.',
                              );
                            } finally {
                              setActionBusy(null);
                            }
                          }}
                          className="h-8 text-xs"
                        >
                          <Factory className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {actionBusy === 'production'
                              ? 'Queueing…'
                              : 'Send to Production'}
                          </span>
                        </Button>
                      )}

                    {onCompletePickup &&
                      preorder.fulfillmentId &&
                      preorder.status === 'Ready for Pickup' && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            actionBusy !== null ||
                            (requireFullPaymentForPickup && preorder.balanceDue > 0)
                          }
                          onClick={async () => {
                            setActionError('');
                            setActionBusy('pickup');
                            try {
                              await onCompletePickup(preorder);
                            } catch (err) {
                              setActionError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to complete customer pickup.',
                              );
                            } finally {
                              setActionBusy(null);
                            }
                          }}
                          className="h-8 text-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {actionBusy === 'pickup'
                              ? 'Completing…'
                              : 'Complete Pickup'}
                          </span>
                        </Button>
                      )}
                  </div>
                </div>

                {preorder.status === 'Ready for Pickup' &&
                  requireFullPaymentForPickup &&
                  preorder.balanceDue > 0 && (
                    <div className="flex items-center justify-between gap-2 rounded bg-warning-container/60 px-3 py-2 text-[11px] text-on-warning-container">
                      <span className="tabular-nums">
                        Full payment required before pickup ({formatKsh(preorder.balanceDue)} remaining).
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentAmount(preorder.balanceDue.toFixed(2));
                          document.getElementById('record-payment-amount')?.focus();
                        }}
                        className="font-semibold underline shrink-0 cursor-pointer"
                      >
                        Pay balance
                      </button>
                    </div>
                  )}

                {preorder.batches && preorder.batches.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground font-mono-tabular">
                    {preorder.batches.map((b) => (
                      <span key={b.id}>
                        {b.batchNumber}: {b.status.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                )}

                {actionError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                    {actionError}
                  </p>
                )}
              </div>
            )}

            {/* Record Deposit / Balance Payment */}
            <form
              onSubmit={handlePaymentSubmit}
              className="border-t border-border pt-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-foreground">
                  Record Deposit / Balance Payment
                </h3>
                {preorder.balanceDue > 0 && preorder.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => setPaymentAmount(preorder.balanceDue.toFixed(2))}
                    className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Fill remaining ({formatKsh(preorder.balanceDue)})
                  </button>
                )}
              </div>

              {preorder.balanceDue <= 0 ? (
                <p className="text-xs text-on-success-container bg-success-container rounded px-3 py-2">
                  Balance settled in full ({formatKsh(preorder.depositPaid)} paid).
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <div className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-4 space-y-1">
                      <Label htmlFor="record-payment-amount" className="text-[11px] text-muted-foreground">
                        Amount (Ksh)
                      </Label>
                      <Input
                        id="record-payment-amount"
                        type="number"
                        min={0.01}
                        max={preorder.balanceDue}
                        step="0.01"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        className="h-8 text-xs font-mono-tabular tabular-nums"
                        disabled={preorder.status === 'Cancelled'}
                      />
                    </div>
                    <div className="col-span-3 space-y-1">
                      <Label htmlFor="record-payment-tender" className="text-[11px] text-muted-foreground">
                        Tender
                      </Label>
                      <Select
                        value={paymentTender}
                        onValueChange={(v) => setPaymentTender(v as TenderMethod)}
                        disabled={preorder.status === 'Cancelled'}
                      >
                        <SelectTrigger id="record-payment-tender" className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="M-Pesa STK">M-Pesa STK</SelectItem>
                          <SelectItem value="Airtel Money">Airtel Money</SelectItem>
                          <SelectItem value="Cash">Cash</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-5 space-y-1">
                      <Label htmlFor="record-payment-code" className="text-[11px] text-muted-foreground">
                        Payment Code (min 3 digits)
                      </Label>
                      <Input
                        id="record-payment-code"
                        type="text"
                        value={paymentCode}
                        onChange={(e) => setPaymentCode(e.target.value)}
                        placeholder="Optional e.g. 4092"
                        className="h-8 text-xs font-mono-tabular uppercase"
                        disabled={preorder.status === 'Cancelled'}
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  <div className="flex items-end gap-2">
                    <div className="flex-1 space-y-1">
                      <Label htmlFor="record-payment-note" className="text-[11px] text-muted-foreground">
                        Reference / Note
                      </Label>
                      <Input
                        id="record-payment-note"
                        value={paymentNote}
                        onChange={(e) => setPaymentNote(e.target.value)}
                        placeholder="Installment note..."
                        className="h-8 text-xs"
                        disabled={preorder.status === 'Cancelled'}
                      />
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={paying || preorder.status === 'Cancelled'}
                      className="h-8 shrink-0"
                    >
                      <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{paying ? 'Posting...' : 'Record'}</span>
                    </Button>
                  </div>
                </div>
              )}

              {paymentError && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                  {paymentError}
                </p>
              )}

              {preorder.payments.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <p className="text-[11px] font-medium text-muted-foreground">Payment History</p>
                  <div className="rounded border border-border divide-y divide-border bg-card">
                    {preorder.payments.map((pay) => (
                      <div
                        key={pay.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-foreground">{pay.tenderMethod}</span>
                          {pay.paymentCode && (
                            <span className="font-mono-tabular text-foreground">
                              {' '}
                              · Code: {pay.paymentCode}
                            </span>
                          )}
                          <span className="text-muted-foreground"> · {pay.note}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono-tabular text-[11px] text-muted-foreground">
                            {pay.paidAt.slice(0, 10)}
                          </span>
                          <span className="font-mono-tabular font-semibold text-foreground tabular-nums">
                            {formatKsh(pay.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* Customization, Specs & Line Items Edit Form */}
            <form
              id="edit-preorder-form"
              onSubmit={handleSave}
              className="border-t border-border pt-4 flex flex-col gap-3"
            >
              <h3 className="text-xs font-semibold text-foreground">
                Customize Specs, Timeline &amp; Line Items
              </h3>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-preorder-type" className="text-[11px] text-muted-foreground">
                    Order Type
                  </Label>
                  <Select
                    value={orderType}
                    onValueChange={(v) => setOrderType(v as PreorderType)}
                  >
                    <SelectTrigger id="edit-preorder-type" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Custom Order">Custom Order</SelectItem>
                      <SelectItem value="Preorder">Preorder</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-preorder-status" className="text-[11px] text-muted-foreground">
                    Fulfillment Status
                  </Label>
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as PreorderStatus)}
                  >
                    <SelectTrigger id="edit-preorder-status" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-preorder-due" className="text-[11px] text-muted-foreground">
                    Due Date
                  </Label>
                  <Input
                    id="edit-preorder-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-8 text-xs font-mono-tabular"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-preorder-dim" className="text-[11px] text-muted-foreground">
                    Dimensions / Sizing
                  </Label>
                  <Input
                    id="edit-preorder-dim"
                    value={dimensions}
                    onChange={(e) => setDimensions(e.target.value)}
                    className="h-8 text-xs font-mono-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-preorder-specs" className="text-[11px] text-muted-foreground">
                    Specifications &amp; Finish
                  </Label>
                  <Input
                    id="edit-preorder-specs"
                    value={specifications}
                    onChange={(e) => setSpecifications(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-preorder-notes" className="text-[11px] text-muted-foreground">
                  Production &amp; Pickup Notes
                </Label>
                <textarea
                  id="edit-preorder-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded border border-input bg-card px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs font-medium text-muted-foreground">Line Items</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddLine}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Add Item</span>
                </Button>
              </div>

              <div className="flex flex-col gap-2">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded border border-border bg-surface-low p-2.5 flex flex-col gap-2"
                  >
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-6 space-y-1">
                        <Label
                          htmlFor={`edit-preorder-item-${idx}`}
                          className="text-[11px] text-muted-foreground"
                        >
                          Item / Custom Description
                        </Label>
                        <PreorderItemCombobox
                          id={`edit-preorder-item-${idx}`}
                          value={item.name}
                          selectedProductId={item.productId}
                          products={products}
                          onChangeName={(name) =>
                            handleUpdateLine(idx, {
                              name,
                              productId: null,
                            })
                          }
                          onSelectProduct={(prod) =>
                            handleUpdateLine(idx, {
                              productId: prod.id,
                              sku: prod.sku,
                              name: prod.name,
                              unitPrice: prod.unitPrice,
                            })
                          }
                          placeholder="Search catalog item or type custom..."
                          required
                        />
                      </div>
                      <div className="col-span-2 space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Qty</Label>
                        <Input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdateLine(idx, {
                              quantity: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="h-8 text-xs font-mono-tabular tabular-nums bg-card"
                        />
                      </div>
                      <div className="col-span-3 space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Unit Price</Label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) =>
                            handleUpdateLine(idx, {
                              unitPrice: Math.max(0, Number.parseFloat(e.target.value) || 0),
                            })
                          }
                          className="h-8 text-xs font-mono-tabular tabular-nums bg-card"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Remove item ${idx + 1}`}
                          disabled={items.length === 1}
                          onClick={() => handleRemoveLine(idx)}
                          className="h-8 w-8 bg-card text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {(item.variantName || (item.addons && item.addons.length > 0)) && (
                      <div className="text-[11px] text-muted-foreground space-y-0.5 px-1">
                        {item.variantName && (
                          <p>Variant: {item.variantName}</p>
                        )}
                        {item.addons && item.addons.length > 0 && (
                          <p>
                            Add-ons:{' '}
                            {item.addons
                              .map((a) =>
                                a.groupName
                                  ? `${a.groupName}: ${a.optionName}${a.totalPriceDelta > 0 ? ` (+${formatKsh(a.totalPriceDelta)})` : ''}`
                                  : a.optionName,
                              )
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    )}

                    <Input
                      value={item.customDetails}
                      onChange={(e) => handleUpdateLine(idx, { customDetails: e.target.value })}
                      placeholder="Custom item notes (finish, message, sizing...)"
                      className="h-7 text-[11px] bg-card"
                    />
                  </div>
                ))}
              </div>

              {editError && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                  {editError}
                </p>
              )}
            </form>
          </div>
        </div>

        <SheetFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="submit" form="edit-preorder-form" size="sm" disabled={saving}>
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Order Changes'}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
