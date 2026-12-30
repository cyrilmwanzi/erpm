import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Textarea } from '@scace/ui/textarea';
import { Check, FileText, ImageOff, Receipt, Upload, X } from 'lucide-react';
import * as React from 'react';
import {
  buildSampleDocumentPreviewHtml,
  DOCUMENT_TEMPLATE_OPTIONS,
  type DocumentTemplateId,
  getDocumentTemplateLabel,
  MAX_DOCUMENT_ASSET_DATA_URI_LENGTH,
  type OrganizationDocumentSettings,
  sanitizeDocumentAssetUrl,
  validateDocumentAssetUrlInput,
} from '@/lib/document-templates';
import { cn } from '@/lib/utils';

export interface DocumentTemplatesSettingsPanelProps {
  value: OrganizationDocumentSettings;
  onChange: (next: OrganizationDocumentSettings) => void;
  organizationName: string;
  currency: string;
  disabled?: boolean;
  logoError?: string | null;
  signatureError?: string | null;
}

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function TemplateWireframe({ id }: { id: DocumentTemplateId }) {
  if (id === 'editorial_bar') {
    return (
      <div className="h-20 w-full rounded-[4px] border border-border bg-card p-2 flex flex-col justify-between gap-1">
        <div className="flex justify-between items-start gap-2">
          <div className="space-y-0.5">
            <div className="h-1.5 w-1.5 rotate-45 border border-[#9b4b63]/80" />
            <div className="h-1.5 w-11 rounded-[1px] bg-foreground/80" />
          </div>
          <div className="space-y-0.5 pt-1 text-right">
            <div className="h-1 w-9 rounded-[1px] bg-foreground/60 ml-auto" />
            <div className="h-0.5 w-7 rounded-[1px] bg-muted-foreground/35 ml-auto" />
          </div>
        </div>
        <div className="flex-1 flex gap-1.5 items-stretch min-h-0">
          <div className="w-1.5 bg-foreground/85 shrink-0" />
          <div className="flex-1 flex flex-col justify-between py-0.5">
            <div className="h-1.5 w-9 rounded-[1px] bg-foreground/80" />
            <div className="space-y-0.5 border-t border-b border-foreground/45 py-1">
              <div className="h-0.5 w-full bg-muted-foreground/30" />
              <div className="h-0.5 w-4/5 bg-muted-foreground/25" />
            </div>
            <div className="flex justify-end">
              <div className="h-1 w-7 rounded-[1px] bg-foreground/75" />
            </div>
          </div>
        </div>
        <div className="border-t border-foreground/60 pt-0.5">
          <div className="h-0.5 w-12 bg-muted-foreground/35" />
        </div>
      </div>
    );
  }

  if (id === 'modern_executive') {
    return (
      <div className="h-20 w-full rounded-[4px] border border-border bg-card p-2 flex flex-col justify-between">
        <div className="flex justify-between items-start gap-2">
          <div className="space-y-0.5 pt-1">
            <div className="h-1 w-9 rounded-[1px] bg-muted-foreground/45" />
            <div className="h-0.5 w-11 rounded-[1px] bg-muted-foreground/30" />
          </div>
          <div className="space-y-0.5">
            <div className="h-2 w-10 rounded-[1px] bg-foreground/75 ml-auto" />
            <div className="h-0.5 w-7 rounded-[1px] bg-muted-foreground/40 ml-auto" />
          </div>
        </div>
        <div className="border-t border-b border-foreground/40 py-1.5 space-y-1">
          <div className="h-0.5 w-full bg-foreground/35" />
          <div className="h-0.5 w-4/5 bg-muted-foreground/25" />
          <div className="h-0.5 w-3/4 bg-muted-foreground/25" />
        </div>
        <div className="border-t border-foreground/35 pt-1 flex justify-between items-end">
          <div className="flex items-center gap-1">
            <div className="w-0.5 h-2 bg-foreground/65" />
            <div className="h-0.5 w-8 bg-muted-foreground/35" />
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <div className="h-1 w-6 rounded-full bg-foreground/45" />
            <div className="h-px w-8 bg-foreground/55" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-20 w-full rounded-[4px] border border-border bg-card p-2 flex flex-col justify-between">
      <div className="flex justify-between items-start gap-2 pb-1 border-b border-border">
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded-[2px] bg-foreground/80" />
          <div className="h-1.5 w-10 rounded-[1px] bg-foreground/65" />
        </div>
        <div className="h-4 w-9 rounded-[2px] border border-border bg-muted/60" />
      </div>
      <div className="border border-border rounded-[2px] overflow-hidden">
        <div className="h-2 bg-muted/80 border-b border-border" />
        <div className="h-2.5 bg-card" />
      </div>
      <div className="flex justify-end">
        <div className="h-2.5 w-11 rounded-[2px] border border-border bg-muted/60" />
      </div>
    </div>
  );
}

function AssetPreviewBox({
  url,
  alt,
  invalid,
}: {
  url: string | null | undefined;
  alt: string;
  invalid?: boolean;
}) {
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const safeUrl = invalid ? null : sanitizeDocumentAssetUrl(url);
  const broken = Boolean(safeUrl && brokenUrl === safeUrl);

  return (
    <div className="h-14 w-28 shrink-0 rounded-[4px] border border-border bg-muted/40 flex items-center justify-center overflow-hidden p-1.5">
      {safeUrl && !broken ? (
        <img
          src={safeUrl}
          alt={alt}
          className="max-h-full max-w-full object-contain"
          onError={() => setBrokenUrl(safeUrl)}
        />
      ) : (
        <div className="flex flex-col items-center gap-0.5 text-muted-foreground">
          <ImageOff className="size-4" />
          <span className="text-[10px]">No image</span>
        </div>
      )}
    </div>
  );
}

export function DocumentTemplatesSettingsPanel({
  value,
  onChange,
  organizationName,
  currency,
  disabled = false,
  logoError,
  signatureError,
}: DocumentTemplatesSettingsPanelProps) {
  const [previewKind, setPreviewKind] = React.useState<'invoice' | 'receipt'>('invoice');
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const signatureInputRef = React.useRef<HTMLInputElement | null>(null);

  const effectiveLogoError = logoError ?? validateDocumentAssetUrlInput(value.brand.logoUrl ?? '');
  const effectiveSigError =
    signatureError ?? validateDocumentAssetUrlInput(value.signature.imageUrl ?? '');

  const activePreviewTemplate =
    previewKind === 'invoice' ? value.defaultInvoiceTemplate : value.defaultReceiptTemplate;

  const sampleHtml = React.useMemo(
    () =>
      buildSampleDocumentPreviewHtml(
        previewKind,
        activePreviewTemplate,
        value,
        organizationName,
        currency,
      ),
    [previewKind, activePreviewTemplate, value, organizationName, currency],
  );

  const handleImageUpload = (file: File | undefined, onLoaded: (dataUri: string) => void) => {
    setUploadError(null);
    if (!file) return;
    if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
      setUploadError('Please choose a PNG, JPEG, WEBP, or GIF image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setUploadError('Could not read the selected image file.');
        return;
      }
      if (result.length > MAX_DOCUMENT_ASSET_DATA_URI_LENGTH) {
        setUploadError('Selected image is too large (max ~190 KB file). Use an HTTPS URL instead.');
        return;
      }
      onLoaded(result);
    };
    reader.onerror = () => setUploadError('Failed to read the selected image file.');
    reader.readAsDataURL(file);
  };

  const updateBrand = (patch: Partial<OrganizationDocumentSettings['brand']>) => {
    onChange({
      ...value,
      brand: {
        ...value.brand,
        ...patch,
      },
    });
  };

  const updateBank = (patch: Partial<OrganizationDocumentSettings['bankDetails']>) => {
    onChange({
      ...value,
      bankDetails: {
        ...value.bankDetails,
        ...patch,
      },
    });
  };

  const updateSignature = (patch: Partial<OrganizationDocumentSettings['signature']>) => {
    onChange({
      ...value,
      signature: {
        ...value.signature,
        ...patch,
      },
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-7 space-y-6">
        {uploadError ? (
          <div className="rounded-[4px] border border-status-error/35 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg flex items-center justify-between gap-2">
            <span>{uploadError}</span>
            <button
              type="button"
              className="text-status-error-fg hover:opacity-80"
              onClick={() => setUploadError(null)}
              aria-label="Dismiss image error"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}

        {/* Default Invoice Template */}
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold">Default Invoice Template</h3>
            <p className="text-xs text-muted-foreground">
              Used for invoice previews, PDF downloads, and customer portal documents.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {DOCUMENT_TEMPLATE_OPTIONS.map((tpl) => {
              const selected = value.defaultInvoiceTemplate === tpl.id;
              return (
                <button
                  key={`inv-${tpl.id}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange({ ...value, defaultInvoiceTemplate: tpl.id });
                    setPreviewKind('invoice');
                  }}
                  className={cn(
                    'text-left rounded-[6px] border p-2.5 transition-colors flex flex-col gap-2 bg-card',
                    selected
                      ? 'border-primary ring-1 ring-primary/30 bg-primary/5'
                      : 'border-border hover:border-foreground/30',
                    disabled && 'opacity-60 cursor-not-allowed',
                  )}
                >
                  <TemplateWireframe id={tpl.id} />
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold">{tpl.label}</span>
                    {selected ? (
                      <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground shrink-0">
                        <Check className="size-2.5" />
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] leading-snug text-muted-foreground">
                    {tpl.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Default Receipt Template */}
        <section className="space-y-3 border-t border-border pt-5">
          <div>
            <h3 className="text-sm font-semibold">Default Receipt Template</h3>
            <p className="text-xs text-muted-foreground">
              Applied to ERP receipts, order receipt downloads, and customer portal receipts.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {DOCUMENT_TEMPLATE_OPTIONS.map((tpl) => {
              const selected = value.defaultReceiptTemplate === tpl.id;
              return (
                <button
                  key={`rcp-${tpl.id}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange({ ...value, defaultReceiptTemplate: tpl.id });
                    setPreviewKind('receipt');
                  }}
                  className={cn(
                    'text-left rounded-[6px] border p-2.5 transition-colors flex flex-col gap-2 bg-card',
                    selected
                      ? 'border-primary ring-1 ring-primary/30 bg-primary/5'
                      : 'border-border hover:border-foreground/30',
                    disabled && 'opacity-60 cursor-not-allowed',
                  )}
                >
                  <TemplateWireframe id={tpl.id} />
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold">{tpl.label}</span>
                    {selected ? (
                      <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground shrink-0">
                        <Check className="size-2.5" />
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] leading-snug text-muted-foreground">
                    {tpl.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Brand Identity */}
        <section className="space-y-4 border-t border-border pt-5">
          <div>
            <h3 className="text-sm font-semibold">Brand Identity</h3>
            <p className="text-xs text-muted-foreground">
              Displayed in the header of every invoice and receipt.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-start gap-3">
            <AssetPreviewBox
              url={value.brand.logoUrl}
              alt="Organization logo preview"
              invalid={Boolean(effectiveLogoError)}
            />
            <div className="flex-1 space-y-1.5 min-w-0">
              <Label htmlFor="doc-brand-logo" className="text-xs">
                Logo Image URL (HTTPS or uploaded PNG/JPEG/WEBP/GIF)
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="doc-brand-logo"
                  value={value.brand.logoUrl ?? ''}
                  onChange={(e) => updateBrand({ logoUrl: e.target.value || null })}
                  placeholder="https://cdn.example.com/logo.png"
                  disabled={disabled}
                  className={cn(
                    'h-9 rounded-[4px] text-xs font-mono',
                    effectiveLogoError && 'border-status-error',
                  )}
                />
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    handleImageUpload(e.target.files?.[0], (dataUri) =>
                      updateBrand({ logoUrl: dataUri }),
                    );
                    e.target.value = '';
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  className="h-9 rounded-[4px] gap-1.5 text-xs whitespace-nowrap shrink-0"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <Upload className="size-3.5" />
                  <span>Upload</span>
                </Button>
                {value.brand.logoUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    className="h-9 px-2 text-muted-foreground hover:text-foreground shrink-0"
                    onClick={() => updateBrand({ logoUrl: null })}
                    aria-label="Clear logo"
                  >
                    <X className="size-3.5" />
                  </Button>
                ) : null}
              </div>
              {effectiveLogoError ? (
                <p className="text-[11px] text-status-error-fg">{effectiveLogoError}</p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="doc-brand-slogan" className="text-xs">
                Tagline / Slogan
              </Label>
              <Input
                id="doc-brand-slogan"
                value={value.brand.slogan ?? ''}
                onChange={(e) => updateBrand({ slogan: e.target.value || null })}
                placeholder="Quality goods, reliably delivered"
                disabled={disabled}
                maxLength={200}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-brand-email" className="text-xs">
                Billing Email
              </Label>
              <Input
                id="doc-brand-email"
                type="email"
                value={value.brand.email ?? ''}
                onChange={(e) => updateBrand({ email: e.target.value || null })}
                placeholder="billing@company.com"
                disabled={disabled}
                maxLength={200}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-brand-phone" className="text-xs">
                Phone Number
              </Label>
              <Input
                id="doc-brand-phone"
                value={value.brand.phone ?? ''}
                onChange={(e) => updateBrand({ phone: e.target.value || null })}
                placeholder="+254 700 000 000"
                disabled={disabled}
                maxLength={64}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-brand-website" className="text-xs">
                Website
              </Label>
              <Input
                id="doc-brand-website"
                value={value.brand.website ?? ''}
                onChange={(e) => updateBrand({ website: e.target.value || null })}
                placeholder="https://company.com"
                disabled={disabled}
                maxLength={200}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-brand-taxid" className="text-xs">
                Tax ID / PIN / VAT Number
              </Label>
              <Input
                id="doc-brand-taxid"
                value={value.brand.taxId ?? ''}
                onChange={(e) => updateBrand({ taxId: e.target.value || null })}
                placeholder="P051234567X"
                disabled={disabled}
                maxLength={80}
                className="h-9 rounded-[4px] text-xs font-mono"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="doc-brand-address" className="text-xs">
                Business Address (one line per row, up to 6 lines)
              </Label>
              <Textarea
                id="doc-brand-address"
                value={value.brand.addressLines.join('\n')}
                onChange={(e) => {
                  const lines = e.target.value.split('\n').slice(0, 6);
                  updateBrand({ addressLines: lines });
                }}
                placeholder={'124 Commerce Plaza\nNairobi, Kenya'}
                disabled={disabled}
                rows={3}
                className="rounded-[4px] text-xs"
              />
            </div>
          </div>
        </section>

        {/* Bank & Payment Details */}
        <section className="space-y-4 border-t border-border pt-5">
          <div>
            <h3 className="text-sm font-semibold">Bank &amp; Payment Details</h3>
            <p className="text-xs text-muted-foreground">
              Shown in the payment instructions footer on invoices and receipts.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="doc-bank-name" className="text-xs">
                Bank Name
              </Label>
              <Input
                id="doc-bank-name"
                value={value.bankDetails.bankName ?? ''}
                onChange={(e) => updateBank({ bankName: e.target.value || null })}
                disabled={disabled}
                maxLength={120}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-bank-account-name" className="text-xs">
                Account Name
              </Label>
              <Input
                id="doc-bank-account-name"
                value={value.bankDetails.accountName ?? ''}
                onChange={(e) => updateBank({ accountName: e.target.value || null })}
                disabled={disabled}
                maxLength={160}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-bank-account-number" className="text-xs">
                Account Number
              </Label>
              <Input
                id="doc-bank-account-number"
                value={value.bankDetails.accountNumber ?? ''}
                onChange={(e) => updateBank({ accountNumber: e.target.value || null })}
                disabled={disabled}
                maxLength={80}
                className="h-9 rounded-[4px] text-xs font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-bank-sort" className="text-xs">
                Sort / Routing Code
              </Label>
              <Input
                id="doc-bank-sort"
                value={value.bankDetails.sortCode ?? ''}
                onChange={(e) => updateBank({ sortCode: e.target.value || null })}
                disabled={disabled}
                maxLength={60}
                className="h-9 rounded-[4px] text-xs font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-bank-swift" className="text-xs">
                Branch / SWIFT Code
              </Label>
              <Input
                id="doc-bank-swift"
                value={value.bankDetails.branchOrSwift ?? ''}
                onChange={(e) => updateBank({ branchOrSwift: e.target.value || null })}
                disabled={disabled}
                maxLength={120}
                className="h-9 rounded-[4px] text-xs font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-bank-mpesa" className="text-xs">
                M-Pesa Paybill / Till Instructions
              </Label>
              <Input
                id="doc-bank-mpesa"
                value={value.bankDetails.mpesaInstructions ?? ''}
                onChange={(e) => updateBank({ mpesaInstructions: e.target.value || null })}
                placeholder="Paybill 123456 · Account: Invoice No."
                disabled={disabled}
                maxLength={240}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
          </div>
        </section>

        {/* Terms & Authorized Signature */}
        <section className="space-y-4 border-t border-border pt-5">
          <div>
            <h3 className="text-sm font-semibold">Terms &amp; Authorized Signature</h3>
            <p className="text-xs text-muted-foreground">
              Legal terms and optional signatory block printed at the bottom of documents.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-terms" className="text-xs">
              Terms &amp; Conditions
            </Label>
            <Textarea
              id="doc-terms"
              value={value.termsAndConditions ?? ''}
              onChange={(e) => onChange({ ...value, termsAndConditions: e.target.value || null })}
              placeholder="Payment is due within 14 days. Goods remain property of the seller until paid in full."
              disabled={disabled}
              maxLength={2000}
              rows={3}
              className="rounded-[4px] text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="doc-sig-name" className="text-xs">
                Signatory Name
              </Label>
              <Input
                id="doc-sig-name"
                value={value.signature.name ?? ''}
                onChange={(e) => updateSignature({ name: e.target.value || null })}
                placeholder="Jane Doe"
                disabled={disabled}
                maxLength={120}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-sig-title" className="text-xs">
                Signatory Title
              </Label>
              <Input
                id="doc-sig-title"
                value={value.signature.title ?? ''}
                onChange={(e) => updateSignature({ title: e.target.value || null })}
                placeholder="Finance Director"
                disabled={disabled}
                maxLength={120}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-start gap-3">
            <AssetPreviewBox
              url={value.signature.imageUrl}
              alt="Signature preview"
              invalid={Boolean(effectiveSigError)}
            />
            <div className="flex-1 space-y-1.5 min-w-0">
              <Label htmlFor="doc-sig-url" className="text-xs">
                Signature Image URL (HTTPS or uploaded PNG/JPEG/WEBP/GIF)
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="doc-sig-url"
                  value={value.signature.imageUrl ?? ''}
                  onChange={(e) => updateSignature({ imageUrl: e.target.value || null })}
                  placeholder="https://cdn.example.com/signature.png"
                  disabled={disabled}
                  className={cn(
                    'h-9 rounded-[4px] text-xs font-mono',
                    effectiveSigError && 'border-status-error',
                  )}
                />
                <input
                  ref={signatureInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    handleImageUpload(e.target.files?.[0], (dataUri) =>
                      updateSignature({ imageUrl: dataUri }),
                    );
                    e.target.value = '';
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  className="h-9 rounded-[4px] gap-1.5 text-xs whitespace-nowrap shrink-0"
                  onClick={() => signatureInputRef.current?.click()}
                >
                  <Upload className="size-3.5" />
                  <span>Upload</span>
                </Button>
                {value.signature.imageUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    className="h-9 px-2 text-muted-foreground hover:text-foreground shrink-0"
                    onClick={() => updateSignature({ imageUrl: null })}
                    aria-label="Clear signature"
                  >
                    <X className="size-3.5" />
                  </Button>
                ) : null}
              </div>
              {effectiveSigError ? (
                <p className="text-[11px] text-status-error-fg">{effectiveSigError}</p>
              ) : null}
            </div>
          </div>
        </section>
      </div>

      {/* Sticky Live Sample Preview */}
      <aside className="xl:col-span-5 xl:sticky xl:top-6 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-xs font-semibold">Live Preview</h4>
            <p className="text-[11px] text-muted-foreground truncate">
              {getDocumentTemplateLabel(activePreviewTemplate)} template
            </p>
          </div>
          <div className="inline-flex items-center rounded-[4px] border border-border bg-muted/40 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewKind('invoice')}
              className={cn(
                'inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
                previewKind === 'invoice'
                  ? 'bg-card text-foreground shadow-xs border border-border'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <FileText className="size-3" />
              <span>Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewKind('receipt')}
              className={cn(
                'inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
                previewKind === 'receipt'
                  ? 'bg-card text-foreground shadow-xs border border-border'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Receipt className="size-3" />
              <span>Receipt</span>
            </button>
          </div>
        </div>
        <div className="rounded-[6px] border border-border bg-muted/30 overflow-hidden h-[560px]">
          <iframe
            sandbox=""
            srcDoc={sampleHtml}
            title={`Sample ${previewKind} preview`}
            className="w-full h-full bg-white"
          />
        </div>
      </aside>
    </div>
  );
}
