import { useEffect, useState } from 'react';
import { Check, Printer, RotateCcw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Switch } from '@/src/components/ui/switch';
import { ReceiptBarcodeSvg } from '@/src/components/pos/ReceiptBarcodeSvg';
import { cn, formatKsh } from '@/src/lib/utils';
import { SEED_SETTINGS } from '@/src/services/seedData';
import type { ShiftSession, TerminalSettings } from '@/src/types/pos';

interface ReceiptCustomizationViewProps {
  shift: ShiftSession;
  settings: TerminalSettings;
  onSaveSettings: (next: TerminalSettings) => Promise<void>;
  onPrintTestReceipt: (draftSettings: TerminalSettings) => Promise<void>;
}

const SAMPLE_ITEMS: Array<{
  name: string;
  variantLabel?: string;
  addons?: Array<{ name: string; price: number }>;
  qty: number;
  unitPrice: number;
}> = [
  {
    name: 'Handheld Rugged POS Terminal',
    variantLabel: '4G LTE + Dual SIM · 64GB',
    addons: [{ name: 'Charging Dock', price: 58 }],
    qty: 1,
    unitPrice: 553,
  },
  { name: 'Thermal Label Roll (1000ct)', qty: 2, unitPrice: 28.4 },
];

export function ReceiptCustomizationView({
  shift,
  settings,
  onSaveSettings,
  onPrintTestReceipt,
}: ReceiptCustomizationViewProps) {
  const [draft, setDraft] = useState<TerminalSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft((prev) => ({
      ...prev,
      receiptBusinessName: SEED_SETTINGS.receiptBusinessName,
      receiptHeaderSubtitle: SEED_SETTINGS.receiptHeaderSubtitle,
      receiptAddressLine: SEED_SETTINGS.receiptAddressLine,
      receiptPhone: SEED_SETTINGS.receiptPhone,
      receiptTaxPin: SEED_SETTINGS.receiptTaxPin,
      receiptFooterMessage: SEED_SETTINGS.receiptFooterMessage,
      receiptPromoLine: SEED_SETTINGS.receiptPromoLine,
      receiptPaperWidth: SEED_SETTINGS.receiptPaperWidth,
      receiptShowLogo: SEED_SETTINGS.receiptShowLogo,
      receiptShowCashier: SEED_SETTINGS.receiptShowCashier,
      receiptShowCustomer: SEED_SETTINGS.receiptShowCustomer,
      receiptShowTaxBreakdown: SEED_SETTINGS.receiptShowTaxBreakdown,
      receiptShowBarcode: SEED_SETTINGS.receiptShowBarcode,
      receiptShowQrCode: SEED_SETTINGS.receiptShowQrCode,
    }));
  };

  const subtotal = 609.8;
  const discount = 30.49;
  const tax = 47.79;
  const total = 627.1;
  const isCompact = draft.receiptPaperWidth === '58mm';

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-sm font-semibold text-foreground truncate">Receipt Customization</h1>
          <span className="font-mono-tabular text-xs text-muted-foreground whitespace-nowrap shrink-0">
            {draft.receiptPaperWidth} ESC/POS · {shift.branchName}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="whitespace-nowrap shrink-0"
            onClick={handleResetDefaults}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="whitespace-nowrap shrink-0"
            onClick={() => void onPrintTestReceipt(draft)}
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Test Slip</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            className="whitespace-nowrap shrink-0"
            onClick={handleSave}
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Layout'}</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 min-h-0 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start overflow-y-auto">
        <section className="lg:col-span-7 flex flex-col gap-5">
          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-border pb-2.5 gap-3">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-foreground">
                  Header Identity &amp; Paper Roll
                </h2>
                <p className="text-xs text-muted-foreground">
                  Configure merchant details and ESC/POS column width.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Paper Width">
                {(['80mm', '58mm'] as const).map((width) => (
                  <button
                    key={width}
                    type="button"
                    aria-pressed={draft.receiptPaperWidth === width}
                    onClick={() => setDraft({ ...draft, receiptPaperWidth: width })}
                    className={cn(
                      'h-8 px-3 rounded border text-xs font-mono-tabular font-medium transition-colors cursor-pointer whitespace-nowrap',
                      draft.receiptPaperWidth === width
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-foreground hover:bg-surface-container',
                    )}
                  >
                    {width}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <Label htmlFor="receipt-business-name" className="text-[11px]">
                  Business Display Name
                </Label>
                <Input
                  id="receipt-business-name"
                  value={draft.receiptBusinessName}
                  onChange={(e) => setDraft({ ...draft, receiptBusinessName: e.target.value })}
                  placeholder="SCACE POS"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="receipt-header-subtitle" className="text-[11px]">
                  Header Tagline / Subtitle
                </Label>
                <Input
                  id="receipt-header-subtitle"
                  value={draft.receiptHeaderSubtitle}
                  onChange={(e) => setDraft({ ...draft, receiptHeaderSubtitle: e.target.value })}
                  placeholder="Retail & Industrial Supply"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="receipt-address-line" className="text-[11px]">
                  Store Street Address
                </Label>
                <Input
                  id="receipt-address-line"
                  value={draft.receiptAddressLine}
                  onChange={(e) => setDraft({ ...draft, receiptAddressLine: e.target.value })}
                  placeholder="420 West Fulton Market, Chicago"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="receipt-phone" className="text-[11px]">
                  Contact Phone
                </Label>
                <Input
                  id="receipt-phone"
                  value={draft.receiptPhone}
                  onChange={(e) => setDraft({ ...draft, receiptPhone: e.target.value })}
                  placeholder="+254 700 409 281"
                  className="h-8 text-xs font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="receipt-tax-pin" className="text-[11px]">
                  Tax / KRA PIN
                </Label>
                <Input
                  id="receipt-tax-pin"
                  value={draft.receiptTaxPin}
                  onChange={(e) => setDraft({ ...draft, receiptTaxPin: e.target.value })}
                  placeholder="PIN: P051224811A"
                  className="h-8 text-xs font-mono-tabular"
                />
              </div>
            </div>
          </article>

          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="border-b border-border pb-2.5">
              <h2 className="font-display text-[15px] font-semibold text-foreground">
                Printed Slip Elements
              </h2>
            </div>

            <div className="divide-y divide-border">
              <div className="py-2.5 first:pt-0 flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="toggle-logo" className="text-xs font-medium text-foreground">
                    Show Brand Monogram
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Print compact vector emblem at the top of thermal slips
                  </p>
                </div>
                <Switch
                  id="toggle-logo"
                  checked={draft.receiptShowLogo}
                  onCheckedChange={(v) => setDraft({ ...draft, receiptShowLogo: v })}
                />
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="toggle-cashier" className="text-xs font-medium text-foreground">
                    Show Cashier Name
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Include signed-in operator name on checkout receipts
                  </p>
                </div>
                <Switch
                  id="toggle-cashier"
                  checked={draft.receiptShowCashier}
                  onCheckedChange={(v) => setDraft({ ...draft, receiptShowCashier: v })}
                />
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="toggle-customer" className="text-xs font-medium text-foreground">
                    Show Customer Account
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Display walk-in or corporate account name below header
                  </p>
                </div>
                <Switch
                  id="toggle-customer"
                  checked={draft.receiptShowCustomer}
                  onCheckedChange={(v) => setDraft({ ...draft, receiptShowCustomer: v })}
                />
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="toggle-tax" className="text-xs font-medium text-foreground">
                    Show Tax &amp; Discount Breakdown
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Print itemized subtotal, tier discount, and sales tax lines
                  </p>
                </div>
                <Switch
                  id="toggle-tax"
                  checked={draft.receiptShowTaxBreakdown}
                  onCheckedChange={(v) => setDraft({ ...draft, receiptShowTaxBreakdown: v })}
                />
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="toggle-barcode" className="text-xs font-medium text-foreground">
                    Show Order Lookup Barcode
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Print scannable receipt barcode for fast refunds &amp; lookups
                  </p>
                </div>
                <Switch
                  id="toggle-barcode"
                  checked={draft.receiptShowBarcode}
                  onCheckedChange={(v) => setDraft({ ...draft, receiptShowBarcode: v })}
                />
              </div>

              <div className="py-2.5 last:pb-0 flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="toggle-qr" className="text-xs font-medium text-foreground">
                    Show Digital Verification QR
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Embed eTIMS / digital invoice verification QR code at bottom
                  </p>
                </div>
                <Switch
                  id="toggle-qr"
                  checked={draft.receiptShowQrCode}
                  onCheckedChange={(v) => setDraft({ ...draft, receiptShowQrCode: v })}
                />
              </div>
            </div>
          </article>

          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3.5">
            <div className="border-b border-border pb-2.5">
              <h2 className="font-display text-[15px] font-semibold text-foreground">
                Footer &amp; Return Policy
              </h2>
            </div>

            <div className="space-y-1">
              <Label htmlFor="receipt-footer-message" className="text-[11px]">
                Footer Greeting
              </Label>
              <Input
                id="receipt-footer-message"
                value={draft.receiptFooterMessage}
                onChange={(e) => setDraft({ ...draft, receiptFooterMessage: e.target.value })}
                placeholder="Thank you for your business"
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="receipt-promo-line" className="text-[11px]">
                Return / Promotional Notice
              </Label>
              <Input
                id="receipt-promo-line"
                value={draft.receiptPromoLine}
                onChange={(e) => setDraft({ ...draft, receiptPromoLine: e.target.value })}
                placeholder="Returns accepted within 14 days with original receipt."
                className="h-8 text-xs"
              />
            </div>
          </article>
        </section>

        <aside className="lg:col-span-5 lg:sticky lg:top-0 bg-surface-low border border-border rounded-md p-5 flex flex-col items-center gap-4">
          <div className="w-full flex items-center justify-between text-xs border-b border-border pb-2.5">
            <span className="font-medium text-foreground">Live Thermal Preview</span>
            <span className="font-mono-tabular text-muted-foreground">
              {isCompact ? '58mm · 32 cols' : '80mm · 42 cols'}
            </span>
          </div>

          <div
            id="receipt-live-preview"
            data-paper-width={draft.receiptPaperWidth}
            className={cn(
              'bg-card border border-border rounded p-4 font-mono-tabular text-[11px] text-foreground leading-relaxed transition-[width] duration-150',
              isCompact ? 'w-[232px]' : 'w-[300px]',
            )}
          >
            <div className="text-center border-b border-dashed border-border pb-2.5 mb-2.5">
              {draft.receiptShowLogo && (
                <div className="w-8 h-8 mx-auto mb-1.5 rounded bg-primary text-primary-foreground flex items-center justify-center">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M4 7l8-4 8 4-8 4-8-4z" />
                    <path d="M4 12l8 4 8-4" />
                    <path d="M4 17l8 4 8-4" />
                  </svg>
                </div>
              )}
              <p className="text-sm font-bold tracking-tight break-words">
                {draft.receiptBusinessName.trim() || 'SCACE POS'}
              </p>
              {draft.receiptHeaderSubtitle.trim() && (
                <p className="text-[10px] text-muted-foreground break-words">
                  {draft.receiptHeaderSubtitle}
                </p>
              )}
              {draft.receiptAddressLine.trim() && (
                <p className="text-[10px] text-muted-foreground break-words">
                  {draft.receiptAddressLine}
                </p>
              )}
              {(draft.receiptPhone.trim() || draft.receiptTaxPin.trim()) && (
                <p className="text-[10px] text-muted-foreground break-words">
                  {[draft.receiptPhone.trim(), draft.receiptTaxPin.trim()]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <p className="mt-1.5">
                {draft.branchLocation} · {draft.registerNumber}
              </p>
              <p className="mt-0.5">Receipt #POS-4090 · 10:42</p>
              {draft.receiptShowCashier && <p>Cashier: {shift.cashierName}</p>}
              {draft.receiptShowCustomer && <p>Customer: Meridian Logistics</p>}
            </div>

            <div className="space-y-1.5 border-b border-dashed border-border pb-2 mb-2">
              {SAMPLE_ITEMS.map((item) => (
                <div key={item.name}>
                  <p className="font-medium break-words">{item.name}</p>
                  {item.variantLabel && (
                    <p className="text-[10px] text-muted-foreground pl-2 break-words">
                      Variant: {item.variantLabel}
                    </p>
                  )}
                  {item.addons?.map((addon) => (
                    <div
                      key={addon.name}
                      className="flex justify-between text-[10px] text-muted-foreground pl-2"
                    >
                      <span className="truncate">+ {addon.name}</span>
                      <span className="tabular-nums">+{formatKsh(addon.price)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-muted-foreground">
                    <span>
                      {item.qty} × {formatKsh(item.unitPrice)}
                    </span>
                    <span className="text-foreground tabular-nums">
                      {formatKsh(item.qty * item.unitPrice)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1 border-b border-dashed border-border pb-2 mb-2">
              {draft.receiptShowTaxBreakdown && (
                <>
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatKsh(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>-{formatKsh(discount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sales Tax</span>
                    <span>{formatKsh(tax)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between font-bold text-xs pt-1 border-t border-border">
                <span>TOTAL</span>
                <span>{formatKsh(total)}</span>
              </div>
            </div>

            <div className="space-y-0.5 text-muted-foreground">
              <div className="flex justify-between">
                <span>Tender</span>
                <span className="text-foreground">M-Pesa STK</span>
              </div>
              <div className="flex justify-between">
                <span>Tendered</span>
                <span className="text-foreground">{formatKsh(total)}</span>
              </div>
            </div>

            {draft.receiptShowBarcode && <ReceiptBarcodeSvg value="POS-4090" />}

            {draft.receiptShowQrCode && (
              <div className="flex flex-col items-center gap-1 pt-2.5">
                <div className="p-1.5 bg-white border border-border rounded">
                  <QRCodeSVG value="https://verify.scace-pos.local/r/POS-4090" size={72} />
                </div>
                <span className="text-[10px] text-muted-foreground">Scan for e-Receipt</span>
              </div>
            )}

            <div className="text-center text-muted-foreground mt-3 pt-2 border-t border-dashed border-border space-y-1">
              <p className="text-foreground font-medium">
                {draft.receiptFooterMessage.trim() || 'Thank you for your business'}
              </p>
              {draft.receiptPromoLine.trim() && (
                <p className="text-[10px] leading-snug break-words">{draft.receiptPromoLine}</p>
              )}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
