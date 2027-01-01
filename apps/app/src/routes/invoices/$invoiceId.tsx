import { Button } from '@scace/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  Ban,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  RotateCcw,
  Send,
  Smartphone,
  Wallet,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { HtmlDocumentPreviewDialog } from '@/components/erp/HtmlDocumentPreviewDialog';
import { ReasonConfirmDialog } from '@/components/erp/OrderActionDialogs';
import {
  CashPaymentDialog,
  MpesaStkDialog,
  RefundReceiptDialog,
} from '@/components/erp/PaymentDialogs';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { DEFAULT_DOCUMENT_SETTINGS, type DocumentTemplateId } from '@/lib/document-templates';
import { formatShortDateTime, humanizeEnum, triggerBinaryPdfDownload } from '@/lib/document-utils';
import { formatCurrency } from '@/lib/erp-logic';
import {
  type ApiReceiptRecord,
  fetchInvoiceDetailData,
  fetchInvoiceHtmlPreview,
  fetchInvoicePdfBinary,
  fetchReceiptHtmlPreview,
  fetchReceiptPdfBinary,
  formatInvoiceStatusLabel,
  getApiErrorMessage,
  type InvoiceDetailData,
  initiateInvoiceMpesa,
  issueErpInvoice,
  recordInvoiceCashPaymentFull,
  refundErpReceipt,
  voidErpInvoice,
} from '@/lib/invoices-api';
import { formatKraProviderLabel, formatKraStatusLabel, retryKraSubmission } from '@/lib/kra-api';
import { hasErpPermission } from '@/lib/permissions';
import { fetchOrganizationSettingsData } from '@/lib/workspace-api';

export const Route = createFileRoute('/invoices/$invoiceId')({
  component: InvoiceDetailPage,
});

export function InvoiceDetailPage() {
  const { invoiceId } = Route.useParams();
  const { session, organization } = useAuth();

  const [detail, setDetail] = React.useState<InvoiceDetailData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [cashOpen, setCashOpen] = React.useState(false);
  const [mpesaOpen, setMpesaOpen] = React.useState(false);
  const [voidOpen, setVoidOpen] = React.useState(false);
  const [activeReceipt, setActiveReceipt] = React.useState<ApiReceiptRecord | null>(null);
  const [refundOpen, setRefundOpen] = React.useState(false);

  const [orgDefaults, setOrgDefaults] = React.useState<{
    invoice: DocumentTemplateId;
    receipt: DocumentTemplateId;
  }>({
    invoice: DEFAULT_DOCUMENT_SETTINGS.defaultInvoiceTemplate,
    receipt: DEFAULT_DOCUMENT_SETTINGS.defaultReceiptTemplate,
  });

  const [previewState, setPreviewState] = React.useState<{
    open: boolean;
    kind: 'invoice' | 'receipt';
    id: string;
    title: string;
    fallbackFilename: string;
    template: DocumentTemplateId;
    html: string | null;
    loading: boolean;
    error: string | null;
    downloadingPdf: boolean;
  }>({
    open: false,
    kind: 'invoice',
    id: '',
    title: '',
    fallbackFilename: 'invoice.pdf',
    template: DEFAULT_DOCUMENT_SETTINGS.defaultInvoiceTemplate,
    html: null,
    loading: false,
    error: null,
    downloadingPdf: false,
  });

  const loadInvoice = React.useCallback(async () => {
    if (!isSessionAuthenticated(session) || !organization?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchInvoiceDetailData(session, invoiceId, organization.id);
      setDetail(data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, invoiceId]);

  React.useEffect(() => {
    void loadInvoice();
  }, [loadInvoice]);

  React.useEffect(() => {
    if (!isSessionAuthenticated(session) || !organization?.id) return;
    let active = true;
    void fetchOrganizationSettingsData(session, organization.id)
      .then((data) => {
        if (!active) return;
        setOrgDefaults({
          invoice: data.documentSettings.defaultInvoiceTemplate,
          receipt: data.documentSettings.defaultReceiptTemplate,
        });
      })
      .catch(() => {
        // Non-fatal fallback to classic default
      });
    return () => {
      active = false;
    };
  }, [session, organization?.id]);

  const runAction = async (key: string, fn: () => Promise<void>, successMessage: string) => {
    setBusyAction(key);
    try {
      await fn();
      toast.success(successMessage);
      await loadInvoice();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const openHtmlPreview = async (
    kind: 'invoice' | 'receipt',
    id: string,
    title: string,
    fallbackFilename: string,
    templateOverride?: DocumentTemplateId,
  ) => {
    const selectedTemplate =
      templateOverride ?? (kind === 'invoice' ? orgDefaults.invoice : orgDefaults.receipt);
    setPreviewState({
      open: true,
      kind,
      id,
      title,
      fallbackFilename,
      template: selectedTemplate,
      html: null,
      loading: true,
      error: null,
      downloadingPdf: false,
    });
    try {
      const html =
        kind === 'invoice'
          ? await fetchInvoiceHtmlPreview(session, id, organization?.id, selectedTemplate)
          : await fetchReceiptHtmlPreview(session, id, organization?.id, selectedTemplate);
      setPreviewState((prev) => ({ ...prev, html, loading: false, error: null }));
    } catch (err) {
      setPreviewState((prev) => ({ ...prev, loading: false, error: getApiErrorMessage(err) }));
    }
  };

  const downloadPdf = async (
    kind: 'invoice' | 'receipt',
    id: string,
    fallbackFilename: string,
    templateOverride?: DocumentTemplateId,
  ) => {
    const key = `pdf-${kind}-${id}`;
    setBusyAction(key);
    setPreviewState((prev) =>
      prev.open && prev.id === id ? { ...prev, downloadingPdf: true } : prev,
    );
    try {
      const binary =
        kind === 'invoice'
          ? await fetchInvoicePdfBinary(session, id, organization?.id, templateOverride)
          : await fetchReceiptPdfBinary(session, id, organization?.id, templateOverride);
      const saved = triggerBinaryPdfDownload(binary, fallbackFilename);
      toast.success(`Downloaded ${saved}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
      setPreviewState((prev) =>
        prev.open && prev.id === id ? { ...prev, downloadingPdf: false } : prev,
      );
    }
  };

  if (loading && !detail) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Loading invoice {invoiceId}...</span>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">{errorMsg ?? `Invoice ${invoiceId} not found`}</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/invoices" />}>
          Back to Invoices
        </Button>
      </div>
    );
  }

  const { invoice, payments, receipts, currency, kraFiscal } = detail;
  const canRetryKra = hasErpPermission(session, { kra: ['retry'] });
  const balanceDueCents = Math.max(0, invoice.totalCents - invoice.paidAmountCents);
  const customerName =
    invoice.customer?.companyName || invoice.customer?.name || 'Walk-in Customer';
  const canPay = balanceDueCents > 0 && invoice.status !== 'VOID' && invoice.status !== 'DRAFT';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/invoices" />}
          >
            <ArrowLeft className="size-3.5" />
            <span>Invoices</span>
          </Button>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-primary font-semibold">{invoice.invoiceNumber}</span>
            <span className="text-muted-foreground">/</span>
            <h1 className="font-headline text-lg font-bold tracking-tight">{customerName}</h1>
            <StatusBadge label={formatInvoiceStatusLabel(invoice.status)} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() =>
              void openHtmlPreview(
                'invoice',
                invoice.id,
                `Invoice ${invoice.invoiceNumber}`,
                `invoice-${invoice.invoiceNumber}.pdf`,
              )
            }
          >
            <Eye className="size-3.5" />
            <span>Preview HTML</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={busyAction === `pdf-invoice-${invoice.id}`}
            onClick={() =>
              void downloadPdf('invoice', invoice.id, `invoice-${invoice.invoiceNumber}.pdf`)
            }
          >
            {busyAction === `pdf-invoice-${invoice.id}` ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            <span>Download PDF</span>
          </Button>

          {invoice.status === 'DRAFT' ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction(
                  'issue',
                  async () => {
                    await issueErpInvoice(session, invoice.id, {}, organization?.id);
                  },
                  `Issued invoice ${invoice.invoiceNumber}`,
                )
              }
            >
              <Send className="size-3.5" />
              <span>Issue Invoice</span>
            </Button>
          ) : null}

          {canPay ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                disabled={busyAction !== null}
                onClick={() => setMpesaOpen(true)}
              >
                <Smartphone className="size-3.5" />
                <span>M-Pesa STK</span>
              </Button>
              <Button
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                disabled={busyAction !== null}
                onClick={() => setCashOpen(true)}
              >
                <Wallet className="size-3.5" />
                <span>Record Cash</span>
              </Button>
            </>
          ) : null}

          {invoice.status !== 'VOID' && invoice.status !== 'PAID' ? (
            <Button
              size="sm"
              variant="outline"
              className="rounded-[4px] h-8 gap-1.5 text-xs text-status-error-fg hover:text-status-error-fg"
              disabled={busyAction !== null}
              onClick={() => setVoidOpen(true)}
            >
              <Ban className="size-3.5" />
              <span>Void</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Invoice Total</span>
          <p className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(invoice.totalCents / 100, currency)}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Paid</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {formatCurrency(invoice.paidAmountCents / 100, currency)}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Balance Due</span>
          <p className="font-headline text-2xl font-bold tabular-nums">
            {formatCurrency(balanceDueCents / 100, currency)}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Linked Order</span>
          <div className="pt-1">
            {invoice.order ? (
              <Link
                to="/orders/$orderId"
                params={{ orderId: invoice.order.id }}
                className="font-mono text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <span>{invoice.order.orderNumber}</span>
                <ExternalLink className="size-3.5" />
              </Link>
            ) : (
              <span className="text-sm text-muted-foreground">Standalone Invoice</span>
            )}
          </div>
        </article>
      </section>

      {/* Metadata & Void Banner */}
      {invoice.status === 'VOID' && invoice.voidReason ? (
        <div className="rounded-[6px] border border-status-error/30 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg">
          <span className="font-semibold">Voided:</span> {invoice.voidReason}
          {invoice.voidedAt ? ` (${formatShortDateTime(invoice.voidedAt)})` : ''}
        </div>
      ) : null}

      {/* KRA eTIMS Fiscal Verification */}
      {kraFiscal ? (
        <section className="bg-card border border-border rounded-[6px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-semibold">KRA eTIMS Fiscal Verification</h3>
              <StatusBadge label={formatKraStatusLabel(kraFiscal.status)} />
              {kraFiscal.provider ? (
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatKraProviderLabel(kraFiscal.provider)}
                  {kraFiscal.environment ? ` · ${kraFiscal.environment}` : ''}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {kraFiscal.verificationUrl ? (
                <a
                  href={kraFiscal.verificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-[4px] border border-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
                >
                  <span>Verify on eTIMS</span>
                  <ExternalLink className="size-3" />
                </a>
              ) : null}
              {kraFiscal.submissionId &&
              canRetryKra &&
              kraFiscal.status !== 'FISCALIZED' &&
              kraFiscal.status !== 'SKIPPED' ? (
                <Button
                  size="xs"
                  variant="outline"
                  className="rounded-[4px] gap-1"
                  disabled={busyAction !== null}
                  onClick={() => {
                    const submissionId = kraFiscal.submissionId;
                    if (!submissionId || !session) return;
                    void runAction(
                      'retry-kra',
                      async () => {
                        await retryKraSubmission(session, submissionId, organization?.id);
                      },
                      'Retried KRA eTIMS submission',
                    );
                  }}
                >
                  {busyAction === 'retry-kra' ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <RotateCcw className="size-3" />
                  )}
                  <span>Retry KRA Submission</span>
                </Button>
              ) : null}
              <Button
                size="xs"
                variant="ghost"
                className="rounded-[4px]"
                render={<Link to="/compliance" />}
              >
                Compliance Ledger
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
              <span className="text-[11px] text-muted-foreground block">CU Invoice No.</span>
              <span className="font-mono font-semibold tabular-nums">
                {kraFiscal.cuInvoiceNumber || 'Pending'}
              </span>
            </div>
            <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
              <span className="text-[11px] text-muted-foreground block">SDC ID</span>
              <span className="font-mono font-medium">{kraFiscal.sdcId || '—'}</span>
            </div>
            <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
              <span className="text-[11px] text-muted-foreground block">MRC No.</span>
              <span className="font-mono font-medium">{kraFiscal.mrcNo || '—'}</span>
            </div>
            <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
              <span className="text-[11px] text-muted-foreground block">Fiscalized At</span>
              <span className="font-mono text-[11px] tabular-nums">
                {kraFiscal.fiscalizedAt ? formatShortDateTime(kraFiscal.fiscalizedAt) : 'Pending'}
              </span>
            </div>
          </div>

          {kraFiscal.lastErrorMessage ? (
            <p className="text-xs text-status-error-fg bg-status-error-bg border border-status-error/30 rounded-[4px] px-3 py-2">
              {kraFiscal.lastErrorMessage}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Line Items */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Line Items</h3>
          <div className="text-[11px] font-mono text-muted-foreground tabular-nums">
            {invoice.customerPoNumber ? `PO: ${invoice.customerPoNumber} · ` : ''}
            Terms: Net {invoice.paymentTermsDays}d · Due:{' '}
            {invoice.dueAt ? invoice.dueAt.slice(0, 10) : '—'}
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">SKU</TableHead>
              <TableHead className="text-[11px] uppercase">Description</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Qty</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Unit Price</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Discount</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Line Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoice.lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {line.sku || '—'}
                </TableCell>
                <TableCell className="text-xs font-medium">{line.description}</TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {line.quantity} {line.unitOfMeasure}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {formatCurrency(line.unitPriceCents / 100, currency)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {formatCurrency(line.discountCents / 100, currency)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                  {formatCurrency(line.lineTotalCents / 100, currency)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="p-4 border-t border-border bg-surface-subtle/50 flex flex-wrap justify-between gap-4">
          <div className="text-xs text-muted-foreground max-w-lg">
            {invoice.notes ? (
              <>
                <span className="font-semibold text-foreground">Notes:</span> {invoice.notes}
              </>
            ) : (
              'No invoice notes.'
            )}
          </div>
          <div className="text-xs space-y-1 min-w-[220px]">
            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(invoice.subtotalCents / 100, currency)}
              </span>
            </div>
            {invoice.discountTotalCents > 0 ? (
              <div className="flex justify-between gap-6 text-status-success-fg">
                <span>Discount</span>
                <span className="font-mono tabular-nums">
                  -{formatCurrency(invoice.discountTotalCents / 100, currency)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">Tax</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(invoice.taxCents / 100, currency)}
              </span>
            </div>
            <div className="flex justify-between gap-6 pt-1 border-t border-border font-semibold text-sm">
              <span>Total</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(invoice.totalCents / 100, currency)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Payments & Receipts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-card border border-border rounded-[6px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border">
            <h3 className="text-sm font-semibold">Payments ({payments.length})</h3>
          </div>
          {payments.length === 0 ? (
            <p className="p-5 text-xs text-muted-foreground">No payments recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Payment #</TableHead>
                  <TableHead className="text-[11px] uppercase">Method</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Amount</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.paymentNumber}</TableCell>
                    <TableCell className="text-xs">{p.method}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCurrency(p.amountAppliedCents / 100, p.currency)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={humanizeEnum(p.status)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="bg-card border border-border rounded-[6px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border">
            <h3 className="text-sm font-semibold">Receipts ({receipts.length})</h3>
          </div>
          {receipts.length === 0 ? (
            <p className="p-5 text-xs text-muted-foreground">No receipts issued yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Receipt #</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Total</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.map((rcpt) => (
                  <TableRow key={rcpt.id}>
                    <TableCell className="font-mono text-xs font-semibold text-primary">
                      {rcpt.receiptNumber}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCurrency(rcpt.totalCents / 100, rcpt.currency)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px]"
                          title="Preview receipt HTML"
                          aria-label={`Preview receipt ${rcpt.receiptNumber}`}
                          onClick={() =>
                            void openHtmlPreview(
                              'receipt',
                              rcpt.id,
                              `Receipt ${rcpt.receiptNumber}`,
                              `receipt-${rcpt.receiptNumber}.pdf`,
                            )
                          }
                        >
                          <Eye className="size-3" />
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px]"
                          title="Download receipt PDF"
                          aria-label={`Download PDF for receipt ${rcpt.receiptNumber}`}
                          disabled={busyAction === `pdf-receipt-${rcpt.id}`}
                          onClick={() =>
                            void downloadPdf(
                              'receipt',
                              rcpt.id,
                              `receipt-${rcpt.receiptNumber}.pdf`,
                            )
                          }
                        >
                          {busyAction === `pdf-receipt-${rcpt.id}` ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Download className="size-3" />
                          )}
                        </Button>
                        {rcpt.payment.status !== 'VOIDED' ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            className="rounded-[4px] text-status-error-fg"
                            title="Refund receipt"
                            aria-label={`Refund receipt ${rcpt.receiptNumber}`}
                            onClick={() => {
                              setActiveReceipt(rcpt);
                              setRefundOpen(true);
                            }}
                          >
                            <RotateCcw className="size-3" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </section>

      <CashPaymentDialog
        open={cashOpen}
        onOpenChange={setCashOpen}
        title={`Record Cash Payment — ${invoice.invoiceNumber}`}
        currency={currency}
        defaultAmountCents={balanceDueCents}
        submitting={busyAction === 'cash'}
        onSubmit={async (payload) => {
          await runAction(
            'cash',
            async () => {
              await recordInvoiceCashPaymentFull(session, invoice.id, payload, organization?.id);
              setCashOpen(false);
            },
            `Recorded cash payment on ${invoice.invoiceNumber}`,
          );
        }}
      />

      <MpesaStkDialog
        open={mpesaOpen}
        onOpenChange={setMpesaOpen}
        title={`M-Pesa Payment — ${invoice.invoiceNumber}`}
        currency={currency}
        defaultAmountCents={balanceDueCents}
        defaultPhone={invoice.customer?.phone ?? ''}
        defaultAccountReference={invoice.invoiceNumber}
        submitting={busyAction === 'mpesa'}
        onSubmit={async (payload) => {
          setBusyAction('mpesa');
          try {
            const res = await initiateInvoiceMpesa(session, invoice.id, payload, organization?.id);
            toast.success(`M-Pesa STK Push sent for ${invoice.invoiceNumber}`);
            await loadInvoice();
            return {
              customerMessage: res.stkResponse.customerMessage,
              checkoutRequestId: res.stkResponse.checkoutRequestId,
              simulated: res.stkResponse.simulated,
            };
          } catch (err) {
            toast.error(getApiErrorMessage(err));
            return null;
          } finally {
            setBusyAction(null);
          }
        }}
      />

      <ReasonConfirmDialog
        open={voidOpen}
        onOpenChange={setVoidOpen}
        title={`Void Invoice ${invoice.invoiceNumber}`}
        description="Voids this invoice permanently so it can no longer collect payments."
        confirmLabel="Void Invoice"
        placeholder="Reason for voiding invoice..."
        required
        destructive
        submitting={busyAction === 'void'}
        onSubmit={async (reason) => {
          await runAction(
            'void',
            async () => {
              await voidErpInvoice(session, invoice.id, reason, organization?.id);
              setVoidOpen(false);
            },
            `Voided invoice ${invoice.invoiceNumber}`,
          );
        }}
      />

      <RefundReceiptDialog
        open={refundOpen}
        onOpenChange={setRefundOpen}
        receiptNumber={activeReceipt?.receiptNumber ?? ''}
        amountLabel={
          activeReceipt
            ? formatCurrency(activeReceipt.totalCents / 100, activeReceipt.currency)
            : ''
        }
        submitting={busyAction === 'refund'}
        onSubmit={async (payload) => {
          if (!activeReceipt) return;
          await runAction(
            'refund',
            async () => {
              await refundErpReceipt(session, activeReceipt.id, payload, organization?.id);
              setRefundOpen(false);
            },
            `Refunded receipt ${activeReceipt.receiptNumber}`,
          );
        }}
      />

      <HtmlDocumentPreviewDialog
        open={previewState.open}
        onOpenChange={(open) => setPreviewState((prev) => ({ ...prev, open }))}
        title={previewState.title}
        html={previewState.html}
        loading={previewState.loading}
        error={previewState.error}
        downloadingPdf={previewState.downloadingPdf}
        template={previewState.template}
        defaultTemplate={
          previewState.kind === 'invoice' ? orgDefaults.invoice : orgDefaults.receipt
        }
        onTemplateChange={(nextTemplate) =>
          void openHtmlPreview(
            previewState.kind,
            previewState.id,
            previewState.title,
            previewState.fallbackFilename,
            nextTemplate,
          )
        }
        onRetry={() =>
          void openHtmlPreview(
            previewState.kind,
            previewState.id,
            previewState.title,
            previewState.fallbackFilename,
            previewState.template,
          )
        }
        onDownloadPdf={() =>
          void downloadPdf(
            previewState.kind,
            previewState.id,
            previewState.fallbackFilename,
            previewState.template,
          )
        }
      />
    </div>
  );
}
