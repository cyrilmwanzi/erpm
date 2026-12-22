import { createFileRoute, Link } from '@tanstack/react-router';
import { Download, Eye, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { HtmlDocumentPreviewDialog } from '@/components/erp/HtmlDocumentPreviewDialog';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { triggerBinaryPdfDownload } from '@/lib/document-utils';
import { formatCurrency } from '@/lib/erp-logic';
import {
  type ApiInvoiceListItem,
  type ApiInvoiceStatus,
  fetchInvoiceHtmlPreview,
  fetchInvoicePdfBinary,
  fetchInvoicesListData,
  formatInvoiceStatusLabel,
  getApiErrorMessage,
} from '@/lib/invoices-api';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/invoices/')({
  component: InvoicesListPage,
});

const STATUS_TABS: Array<{ value: 'ALL' | ApiInvoiceStatus; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'PARTIALLY_PAID', label: 'Partial' },
  { value: 'PAID', label: 'Paid' },
  { value: 'VOID', label: 'Void' },
];

export function InvoicesListPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();

  const canCreateInvoice = hasErpPermission(session, { invoice: ['create'] });

  const [invoices, setInvoices] = React.useState<ApiInvoiceListItem[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [currency, setCurrency] = React.useState<string>(state.settings.currency || 'USD');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ApiInvoiceStatus>('ALL');
  const [query, setQuery] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  const [previewState, setPreviewState] = React.useState<{
    open: boolean;
    id: string;
    invoiceNumber: string;
    html: string | null;
    loading: boolean;
    error: string | null;
  }>({
    open: false,
    id: '',
    invoiceNumber: '',
    html: null,
    loading: false,
    error: null,
  });

  const loadInvoices = React.useCallback(
    async (cursor?: string | null) => {
      if (!isSessionAuthenticated(session) || !organization?.id) {
        setLoading(false);
        return;
      }
      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const data = await fetchInvoicesListData(session, organization.id, {
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          search: query.trim() || undefined,
          cursor: cursor || undefined,
          limit: 50,
        });
        setInvoices((prev) => (cursor ? [...prev, ...data.items] : data.items));
        setNextCursor(data.nextCursor);
        setCurrency(data.currency || state.settings.currency || 'USD');
      } catch (err) {
        setErrorMsg(getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [session, organization?.id, statusFilter, query, state.settings.currency],
  );

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInvoices();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadInvoices]);

  const openPreview = async (inv: ApiInvoiceListItem) => {
    setPreviewState({
      open: true,
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      html: null,
      loading: true,
      error: null,
    });
    try {
      const html = await fetchInvoiceHtmlPreview(session, inv.id, organization?.id);
      setPreviewState((prev) => ({ ...prev, html, loading: false, error: null }));
    } catch (err) {
      setPreviewState((prev) => ({ ...prev, loading: false, error: getApiErrorMessage(err) }));
    }
  };

  const handleDownloadPdf = async (id: string, invoiceNumber: string) => {
    setDownloadingId(id);
    try {
      const binary = await fetchInvoicePdfBinary(session, id, organization?.id);
      const saved = triggerBinaryPdfDownload(binary, `invoice-${invoiceNumber}.pdf`);
      toast.success(`Downloaded ${saved}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Invoices</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Commercial accounts receivable, standalone billing, HTML previews, and PDF downloads
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadInvoices()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canCreateInvoice && (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              render={<Link to="/invoices/new" />}
            >
              <Plus className="size-3.5" />
              <span>Create Invoice</span>
            </Button>
          )}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-[6px] border border-status-error/30 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <Button variant="outline" size="xs" onClick={() => void loadInvoices()}>
            Retry
          </Button>
        </div>
      ) : null}

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'ALL' | ApiInvoiceStatus)}
          >
            <TabsList aria-label="Invoice status filter">
              {STATUS_TABS.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-72">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoice #, customer, order #..."
              className="pl-8 h-8 text-xs rounded-[4px]"
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Invoice #</TableHead>
              <TableHead className="text-[11px] uppercase">Customer</TableHead>
              <TableHead className="text-[11px] uppercase">Order</TableHead>
              <TableHead className="text-[11px] uppercase">Due Date</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Total</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Balance Due</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && invoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Loading invoices...
                  </span>
                </TableCell>
              </TableRow>
            ) : invoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <span>No invoices found for the current filters.</span>
                    <Button
                      size="xs"
                      className="rounded-[4px]"
                      render={<Link to="/invoices/new" />}
                    >
                      Create First Invoice
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              invoices.map((inv) => {
                const dueCents = Math.max(0, inv.totalCents - inv.paidAmountCents);
                const customerName =
                  inv.customer?.companyName || inv.customer?.name || 'Walk-in Customer';
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs">
                      <Link
                        to="/invoices/$invoiceId"
                        params={{ invoiceId: inv.id }}
                        className="text-primary font-semibold hover:underline"
                      >
                        {inv.invoiceNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-medium text-foreground">{customerName}</div>
                      {inv.customer?.code ? (
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {inv.customer.code}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {inv.order ? (
                        <Link
                          to="/orders/$orderId"
                          params={{ orderId: inv.order.id }}
                          className="text-muted-foreground hover:text-primary hover:underline"
                        >
                          {inv.order.orderNumber}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">Standalone</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                      {inv.dueAt ? inv.dueAt.slice(0, 10) : '—'}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(inv.totalCents / 100, inv.currency || currency)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCurrency(dueCents / 100, inv.currency || currency)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={formatInvoiceStatusLabel(inv.status)} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          onClick={() => void openPreview(inv)}
                        >
                          <Eye className="size-3" />
                          <span>HTML</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1"
                          disabled={downloadingId === inv.id}
                          onClick={() => void handleDownloadPdf(inv.id, inv.invoiceNumber)}
                        >
                          {downloadingId === inv.id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Download className="size-3" />
                          )}
                          <span>PDF</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {nextCursor ? (
          <div className="p-3 border-t border-border flex justify-center bg-surface-subtle/50">
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={loadingMore}
              onClick={() => void loadInvoices(nextCursor)}
            >
              {loadingMore ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>Load More Invoices</span>
            </Button>
          </div>
        ) : null}
      </section>

      <HtmlDocumentPreviewDialog
        open={previewState.open}
        onOpenChange={(open) => setPreviewState((prev) => ({ ...prev, open }))}
        title={`Invoice ${previewState.invoiceNumber}`}
        html={previewState.html}
        loading={previewState.loading}
        error={previewState.error}
        downloadingPdf={downloadingId === previewState.id}
        onRetry={() => {
          const match = invoices.find((i) => i.id === previewState.id);
          if (match) void openPreview(match);
        }}
        onDownloadPdf={() => void handleDownloadPdf(previewState.id, previewState.invoiceNumber)}
      />
    </div>
  );
}
