import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import {
  fetchOrgKraConfig,
  formatKraDocumentTypeLabel,
  formatKraProviderLabel,
  formatKraStatusLabel,
  getApiErrorMessage,
  type KraComplianceSubmissionDto,
  type KraDocumentType,
  type KraSubmissionStatus,
  listKraSubmissions,
  type OrganizationKraStatus,
  retryAllPendingKraSubmissions,
  retryKraSubmission,
  syncPendingKraItemsBulk,
} from '@/lib/kra-api';
import { hasErpPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/compliance')({
  component: KraComplianceLedgerPage,
});

type FilterTab = 'ALL' | 'INVOICES' | 'POS' | 'CREDIT_NOTES' | 'ITEMS' | 'STOCK';

const FILTER_TABS: Array<{ id: FilterTab; label: string; docType?: KraDocumentType }> = [
  { id: 'ALL', label: 'All Submissions' },
  { id: 'INVOICES', label: 'Sales Invoices', docType: 'SALES_INVOICE' },
  { id: 'POS', label: 'POS Receipts', docType: 'POS_RECEIPT' },
  { id: 'CREDIT_NOTES', label: 'Credit Notes' },
  { id: 'ITEMS', label: 'Items', docType: 'ITEM_REGISTRATION' },
  { id: 'STOCK', label: 'Stock Movements', docType: 'STOCK_MOVEMENT' },
];

function getStatusTone(
  status: KraSubmissionStatus,
): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  switch (status) {
    case 'FISCALIZED':
      return 'success';
    case 'QUEUED':
    case 'PENDING':
    case 'SUBMITTING':
      return 'info';
    case 'FAILED_RETRYABLE':
      return 'warning';
    case 'FAILED_PERMANENT':
      return 'error';
    default:
      return 'neutral';
  }
}

export function KraComplianceLedgerPage() {
  const { session, organization } = useAuth();
  const canRead = hasErpPermission(session, { kra: ['read'] });
  const canRetry = hasErpPermission(session, { kra: ['retry'] });
  const canSync = hasErpPermission(session, { kra: ['sync'] });

  const [statusData, setStatusData] = React.useState<OrganizationKraStatus | null>(null);
  const [submissions, setSubmissions] = React.useState<KraComplianceSubmissionDto[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const [activeTab, setActiveTab] = React.useState<FilterTab>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');
  const [search, setSearch] = React.useState('');

  const loadData = React.useCallback(
    async (opts?: { cursor?: string; append?: boolean }) => {
      if (!isSessionAuthenticated(session) || !session || !organization?.id || !canRead) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const selectedTab = FILTER_TABS.find((t) => t.id === activeTab);
        const docType = selectedTab?.docType;
        const [cfg, page] = await Promise.all([
          opts?.append ? Promise.resolve(null) : fetchOrgKraConfig(session, organization.id),
          listKraSubmissions(
            session,
            {
              documentType: docType,
              status: statusFilter !== 'ALL' ? (statusFilter as KraSubmissionStatus) : undefined,
              search: search.trim() || undefined,
              limit: 30,
              cursor: opts?.cursor,
            },
            organization.id,
          ),
        ]);
        if (cfg) setStatusData(cfg);
        const filteredItems =
          activeTab === 'CREDIT_NOTES'
            ? page.items.filter(
                (item) =>
                  item.documentType === 'CREDIT_NOTE_INVOICE_VOID' ||
                  item.documentType === 'CREDIT_NOTE_RECEIPT_REFUND',
              )
            : page.items;
        setSubmissions((prev) => (opts?.append ? [...prev, ...filteredItems] : filteredItems));
        setNextCursor(page.nextCursor);
      } catch (err) {
        setErrorMsg(getApiErrorMessage(err, 'Failed to load KRA compliance ledger.'));
      } finally {
        setLoading(false);
      }
    },
    [session, organization?.id, canRead, activeTab, statusFilter, search],
  );

  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      void loadData();
    }, 150);
    return () => window.clearTimeout(handle);
  }, [loadData]);

  const handleRetryRow = async (row: KraComplianceSubmissionDto) => {
    if (!session || !organization?.id || !canRetry) return;
    setBusyAction(`retry-${row.id}`);
    try {
      const updated = await retryKraSubmission(session, row.id, organization.id);
      if (updated.status === 'FISCALIZED') {
        toast.success(`Fiscalized ${updated.documentNumber} (${updated.cuInvoiceNumber ?? 'OK'})`);
      } else {
        toast.warning(
          `Retry attempted for ${updated.documentNumber}: ${updated.lastErrorMessage || formatKraStatusLabel(updated.status)}`,
        );
      }
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to retry KRA submission.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetryAllPending = async () => {
    if (!session || !organization?.id || !canRetry) return;
    setBusyAction('retry-all');
    try {
      const res = await retryAllPendingKraSubmissions(session, organization.id);
      toast.success(
        `Processed ${res.attempted} queued submissions: ${res.fiscalized} fiscalized, ${res.remaining} remaining.`,
      );
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Batch outbox retry failed.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncPendingItems = async () => {
    if (!session || !organization?.id || !canSync) return;
    setBusyAction('sync-items');
    try {
      const res = await syncPendingKraItemsBulk(session, 50, organization.id);
      toast.success(
        `Synced ${res.synced} of ${res.attempted} catalog items to KRA (${res.failed} failed).`,
      );
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to sync catalog items to KRA.'));
    } finally {
      setBusyAction(null);
    }
  };

  if (!canRead) {
    return (
      <AccessDeniedState
        title="KRA Compliance Ledger Restricted"
        description="You do not have permission to view KRA eTIMS fiscal submissions."
      />
    );
  }

  const stats = statusData?.stats ?? { total: 0, fiscalized: 0, pending: 0, failed: 0 };
  const isConfiguredAndEnabled = Boolean(statusData?.config?.isEnabled);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            <h2 className="font-headline text-2xl font-bold tracking-tight">
              KRA eTIMS Compliance Ledger
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track real-time Control Unit (CU) signatures, queued outbox submissions, item
            registrations, credit notes, and stock compliance records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadData()}
            disabled={loading || busyAction !== null}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canSync && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={!isConfiguredAndEnabled || busyAction !== null}
              onClick={() => void handleSyncPendingItems()}
            >
              {busyAction === 'sync-items' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <PackageCheck className="size-3.5" />
              )}
              <span>Sync Pending Items</span>
            </Button>
          )}
          {canRetry && (
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={!isConfiguredAndEnabled || busyAction !== null}
              onClick={() => void handleRetryAllPending()}
            >
              {busyAction === 'retry-all' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              <span>Retry All Pending</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/settings" />}
          >
            <Settings className="size-3.5" />
            <span>KRA Settings</span>
          </Button>
        </div>
      </div>

      {!loading && statusData && !statusData.config?.isEnabled && (
        <div className="rounded-[6px] border border-status-warning/40 bg-status-warning-bg/50 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="size-4 text-status-warning-fg shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-foreground">
                KRA eTIMS compliance is currently disabled for {organization?.name}.
              </p>
              <p className="text-muted-foreground">
                {statusData.entitlement.platformAllowed
                  ? 'Enable it and configure your KRA PIN, provider, and branch mapping in Workspace Settings -> KRA Tax Compliance.'
                  : statusData.entitlement.reason}
              </p>
            </div>
          </div>
          <Button
            size="xs"
            variant="outline"
            className="rounded-[4px]"
            render={<Link to="/settings" />}
          >
            Configure KRA
          </Button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Total Submissions</span>
          <p className="font-headline text-2xl font-bold tabular-nums">{stats.total}</p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Fiscalized</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {stats.fiscalized}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Queued / Pending</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-info-fg">
            {stats.pending}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Failed / Retry</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-error-fg">
            {stats.failed}
          </p>
        </article>
      </section>

      {errorMsg && (
        <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center gap-2">
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-card border border-border rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors',
                activeTab === tab.id
                  ? 'bg-secondary border border-primary/40 text-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-surface-subtle',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doc #, CU #, error..."
              className="h-8 w-52 pl-8 rounded-[4px] text-xs"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => v && setStatusFilter(v)}>
            <SelectTrigger className="h-8 w-40 rounded-[4px] text-xs">
              <SelectValue>
                {
                  (
                    {
                      ALL: 'All Statuses',
                      FISCALIZED: 'Fiscalized',
                      QUEUED: 'Queued',
                      FAILED_RETRYABLE: 'Retry Scheduled',
                      FAILED_PERMANENT: 'Failed',
                    } as Record<string, string>
                  )[statusFilter]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="FISCALIZED">Fiscalized</SelectItem>
              <SelectItem value="QUEUED">Queued</SelectItem>
              <SelectItem value="FAILED_RETRYABLE">Retry Scheduled</SelectItem>
              <SelectItem value="FAILED_PERMANENT">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Ledger Table */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Document</TableHead>
              <TableHead className="text-[11px] uppercase">Type</TableHead>
              <TableHead className="text-[11px] uppercase">Branch</TableHead>
              <TableHead className="text-[11px] uppercase">Provider</TableHead>
              <TableHead className="text-[11px] uppercase">CU Invoice / Ref</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase">Error / Note</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && submissions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin inline mr-2" />
                  Loading KRA compliance submissions...
                </TableCell>
              </TableRow>
            ) : submissions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                  No KRA compliance submissions found for the selected filter.
                </TableCell>
              </TableRow>
            ) : (
              submissions.map((row) => {
                const isRowBusy = busyAction === `retry-${row.id}`;
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold text-foreground">
                        {row.entityType === 'SalesInvoice' ? (
                          <Link
                            to="/invoices/$invoiceId"
                            params={{ invoiceId: row.entityId }}
                            className="text-primary hover:underline inline-flex items-center gap-1"
                          >
                            <span>{row.documentNumber}</span>
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : row.entityType === 'Item' ? (
                          <Link
                            to="/items/$itemId"
                            params={{ itemId: row.entityId }}
                            className="text-primary hover:underline inline-flex items-center gap-1"
                          >
                            <span>{row.documentNumber}</span>
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : (
                          row.documentNumber
                        )}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {new Date(row.createdAt).toLocaleString()}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatKraDocumentTypeLabel(row.documentType)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{row.branchId || '00'}</TableCell>
                    <TableCell className="text-xs">
                      <div>{formatKraProviderLabel(row.provider)}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {row.environment}
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.cuInvoiceNumber ? (
                        <div className="space-y-0.5">
                          <div className="font-mono text-xs font-semibold text-foreground flex items-center gap-1">
                            <CheckCircle2 className="size-3 text-status-success-fg shrink-0" />
                            <span>{row.cuInvoiceNumber}</span>
                          </div>
                          {row.sdcId && (
                            <div className="font-mono text-[10px] text-muted-foreground">
                              SDC {row.sdcId}
                              {row.mrcNo ? ` · MRC ${row.mrcNo}` : ''}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        label={formatKraStatusLabel(row.status)}
                        tone={getStatusTone(row.status)}
                      />
                      <div className="font-mono text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                        Attempt {row.attemptCount}/{row.maxAttempts}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      {row.lastErrorMessage ? (
                        <p
                          className="text-[11px] text-status-error-fg line-clamp-2"
                          title={row.lastErrorMessage}
                        >
                          {row.lastErrorMessage}
                        </p>
                      ) : row.verificationUrl ? (
                        <a
                          href={row.verificationUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <span>Verify URL</span>
                          <ExternalLink className="size-2.5" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {row.status !== 'FISCALIZED' && canRetry ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1 text-[11px]"
                          disabled={isRowBusy || busyAction !== null}
                          onClick={() => void handleRetryRow(row)}
                        >
                          {isRowBusy ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <RotateCcw className="size-3" />
                          )}
                          <span>Retry</span>
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {nextCursor && (
          <div className="p-3 border-t border-border flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] text-xs"
              disabled={loading}
              onClick={() => void loadData({ cursor: nextCursor, append: true })}
            >
              {loading ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
              Load More Submissions
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
