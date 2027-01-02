import type { FulfillmentsRecordFailedAttemptInput } from '@scace/sdk';
import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Textarea } from '@scace/ui/textarea';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  KeyRound,
  Loader2,
  PackageCheck,
  Plus,
  RotateCcw,
  Smartphone,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import {
  buildCreateFulfillmentPayload,
  buildUpdateFulfillmentPayload,
  createEmptyFulfillmentDraft,
  draftStateFromFulfillment,
  type FulfillmentDraftState,
  FulfillmentFormFields,
  type PodMethodOption,
} from '@/components/erp/FulfillmentFormFields';
import { ReasonConfirmDialog } from '@/components/erp/OrderActionDialogs';
import { CashPaymentDialog, MpesaStkDialog } from '@/components/erp/PaymentDialogs';
import { StatusBadge } from '@/components/erp/StatusBadge';
import type { AuthSession } from '@/lib/auth';
import { formatShortDateTime, humanizeEnum, toIsoOrNull } from '@/lib/document-utils';
import { formatCurrency } from '@/lib/erp-logic';
import {
  type ApiDeliveryTimeline,
  type ApiFulfillmentRecord,
  cancelOrderFulfillment,
  confirmFulfillmentPickupHandoff,
  createOrderFulfillment,
  fetchFulfillmentDeliveryTimeline,
  getApiErrorMessage,
  initiateFulfillmentDepositMpesa,
  issueFulfillmentDeliveryOtp,
  markFulfillmentDelivered,
  markFulfillmentOutForDelivery,
  markFulfillmentReturned,
  recordFulfillmentDepositCash,
  recordFulfillmentFailedAttempt,
  recordFulfillmentPod,
  rescheduleFulfillmentDelivery,
  transitionOrderFulfillmentStatus,
  updateOrderFulfillment,
} from '@/lib/orders-api';

type FailedReason = FulfillmentsRecordFailedAttemptInput['failureReason'];

const FAILED_REASONS: Array<{ value: FailedReason; label: string }> = [
  { value: 'NO_ANSWER', label: 'No answer' },
  { value: 'WRONG_ADDRESS', label: 'Wrong address' },
  { value: 'CUSTOMER_REFUSED', label: 'Customer refused' },
  { value: 'PAYMENT_UNAVAILABLE', label: 'Payment unavailable (COD)' },
  { value: 'ACCESS_ISSUE', label: 'Access issue' },
  { value: 'WEATHER_DELAY', label: 'Weather delay' },
  { value: 'DAMAGED_GOODS', label: 'Damaged goods' },
  { value: 'OTHER', label: 'Other' },
];

export interface OrderFulfillmentPanelProps {
  session: AuthSession | null;
  organizationId?: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  customerPhone?: string;
  defaultAddress: {
    line1?: string | null;
    city?: string | null;
    state?: string | null;
    postalCode?: string | null;
    country?: string | null;
  };
  currency: string;
  fulfillments: ApiFulfillmentRecord[];
  onRefresh: () => Promise<void>;
}

function getDepositPaidCents(f: ApiFulfillmentRecord): number {
  const req = f.depositRequiredCents ?? 0;
  if (f.depositStatus === 'PAID') return req;
  return Math.min(req, Math.max(0, f.order?.paidAmountCents ?? 0));
}

export function OrderFulfillmentPanel({
  session,
  organizationId,
  orderId,
  orderNumber,
  orderStatus,
  customerPhone = '',
  defaultAddress,
  currency,
  fulfillments,
  onRefresh,
}: OrderFulfillmentPanelProps) {
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [timelines, setTimelines] = React.useState<Record<string, ApiDeliveryTimeline>>({});
  const [loadingTimelineId, setLoadingTimelineId] = React.useState<string | null>(null);

  // Create / Edit fulfillment modal
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingFulfillment, setEditingFulfillment] = React.useState<ApiFulfillmentRecord | null>(
    null,
  );
  const [formDraft, setFormDraft] = React.useState<FulfillmentDraftState>(() =>
    createEmptyFulfillmentDraft('DELIVERY'),
  );

  // Action dialogs targeting a specific fulfillment
  const [activeTarget, setActiveTarget] = React.useState<ApiFulfillmentRecord | null>(null);
  const [ofdOpen, setOfdOpen] = React.useState(false);
  const [ofdCourierName, setOfdCourierName] = React.useState('');
  const [ofdCourierPhone, setOfdCourierPhone] = React.useState('');
  const [ofdNotes, setOfdNotes] = React.useState('');

  const [podMode, setPodMode] = React.useState<'POD' | 'DELIVERED' | null>(null);
  const [podMethod, setPodMethod] = React.useState<PodMethodOption>('NONE');
  const [recipientName, setRecipientName] = React.useState('');
  const [recipientRelation, setRecipientRelation] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [signatureObjId, setSignatureObjId] = React.useState('');
  const [photoObjId, setPhotoObjId] = React.useState('');
  const [podNotes, setPodNotes] = React.useState('');
  const [bypassPolicy, setBypassPolicy] = React.useState(false);

  const [failOpen, setFailOpen] = React.useState(false);
  const [failReason, setFailReason] = React.useState<FailedReason>('NO_ANSWER');
  const [failNotes, setFailNotes] = React.useState('');
  const [failAutoReschedule, setFailAutoReschedule] = React.useState(false);
  const [failNextRetry, setFailNextRetry] = React.useState('');

  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [rescheduleNextRetry, setRescheduleNextRetry] = React.useState('');
  const [rescheduleWindowStart, setRescheduleWindowStart] = React.useState('');
  const [rescheduleWindowEnd, setRescheduleWindowEnd] = React.useState('');
  const [rescheduleCourierName, setRescheduleCourierName] = React.useState('');
  const [rescheduleCourierPhone, setRescheduleCourierPhone] = React.useState('');
  const [rescheduleIncreaseMax, setRescheduleIncreaseMax] = React.useState(false);
  const [rescheduleNotes, setRescheduleNotes] = React.useState('');

  const [handoffOpen, setHandoffOpen] = React.useState(false);
  const [returnOpen, setReturnOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [depositCashOpen, setDepositCashOpen] = React.useState(false);
  const [depositMpesaOpen, setDepositMpesaOpen] = React.useState(false);

  const loadTimeline = React.useCallback(
    async (fulfillmentId: string) => {
      setLoadingTimelineId(fulfillmentId);
      try {
        const timeline = await fetchFulfillmentDeliveryTimeline(
          session,
          fulfillmentId,
          organizationId,
        );
        setTimelines((prev) => ({ ...prev, [fulfillmentId]: timeline }));
      } catch {
        // Non-fatal if timeline endpoint returns empty/404
      } finally {
        setLoadingTimelineId((prev) => (prev === fulfillmentId ? null : prev));
      }
    },
    [session, organizationId],
  );

  React.useEffect(() => {
    for (const f of fulfillments) {
      if (f.type === 'DELIVERY' && !timelines[f.id]) {
        void loadTimeline(f.id);
      }
    }
  }, [fulfillments, timelines, loadTimeline]);

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successMsg: string,
    refreshTimelineId?: string,
  ) => {
    setBusyKey(key);
    try {
      await fn();
      toast.success(successMsg);
      await onRefresh();
      if (refreshTimelineId) {
        await loadTimeline(refreshTimelineId);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyKey(null);
    }
  };

  const openCreateModal = (type: 'DELIVERY' | 'PICKUP' | 'PREORDER' = 'DELIVERY') => {
    setEditingFulfillment(null);
    const empty = createEmptyFulfillmentDraft(type);
    empty.deliveryAddressLine1 = defaultAddress.line1 ?? '';
    empty.deliveryCity = defaultAddress.city ?? '';
    empty.deliveryState = defaultAddress.state ?? '';
    empty.deliveryPostalCode = defaultAddress.postalCode ?? '';
    empty.deliveryCountry = defaultAddress.country ?? '';
    setFormDraft(empty);
    setFormOpen(true);
  };

  const openEditModal = (f: ApiFulfillmentRecord) => {
    setEditingFulfillment(f);
    setFormDraft(draftStateFromFulfillment(f));
    setFormOpen(true);
  };

  const openPodDialog = (f: ApiFulfillmentRecord, mode: 'POD' | 'DELIVERED') => {
    setActiveTarget(f);
    setPodMethod(f.requiredPodMethod || 'NONE');
    setRecipientName('');
    setRecipientRelation('');
    setOtpCode('');
    setSignatureObjId('');
    setPhotoObjId('');
    setPodNotes('');
    setBypassPolicy(false);
    setPodMode(mode);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingFulfillment) {
      await runAction(
        `update-${editingFulfillment.id}`,
        async () => {
          await updateOrderFulfillment(
            session,
            editingFulfillment.id,
            buildUpdateFulfillmentPayload(formDraft),
            organizationId,
          );
          setFormOpen(false);
        },
        `Updated fulfillment ${editingFulfillment.fulfillmentNumber}`,
        editingFulfillment.type === 'DELIVERY' ? editingFulfillment.id : undefined,
      );
    } else {
      await runAction(
        'create-fulfillment',
        async () => {
          await createOrderFulfillment(
            session,
            {
              ...buildCreateFulfillmentPayload(formDraft),
              orderId,
              confirmImmediately: orderStatus !== 'DRAFT',
            },
            organizationId,
          );
          setFormOpen(false);
        },
        `Scheduled ${formDraft.type.toLowerCase()} fulfillment for ${orderNumber}`,
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Fulfillment, Deliveries & Pickups</h3>
          <p className="text-xs text-muted-foreground">
            Manage delivery dispatches, OTP/POD verification, retries, returns, and pickup handoffs
          </p>
        </div>
        {orderStatus !== 'CANCELLED' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => openCreateModal('PICKUP')}
            >
              <Plus className="size-3.5" />
              <span>Schedule Pickup</span>
            </Button>
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={() => openCreateModal('DELIVERY')}
            >
              <Truck className="size-3.5" />
              <span>Schedule Delivery</span>
            </Button>
          </div>
        ) : null}
      </div>

      {fulfillments.length === 0 ? (
        <div className="rounded-[6px] border border-dashed border-border p-8 text-center space-y-2">
          <p className="text-xs text-muted-foreground">
            No delivery, pickup, or preorder fulfillment is attached to {orderNumber} yet.
          </p>
          {orderStatus !== 'CANCELLED' ? (
            <div className="flex justify-center gap-2 pt-1">
              <Button
                variant="outline"
                size="xs"
                className="rounded-[4px]"
                onClick={() => openCreateModal('PREORDER')}
              >
                Create Preorder
              </Button>
              <Button
                variant="outline"
                size="xs"
                className="rounded-[4px]"
                onClick={() => openCreateModal('PICKUP')}
              >
                Create Pickup
              </Button>
              <Button
                size="xs"
                className="rounded-[4px]"
                onClick={() => openCreateModal('DELIVERY')}
              >
                Create Delivery
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {fulfillments.map((f) => {
            const isTerminal = f.status === 'COMPLETED' || f.status === 'CANCELLED';
            const depositPaidCents = getDepositPaidCents(f);
            const depositDueCents = Math.max(0, (f.depositRequiredCents ?? 0) - depositPaidCents);
            const addressSummary = [
              f.deliveryAddressLine1,
              f.deliveryCity,
              f.deliveryState,
              f.deliveryPostalCode,
              f.deliveryCountry,
            ]
              .filter(Boolean)
              .join(', ');
            const timeline = timelines[f.id];

            return (
              <div
                key={f.id}
                className="rounded-[6px] border border-border bg-surface-subtle overflow-hidden"
              >
                <div className="p-4 flex flex-wrap items-start justify-between gap-4 border-b border-border bg-card">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {f.fulfillmentNumber}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-[3px] border border-border bg-surface-subtle text-[10px] font-semibold uppercase tracking-wide">
                        {f.type}
                      </span>
                      <StatusBadge label={humanizeEnum(f.status)} />
                      {f.type === 'DELIVERY' ? (
                        <StatusBadge label={humanizeEnum(f.deliveryStage)} showDot={false} />
                      ) : null}
                      {f.trackingCode ? (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          Tracking: {f.trackingCode}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-muted-foreground space-y-0.5">
                      {f.type === 'DELIVERY' ? (
                        <p>
                          {addressSummary || 'No street address recorded'} ·{' '}
                          {humanizeEnum(f.deliveryMode)} · POD: {f.requiredPodMethod} · Attempts:{' '}
                          <span className="font-mono tabular-nums">
                            {f.attemptCount}/{f.maxAttempts}
                          </span>
                        </p>
                      ) : (
                        <p>
                          {f.pickupInstructions || 'Customer counter / warehouse pickup'}
                          {f.pickupWindowStart
                            ? ` · Window: ${formatShortDateTime(f.pickupWindowStart)} – ${formatShortDateTime(f.pickupWindowEnd)}`
                            : ''}
                        </p>
                      )}
                      {f.courierName || f.courierPhone ? (
                        <p>
                          Courier: {f.courierName || 'Unassigned'}{' '}
                          {f.courierPhone ? `(${f.courierPhone})` : ''}
                        </p>
                      ) : null}
                      {(f.depositRequiredCents ?? 0) > 0 || (f.codExpectedCents ?? 0) > 0 ? (
                        <p className="font-mono tabular-nums text-[11px]">
                          {(f.depositRequiredCents ?? 0) > 0
                            ? `Deposit: ${formatCurrency(depositPaidCents / 100, currency)} / ${formatCurrency((f.depositRequiredCents ?? 0) / 100, currency)} (${f.depositStatus})`
                            : ''}
                          {(f.depositRequiredCents ?? 0) > 0 && (f.codExpectedCents ?? 0) > 0
                            ? ' · '
                            : ''}
                          {(f.codExpectedCents ?? 0) > 0
                            ? `COD: ${formatCurrency((f.codExpectedCents ?? 0) / 100, currency)} (${f.codStatus})`
                            : ''}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Action Toolbar */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isTerminal ? (
                      <Button
                        size="xs"
                        variant="outline"
                        className="rounded-[4px] gap-1"
                        disabled={busyKey !== null}
                        onClick={() => openEditModal(f)}
                      >
                        <Edit3 className="size-3" />
                        <span>Edit</span>
                      </Button>
                    ) : null}

                    {depositDueCents > 0 && !isTerminal ? (
                      <>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          disabled={busyKey !== null}
                          onClick={() => {
                            setActiveTarget(f);
                            setDepositCashOpen(true);
                          }}
                        >
                          <Wallet className="size-3" />
                          <span>Deposit Cash</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          disabled={busyKey !== null}
                          onClick={() => {
                            setActiveTarget(f);
                            setDepositMpesaOpen(true);
                          }}
                        >
                          <Smartphone className="size-3" />
                          <span>Deposit M-Pesa</span>
                        </Button>
                      </>
                    ) : null}

                    {!isTerminal && f.status === 'PENDING' ? (
                      <Button
                        size="xs"
                        variant="outline"
                        className="rounded-[4px]"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(
                            `status-prog-${f.id}`,
                            async () => {
                              await transitionOrderFulfillmentStatus(
                                session,
                                f.id,
                                'IN_PROGRESS',
                                organizationId,
                              );
                            },
                            `${f.fulfillmentNumber} moved to In Progress`,
                            f.type === 'DELIVERY' ? f.id : undefined,
                          )
                        }
                      >
                        Start Prep
                      </Button>
                    ) : null}

                    {!isTerminal && f.status !== 'READY' ? (
                      <Button
                        size="xs"
                        variant="outline"
                        className="rounded-[4px]"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(
                            `status-ready-${f.id}`,
                            async () => {
                              await transitionOrderFulfillmentStatus(
                                session,
                                f.id,
                                'READY',
                                organizationId,
                              );
                            },
                            `${f.fulfillmentNumber} marked Ready`,
                            f.type === 'DELIVERY' ? f.id : undefined,
                          )
                        }
                      >
                        Mark Ready
                      </Button>
                    ) : null}

                    {(f.type === 'PICKUP' || f.type === 'PREORDER') && !isTerminal ? (
                      <Button
                        size="xs"
                        className="rounded-[4px] gap-1"
                        disabled={busyKey !== null}
                        onClick={() => {
                          setActiveTarget(f);
                          setHandoffOpen(true);
                        }}
                      >
                        <PackageCheck className="size-3" />
                        <span>Confirm Handoff</span>
                      </Button>
                    ) : null}

                    {f.type === 'DELIVERY' && !isTerminal ? (
                      <>
                        {f.deliveryStage !== 'OUT_FOR_DELIVERY' &&
                        f.deliveryStage !== 'DELIVERED' ? (
                          <Button
                            size="xs"
                            variant="outline"
                            className="rounded-[4px] gap-1"
                            disabled={busyKey !== null}
                            onClick={() => {
                              setActiveTarget(f);
                              setOfdCourierName(f.courierName ?? '');
                              setOfdCourierPhone(f.courierPhone ?? '');
                              setOfdNotes('');
                              setOfdOpen(true);
                            }}
                          >
                            <Truck className="size-3" />
                            <span>Out for Delivery</span>
                          </Button>
                        ) : null}
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runAction(
                              `otp-${f.id}`,
                              async () => {
                                const res = await issueFulfillmentDeliveryOtp(
                                  session,
                                  f.id,
                                  organizationId,
                                );
                                toast.info(
                                  `OTP expires ${formatShortDateTime(res.otpExpiresAt)} (${res.notification.status})`,
                                );
                              },
                              `Delivery OTP issued for ${f.fulfillmentNumber}`,
                              f.id,
                            )
                          }
                        >
                          <KeyRound className="size-3" />
                          <span>Issue OTP</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          disabled={busyKey !== null}
                          onClick={() => openPodDialog(f, 'POD')}
                        >
                          <ClipboardCheck className="size-3" />
                          <span>Record POD</span>
                        </Button>
                        <Button
                          size="xs"
                          className="rounded-[4px] gap-1"
                          disabled={busyKey !== null}
                          onClick={() => openPodDialog(f, 'DELIVERED')}
                        >
                          <CheckCircle2 className="size-3" />
                          <span>Mark Delivered</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1 text-status-warning-fg"
                          disabled={busyKey !== null}
                          onClick={() => {
                            setActiveTarget(f);
                            setFailReason('NO_ANSWER');
                            setFailNotes('');
                            setFailAutoReschedule(false);
                            setFailNextRetry('');
                            setFailOpen(true);
                          }}
                        >
                          <AlertTriangle className="size-3" />
                          <span>Attempt Failed</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          disabled={busyKey !== null}
                          onClick={() => {
                            setActiveTarget(f);
                            setRescheduleNextRetry('');
                            setRescheduleWindowStart('');
                            setRescheduleWindowEnd('');
                            setRescheduleCourierName(f.courierName ?? '');
                            setRescheduleCourierPhone(f.courierPhone ?? '');
                            setRescheduleIncreaseMax(false);
                            setRescheduleNotes('');
                            setRescheduleOpen(true);
                          }}
                        >
                          <CalendarClock className="size-3" />
                          <span>Reschedule</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1 text-status-error-fg"
                          disabled={busyKey !== null}
                          onClick={() => {
                            setActiveTarget(f);
                            setReturnOpen(true);
                          }}
                        >
                          <RotateCcw className="size-3" />
                          <span>Mark Returned</span>
                        </Button>
                      </>
                    ) : null}

                    {!isTerminal ? (
                      <Button
                        size="xs"
                        variant="ghost"
                        className="rounded-[4px] gap-1 text-status-error-fg hover:text-status-error-fg"
                        disabled={busyKey !== null}
                        onClick={() => {
                          setActiveTarget(f);
                          setCancelOpen(true);
                        }}
                      >
                        <XCircle className="size-3" />
                        <span>Cancel</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Delivery Timeline */}
                {f.type === 'DELIVERY' ? (
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] uppercase font-semibold tracking-wide text-muted-foreground flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        <span>Delivery Timeline</span>
                      </h4>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="h-6 text-[11px]"
                        disabled={loadingTimelineId === f.id}
                        onClick={() => void loadTimeline(f.id)}
                      >
                        {loadingTimelineId === f.id ? (
                          <Loader2 className="size-3 animate-spin mr-1" />
                        ) : null}
                        Refresh
                      </Button>
                    </div>
                    {timeline && timeline.events.length > 0 ? (
                      <div className="divide-y divide-border rounded-[4px] border border-border bg-card">
                        {timeline.events.map((evt, idx) => (
                          <div
                            key={`${evt.timestamp}-${idx}`}
                            className="px-3 py-2 flex flex-wrap items-start justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-foreground">{evt.title}</span>
                              <span className="ml-2 font-mono text-[10px] uppercase text-muted-foreground">
                                {evt.category}
                              </span>
                              {evt.details ? (
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                  {evt.details}
                                </p>
                              ) : null}
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-muted-foreground shrink-0">
                              {formatShortDateTime(evt.timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        {loadingTimelineId === f.id
                          ? 'Loading delivery events...'
                          : 'No delivery lifecycle events recorded yet.'}
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Fulfillment Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[88vh] flex flex-col">
          <form onSubmit={(e) => void handleSaveForm(e)} className="flex flex-col min-h-0 flex-1">
            <DialogHeader>
              <DialogTitle className="font-headline text-base font-bold">
                {editingFulfillment
                  ? `Edit Fulfillment ${editingFulfillment.fulfillmentNumber}`
                  : `Schedule Fulfillment for ${orderNumber}`}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Configure scheduling windows, address, courier, COD, deposit, and POD policy.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 overflow-y-auto flex-1 pr-1">
              <FulfillmentFormFields
                value={formDraft}
                onChange={setFormDraft}
                currency={currency}
                lockType={Boolean(editingFulfillment)}
              />
            </div>
            <DialogFooter className="pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px] h-8 text-xs"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="rounded-[4px] h-8 text-xs gap-1.5"
                disabled={busyKey !== null}
              >
                {busyKey !== null ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>{editingFulfillment ? 'Save Changes' : 'Create Fulfillment'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Out for Delivery Modal */}
      <Dialog open={ofdOpen} onOpenChange={setOfdOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeTarget) return;
              void runAction(
                `ofd-${activeTarget.id}`,
                async () => {
                  await markFulfillmentOutForDelivery(
                    session,
                    activeTarget.id,
                    {
                      courierName: ofdCourierName.trim() || null,
                      courierPhone: ofdCourierPhone.trim() || null,
                      notes: ofdNotes.trim() || null,
                    },
                    organizationId,
                  );
                  setOfdOpen(false);
                },
                `${activeTarget.fulfillmentNumber} dispatched Out for Delivery`,
                activeTarget.id,
              );
            }}
          >
            <DialogHeader>
              <DialogTitle className="font-headline text-base font-bold">
                Mark Out for Delivery
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Assign courier contact details before dispatching {activeTarget?.fulfillmentNumber}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Courier / Driver Name</Label>
                <Input
                  value={ofdCourierName}
                  onChange={(e) => setOfdCourierName(e.target.value)}
                  className="h-8 text-xs rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Courier Phone</Label>
                <Input
                  value={ofdCourierPhone}
                  onChange={(e) => setOfdCourierPhone(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Dispatch Notes</Label>
                <Textarea
                  value={ofdNotes}
                  onChange={(e) => setOfdNotes(e.target.value)}
                  rows={2}
                  className="text-xs rounded-[4px]"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setOfdOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busyKey !== null}>
                Dispatch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* POD / Mark Delivered Modal */}
      <Dialog open={podMode !== null} onOpenChange={(o) => !o && setPodMode(null)}>
        <DialogContent className="sm:max-w-lg">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeTarget || !podMode) return;
              const payload = {
                method: podMethod,
                recipientName: recipientName.trim() || null,
                recipientRelation: recipientRelation.trim() || null,
                otpCode: otpCode.trim() || null,
                signatureStoredObjectId: signatureObjId.trim() || null,
                photoStoredObjectId: photoObjId.trim() || null,
                notes: podNotes.trim() || null,
                bypassPolicy,
              };
              void runAction(
                `pod-${activeTarget.id}`,
                async () => {
                  if (podMode === 'POD') {
                    await recordFulfillmentPod(session, activeTarget.id, payload, organizationId);
                  } else {
                    await markFulfillmentDelivered(
                      session,
                      activeTarget.id,
                      payload,
                      organizationId,
                    );
                  }
                  setPodMode(null);
                },
                podMode === 'POD'
                  ? `Proof of delivery saved for ${activeTarget.fulfillmentNumber}`
                  : `${activeTarget.fulfillmentNumber} marked Delivered`,
                activeTarget.id,
              );
            }}
          >
            <DialogHeader>
              <DialogTitle className="font-headline text-base font-bold">
                {podMode === 'POD' ? 'Record Proof of Delivery' : 'Mark Delivery Completed'}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Policy requires{' '}
                <span className="font-mono font-semibold">
                  {activeTarget?.requiredPodMethod ?? 'NONE'}
                </span>
                .
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">POD Method</Label>
                  <Select
                    value={podMethod}
                    onValueChange={(v) => setPodMethod(v as PodMethodOption)}
                  >
                    <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                      <SelectValue>
                        {
                          (
                            {
                              NONE: 'None',
                              OTP: 'OTP Code',
                              SIGNATURE: 'Signature',
                              PHOTO: 'Photo',
                              COMBINED: 'Combined',
                            } as Record<string, string>
                          )[podMethod]
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">None</SelectItem>
                      <SelectItem value="OTP">OTP Code</SelectItem>
                      <SelectItem value="SIGNATURE">Signature</SelectItem>
                      <SelectItem value="PHOTO">Photo</SelectItem>
                      <SelectItem value="COMBINED">Combined</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">OTP Code (if required)</Label>
                  <Input
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="6-digit code"
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Recipient Name</Label>
                  <Input
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="h-8 text-xs rounded-[4px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Relation (opt.)</Label>
                  <Input
                    value={recipientRelation}
                    onChange={(e) => setRecipientRelation(e.target.value)}
                    placeholder="Receiver, guard, spouse..."
                    className="h-8 text-xs rounded-[4px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Signature File ID (opt.)</Label>
                  <Input
                    value={signatureObjId}
                    onChange={(e) => setSignatureObjId(e.target.value)}
                    placeholder="Stored object UUID"
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Photo File ID (opt.)</Label>
                  <Input
                    value={photoObjId}
                    onChange={(e) => setPhotoObjId(e.target.value)}
                    placeholder="Stored object UUID"
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Notes</Label>
                <Textarea
                  value={podNotes}
                  onChange={(e) => setPodNotes(e.target.value)}
                  rows={2}
                  className="text-xs rounded-[4px]"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Checkbox
                  id="pod-bypass"
                  checked={bypassPolicy}
                  onCheckedChange={(v) => setBypassPolicy(Boolean(v))}
                />
                <Label
                  htmlFor="pod-bypass"
                  className="text-xs text-muted-foreground cursor-pointer"
                >
                  Bypass org POD policy verification (manager override)
                </Label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setPodMode(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busyKey !== null}>
                {podMode === 'POD' ? 'Save POD' : 'Confirm Delivered'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Failed Attempt Modal */}
      <Dialog open={failOpen} onOpenChange={setFailOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeTarget) return;
              void runAction(
                `fail-${activeTarget.id}`,
                async () => {
                  await recordFulfillmentFailedAttempt(
                    session,
                    activeTarget.id,
                    {
                      failureReason: failReason,
                      notes: failNotes.trim() || null,
                      autoReschedule: failAutoReschedule,
                      nextRetryAt: toIsoOrNull(failNextRetry),
                    },
                    organizationId,
                  );
                  setFailOpen(false);
                },
                `Recorded failed delivery attempt on ${activeTarget.fulfillmentNumber}`,
                activeTarget.id,
              );
            }}
          >
            <DialogHeader>
              <DialogTitle className="font-headline text-base font-bold">
                Record Failed Delivery Attempt
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Logs attempt history and optionally schedules the next retry window.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Failure Reason</Label>
                <Select value={failReason} onValueChange={(v) => setFailReason(v as FailedReason)}>
                  <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                    <SelectValue>
                      {FAILED_REASONS.find((r) => r.value === failReason)?.label ?? failReason}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {FAILED_REASONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Next Retry At (opt.)</Label>
                <Input
                  type="datetime-local"
                  value={failNextRetry}
                  onChange={(e) => setFailNextRetry(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="fail-auto-reschedule"
                  checked={failAutoReschedule}
                  onCheckedChange={(v) => setFailAutoReschedule(Boolean(v))}
                />
                <Label htmlFor="fail-auto-reschedule" className="text-xs cursor-pointer">
                  Automatically reschedule delivery
                </Label>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Notes</Label>
                <Textarea
                  value={failNotes}
                  onChange={(e) => setFailNotes(e.target.value)}
                  rows={2}
                  className="text-xs rounded-[4px]"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setFailOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busyKey !== null}>
                Log Failed Attempt
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reschedule Delivery Modal */}
      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeTarget) return;
              void runAction(
                `resched-${activeTarget.id}`,
                async () => {
                  await rescheduleFulfillmentDelivery(
                    session,
                    activeTarget.id,
                    {
                      nextRetryAt: toIsoOrNull(rescheduleNextRetry),
                      deliveryWindowStart: toIsoOrNull(rescheduleWindowStart),
                      deliveryWindowEnd: toIsoOrNull(rescheduleWindowEnd),
                      courierName: rescheduleCourierName.trim() || null,
                      courierPhone: rescheduleCourierPhone.trim() || null,
                      increaseMaxAttempts: rescheduleIncreaseMax,
                      notes: rescheduleNotes.trim() || null,
                    },
                    organizationId,
                  );
                  setRescheduleOpen(false);
                },
                `Rescheduled delivery ${activeTarget.fulfillmentNumber}`,
                activeTarget.id,
              );
            }}
          >
            <DialogHeader>
              <DialogTitle className="font-headline text-base font-bold">
                Reschedule Delivery
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Update the retry time, delivery window, or courier assignment.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Next Retry At</Label>
                <Input
                  type="datetime-local"
                  value={rescheduleNextRetry}
                  onChange={(e) => setRescheduleNextRetry(e.target.value)}
                  className="h-8 text-xs font-mono rounded-[4px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Window Start</Label>
                  <Input
                    type="datetime-local"
                    value={rescheduleWindowStart}
                    onChange={(e) => setRescheduleWindowStart(e.target.value)}
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Window End</Label>
                  <Input
                    type="datetime-local"
                    value={rescheduleWindowEnd}
                    onChange={(e) => setRescheduleWindowEnd(e.target.value)}
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Courier Name</Label>
                  <Input
                    value={rescheduleCourierName}
                    onChange={(e) => setRescheduleCourierName(e.target.value)}
                    className="h-8 text-xs rounded-[4px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Courier Phone</Label>
                  <Input
                    value={rescheduleCourierPhone}
                    onChange={(e) => setRescheduleCourierPhone(e.target.value)}
                    className="h-8 text-xs font-mono rounded-[4px]"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="resched-inc-max"
                  checked={rescheduleIncreaseMax}
                  onCheckedChange={(v) => setRescheduleIncreaseMax(Boolean(v))}
                />
                <Label htmlFor="resched-inc-max" className="text-xs cursor-pointer">
                  Increase max delivery attempts by 1
                </Label>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Notes</Label>
                <Textarea
                  value={rescheduleNotes}
                  onChange={(e) => setRescheduleNotes(e.target.value)}
                  rows={2}
                  className="text-xs rounded-[4px]"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRescheduleOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busyKey !== null}>
                Reschedule
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pickup Handoff */}
      <ReasonConfirmDialog
        open={handoffOpen}
        onOpenChange={setHandoffOpen}
        title={`Confirm Pickup Handoff — ${activeTarget?.fulfillmentNumber ?? ''}`}
        description="Records customer pickup handoff and marks this fulfillment as completed."
        confirmLabel="Complete Handoff"
        placeholder="Collected by customer, ID verified..."
        destructive={false}
        submitting={busyKey !== null}
        onSubmit={(notes) => {
          if (!activeTarget) return;
          void runAction(
            `handoff-${activeTarget.id}`,
            async () => {
              await confirmFulfillmentPickupHandoff(
                session,
                activeTarget.id,
                notes || null,
                organizationId,
              );
              setHandoffOpen(false);
            },
            `Completed pickup handoff for ${activeTarget.fulfillmentNumber}`,
          );
        }}
      />

      {/* Mark Returned */}
      <ReasonConfirmDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        title={`Mark Returned — ${activeTarget?.fulfillmentNumber ?? ''}`}
        description="Marks this delivery as returned to origin warehouse."
        confirmLabel="Mark Returned"
        placeholder="Max attempts exceeded, customer refused..."
        required
        destructive
        submitting={busyKey !== null}
        onSubmit={(reason) => {
          if (!activeTarget) return;
          void runAction(
            `return-${activeTarget.id}`,
            async () => {
              await markFulfillmentReturned(session, activeTarget.id, reason, organizationId);
              setReturnOpen(false);
            },
            `Marked ${activeTarget.fulfillmentNumber} as Returned`,
            activeTarget.id,
          );
        }}
      />

      {/* Cancel Fulfillment */}
      <ReasonConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel Fulfillment — ${activeTarget?.fulfillmentNumber ?? ''}`}
        description="Cancels this scheduled delivery, pickup, or preorder record."
        confirmLabel="Cancel Fulfillment"
        placeholder="Reason for cancellation..."
        destructive
        submitting={busyKey !== null}
        onSubmit={(reason) => {
          if (!activeTarget) return;
          void runAction(
            `cancel-f-${activeTarget.id}`,
            async () => {
              await cancelOrderFulfillment(session, activeTarget.id, reason, organizationId);
              setCancelOpen(false);
            },
            `Cancelled fulfillment ${activeTarget.fulfillmentNumber}`,
          );
        }}
      />

      {/* Deposit Cash */}
      <CashPaymentDialog
        open={depositCashOpen}
        onOpenChange={setDepositCashOpen}
        title={`Record Deposit — ${activeTarget?.fulfillmentNumber ?? ''}`}
        currency={currency}
        defaultAmountCents={
          activeTarget
            ? Math.max(
                0,
                (activeTarget.depositRequiredCents ?? 0) - getDepositPaidCents(activeTarget),
              )
            : 0
        }
        submitting={busyKey !== null}
        onSubmit={async (payload) => {
          if (!activeTarget) return;
          await runAction(
            `dep-cash-${activeTarget.id}`,
            async () => {
              await recordFulfillmentDepositCash(
                session,
                activeTarget.id,
                {
                  amountCents: payload.amountCents,
                  cashTenderedCents: payload.cashTenderedCents,
                  reference: payload.reference,
                  notes: payload.notes,
                },
                organizationId,
              );
              setDepositCashOpen(false);
            },
            `Recorded deposit on ${activeTarget.fulfillmentNumber}`,
          );
        }}
      />

      {/* Deposit M-Pesa */}
      <MpesaStkDialog
        open={depositMpesaOpen}
        onOpenChange={setDepositMpesaOpen}
        title={`M-Pesa Deposit — ${activeTarget?.fulfillmentNumber ?? ''}`}
        currency={currency}
        defaultPhone={customerPhone}
        defaultAccountReference={activeTarget?.fulfillmentNumber ?? orderNumber}
        defaultAmountCents={
          activeTarget
            ? Math.max(
                0,
                (activeTarget.depositRequiredCents ?? 0) - getDepositPaidCents(activeTarget),
              )
            : 0
        }
        submitting={busyKey !== null}
        onSubmit={async (payload) => {
          if (!activeTarget) return null;
          setBusyKey(`dep-mpesa-${activeTarget.id}`);
          try {
            const res = await initiateFulfillmentDepositMpesa(
              session,
              activeTarget.id,
              payload,
              organizationId,
            );
            toast.success(`M-Pesa deposit prompt sent for ${activeTarget.fulfillmentNumber}`);
            await onRefresh();
            return {
              customerMessage: res.stkResponse.customerMessage,
              checkoutRequestId: res.stkResponse.checkoutRequestId,
              simulated: res.stkResponse.simulated,
            };
          } catch (err) {
            toast.error(getApiErrorMessage(err));
            return null;
          } finally {
            setBusyKey(null);
          }
        }}
      />
    </div>
  );
}
