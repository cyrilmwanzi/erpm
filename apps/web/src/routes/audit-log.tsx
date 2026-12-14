import { createFileRoute } from '@tanstack/react-router';
import { Download, Search, ShieldCheck } from 'lucide-react';
import * as React from 'react';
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
import { downloadCsv } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { AuditEntityType } from '@/types/erp';

export const Route = createFileRoute('/audit-log')({
  component: AuditLogPage,
});

function AuditLogPage() {
  const { state } = useWorkspace();
  const [severityFilter, setSeverityFilter] = React.useState<'all' | 'operations' | 'security'>(
    'all',
  );
  const [entityFilter, setEntityFilter] = React.useState<'All' | AuditEntityType>('All');
  const [query, setQuery] = React.useState('');

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.auditLog.filter((entry) => {
      const sev = entry.severity ?? 'operations';
      if (severityFilter !== 'all' && sev !== severityFilter) return false;
      if (entityFilter !== 'All' && entry.entityType !== entityFilter) return false;
      if (!q) return true;
      return `${entry.id} ${entry.actor} ${entry.action} ${entry.entityId} ${entry.module ?? ''} ${entry.sourceIp ?? ''} ${entry.summary}`
        .toLowerCase()
        .includes(q);
    });
  }, [state.auditLog, severityFilter, entityFilter, query]);

  const totalCount = state.auditLog.length;
  const opsCount = state.auditLog.filter(
    (e) => (e.severity ?? 'operations') === 'operations',
  ).length;
  const secCount = state.auditLog.filter((e) => e.severity === 'security').length;
  const uniqueActors = new Set(state.auditLog.map((e) => e.actor)).size;

  const types: ('All' | AuditEntityType)[] = [
    'All',
    'Inventory',
    'Order',
    'Transfer',
    'Reception',
    'Supplier',
    'Branch',
    'Staff',
    'Task',
    'Settings',
  ];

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
        <Button
          variant="outline"
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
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
                e.severity ?? 'operations',
                e.module ?? e.entityType,
                e.action,
                e.entityId,
                e.branchId,
                e.sourceIp ?? '10.42.18.9',
                e.summary,
              ]),
            )
          }
        >
          <Download className="size-3.5" />
          <span>Export Audit CSV</span>
        </Button>
      </div>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Total Logged Events</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{totalCount}</span>
          <span className="text-[11px] text-muted-foreground">Retained workspace ledger</span>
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
            Permissions, 2FA, and freeze rules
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

            <Select
              value={entityFilter}
              onValueChange={(v) => v && setEntityFilter(v as 'All' | AuditEntityType)}
            >
              <SelectTrigger className="h-8 w-44 rounded-[4px] text-xs bg-card">
                <SelectValue placeholder="Entity Type" />
              </SelectTrigger>
              <SelectContent>
                {types.map((t) => (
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

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Timestamp</TableHead>
              <TableHead className="text-[11px] uppercase">Actor</TableHead>
              <TableHead className="text-[11px] uppercase">Module</TableHead>
              <TableHead className="text-[11px] uppercase">Action</TableHead>
              <TableHead className="text-[11px] uppercase">Entity</TableHead>
              <TableHead className="text-[11px] uppercase">Branch</TableHead>
              <TableHead className="text-[11px] uppercase">Source IP</TableHead>
              <TableHead className="text-[11px] uppercase">Summary</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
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
                        {entry.module ?? entry.entityType}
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
                      {entry.sourceIp ?? '10.42.18.9'}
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
      </section>
    </div>
  );
}
