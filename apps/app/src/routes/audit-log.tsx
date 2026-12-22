import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle, Download, Loader2, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/lib/auth-context';
import { downloadCsv } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import {
  type ApiAuditEntryView,
  fetchAuditLogsData,
  getApiErrorMessage,
} from '@/lib/workspace-api';

export const Route = createFileRoute('/audit-log')({
  component: AuditLogPage,
});

export function AuditLogPage() {
  const { session, organization } = useAuth();
  const canReadAuditLog = hasErpPermission(session, { auditLog: ['read'] });

  const [entries, setEntries] = React.useState<ApiAuditEntryView[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [severityFilter, setSeverityFilter] = React.useState<'all' | 'operations' | 'security'>(
    'all',
  );
  const [resourceFilter, setResourceFilter] = React.useState<string>('All');
  const [query, setQuery] = React.useState('');

  const loadData = React.useCallback(async () => {
    if (!canReadAuditLog) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuditLogsData(session, { limit: 100 }, organization?.id);
      setEntries(res.items);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load organization audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [canReadAuditLog, session, organization?.id]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLoadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const res = await fetchAuditLogsData(
        session,
        { limit: 100, cursor: nextCursor },
        organization?.id,
      );
      setEntries((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load additional audit events.'));
    } finally {
      setLoadingMore(false);
    }
  };

  const resourceTypes = React.useMemo(() => {
    const set = new Set<string>();
    for (const entry of entries) {
      if (entry.resourceType) set.add(entry.resourceType);
    }
    return ['All', ...Array.from(set).sort()];
  }, [entries]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (severityFilter !== 'all' && entry.severity !== severityFilter) return false;
      if (resourceFilter !== 'All' && entry.resourceType !== resourceFilter) return false;
      if (!q) return true;
      return `${entry.id} ${entry.actor} ${entry.action} ${entry.entityId} ${entry.module} ${entry.sourceIp} ${entry.summary}`
        .toLowerCase()
        .includes(q);
    });
  }, [entries, severityFilter, resourceFilter, query]);

  const totalCount = entries.length;
  const opsCount = entries.filter((e) => e.severity === 'operations').length;
  const secCount = entries.filter((e) => e.severity === 'security').length;
  const uniqueActors = new Set(entries.map((e) => e.actor)).size;

  if (!canReadAuditLog) {
    return (
      <AccessDeniedState
        title="Audit Log Access Restricted"
        description="Viewing the immutable organization audit log requires manager, admin, or owner privileges."
        requiredRoleHint="Required permission: auditLog:read"
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Audit Log</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Immutable operational ledger tracking stock movements, dock check-ins, and RBAC security
            events
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={filtered.length === 0}
            onClick={() =>
              downloadCsv(
                'scace-audit-log.csv',
                [
                  'ID',
                  'Timestamp',
                  'Actor',
                  'Role',
                  'Severity',
                  'Module',
                  'Action',
                  'Entity',
                  'Branch',
                  'Source IP',
                  'Summary',
                ],
                filtered.map((e) => [
                  e.id,
                  e.timestamp,
                  e.actor,
                  e.actorRole,
                  e.severity,
                  e.module,
                  e.action,
                  e.entityId,
                  e.branchId,
                  e.sourceIp,
                  e.summary,
                ]),
              )
            }
          >
            <Download className="size-3.5" />
            <span>Export Audit CSV</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button size="xs" variant="outline" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      )}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Total Logged Events</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{totalCount}</span>
          <span className="text-[11px] text-muted-foreground">Retained organization ledger</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Operations Events</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{opsCount}</span>
          <span className="text-[11px] text-muted-foreground">Inventory, orders, and receipts</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Security & RBAC</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-warning-fg">
            {secCount}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Permissions, settings, and workflows
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Unique Actors</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{uniqueActors}</span>
          <span className="text-[11px] text-muted-foreground">Verified staff & system agents</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Tabs
          value={severityFilter}
          onValueChange={(v) => setSeverityFilter(v as 'all' | 'operations' | 'security')}
          className="w-full gap-0"
        >
          <TabsList variant="line" aria-label="Audit severity filter" className="px-4 bg-card">
            <TabsTrigger value="all">
              <span>All Events</span>
              <TabBadge>{totalCount}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="operations">
              <span>Operations</span>
              <TabBadge>{opsCount}</TabBadge>
            </TabsTrigger>
            <TabsTrigger value="security">
              <ShieldCheck className="size-3.5" />
              <span>Security & RBAC</span>
              <TabBadge>{secCount}</TabBadge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="p-3.5 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search actor, IP, entity ID, summary..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select value={resourceFilter} onValueChange={(v) => v && setResourceFilter(v)}>
              <SelectTrigger className="h-8 w-44 rounded-[4px] text-xs bg-card">
                <SelectValue placeholder="Resource Type" />
              </SelectTrigger>
              <SelectContent>
                {resourceTypes.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t === 'All' ? 'All Entity Types' : t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {filtered.length} entries
          </span>
        </div>

        {loading && entries.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Loading immutable audit stream...</span>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="text-[11px] uppercase">Timestamp</TableHead>
                <TableHead className="text-[11px] uppercase">Actor</TableHead>
                <TableHead className="text-[11px] uppercase">Module</TableHead>
                <TableHead className="text-[11px] uppercase">Action</TableHead>
                <TableHead className="text-[11px] uppercase">Entity</TableHead>
                <TableHead className="text-[11px] uppercase">Scope</TableHead>
                <TableHead className="text-[11px] uppercase">Source IP</TableHead>
                <TableHead className="text-[11px] uppercase">Summary</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    No audit entries match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((entry) => {
                  const isSec = entry.severity === 'security';
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                        {entry.timestamp}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-semibold">{entry.actor}</div>
                        <div className="text-[11px] text-muted-foreground">{entry.actorRole}</div>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[10px] font-medium border',
                            isSec
                              ? 'bg-status-warning-bg text-status-warning-fg border-status-warning/30'
                              : 'bg-surface-subtle text-muted-foreground border-border',
                          )}
                        >
                          {entry.module}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-elevated border border-border font-mono text-[10px]">
                          {entry.action}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-primary">
                        {entry.entityId}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{entry.branchId}</TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {entry.sourceIp}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-md">
                        {entry.summary}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}

        {nextCursor && (
          <div className="p-3 border-t border-border bg-surface-subtle/40 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 text-xs gap-1.5"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
            >
              {loadingMore && <Loader2 className="size-3.5 animate-spin" />}
              <span>Load Older Events</span>
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
