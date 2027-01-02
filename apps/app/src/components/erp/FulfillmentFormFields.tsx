import type {
  FulfillmentsCreateFulfillmentInput,
  FulfillmentsUpdateFulfillmentInput,
} from '@scace/sdk';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Textarea } from '@scace/ui/textarea';
import {
  formatMoneyInputFromCents,
  parseMoneyToCents,
  parseOptionalNonNegativeInt,
  parseOptionalPositiveInt,
  toDateTimeLocalValue,
  toIsoOrNull,
} from '@/lib/document-utils';
import { formatCurrencyCodeLabel } from '@/lib/erp-logic';
import type { ApiFulfillmentRecord } from '@/lib/orders-api';

export type FulfillmentTypeOption = 'DELIVERY' | 'PICKUP' | 'PREORDER';
export type DeliveryModeOption = 'IN_HOUSE' | 'THIRD_PARTY';
export type PodMethodOption = 'NONE' | 'SIGNATURE' | 'PHOTO' | 'OTP' | 'COMBINED';

export interface FulfillmentDraftState {
  type: FulfillmentTypeOption;
  scheduledFulfillmentAt: string;
  depositRequired: string;
  preparationNotes: string;
  // Pickup
  pickupWindowStart: string;
  pickupWindowEnd: string;
  pickupInstructions: string;
  // Delivery
  deliveryMode: DeliveryModeOption;
  deliveryFee: string;
  parcelCount: string;
  totalWeightGrams: string;
  codExpected: string;
  requiredPodMethod: PodMethodOption;
  maxAttempts: string;
  deliveryAddressLine1: string;
  deliveryAddressLine2: string;
  deliveryCity: string;
  deliveryState: string;
  deliveryPostalCode: string;
  deliveryCountry: string;
  deliveryInstructions: string;
  deliveryWindowStart: string;
  deliveryWindowEnd: string;
  courierName: string;
  courierPhone: string;
}

export function createEmptyFulfillmentDraft(
  type: FulfillmentTypeOption = 'DELIVERY',
): FulfillmentDraftState {
  return {
    type,
    scheduledFulfillmentAt: '',
    depositRequired: '',
    preparationNotes: '',
    pickupWindowStart: '',
    pickupWindowEnd: '',
    pickupInstructions: '',
    deliveryMode: 'IN_HOUSE',
    deliveryFee: '',
    parcelCount: '1',
    totalWeightGrams: '',
    codExpected: '',
    requiredPodMethod: 'NONE',
    maxAttempts: '3',
    deliveryAddressLine1: '',
    deliveryAddressLine2: '',
    deliveryCity: '',
    deliveryState: '',
    deliveryPostalCode: '',
    deliveryCountry: '',
    deliveryInstructions: '',
    deliveryWindowStart: '',
    deliveryWindowEnd: '',
    courierName: '',
    courierPhone: '',
  };
}

export function draftStateFromFulfillment(f: ApiFulfillmentRecord): FulfillmentDraftState {
  return {
    type: f.type,
    scheduledFulfillmentAt: toDateTimeLocalValue(f.scheduledFulfillmentAt),
    depositRequired: f.depositRequiredCents
      ? formatMoneyInputFromCents(f.depositRequiredCents)
      : '',
    preparationNotes: f.preparationNotes ?? '',
    pickupWindowStart: toDateTimeLocalValue(f.pickupWindowStart),
    pickupWindowEnd: toDateTimeLocalValue(f.pickupWindowEnd),
    pickupInstructions: f.pickupInstructions ?? '',
    deliveryMode: f.deliveryMode ?? 'IN_HOUSE',
    deliveryFee: f.deliveryFeeCents ? formatMoneyInputFromCents(f.deliveryFeeCents) : '',
    parcelCount: String(f.parcelCount || 1),
    totalWeightGrams: f.totalWeightGrams ? String(f.totalWeightGrams) : '',
    codExpected: f.codExpectedCents ? formatMoneyInputFromCents(f.codExpectedCents) : '',
    requiredPodMethod: f.requiredPodMethod ?? 'NONE',
    maxAttempts: String(f.maxAttempts || 3),
    deliveryAddressLine1: f.deliveryAddressLine1 ?? '',
    deliveryAddressLine2: f.deliveryAddressLine2 ?? '',
    deliveryCity: f.deliveryCity ?? '',
    deliveryState: f.deliveryState ?? '',
    deliveryPostalCode: f.deliveryPostalCode ?? '',
    deliveryCountry: f.deliveryCountry ?? '',
    deliveryInstructions: f.deliveryInstructions ?? '',
    deliveryWindowStart: toDateTimeLocalValue(f.deliveryWindowStart),
    deliveryWindowEnd: toDateTimeLocalValue(f.deliveryWindowEnd),
    courierName: f.courierName ?? '',
    courierPhone: f.courierPhone ?? '',
  };
}

export function buildCreateFulfillmentPayload(
  draft: FulfillmentDraftState,
): Omit<FulfillmentsCreateFulfillmentInput, 'orderId'> {
  const common: Omit<FulfillmentsCreateFulfillmentInput, 'orderId'> = {
    type: draft.type,
    scheduledFulfillmentAt: toIsoOrNull(draft.scheduledFulfillmentAt),
    depositRequiredCents: parseMoneyToCents(draft.depositRequired) ?? 0,
    preparationNotes: draft.preparationNotes.trim() || null,
  };

  if (draft.type === 'PICKUP' || draft.type === 'PREORDER') {
    common.pickupWindowStart = toIsoOrNull(draft.pickupWindowStart);
    common.pickupWindowEnd = toIsoOrNull(draft.pickupWindowEnd);
    common.pickupInstructions = draft.pickupInstructions.trim() || null;
  }

  if (draft.type === 'DELIVERY') {
    common.deliveryMode = draft.deliveryMode;
    common.deliveryFeeCents = parseMoneyToCents(draft.deliveryFee) ?? 0;
    common.parcelCount = parseOptionalPositiveInt(draft.parcelCount) ?? 1;
    common.totalWeightGrams = parseOptionalNonNegativeInt(draft.totalWeightGrams) ?? null;
    common.codExpectedCents = parseMoneyToCents(draft.codExpected) ?? 0;
    common.requiredPodMethod = draft.requiredPodMethod;
    common.maxAttempts = parseOptionalPositiveInt(draft.maxAttempts) ?? 3;
    common.deliveryAddressLine1 = draft.deliveryAddressLine1.trim() || null;
    common.deliveryAddressLine2 = draft.deliveryAddressLine2.trim() || null;
    common.deliveryCity = draft.deliveryCity.trim() || null;
    common.deliveryState = draft.deliveryState.trim() || null;
    common.deliveryPostalCode = draft.deliveryPostalCode.trim() || null;
    common.deliveryCountry = draft.deliveryCountry.trim() || null;
    common.deliveryInstructions = draft.deliveryInstructions.trim() || null;
    common.deliveryWindowStart = toIsoOrNull(draft.deliveryWindowStart);
    common.deliveryWindowEnd = toIsoOrNull(draft.deliveryWindowEnd);
    common.courierName = draft.courierName.trim() || null;
    common.courierPhone = draft.courierPhone.trim() || null;
  }

  return common;
}

export function buildUpdateFulfillmentPayload(
  draft: FulfillmentDraftState,
): FulfillmentsUpdateFulfillmentInput {
  const payload = buildCreateFulfillmentPayload(draft);
  const { type: _omitType, ...updateFields } = payload;
  return updateFields;
}

export function FulfillmentFormFields({
  value,
  onChange,
  currency,
  lockType = false,
}: {
  value: FulfillmentDraftState;
  onChange: (next: FulfillmentDraftState) => void;
  currency: string;
  lockType?: boolean;
}) {
  const set = <K extends keyof FulfillmentDraftState>(
    key: K,
    fieldVal: FulfillmentDraftState[K],
  ) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Fulfillment Type</Label>
          <Select
            value={value.type}
            onValueChange={(v) => set('type', v as FulfillmentTypeOption)}
            disabled={lockType}
          >
            <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
              <SelectValue>
                {
                  (
                    { DELIVERY: 'Delivery', PICKUP: 'Pickup', PREORDER: 'Preorder' } as Record<
                      string,
                      string
                    >
                  )[value.type]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="DELIVERY">Delivery</SelectItem>
              <SelectItem value="PICKUP">Pickup</SelectItem>
              <SelectItem value="PREORDER">Preorder</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Scheduled Target</Label>
          <Input
            type="datetime-local"
            value={value.scheduledFulfillmentAt}
            onChange={(e) => set('scheduledFulfillmentAt', e.target.value)}
            className="h-8 text-xs font-mono rounded-[4px]"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Deposit Required ({formatCurrencyCodeLabel(currency)})</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            value={value.depositRequired}
            onChange={(e) => set('depositRequired', e.target.value)}
            placeholder="0.00"
            className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
          />
        </div>
      </div>

      {value.type === 'DELIVERY' ? (
        <div className="space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Street Address Line 1</Label>
              <Input
                value={value.deliveryAddressLine1}
                onChange={(e) => set('deliveryAddressLine1', e.target.value)}
                placeholder="Building, street name, suite"
                className="h-8 text-xs rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Address Line 2 (opt.)</Label>
              <Input
                value={value.deliveryAddressLine2}
                onChange={(e) => set('deliveryAddressLine2', e.target.value)}
                placeholder="Floor / landmark"
                className="h-8 text-xs rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">City</Label>
              <Input
                value={value.deliveryCity}
                onChange={(e) => set('deliveryCity', e.target.value)}
                placeholder="Nairobi"
                className="h-8 text-xs rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">State / County (opt.)</Label>
              <Input
                value={value.deliveryState}
                onChange={(e) => set('deliveryState', e.target.value)}
                className="h-8 text-xs rounded-[4px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Postal Code</Label>
                <Input
                  value={value.deliveryPostalCode}
                  onChange={(e) => set('deliveryPostalCode', e.target.value)}
                  className="h-8 text-xs rounded-[4px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Country</Label>
                <Input
                  value={value.deliveryCountry}
                  onChange={(e) => set('deliveryCountry', e.target.value)}
                  placeholder="KE"
                  className="h-8 text-xs rounded-[4px]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Delivery Mode</Label>
              <Select
                value={value.deliveryMode}
                onValueChange={(v) => set('deliveryMode', v as DeliveryModeOption)}
              >
                <SelectTrigger className="w-full h-8 text-xs rounded-[4px]">
                  <SelectValue>
                    {
                      (
                        { IN_HOUSE: 'In-House', THIRD_PARTY: 'Third-Party' } as Record<
                          string,
                          string
                        >
                      )[value.deliveryMode]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN_HOUSE">In-House</SelectItem>
                  <SelectItem value="THIRD_PARTY">Third-Party</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Required POD</Label>
              <Select
                value={value.requiredPodMethod}
                onValueChange={(v) => set('requiredPodMethod', v as PodMethodOption)}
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
                      )[value.requiredPodMethod]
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
              <Label className="text-xs">Parcels</Label>
              <Input
                type="number"
                min="1"
                value={value.parcelCount}
                onChange={(e) => set('parcelCount', e.target.value)}
                className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Max Attempts</Label>
              <Input
                type="number"
                min="1"
                value={value.maxAttempts}
                onChange={(e) => set('maxAttempts', e.target.value)}
                className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Delivery Fee ({formatCurrencyCodeLabel(currency)})</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={value.deliveryFee}
                onChange={(e) => set('deliveryFee', e.target.value)}
                placeholder="0.00"
                className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">COD Expected ({formatCurrencyCodeLabel(currency)})</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={value.codExpected}
                onChange={(e) => set('codExpected', e.target.value)}
                placeholder="0.00"
                className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Weight (grams, opt.)</Label>
              <Input
                type="number"
                min="0"
                value={value.totalWeightGrams}
                onChange={(e) => set('totalWeightGrams', e.target.value)}
                className="h-8 text-xs font-mono tabular-nums rounded-[4px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Window Start</Label>
              <Input
                type="datetime-local"
                value={value.deliveryWindowStart}
                onChange={(e) => set('deliveryWindowStart', e.target.value)}
                className="h-8 text-xs font-mono rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Window End</Label>
              <Input
                type="datetime-local"
                value={value.deliveryWindowEnd}
                onChange={(e) => set('deliveryWindowEnd', e.target.value)}
                className="h-8 text-xs font-mono rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Courier Name (opt.)</Label>
              <Input
                value={value.courierName}
                onChange={(e) => set('courierName', e.target.value)}
                placeholder="Driver / 3PL carrier"
                className="h-8 text-xs rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Courier Phone (opt.)</Label>
              <Input
                value={value.courierPhone}
                onChange={(e) => set('courierPhone', e.target.value)}
                placeholder="+254..."
                className="h-8 text-xs font-mono rounded-[4px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Delivery Instructions</Label>
            <Textarea
              value={value.deliveryInstructions}
              onChange={(e) => set('deliveryInstructions', e.target.value)}
              rows={2}
              placeholder="Gate code, call on arrival..."
              className="text-xs rounded-[4px]"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Pickup Window Start</Label>
              <Input
                type="datetime-local"
                value={value.pickupWindowStart}
                onChange={(e) => set('pickupWindowStart', e.target.value)}
                className="h-8 text-xs font-mono rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Pickup Window End</Label>
              <Input
                type="datetime-local"
                value={value.pickupWindowEnd}
                onChange={(e) => set('pickupWindowEnd', e.target.value)}
                className="h-8 text-xs font-mono rounded-[4px]"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Pickup / Preorder Instructions</Label>
            <Textarea
              value={value.pickupInstructions}
              onChange={(e) => set('pickupInstructions', e.target.value)}
              rows={2}
              placeholder="Bring order number, ID, or collect at loading bay..."
              className="text-xs rounded-[4px]"
            />
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <Label className="text-xs">Preparation Notes (internal)</Label>
        <Input
          value={value.preparationNotes}
          onChange={(e) => set('preparationNotes', e.target.value)}
          placeholder="Fragile packing, cold chain, gift wrap..."
          className="h-8 text-xs rounded-[4px]"
        />
      </div>
    </div>
  );
}
