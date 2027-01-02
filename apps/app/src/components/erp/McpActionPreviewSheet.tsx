import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { Label } from '@scace/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Textarea } from '@scace/ui/textarea';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  FileDiff,
  ListChecks,
  Loader2,
  Minus,
  Play,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import {
  formatMcpCategoryLabel,
  formatMcpExecutionModeLabel,
  formatMcpPrincipalLabel,
  formatMcpStatusLabel,
  formatMcpToolLabel,
  getMcpActionSummary,
  getMcpStatusTone,
  isMcpActionUndoable,
  isMcpDraftExpired,
  isMcpDraftPublishable,
  isMcpDraftReviewable,
  type McpActionRecordDto,
} from '@/lib/mcp-api';
import { cn } from '@/lib/utils';

type PreviewTab = 'changes' | 'payload' | 'raw';

interface SnapshotDiffRow {
  field: string;
  label: string;
  changeType: 'ADDED' | 'MODIFIED' | 'REMOVED';
  before: unknown;
  after: unknown;
}

const SPECIAL_ACRONYMS: Record<string, string> = {
  id: 'ID',
  ids: 'IDs',
  sku: 'SKU',
  po: 'PO',
  pat: 'PAT',
  mcp: 'MCP',
  api: 'API',
  url: 'URL',
  qr: 'QR',
  kra: 'KRA',
  tax: 'Tax',
  ttl: 'TTL',
  bom: 'BOM',
  qty: 'Qty',
  uom: 'Unit',
  vat: 'VAT',
};

function humanizeFieldKey(key: string): string {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!spaced) return key;
  return spaced
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (SPECIAL_ACRONYMS[lower]) return SPECIAL_ACRONYMS[lower];
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function computeSnapshotDiffs(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): SnapshotDiffRow[] {
  if (!before || !after) return [];
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();
  const diffs: SnapshotDiffRow[] = [];
  for (const key of keys) {
    if (key === 'updatedAt' || key === 'createdAt') continue;
    const hasPrev = Object.hasOwn(before, key) && before[key] !== undefined;
    const hasNext = Object.hasOwn(after, key) && after[key] !== undefined;
    const prev = before[key];
    const next = after[key];
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      const changeType: SnapshotDiffRow['changeType'] = !hasPrev
        ? 'ADDED'
        : !hasNext
          ? 'REMOVED'
          : 'MODIFIED';
      diffs.push({
        field: key,
        label: humanizeFieldKey(key),
        changeType,
        before: prev,
        after: next,
      });
    }
  }
  return diffs;
}

function formatFieldValue(fieldKey: string, value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (/cents$/i.test(fieldKey)) {
      return `${(value / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return value.toLocaleString();
  }
  if (typeof value === 'string') {
    if (!value.trim()) return '(empty)';
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) return parsed.toLocaleString();
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return 'None (0 items)';
    if (value.every((entry) => typeof entry === 'string' || typeof entry === 'number')) {
      return value.join(', ');
    }
    return `${value.length} item${value.length === 1 ? '' : 's'}`;
  }
  try {
    const raw = JSON.stringify(value);
    return raw.length > 140 ? `${raw.slice(0, 137)}...` : raw;
  } catch {
    return String(value);
  }
}

function StructuredValue({ fieldKey, value }: { fieldKey: string; value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="text-muted-foreground italic">Empty</span>;
  }
  if (typeof value === 'boolean') {
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
          value
            ? 'bg-status-success-bg text-status-success-fg'
            : 'bg-surface-subtle text-muted-foreground border border-border',
        )}
      >
        {value ? 'Yes' : 'No'}
      </span>
    );
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-muted-foreground italic">No items</span>;
    }
    if (value.every((v) => !isPlainObject(v) && !Array.isArray(v))) {
      return (
        <div className="flex flex-wrap gap-1">
          {value.map((entry, idx) => (
            <span
              key={`${fieldKey}-${idx}`}
              className="rounded-[4px] border border-border bg-surface-subtle px-1.5 py-0.5 text-[11px] font-mono text-foreground"
            >
              {String(entry)}
            </span>
          ))}
        </div>
      );
    }
    if (value.every((v) => isPlainObject(v))) {
      const objRows = value as Array<Record<string, unknown>>;
      const cols = Array.from(new Set(objRows.flatMap((row) => Object.keys(row)))).slice(0, 5);
      return (
        <div className="rounded-[4px] border border-border overflow-x-auto bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle">
                {cols.map((col) => (
                  <TableHead key={col} className="h-7 px-2 text-[10px] uppercase whitespace-nowrap">
                    {humanizeFieldKey(col)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {objRows.slice(0, 20).map((row, idx) => (
                <TableRow key={`${fieldKey}-row-${idx}`}>
                  {cols.map((col) => (
                    <TableCell key={col} className="px-2 py-1.5 text-[11px] font-mono">
                      {formatFieldValue(col, row[col])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {objRows.length > 20 && (
            <div className="border-t border-border bg-surface-subtle px-2 py-1 text-[10px] text-muted-foreground">
              Showing first 20 of {objRows.length} rows. Open Raw JSON tab for the full payload.
            </div>
          )}
        </div>
      );
    }
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return <span className="text-muted-foreground italic">Empty object</span>;
    }
    return (
      <div className="rounded-[4px] border border-border bg-surface-subtle/60 divide-y divide-border/70">
        {entries.map(([k, v]) => (
          <div key={k} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-2.5 py-1.5 text-[11px]">
            <span className="text-muted-foreground font-medium">{humanizeFieldKey(k)}</span>
            <span className="sm:col-span-2 text-foreground break-words">
              {formatFieldValue(k, v)}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <span
      className={cn(
        'text-xs text-foreground break-words',
        typeof value === 'number' && 'font-mono tabular-nums font-medium',
      )}
    >
      {formatFieldValue(fieldKey, value)}
    </span>
  );
}

function KeyValueSection({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
}) {
  const entries = Object.entries(data).filter(([, val]) => val !== undefined);
  if (entries.length === 0) return null;

  return (
    <section className="rounded-[6px] border border-border bg-card overflow-hidden">
      <div className="border-b border-border bg-surface-subtle px-3.5 py-2">
        <h4 className="text-xs font-semibold text-foreground">{title}</h4>
        {subtitle && <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      <div className="divide-y divide-border/70">
        {entries.map(([key, value]) => {
          const isComplex = isPlainObject(value) || (Array.isArray(value) && value.length > 0);
          return (
            <div
              key={key}
              className={cn(
                'px-3.5 py-2.5 gap-2',
                isComplex ? 'flex flex-col' : 'grid grid-cols-1 sm:grid-cols-3 items-start',
              )}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-muted-foreground">
                  {humanizeFieldKey(key)}
                </div>
                {humanizeFieldKey(key).toLowerCase() !== key.toLowerCase() && (
                  <div className="font-mono text-[10px] text-muted-foreground/70 truncate">
                    {key}
                  </div>
                )}
              </div>
              <div className={cn('min-w-0', !isComplex && 'sm:col-span-2')}>
                <StructuredValue fieldKey={key} value={value} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CopyJsonBlock({ title, value }: { title: string; value: unknown }) {
  const formatted = React.useMemo(() => formatJson(value), [value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      toast.success(`Copied ${title} JSON.`);
    } catch {
      toast.error('Unable to copy to clipboard.');
    }
  };

  return (
    <div className="rounded-[6px] border border-border overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3 py-1.5">
        <h4 className="text-xs font-semibold text-foreground">{title}</h4>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-6 gap-1 text-[11px] rounded-[4px]"
          onClick={() => void handleCopy()}
        >
          <Copy className="size-3" />
          Copy
        </Button>
      </div>
      <pre className="bg-card p-3 text-[11px] font-mono overflow-x-auto max-h-60 leading-relaxed">
        {formatted}
      </pre>
    </div>
  );
}

export interface McpActionPreviewSheetProps {
  action: McpActionRecordDto | null;
  onClose: () => void;
  canPublish: boolean;
  canUndo: boolean;
  canConfigure: boolean;
  busyAction: string | null;
  reviewNote: string;
  onReviewNoteChange: (value: string) => void;
  undoReason: string;
  onUndoReasonChange: (value: string) => void;
  forceUndo: boolean;
  onForceUndoChange: (value: boolean) => void;
  onReview: (
    action: McpActionRecordDto,
    approve: boolean,
    publishNow: boolean,
    note?: string,
  ) => void;
  onPublish: (action: McpActionRecordDto, note?: string) => void;
  onUndo: (action: McpActionRecordDto) => void;
}

export function McpActionPreviewSheet({
  action,
  onClose,
  canPublish,
  canUndo,
  canConfigure,
  busyAction,
  reviewNote,
  onReviewNoteChange,
  undoReason,
  onUndoReasonChange,
  forceUndo,
  onForceUndoChange,
  onReview,
  onPublish,
  onUndo,
}: McpActionPreviewSheetProps) {
  const [activeTab, setActiveTab] = React.useState<PreviewTab>('changes');
  const [prevActionId, setPrevActionId] = React.useState<string | null>(action?.id ?? null);
  const currentActionId = action?.id ?? null;
  if (currentActionId !== prevActionId) {
    setPrevActionId(currentActionId);
    setActiveTab('changes');
  }

  const expired = action ? isMcpDraftExpired(action) : false;
  const reviewable = action ? isMcpDraftReviewable(action) : false;
  const publishable = action ? isMcpDraftPublishable(action) : false;
  const undoable = action ? isMcpActionUndoable(action) : false;
  const summary = action ? getMcpActionSummary(action) : null;
  const snapshotDiffs = React.useMemo(
    () => (action ? computeSnapshotDiffs(action.beforeSnapshot, action.afterSnapshot) : []),
    [action],
  );

  const previewSummaryFiltered = React.useMemo(() => {
    if (!action?.previewSummary) return null;
    const entries = Object.entries(action.previewSummary).filter(
      ([key, value]) =>
        !(key === 'summary' && typeof value === 'string' && value.trim() === summary),
    );
    return entries.length > 0 ? Object.fromEntries(entries) : null;
  }, [action?.previewSummary, summary]);

  const hasDiffs = snapshotDiffs.length > 0;
  const inputArgs = action?.inputArgs ?? {};
  const hasInputArgs = Object.keys(inputArgs).length > 0;
  const hasTimeline = Boolean(action?.reviewedAt || action?.publishedAt || action?.undoneAt);

  return (
    <Sheet
      open={action !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="w-full sm:max-w-2xl lg:max-w-3xl p-0 gap-0 flex flex-col overflow-hidden bg-background"
      >
        {action && (
          <>
            {/* Pinned Sheet Header */}
            <SheetHeader className="border-b border-border bg-card px-5 py-4 pr-12 space-y-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle className="font-mono text-base font-bold tracking-tight">
                  {action.actionNumber}
                </SheetTitle>
                <StatusBadge
                  label={expired ? 'Expired' : formatMcpStatusLabel(action.status)}
                  tone={expired ? 'error' : getMcpStatusTone(action.status)}
                />
                <span className="rounded-[4px] border border-border bg-surface-subtle px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {formatMcpCategoryLabel(action.category)}
                </span>
                {hasDiffs && (
                  <span className="rounded-[4px] bg-status-info-bg text-status-info-fg px-2 py-0.5 text-[10px] font-semibold tabular-nums">
                    {snapshotDiffs.length} field{snapshotDiffs.length === 1 ? '' : 's'} changed
                  </span>
                )}
              </div>
              <SheetDescription className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {formatMcpToolLabel(action.toolName)}
                </span>{' '}
                <span className="font-mono text-[11px]">({action.toolName})</span> · Source:{' '}
                <span className="text-foreground">{formatMcpPrincipalLabel(action)}</span>
              </SheetDescription>

              {summary && (
                <div className="rounded-[6px] border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-foreground leading-relaxed">
                  {summary}
                </div>
              )}

              {/* View Mode Switcher */}
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('changes')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors border',
                    activeTab === 'changes'
                      ? 'bg-card border-primary/40 text-foreground shadow-xs'
                      : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-surface-subtle',
                  )}
                >
                  <FileDiff className="size-3.5" />
                  <span>Proposed Changes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('payload')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors border',
                    activeTab === 'payload'
                      ? 'bg-card border-primary/40 text-foreground shadow-xs'
                      : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-surface-subtle',
                  )}
                >
                  <ListChecks className="size-3.5" />
                  <span>Input Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('raw')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors border',
                    activeTab === 'raw'
                      ? 'bg-card border-primary/40 text-foreground shadow-xs'
                      : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-surface-subtle',
                  )}
                >
                  <Code2 className="size-3.5" />
                  <span>Raw JSON</span>
                </button>
              </div>
            </SheetHeader>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Compact Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] rounded-[6px] border border-border bg-card p-3">
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase tracking-wide">
                    Execution Mode
                  </span>
                  <span className="font-medium text-foreground mt-0.5 block">
                    {formatMcpExecutionModeLabel(action.executionMode)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase tracking-wide">
                    Target Record
                  </span>
                  <span className="font-medium text-foreground mt-0.5 block truncate">
                    {action.targetEntityType ?? 'Workspace'}
                    {action.targetEntityIds.length > 1
                      ? ` (${action.targetEntityIds.length} records)`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase tracking-wide">
                    Created
                  </span>
                  <span className="font-mono text-foreground mt-0.5 block tabular-nums">
                    {formatDateTime(action.createdAt)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase tracking-wide">
                    Expires / Rollback
                  </span>
                  <span
                    className={cn(
                      'font-mono mt-0.5 block tabular-nums',
                      expired ? 'text-status-error-fg' : 'text-foreground',
                    )}
                  >
                    {action.expiresAt ? formatDateTime(action.expiresAt) : 'No expiry'}
                  </span>
                  {action.rollbackStrategy && (
                    <span className="text-[10px] text-status-success-fg block">Reversible</span>
                  )}
                </div>
              </div>

              {expired && (
                <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg flex items-start gap-2">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <span>
                    This staged draft has expired and cannot be published. Reject it or ask the AI
                    agent to propose a fresh draft.
                  </span>
                </div>
              )}

              {action.errorMessage && (
                <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg flex items-start gap-2">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Execution Error</p>
                    <p className="mt-0.5">{action.errorMessage}</p>
                  </div>
                </div>
              )}

              {hasTimeline && (
                <div className="rounded-[6px] border border-border bg-card px-3.5 py-2.5 space-y-2 text-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Action Activity
                  </div>
                  <div className="space-y-1.5">
                    {action.reviewedAt && (
                      <div className="flex items-start gap-2">
                        <Clock className="size-3.5 text-muted-foreground mt-0.5 shrink-0" />
                        <p>
                          <span className="font-medium text-foreground">Reviewed</span>{' '}
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {formatDateTime(action.reviewedAt)}
                          </span>
                          {action.reviewNote ? ` — "${action.reviewNote}"` : ''}
                        </p>
                      </div>
                    )}
                    {action.publishedAt && (
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="size-3.5 text-status-success-fg mt-0.5 shrink-0" />
                        <p>
                          <span className="font-medium text-foreground">Published</span>{' '}
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {formatDateTime(action.publishedAt)}
                          </span>
                        </p>
                      </div>
                    )}
                    {action.undoneAt && (
                      <div className="flex items-start gap-2">
                        <RotateCcw className="size-3.5 text-muted-foreground mt-0.5 shrink-0" />
                        <p>
                          <span className="font-medium text-foreground">Undone</span>{' '}
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {formatDateTime(action.undoneAt)}
                          </span>
                          {action.undoReason ? ` — "${action.undoReason}"` : ''}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'changes' && (
                <div className="space-y-4">
                  {/* Visual Before → After Diff */}
                  {hasDiffs && (
                    <section className="rounded-[6px] border border-border bg-card overflow-hidden">
                      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3.5 py-2">
                        <h4 className="text-xs font-semibold text-foreground">
                          Changed Fields (Before → After)
                        </h4>
                        <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                          {snapshotDiffs.length} change{snapshotDiffs.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="divide-y divide-border/70">
                        {snapshotDiffs.map((diff) => (
                          <div key={diff.field} className="p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-semibold text-foreground truncate">
                                  {diff.label}
                                </span>
                                <span className="font-mono text-[10px] text-muted-foreground hidden sm:inline">
                                  {diff.field}
                                </span>
                              </div>
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide shrink-0',
                                  diff.changeType === 'ADDED'
                                    ? 'bg-status-success-bg text-status-success-fg'
                                    : diff.changeType === 'REMOVED'
                                      ? 'bg-status-error-bg text-status-error-fg'
                                      : 'bg-status-info-bg text-status-info-fg',
                                )}
                              >
                                {diff.changeType === 'ADDED' ? (
                                  <Plus className="size-2.5" />
                                ) : diff.changeType === 'REMOVED' ? (
                                  <Minus className="size-2.5" />
                                ) : null}
                                {diff.changeType}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2 items-center">
                              <div
                                className={cn(
                                  'rounded-[4px] border px-2.5 py-2 text-[11px] break-words',
                                  diff.changeType === 'ADDED'
                                    ? 'border-dashed border-border bg-surface-subtle/40 text-muted-foreground italic'
                                    : 'border-status-error/25 bg-status-error-bg/40 text-foreground',
                                )}
                              >
                                <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground mb-0.5">
                                  Before
                                </span>
                                <span className="font-mono">
                                  {diff.changeType === 'ADDED'
                                    ? 'Not set'
                                    : formatFieldValue(diff.field, diff.before)}
                                </span>
                              </div>

                              <ArrowRight className="size-3.5 text-muted-foreground hidden md:block shrink-0" />

                              <div
                                className={cn(
                                  'rounded-[4px] border px-2.5 py-2 text-[11px] break-words',
                                  diff.changeType === 'REMOVED'
                                    ? 'border-dashed border-border bg-surface-subtle/40 text-muted-foreground italic'
                                    : 'border-status-success/30 bg-status-success-bg/50 text-status-success-fg font-medium',
                                )}
                              >
                                <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground mb-0.5">
                                  After
                                </span>
                                <span className="font-mono">
                                  {diff.changeType === 'REMOVED'
                                    ? 'Removed'
                                    : formatFieldValue(diff.field, diff.after)}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {previewSummaryFiltered && (
                    <KeyValueSection
                      title="Preview Highlights"
                      subtitle="Summary of the expected outcome prepared by the agent"
                      data={previewSummaryFiltered}
                    />
                  )}

                  {!hasDiffs && hasInputArgs && (
                    <KeyValueSection
                      title="Proposed Record Values"
                      subtitle="Fields that will be written when this request is approved and published"
                      data={inputArgs}
                    />
                  )}

                  {!hasDiffs && !hasInputArgs && !previewSummaryFiltered && (
                    <div className="rounded-[6px] border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
                      No structured field changes were attached to this request. Inspect the Raw
                      JSON tab for full details.
                    </div>
                  )}

                  {action.resultSummary && (
                    <KeyValueSection
                      title="Execution Result"
                      subtitle="Outcome returned after applying this action"
                      data={action.resultSummary}
                    />
                  )}
                </div>
              )}

              {activeTab === 'payload' && (
                <div className="space-y-4">
                  {hasInputArgs ? (
                    <KeyValueSection
                      title="Proposed Input Arguments"
                      subtitle={`Exact fields submitted to ${formatMcpToolLabel(action.toolName)}`}
                      data={inputArgs}
                    />
                  ) : (
                    <div className="rounded-[6px] border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
                      No input arguments were provided for this action.
                    </div>
                  )}

                  {action.beforeSnapshot && (
                    <KeyValueSection title="Current Record (Before)" data={action.beforeSnapshot} />
                  )}

                  {action.afterSnapshot && (
                    <KeyValueSection title="Updated Record (After)" data={action.afterSnapshot} />
                  )}
                </div>
              )}

              {activeTab === 'raw' && (
                <div className="space-y-3">
                  {action.previewSummary && (
                    <CopyJsonBlock title="Preview Summary" value={action.previewSummary} />
                  )}
                  <CopyJsonBlock title="Proposed Arguments" value={action.inputArgs ?? {}} />
                  {action.beforeSnapshot && (
                    <CopyJsonBlock title="Before Snapshot" value={action.beforeSnapshot} />
                  )}
                  {action.afterSnapshot && (
                    <CopyJsonBlock title="After Snapshot" value={action.afterSnapshot} />
                  )}
                  {action.resultSummary && (
                    <CopyJsonBlock title="Execution Result" value={action.resultSummary} />
                  )}
                </div>
              )}

              {/* Reviewer Decision Notes */}
              {(reviewable || publishable) && canPublish && (
                <div className="space-y-1.5 pt-3 border-t border-border">
                  <Label htmlFor="mcp-review-note" className="text-xs font-medium">
                    Review Note (optional)
                  </Label>
                  <Textarea
                    id="mcp-review-note"
                    value={reviewNote}
                    onChange={(e) => onReviewNoteChange(e.target.value)}
                    placeholder="Add context for approving, publishing, or rejecting this draft..."
                    className="text-xs min-h-[72px] rounded-[4px] bg-card"
                  />
                </div>
              )}

              {undoable && canUndo && (
                <div className="space-y-2.5 pt-3 border-t border-border">
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-undo-reason" className="text-xs font-medium">
                      Undo Reason (optional)
                    </Label>
                    <Textarea
                      id="mcp-undo-reason"
                      value={undoReason}
                      onChange={(e) => onUndoReasonChange(e.target.value)}
                      placeholder="Explain why this change is being reverted..."
                      className="text-xs min-h-[68px] rounded-[4px] bg-card"
                    />
                  </div>
                  {canConfigure && (
                    <label
                      htmlFor="mcp-force-undo"
                      className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer"
                    >
                      <Checkbox
                        id="mcp-force-undo"
                        checked={forceUndo}
                        onCheckedChange={(checked) => onForceUndoChange(Boolean(checked))}
                      />
                      <span>Force rollback even if subsequent changes exist</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Pinned Footer Actions */}
            <SheetFooter className="border-t border-border bg-card px-5 py-3 flex-row flex-wrap items-center justify-end gap-2 shrink-0 mt-0">
              {reviewable && canPublish && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] gap-1.5 text-xs text-status-error-fg hover:text-status-error-fg"
                    disabled={busyAction !== null}
                    onClick={() => onReview(action, false, false, reviewNote)}
                  >
                    {busyAction === `reject-${action.id}` ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <X className="size-3.5" />
                    )}
                    <span>Reject</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] gap-1.5 text-xs"
                    disabled={busyAction !== null || expired}
                    onClick={() => onReview(action, true, false, reviewNote)}
                  >
                    {busyAction === `approve-${action.id}` ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                    <span>Approve Only</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[4px] gap-1.5 text-xs"
                    disabled={busyAction !== null || expired}
                    onClick={() => onReview(action, true, true, reviewNote)}
                  >
                    {busyAction === `publish-${action.id}` ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Play className="size-3.5" />
                    )}
                    <span>Approve &amp; Publish</span>
                  </Button>
                </>
              )}

              {!reviewable && publishable && canPublish && (
                <Button
                  type="button"
                  size="sm"
                  className="rounded-[4px] gap-1.5 text-xs"
                  disabled={busyAction !== null}
                  onClick={() => onPublish(action, reviewNote)}
                >
                  {busyAction === `publish-${action.id}` ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Play className="size-3.5" />
                  )}
                  <span>Publish Now</span>
                </Button>
              )}

              {undoable && canUndo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] gap-1.5 text-xs"
                  disabled={busyAction !== null}
                  onClick={() => onUndo(action)}
                >
                  {busyAction === `undo-${action.id}` ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="size-3.5" />
                  )}
                  <span>Undo Action</span>
                </Button>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-[4px] text-xs"
                onClick={onClose}
              >
                Close
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
