import { useEffect, useMemo, useState } from 'react';
import { PackagePlus, Plus, Trash2, UserPlus } from 'lucide-react';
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
import { Checkbox } from '@scace/ui/checkbox';
import type {
  Customer,
  NewPreorderItemInput,
  NewPreorderRequest,
  PreorderItemAddon,
  PreorderType,
  Product,
  ProductAddon,
  ScaceAddonGroup,
  ScaceAddonSelection,
  TenderMethod,
} from '@/src/types/pos';
import { PreorderItemCombobox } from './PreorderItemCombobox';

interface PreorderCreateSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customers: Customer[];
  products: Product[];
  onLoadItemAddons?: (
    itemId: string,
  ) => Promise<{ addonGroups: ScaceAddonGroup[]; addons: ProductAddon[] }>;
  onCreateCustomer?: (input: {
    name: string;
    phone?: string;
    email?: string;
    accountType: 'Retail' | 'Corporate';
  }) => Promise<Customer>;
  onSubmit: (req: NewPreorderRequest) => Promise<void>;
}

const DEFAULT_DUE_DATE = () => {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
};

export function PreorderCreateSheet({
  open,
  onOpenChange,
  customers,
  products,
  onLoadItemAddons,
  onCreateCustomer,
  onSubmit,
}: PreorderCreateSheetProps) {
  const [createdCustomers, setCreatedCustomers] = useState<Customer[]>([]);

  const availableCustomers = useMemo(() => {
    const seen = new Set(customers.map((c) => c.id));
    return [...createdCustomers.filter((c) => !seen.has(c.id)), ...customers];
  }, [customers, createdCustomers]);

  const defaultCustomer = useMemo(
    () => availableCustomers.find((c) => c.id !== 'c-000') ?? availableCustomers[0],
    [availableCustomers],
  );

  const [orderType, setOrderType] = useState<PreorderType>('Custom Order');
  const [customerId, setCustomerId] = useState(defaultCustomer?.id ?? '');
  const [dueDate, setDueDate] = useState(DEFAULT_DUE_DATE);
  const [dimensions, setDimensions] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<NewPreorderItemInput[]>([
    {
      productId: null,
      sku: 'CUST-01',
      name: '',
      quantity: 1,
      unitPrice: 0,
      customDetails: '',
    },
  ]);
  const [lineAddonGroups, setLineAddonGroups] = useState<Record<number, ScaceAddonGroup[]>>({});
  const [lineBasePrices, setLineBasePrices] = useState<Record<number, number>>({});
  const [loadingAddonLines, setLoadingAddonLines] = useState<Record<number, boolean>>({});
  const [initialDeposit, setInitialDeposit] = useState('0');
  const [depositTenderMethod, setDepositTenderMethod] = useState<TenderMethod>('M-Pesa STK');
  const [depositPaymentCode, setDepositPaymentCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerType, setNewCustomerType] = useState<'Retail' | 'Corporate'>('Retail');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [newCustomerError, setNewCustomerError] = useState('');

  useEffect(() => {
    if (open) {
      setCustomerId((prev) => prev || defaultCustomer?.id || '');
      setDueDate(DEFAULT_DUE_DATE());
      setDepositPaymentCode('');
      setShowNewCustomerForm(false);
      setNewCustomerError('');
      setError('');
    }
  }, [open, defaultCustomer]);

  const selectedCustomer = availableCustomers.find((c) => c.id === customerId) ?? defaultCustomer;

  const resetNewCustomerForm = () => {
    setNewCustomerType('Retail');
    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewCustomerEmail('');
    setNewCustomerError('');
  };

  const handleCreateAndAttachCustomer = async () => {
    if (!onCreateCustomer) return;
    const trimmedName = newCustomerName.trim();
    if (!trimmedName) {
      setNewCustomerError('Customer or company name is required.');
      return;
    }
    setCreatingCustomer(true);
    setNewCustomerError('');
    try {
      const created = await onCreateCustomer({
        name: trimmedName,
        phone: newCustomerPhone.trim() || undefined,
        email: newCustomerEmail.trim() || undefined,
        accountType: newCustomerType,
      });
      setCreatedCustomers((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      setCustomerId(created.id);
      resetNewCustomerForm();
      setShowNewCustomerForm(false);
    } catch (err) {
      setNewCustomerError(err instanceof Error ? err.message : 'Unable to create customer.');
    } finally {
      setCreatingCustomer(false);
    }
  };

  const orderTotal = useMemo(
    () =>
      roundCurrency(
        items.reduce((sum, item) => sum + (item.unitPrice || 0) * (item.quantity || 0), 0),
      ),
    [items],
  );

  const parsedDeposit = roundCurrency(
    Number.parseFloat(initialDeposit.replace(/[^0-9.]/g, '')) || 0,
  );
  const remainingBalance = Math.max(0, roundCurrency(orderTotal - parsedDeposit));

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
    setLineAddonGroups((prev) => {
      const next: Record<number, ScaceAddonGroup[]> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki < index) next[ki] = v;
        else if (ki > index) next[ki - 1] = v;
      });
      return next;
    });
    setLineBasePrices((prev) => {
      const next: Record<number, number> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki < index) next[ki] = v;
        else if (ki > index) next[ki - 1] = v;
      });
      return next;
    });
  };

  const loadAddonsForLine = (index: number, itemId: string, templateId?: string | null) => {
    if (!onLoadItemAddons || !itemId) return;
    setLoadingAddonLines((prev) => ({ ...prev, [index]: true }));
    onLoadItemAddons(itemId)
      .then(async (res) => {
        if (res.addonGroups.length === 0 && templateId && templateId !== itemId) {
          return onLoadItemAddons(templateId);
        }
        return res;
      })
      .then((res) => {
        setLineAddonGroups((prev) => ({ ...prev, [index]: res.addonGroups }));
      })
      .catch(() => {
        setLineAddonGroups((prev) => ({ ...prev, [index]: [] }));
      })
      .finally(() => {
        setLoadingAddonLines((prev) => ({ ...prev, [index]: false }));
      });
  };

  const handleSelectCatalogProduct = (index: number, prod: Product) => {
    const preferredVariant =
      prod.variants?.find((v) => prod.isService || v.stockCount > 0) ??
      prod.variants?.[0] ??
      null;
    const basePrice = preferredVariant ? preferredVariant.unitPrice : prod.unitPrice;
    setLineBasePrices((prev) => ({ ...prev, [index]: basePrice }));
    handleUpdateLine(index, {
      productId: prod.id,
      variantId: preferredVariant?.id ?? null,
      variantName: preferredVariant?.label ?? null,
      sku: preferredVariant?.sku ?? prod.sku,
      name: prod.name,
      unitPrice: basePrice,
      addonSelections: [],
      addons: [],
    });
    if (prod.addonGroups?.length) {
      setLineAddonGroups((prev) => ({ ...prev, [index]: prod.addonGroups! }));
    } else {
      loadAddonsForLine(index, preferredVariant?.id ?? prod.id, prod.scaceTemplateId);
    }
  };

  const handleSelectLineVariant = (index: number, prod: Product, variantId: string) => {
    const variant = prod.variants?.find((v) => v.id === variantId);
    if (!variant) return;
    const currentAddonsDelta = (items[index]?.addons ?? []).reduce(
      (sum, a) => sum + a.totalPriceDelta,
      0,
    );
    setLineBasePrices((prev) => ({ ...prev, [index]: variant.unitPrice }));
    handleUpdateLine(index, {
      variantId: variant.id,
      variantName: variant.label,
      sku: variant.sku || prod.sku,
      unitPrice: roundCurrency(variant.unitPrice + currentAddonsDelta),
    });
    if (!prod.addonGroups?.length) {
      loadAddonsForLine(index, variant.id, prod.scaceTemplateId);
    }
  };

  const handleToggleLineAddon = (
    index: number,
    group: ScaceAddonGroup,
    optionId: string,
    checked: boolean,
  ) => {
    const currentLine = items[index];
    if (!currentLine) return;
    const groups = lineAddonGroups[index] ?? [];
    const existingIds = new Set(
      (currentLine.addonSelections ?? []).map((s) => s.addonOptionId),
    );
    if (!checked) {
      existingIds.delete(optionId);
    } else if (group.maxSelections === 1) {
      for (const opt of group.options) existingIds.delete(opt.addonOptionId);
      existingIds.add(optionId);
    } else {
      const selectedInGroup = group.options.filter((o) =>
        existingIds.has(o.addonOptionId),
      ).length;
      if (group.maxSelections > 0 && selectedInGroup >= group.maxSelections) return;
      existingIds.add(optionId);
    }

    const nextSelections: ScaceAddonSelection[] = [];
    const nextAddons: PreorderItemAddon[] = [];
    let addonsDelta = 0;
    for (const grp of groups) {
      for (const opt of grp.options) {
        if (existingIds.has(opt.addonOptionId)) {
          nextSelections.push({
            addonGroupId: grp.addonGroupId,
            addonOptionId: opt.addonOptionId,
            quantity: 1,
          });
          nextAddons.push({
            addonGroupId: grp.addonGroupId,
            addonOptionId: opt.addonOptionId,
            groupName: grp.name,
            optionName: opt.name,
            quantity: 1,
            unitPriceDelta: opt.price,
            totalPriceDelta: opt.price,
          });
          addonsDelta += opt.price;
        }
      }
    }
    const basePrice = lineBasePrices[index] ?? currentLine.unitPrice;
    handleUpdateLine(index, {
      addonSelections: nextSelections,
      addons: nextAddons,
      unitPrice: roundCurrency(basePrice + addonsDelta),
    });
  };

  const resetForm = () => {
    setOrderType('Custom Order');
    setCustomerId(defaultCustomer?.id ?? '');
    setDueDate(DEFAULT_DUE_DATE());
    setDimensions('');
    setSpecifications('');
    setNotes('');
    setItems([
      {
        productId: null,
        sku: 'CUST-01',
        name: '',
        quantity: 1,
        unitPrice: 0,
        customDetails: '',
      },
    ]);
    setLineAddonGroups({});
    setLineBasePrices({});
    setLoadingAddonLines({});
    setInitialDeposit('0');
    setDepositTenderMethod('M-Pesa STK');
    setDepositPaymentCode('');
    resetNewCustomerForm();
    setShowNewCustomerForm(false);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedCustomer) {
      setError('Select a customer account before saving.');
      return;
    }
    if (items.length === 0) {
      setError('Add at least one product or custom item.');
      return;
    }
    for (let i = 0; i < items.length; i += 1) {
      if (!items[i].name.trim()) {
        setError(`Line #${i + 1} needs an item name or description.`);
        return;
      }
      if (!Number.isFinite(items[i].quantity) || items[i].quantity <= 0) {
        setError(`Quantity for "${items[i].name}" must be greater than zero.`);
        return;
      }
      if (!Number.isFinite(items[i].unitPrice) || items[i].unitPrice < 0) {
        setError(`Unit price for "${items[i].name}" cannot be negative.`);
        return;
      }
      const groups = lineAddonGroups[i] ?? [];
      const selectedIds = new Set(
        (items[i].addonSelections ?? []).map((s) => s.addonOptionId),
      );
      for (const grp of groups) {
        const count = grp.options.filter((o) => selectedIds.has(o.addonOptionId)).length;
        const minReq = grp.required ? Math.max(1, grp.minSelections) : grp.minSelections;
        if (count < minReq) {
          setError(
            `Select at least ${minReq} option${minReq === 1 ? '' : 's'} for "${grp.name}" on ${items[i].name}.`,
          );
          return;
        }
      }
    }
    if (parsedDeposit < 0 || parsedDeposit > orderTotal + 0.001) {
      setError('Initial deposit must be between Ksh 0.00 and the order total.');
      return;
    }

    const trimmedDepositCode = depositPaymentCode.trim();
    if (parsedDeposit > 0 && trimmedDepositCode && !isValidPaymentCode(trimmedDepositCode)) {
      setError('Payment code must contain at least 3 digits.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        orderType,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        dueDate,
        dimensions,
        specifications,
        notes,
        items,
        initialDeposit: parsedDeposit,
        depositTenderMethod,
        depositPaymentCode:
          parsedDeposit > 0 && trimmedDepositCode
            ? normalizePaymentCode(trimmedDepositCode)
            : undefined,
      });
      resetForm();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[620px] max-w-full data-[side=right]:sm:max-w-[620px]">
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <SheetHeader>
            <SheetTitle>New Preorder / Custom Order</SheetTitle>
            <SheetDescription>
              Attach custom specs, dimensions, due date, and deposit tracking to a customer
            </SheetDescription>
          </SheetHeader>

          <form
            id="create-preorder-form"
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto p-6 flex flex-col gap-5"
          >
            {/* Order Type & Customer */}
            <div className="flex flex-col gap-3">
              <div>
                <Label className="block text-xs text-muted-foreground mb-1.5">Order Type</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Custom Order', 'Preorder'] as const).map((typeOption) => (
                    <button
                      key={typeOption}
                      type="button"
                      onClick={() => setOrderType(typeOption)}
                      className={cn(
                        'flex items-center gap-2 p-2.5 rounded border text-left text-xs font-medium cursor-pointer transition-colors whitespace-nowrap',
                        orderType === typeOption
                          ? 'border-primary bg-surface-low text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span
                        className={cn(
                          'w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0',
                          orderType === typeOption ? 'border-primary' : 'border-muted-foreground',
                        )}
                      >
                        {orderType === typeOption && (
                          <span className="w-2 h-2 rounded-full bg-primary" />
                        )}
                      </span>
                      <span>{typeOption}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="preorder-customer" className="text-xs text-muted-foreground">
                      Customer Account
                    </Label>
                    {onCreateCustomer && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewCustomerForm((prev) => !prev);
                          setNewCustomerError('');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-3 h-3" aria-hidden="true" />
                        <span>{showNewCustomerForm ? 'Cancel' : 'New customer'}</span>
                      </button>
                    )}
                  </div>
                  <Select value={customerId} onValueChange={(v) => v !== null && setCustomerId(v)}>
                    <SelectTrigger id="preorder-customer" className="h-8 text-xs">
                      <SelectValue placeholder="Select customer...">
                        {customerId
                          ? availableCustomers.find((c) => c.id === customerId)?.name
                          : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {availableCustomers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} ({c.accountId})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="col-span-1 space-y-1">
                  <Label htmlFor="preorder-due-date" className="text-xs text-muted-foreground">
                    Due Date
                  </Label>
                  <Input
                    id="preorder-due-date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-8 text-xs font-mono-tabular"
                    required
                  />
                </div>
              </div>

              {onCreateCustomer && showNewCustomerForm && (
                <div className="rounded border border-border bg-surface-low p-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Create &amp; Attach Customer
                    </span>
                    <div className="inline-flex items-center border border-border bg-card p-0.5">
                      {(['Retail', 'Corporate'] as const).map((typeOption) => (
                        <button
                          key={typeOption}
                          type="button"
                          onClick={() => setNewCustomerType(typeOption)}
                          className={cn(
                            'px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors',
                            newCustomerType === typeOption
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {typeOption}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2 space-y-1">
                      <Label
                        htmlFor="preorder-new-customer-name"
                        className="text-[11px] text-muted-foreground"
                      >
                        Customer / Company Name *
                      </Label>
                      <Input
                        id="preorder-new-customer-name"
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCreateAndAttachCustomer();
                          }
                        }}
                        placeholder="e.g. Savanna Logistics Ltd"
                        className="h-8 text-xs bg-card"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label
                        htmlFor="preorder-new-customer-phone"
                        className="text-[11px] text-muted-foreground"
                      >
                        Phone
                      </Label>
                      <Input
                        id="preorder-new-customer-phone"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCreateAndAttachCustomer();
                          }
                        }}
                        placeholder="+254 712 345 678"
                        className="h-8 text-xs bg-card font-mono-tabular"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label
                        htmlFor="preorder-new-customer-email"
                        className="text-[11px] text-muted-foreground"
                      >
                        Email (optional)
                      </Label>
                      <Input
                        id="preorder-new-customer-email"
                        type="email"
                        value={newCustomerEmail}
                        onChange={(e) => setNewCustomerEmail(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCreateAndAttachCustomer();
                          }
                        }}
                        placeholder="orders@customer.com"
                        className="h-8 text-xs bg-card"
                      />
                    </div>
                  </div>

                  {newCustomerError && (
                    <p className="text-[11px] text-destructive">{newCustomerError}</p>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={creatingCustomer}
                      onClick={() => {
                        resetNewCustomerForm();
                        setShowNewCustomerForm(false);
                      }}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={creatingCustomer || !newCustomerName.trim()}
                      onClick={() => void handleCreateAndAttachCustomer()}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <UserPlus className="w-3 h-3" aria-hidden="true" />
                      <span>{creatingCustomer ? 'Saving...' : 'Create & Attach'}</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Customization Specs */}
            <div className="border-t border-border pt-4 flex flex-col gap-3">
              <h3 className="text-xs font-semibold text-foreground">
                Customization &amp; Specifications
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="preorder-dimensions" className="text-xs text-muted-foreground">
                    Dimensions / Sizing
                  </Label>
                  <Input
                    id="preorder-dimensions"
                    value={dimensions}
                    onChange={(e) => setDimensions(e.target.value)}
                    placeholder="e.g. 240cm x 210cm or 50mm x 25mm"
                    className="h-8 text-xs font-mono-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="preorder-specs" className="text-xs text-muted-foreground">
                    Material / Technical Specs
                  </Label>
                  <Input
                    id="preorder-specs"
                    value={specifications}
                    onChange={(e) => setSpecifications(e.target.value)}
                    placeholder="e.g. Matte powder steel, Channel 4 RF"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="preorder-notes" className="text-xs text-muted-foreground">
                  Production &amp; Pickup Notes
                </Label>
                <textarea
                  id="preorder-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Calibration, packaging, or branch pickup instructions..."
                  className="w-full rounded border border-input bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="border-t border-border pt-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-foreground">Order Items</h3>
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

              <div className="flex flex-col gap-2.5">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded border border-border bg-surface-low p-3 flex flex-col gap-2"
                  >
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-6 space-y-1">
                        <Label
                          htmlFor={`create-preorder-item-${idx}`}
                          className="text-[11px] text-muted-foreground"
                        >
                          Item / Custom Description
                        </Label>
                        <PreorderItemCombobox
                          id={`create-preorder-item-${idx}`}
                          value={item.name}
                          selectedProductId={item.productId}
                          products={products}
                          onChangeName={(name) => {
                            handleUpdateLine(idx, {
                              name,
                              productId: null,
                              variantId: null,
                              variantName: null,
                              addonSelections: [],
                              addons: [],
                            });
                            setLineAddonGroups((prev) => ({ ...prev, [idx]: [] }));
                          }}
                          onSelectProduct={(prod) => handleSelectCatalogProduct(idx, prod)}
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
                          aria-label={`Remove line ${idx + 1}`}
                          disabled={items.length === 1}
                          onClick={() => handleRemoveLine(idx)}
                          className="h-8 w-8 bg-card text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {(() => {
                      const prod = item.productId
                        ? products.find((p) => p.id === item.productId)
                        : undefined;
                      const variants = prod?.variants ?? [];
                      const addonGroups = lineAddonGroups[idx] ?? [];
                      const isLoadingAddons = Boolean(loadingAddonLines[idx]);
                      const selectedIds = new Set(
                        (item.addonSelections ?? []).map((s) => s.addonOptionId),
                      );
                      return (
                        <>
                          {prod && variants.length > 0 && (
                            <div className="space-y-1 pt-1">
                              <Label className="text-[11px] text-muted-foreground">
                                Variant
                              </Label>
                              <Select
                                value={item.variantId ?? variants[0]?.id ?? ''}
                                onValueChange={(v) =>
                                  v && handleSelectLineVariant(idx, prod, v)
                                }
                              >
                                <SelectTrigger className="h-7 text-[11px] bg-card">
                                  <SelectValue placeholder="Choose variant...">
                                    {(() => {
                                      const v = variants.find((variant) => variant.id === (item.variantId ?? variants[0]?.id));
                                      return v ? `${v.label} · ${formatKsh(v.unitPrice)}` : undefined;
                                    })()}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  {variants.map((v) => (
                                    <SelectItem key={v.id} value={v.id}>
                                      {v.label} · {formatKsh(v.unitPrice)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}

                          {isLoadingAddons && (
                            <p className="text-[11px] text-muted-foreground">
                              Loading add-on options…
                            </p>
                          )}

                          {!isLoadingAddons && addonGroups.length > 0 && (
                            <div className="border-t border-border/70 pt-2 flex flex-col gap-2">
                              {addonGroups.map((grp) => (
                                <div key={grp.addonGroupId} className="space-y-1">
                                  <p className="text-[11px] font-medium text-foreground">
                                    {grp.name}
                                    {grp.required ? ' (Required)' : ' (Optional)'}
                                    {grp.maxSelections === 1 ? ' · Choose 1' : ''}
                                  </p>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {grp.options.map((opt) => {
                                      const checked = selectedIds.has(opt.addonOptionId);
                                      return (
                                        <label
                                          key={opt.addonOptionId}
                                          className="flex items-center gap-2 rounded border border-border bg-card px-2 py-1.5 text-[11px] cursor-pointer"
                                        >
                                          <Checkbox
                                            checked={checked}
                                            onCheckedChange={(c) =>
                                              handleToggleLineAddon(
                                                idx,
                                                grp,
                                                opt.addonOptionId,
                                                Boolean(c),
                                              )
                                            }
                                          />
                                          <span className="truncate flex-1 text-foreground">
                                            {opt.name}
                                          </span>
                                          <span className="font-mono-tabular text-muted-foreground shrink-0">
                                            {opt.price > 0
                                              ? `+${formatKsh(opt.price)}`
                                              : 'Incl.'}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()}

                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-4">
                        <Input
                          value={item.sku}
                          onChange={(e) => handleUpdateLine(idx, { sku: e.target.value })}
                          placeholder="SKU / Ref"
                          className="h-7 text-[11px] font-mono-tabular bg-card"
                        />
                      </div>
                      <div className="col-span-8">
                        <Input
                          value={item.customDetails}
                          onChange={(e) => handleUpdateLine(idx, { customDetails: e.target.value })}
                          placeholder="Item customization (engraving, message on cake, finish...)"
                          className="h-7 text-[11px] bg-card"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Deposit & Balance */}
            <div className="border-t border-border pt-4 flex flex-col gap-3">
              <h3 className="text-xs font-semibold text-foreground">
                Deposit &amp; Balance Tracking
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="preorder-deposit" className="text-xs text-muted-foreground">
                    Initial Deposit Paid (Ksh)
                  </Label>
                  <Input
                    id="preorder-deposit"
                    type="number"
                    min={0}
                    step="0.01"
                    value={initialDeposit}
                    onChange={(e) => setInitialDeposit(e.target.value)}
                    className="h-8 text-xs font-mono-tabular tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="preorder-tender" className="text-xs text-muted-foreground">
                    Deposit Tender
                  </Label>
                  <Select
                    value={depositTenderMethod}
                    onValueChange={(v) => setDepositTenderMethod(v as TenderMethod)}
                  >
                    <SelectTrigger id="preorder-tender" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="M-Pesa STK">M-Pesa STK</SelectItem>
                      <SelectItem value="Airtel Money">Airtel Money</SelectItem>
                      <SelectItem value="Cash">Cash</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="preorder-deposit-code" className="text-xs text-muted-foreground">
                  Manual Payment Code (Optional · min 3 digits)
                </Label>
                <Input
                  id="preorder-deposit-code"
                  type="text"
                  value={depositPaymentCode}
                  onChange={(e) => setDepositPaymentCode(e.target.value)}
                  disabled={parsedDeposit <= 0}
                  placeholder="e.g. 4092 or MP4092"
                  className="h-8 text-xs font-mono-tabular uppercase"
                  autoComplete="off"
                />
                {parsedDeposit > 0 &&
                  depositPaymentCode.trim().length > 0 &&
                  !isValidPaymentCode(depositPaymentCode) && (
                    <p className="text-[11px] text-destructive">
                      Payment code must contain at least 3 digits.
                    </p>
                  )}
              </div>

              <div className="grid grid-cols-3 gap-3 rounded border border-border bg-surface-low px-3.5 py-2.5">
                <div>
                  <p className="text-[11px] text-muted-foreground">Order Total</p>
                  <p className="font-mono-tabular text-sm font-semibold text-foreground tabular-nums">
                    {formatKsh(orderTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Deposit Paid</p>
                  <p className="font-mono-tabular text-sm font-semibold text-success tabular-nums">
                    {formatKsh(parsedDeposit)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Remaining Balance</p>
                  <p className="font-mono-tabular text-sm font-semibold text-foreground tabular-nums">
                    {formatKsh(remainingBalance)}
                  </p>
                </div>
              </div>
            </div>

            {error && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                {error}
              </p>
            )}
          </form>
        </div>

        <SheetFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-preorder-form" size="sm" disabled={submitting}>
            <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? 'Creating...' : 'Create Order'}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
