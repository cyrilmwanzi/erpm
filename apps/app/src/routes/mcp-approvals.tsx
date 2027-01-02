import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@scace/ui/dropdown-menu';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Switch } from '@scace/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute } from '@tanstack/react-router';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { isSessionAuthenticated } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import {
  fetchMcpPolicy,
  formatMcpCategoryLabel,
  formatMcpExecutionModeLabel,
  formatMcpPrincipalLabel,
  formatMcpStatusLabel,
  formatMcpToolLabel,
  getApiErrorMessage,
  getMcpActionSummary,
  getMcpStatusTone,
  isMcpActionUndoable,
  isMcpDraftExpired,
  isMcpDraftPublishable,
  isMcpDraftReviewable,
  listMcpActions,
  MCP_EXECUTION_MODE_OPTIONS,
  type McpActionRecordDto,
  type McpActionStatus,
  type McpExecutionMode,
  type McpSecurityPolicyDto,
  publishMcpDraft,
  reviewMcpDraft,
  undoMcpAction,
  updateMcpPolicy,
} from '@/lib/mcp-api';
import { hasErpPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/mcp-approvals')({
  component: McpApprovalsPage,
});

type FilterTab =
  | 'PENDING_QUEUE'
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'EXECUTED'
  | 'REJECTED'
  | 'UNDONE'
  | 'FAILED'
  | 'ALL';

const FILTER_TABS: Array<{ id: FilterTab; label: string; status?: McpActionStatus }> = [
  { id: 'PENDING_QUEUE', label: 'Pending Queue' },
  { id: 'DRAFT', label: 'Drafts', status: 'DRAFT' },
  { id: 'PENDING_APPROVAL', label: 'Pending Approval', status: 'PENDING_APPROVAL' },
  { id: 'APPROVED', label: 'Approved', status: 'APPROVED' },
  { id: 'PUBLISHED', label: 'Published', status: 'PUBLISHED' },
  { id: 'EXECUTED', label: 'Executed', status: 'EXECUTED' },
  { id: 'REJECTED', label: 'Rejected', status: 'REJECTED' },
  { id: 'UNDONE', label: 'Undone', status: 'UNDONE' },
  { id: 'FAILED', label: 'Failed', status: 'FAILED' },
  { id: 'ALL', label: 'All Actions' },
];

const PENDING_QUEUE_STATUSES: ReadonlySet<McpActionStatus> = new Set([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
]);

type BulkActionMode = 'APPROVE_AND_PUBLISH' | 'APPROVE_ONLY' | 'REJECT';

interface BulkFailureItem {
  id: string;
  actionNumber: string;
  message: string;
}

const BULK_MODE_OPTIONS: Array<{
  value: BulkActionMode;
  label: string;
  description: string;
}> = [
  {
    value: 'APPROVE_AND_PUBLISH',
    label: 'Approve & Publish',
    description: 'Approve drafts and execute all selected requests immediately.',
  },
  {
    value: 'APPROVE_ONLY',
    label: 'Approve Only',
    description: 'Mark draft requests as approved without executing them yet.',
  },
  {
    value: 'REJECT',
    label: 'Reject Selected',
    description: 'Reject pending drafts so they will not be executed.',
  },
];

function isRowBulkSelectable(action: McpActionRecordDto): boolean {
  return isMcpDraftPublishable(action) || isMcpDraftReviewable(action);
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

function formatCompactValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    const raw = JSON.stringify(value);
    return raw.length > 120 ? `${raw.slice(0, 117)}...` : raw;
  } catch {
    return String(value);
  }
}

interface SnapshotDiffRow {
  field: string;
  before: unknown;
  after: unknown;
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
    const prev = before[key];
    const next = after[key];
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      diffs.push({ field: key, before: prev, after: next });
    }
  }
  return diffs;
}

function summarizeArgsPreview(args: Record<string, unknown> | null): string | null {
  if (!args) return null;
  const entries = Object.entries(args).slice(0, 3);
  if (entries.length === 0) return null;
  return entries
    .map(([key, value]) => {
      if (typeof value === 'string') {
        const trimmed = value.length > 32 ? `${value.slice(0, 29)}...` : value;
        return `${key}: ${trimmed}`;
      }
      if (typeof value === 'number' || typeof value === 'boolean') {
        return `${key}: ${String(value)}`;
      }
      if (Array.isArray(value)) {
        return `${key}: [${value.length}]`;
      }
      return `${key}: {...}`;
    })
    .join(' · ');
}

function renderPolicyFlagRow(opts: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-border last:border-b-0">
      <div className="space-y-0.5">
        <Label htmlFor={opts.id} className="text-xs font-medium text-foreground cursor-pointer">
          {opts.title}
        </Label>
        <p className="text-[11px] text-muted-foreground">{opts.description}</p>
      </div>
      <Switch id={opts.id} checked={opts.checked} onCheckedChange={opts.onCheckedChange} />
    </div>
  );
}

export function McpApprovalsPage() {
  const { session, organization } = useAuth();
  const canRead = hasErpPermission(session, { mcp: ['read'] });
  const canPublish = hasErpPermission(session, { mcp: ['publish'] });
  const canUndo = hasErpPermission(session, { mcp: ['undo'] });
  const canConfigure = hasErpPermission(session, { mcp: ['configure'] });

  const [policy, setPolicy] = React.useState<McpSecurityPolicyDto | null>(null);
  const [actions, setActions] = React.useState<McpActionRecordDto[]>([]);
  const [allRecentActions, setAllRecentActions] = React.useState<McpActionRecordDto[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const [activeTab, setActiveTab] = React.useState<FilterTab>('PENDING_QUEUE');
  const [search, setSearch] = React.useState('');
  const [onlyUndoable, setOnlyUndoable] = React.useState(false);

  const [selectedAction, setSelectedAction] = React.useState<McpActionRecordDto | null>(null);
  const [reviewNote, setReviewNote] = React.useState('');
  const [undoReason, setUndoReason] = React.useState('');
  const [forceUndo, setForceUndo] = React.useState(false);

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set());
  const [bulkDialogOpen, setBulkDialogOpen] = React.useState(false);
  const [bulkMode, setBulkMode] = React.useState<BulkActionMode>('APPROVE_AND_PUBLISH');
  const [bulkTargetIds, setBulkTargetIds] = React.useState<string[]>([]);
  const [bulkNote, setBulkNote] = React.useState('');
  const [bulkRunning, setBulkRunning] = React.useState(false);
  const [bulkProgress, setBulkProgress] = React.useState<{
    current: number;
    total: number;
  } | null>(null);
  const [bulkFailures, setBulkFailures] = React.useState<BulkFailureItem[]>([]);

  const [policyDialogOpen, setPolicyDialogOpen] = React.useState(false);
  const [policyDraft, setPolicyDraft] = React.useState<{
    mcpEnabled: boolean;
    defaultExecutionMode: McpExecutionMode;
    requireHumanApprovalForPublish: boolean;
    requireHumanApprovalForUndo: boolean;
    allowDraftStagedActions: boolean;
    allowServicePrincipalDirectExecute: boolean;
    logReadTools: boolean;
    draftTtlHours: string;
    maxBatchSize: string;
  }>({
    mcpEnabled: true,
    defaultExecutionMode: 'APPROVAL_REQUIRED',
    requireHumanApprovalForPublish: true,
    requireHumanApprovalForUndo: false,
    allowDraftStagedActions: true,
    allowServicePrincipalDirectExecute: false,
    logReadTools: true,
    draftTtlHours: '72',
    maxBatchSize: '50',
  });
  const [savingPolicy, setSavingPolicy] = React.useState(false);

  const loadData = React.useCallback(
    async (opts?: { cursor?: string; append?: boolean }) => {
      if (!isSessionAuthenticated(session) || !session || !organization?.id || !canRead) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const selectedTab = FILTER_TABS.find((tab) => tab.id === activeTab);
        const policyPromise = opts?.append
          ? Promise.resolve(null)
          : fetchMcpPolicy(session, organization.id).catch(() => null);

        if (activeTab === 'PENDING_QUEUE' && !onlyUndoable && !opts?.append) {
          const [cfg, draftsPage, pendingPage, approvedPage, recentPage] = await Promise.all([
            policyPromise,
            listMcpActions(session, { status: 'DRAFT', limit: 50 }, organization.id),
            listMcpActions(session, { status: 'PENDING_APPROVAL', limit: 50 }, organization.id),
            listMcpActions(session, { status: 'APPROVED', limit: 50 }, organization.id),
            listMcpActions(session, { limit: 100 }, organization.id),
          ]);
          if (cfg) setPolicy(cfg);
          const mergedMap = new Map<string, McpActionRecordDto>();
          for (const row of [...draftsPage.items, ...pendingPage.items, ...approvedPage.items]) {
            mergedMap.set(row.id, row);
          }
          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
          setActions(merged);
          setAllRecentActions(recentPage.items);
          setNextCursor(null);
        } else {
          const [cfg, page, recentPage] = await Promise.all([
            policyPromise,
            listMcpActions(
              session,
              {
                status: onlyUndoable ? undefined : selectedTab?.status,
                onlyUndoable: onlyUndoable || undefined,
                limit: 30,
                cursor: opts?.cursor,
              },
              organization.id,
            ),
            opts?.append
              ? Promise.resolve(null)
              : listMcpActions(session, { limit: 100 }, organization.id),
          ]);
          if (cfg) setPolicy(cfg);
          if (recentPage) setAllRecentActions(recentPage.items);
          setActions((prev) => (opts?.append ? [...prev, ...page.items] : page.items));
          setNextCursor(page.nextCursor);
        }
      } catch (err) {
        setErrorMsg(getApiErrorMessage(err, 'Failed to load MCP draft actions.'));
      } finally {
        setLoading(false);
      }
    },
    [session, organization?.id, canRead, activeTab, onlyUndoable],
  );

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const openActionDialog = (action: McpActionRecordDto) => {
    setSelectedAction(action);
    setReviewNote(action.reviewNote ?? '');
    setUndoReason(action.undoReason ?? '');
    setForceUndo(false);
  };

  const openPolicyDialog = () => {
    const source = policy;
    setPolicyDraft({
      mcpEnabled: source?.mcpEnabled ?? true,
      defaultExecutionMode: source?.defaultExecutionMode ?? 'APPROVAL_REQUIRED',
      requireHumanApprovalForPublish: source?.requireHumanApprovalForPublish ?? true,
      requireHumanApprovalForUndo: source?.requireHumanApprovalForUndo ?? false,
      allowDraftStagedActions: source?.allowDraftStagedActions ?? true,
      allowServicePrincipalDirectExecute: source?.allowServicePrincipalDirectExecute ?? false,
      logReadTools: source?.logReadTools ?? true,
      draftTtlHours: String(source?.draftTtlHours ?? 72),
      maxBatchSize: String(source?.maxBatchSize ?? 50),
    });
    setPolicyDialogOpen(true);
  };

  const handleReview = async (
    action: McpActionRecordDto,
    approve: boolean,
    publishNow: boolean,
    note?: string,
  ) => {
    if (!session || !organization?.id || !canPublish) return;
    const key = `${approve ? (publishNow ? 'publish' : 'approve') : 'reject'}-${action.id}`;
    setBusyAction(key);
    try {
      const trimmedNote = note?.trim() ? note.trim() : null;
      const res = await reviewMcpDraft(
        session,
        action.id,
        { approve, publishNow, note: trimmedNote },
        organization.id,
      );
      if (!approve) {
        toast.success(`Rejected ${action.actionNumber}.`);
      } else if (publishNow) {
        toast.success(`Approved and published ${action.actionNumber}.`);
      } else {
        toast.success(`Approved ${action.actionNumber} (ready to publish).`);
      }
      if (selectedAction?.id === action.id) {
        setSelectedAction(res.action);
      }
      await loadData();
    } catch (err) {
      toast.error(
        getApiErrorMessage(
          err,
          approve ? 'Failed to approve MCP draft.' : 'Failed to reject MCP draft.',
        ),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublish = async (action: McpActionRecordDto, note?: string) => {
    if (!session || !organization?.id || !canPublish) return;
    setBusyAction(`publish-${action.id}`);
    try {
      const trimmedNote = note?.trim() ? note.trim() : null;
      const res = await publishMcpDraft(session, action.id, { note: trimmedNote }, organization.id);
      toast.success(`Published ${action.actionNumber}.`);
      if (selectedAction?.id === action.id) {
        setSelectedAction(res.action);
      }
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to publish MCP draft.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleUndo = async (action: McpActionRecordDto) => {
    if (!session || !organization?.id || !canUndo) return;
    setBusyAction(`undo-${action.id}`);
    try {
      const trimmedReason = undoReason.trim() ? undoReason.trim() : null;
      await undoMcpAction(
        session,
        action.id,
        { reason: trimmedReason, force: canConfigure && forceUndo ? true : undefined },
        organization.id,
      );
      toast.success(`Reverted ${action.actionNumber}.`);
      setSelectedAction(null);
      setUndoReason('');
      setForceUndo(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to undo MCP action.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePolicy = async () => {
    if (!session || !organization?.id || !canConfigure) return;
    const ttl = Number.parseInt(policyDraft.draftTtlHours, 10);
    const maxBatch = Number.parseInt(policyDraft.maxBatchSize, 10);
    if (!Number.isFinite(ttl) || ttl < 1 || ttl > 720) {
      toast.error('Draft TTL must be between 1 and 720 hours.');
      return;
    }
    if (!Number.isFinite(maxBatch) || maxBatch < 1 || maxBatch > 200) {
      toast.error('Max batch size must be between 1 and 200.');
      return;
    }
    setSavingPolicy(true);
    try {
      const updated = await updateMcpPolicy(
        session,
        {
          mcpEnabled: policyDraft.mcpEnabled,
          defaultExecutionMode: policyDraft.defaultExecutionMode,
          requireHumanApprovalForPublish: policyDraft.requireHumanApprovalForPublish,
          requireHumanApprovalForUndo: policyDraft.requireHumanApprovalForUndo,
          allowDraftStagedActions: policyDraft.allowDraftStagedActions,
          allowServicePrincipalDirectExecute: policyDraft.allowServicePrincipalDirectExecute,
          logReadTools: policyDraft.logReadTools,
          draftTtlHours: ttl,
          maxBatchSize: maxBatch,
        },
        organization.id,
      );
      setPolicy(updated);
      setPolicyDialogOpen(false);
      toast.success('Updated MCP governance policy.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update MCP policy.'));
    } finally {
      setSavingPolicy(false);
    }
  };

  const actionById = React.useMemo(() => {
    const map = new Map<string, McpActionRecordDto>();
    for (const row of allRecentActions) map.set(row.id, row);
    for (const row of actions) map.set(row.id, row);
    return map;
  }, [allRecentActions, actions]);

  const kpis = React.useMemo(() => {
    let pendingReview = 0;
    let approved = 0;
    let completed = 0;
    let undoable = 0;
    let failed = 0;
    for (const row of actionById.values()) {
      if (row.status === 'DRAFT' || row.status === 'PENDING_APPROVAL') pendingReview += 1;
      if (row.status === 'APPROVED') approved += 1;
      if (row.status === 'PUBLISHED' || row.status === 'EXECUTED') completed += 1;
      if (isMcpActionUndoable(row)) undoable += 1;
      if (row.status === 'FAILED') failed += 1;
    }
    return { pendingReview, approved, completed, undoable, failed };
  }, [actionById]);

  const allPendingActionIds = React.useMemo(() => {
    const ids: string[] = [];
    for (const row of actionById.values()) {
      if (isMcpDraftPublishable(row)) {
        ids.push(row.id);
      }
    }
    return ids;
  }, [actionById]);

  const filteredActions = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return actions.filter((row) => {
      if (
        activeTab === 'PENDING_QUEUE' &&
        !onlyUndoable &&
        !PENDING_QUEUE_STATUSES.has(row.status)
      ) {
        return false;
      }
      if (onlyUndoable && !isMcpActionUndoable(row)) return false;
      if (!query) return true;
      const haystack = [
        row.actionNumber,
        row.toolName,
        formatMcpToolLabel(row.toolName),
        row.category,
        row.targetEntityType ?? '',
        row.targetEntityId ?? '',
        row.clientId ?? '',
        row.reviewNote ?? '',
        row.errorMessage ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [actions, activeTab, onlyUndoable, search]);

  const selectableVisibleActions = React.useMemo(
    () => filteredActions.filter((row) => isRowBulkSelectable(row)),
    [filteredActions],
  );

  const selectablePendingVisible = React.useMemo(
    () =>
      selectableVisibleActions.filter(
        (row) => isMcpDraftReviewable(row) && !isMcpDraftExpired(row),
      ),
    [selectableVisibleActions],
  );

  const selectableApprovedVisible = React.useMemo(
    () =>
      selectableVisibleActions.filter(
        (row) => row.status === 'APPROVED' && !isMcpDraftExpired(row),
      ),
    [selectableVisibleActions],
  );

  const distinctSelectableTools = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of selectableVisibleActions) {
      counts.set(row.toolName, (counts.get(row.toolName) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([toolName, count]) => ({ toolName, count }))
      .sort((a, b) => a.toolName.localeCompare(b.toolName));
  }, [selectableVisibleActions]);

  const selectedActions = React.useMemo(
    () =>
      Array.from(selectedIds)
        .map((id) => actionById.get(id))
        .filter((row): row is McpActionRecordDto => Boolean(row)),
    [selectedIds, actionById],
  );

  const selectedPublishableCount = React.useMemo(
    () => selectedActions.filter((row) => isMcpDraftPublishable(row)).length,
    [selectedActions],
  );

  const selectedReviewableCount = React.useMemo(
    () => selectedActions.filter((row) => isMcpDraftReviewable(row)).length,
    [selectedActions],
  );

  const allVisibleSelected =
    selectableVisibleActions.length > 0 &&
    selectableVisibleActions.every((row) => selectedIds.has(row.id));

  const someVisibleSelected =
    !allVisibleSelected && selectableVisibleActions.some((row) => selectedIds.has(row.id));

  const bulkTargetActions = React.useMemo(
    () =>
      bulkTargetIds
        .map((id) => actionById.get(id))
        .filter((row): row is McpActionRecordDto => Boolean(row)),
    [bulkTargetIds, actionById],
  );

  const bulkEligibleTargets = React.useMemo(
    () =>
      bulkTargetActions.filter((row) =>
        bulkMode === 'APPROVE_AND_PUBLISH'
          ? isMcpDraftPublishable(row)
          : isMcpDraftReviewable(row),
      ),
    [bulkTargetActions, bulkMode],
  );

  const bulkSkippedCount = bulkTargetActions.length - bulkEligibleTargets.length;

  const toggleRowSelection = (actionId: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(actionId);
      } else {
        next.delete(actionId);
      }
      return next;
    });
  };

  const toggleAllVisibleSelection = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const row of selectableVisibleActions) {
        if (checked) {
          next.add(row.id);
        } else {
          next.delete(row.id);
        }
      }
      return next;
    });
  };

  const applySelectionPreset = (
    preset: 'ALL_VISIBLE' | 'PENDING_REVIEW' | 'APPROVED' | 'CLEAR' | `tool:${string}`,
  ) => {
    if (preset === 'CLEAR') {
      setSelectedIds(new Set());
      return;
    }
    if (preset === 'ALL_VISIBLE') {
      setSelectedIds(new Set(selectableVisibleActions.map((row) => row.id)));
      return;
    }
    if (preset === 'PENDING_REVIEW') {
      setSelectedIds(new Set(selectablePendingVisible.map((row) => row.id)));
      return;
    }
    if (preset === 'APPROVED') {
      setSelectedIds(new Set(selectableApprovedVisible.map((row) => row.id)));
      return;
    }
    if (preset.startsWith('tool:')) {
      const toolName = preset.slice(5);
      setSelectedIds(
        new Set(
          selectableVisibleActions
            .filter((row) => row.toolName === toolName)
            .map((row) => row.id),
        ),
      );
    }
  };

  const openBulkDialog = (mode: BulkActionMode, targetIds: string[]) => {
    if (targetIds.length === 0) return;
    setBulkTargetIds(targetIds);
    setBulkMode(mode);
    setBulkNote('');
    setBulkFailures([]);
    setBulkProgress(null);
    setBulkDialogOpen(true);
  };

  const handleRunBulkAction = async () => {
    if (!session || !organization?.id || !canPublish || bulkEligibleTargets.length === 0) return;
    const targets = [...bulkEligibleTargets];
    const trimmedNote = bulkNote.trim() ? bulkNote.trim() : null;
    setBulkRunning(true);
    setBulkFailures([]);
    setBulkProgress({ current: 0, total: targets.length });
    setBusyAction('bulk');

    let succeeded = 0;
    const failures: BulkFailureItem[] = [];

    try {
      for (let idx = 0; idx < targets.length; idx += 1) {
        const row = targets[idx];
        setBulkProgress({ current: idx + 1, total: targets.length });
        try {
          if (bulkMode === 'APPROVE_AND_PUBLISH') {
            if (isMcpDraftReviewable(row)) {
              await reviewMcpDraft(
                session,
                row.id,
                { approve: true, publishNow: true, note: trimmedNote },
                organization.id,
              );
            } else {
              await publishMcpDraft(session, row.id, { note: trimmedNote }, organization.id);
            }
          } else if (bulkMode === 'APPROVE_ONLY') {
            await reviewMcpDraft(
              session,
              row.id,
              { approve: true, publishNow: false, note: trimmedNote },
              organization.id,
            );
          } else {
            await reviewMcpDraft(
              session,
              row.id,
              { approve: false, publishNow: false, note: trimmedNote },
              organization.id,
            );
          }
          succeeded += 1;
        } catch (err) {
          failures.push({
            id: row.id,
            actionNumber: row.actionNumber,
            message: getApiErrorMessage(err, 'Request failed.'),
          });
        }
      }

      const verbPast =
        bulkMode === 'APPROVE_AND_PUBLISH'
          ? 'approved and published'
          : bulkMode === 'APPROVE_ONLY'
            ? 'approved'
            : 'rejected';

      await loadData();

      if (failures.length === 0) {
        setSelectedIds(new Set());
        setBulkDialogOpen(false);
        setBulkNote('');
        setBulkProgress(null);
        toast.success(`${succeeded} MCP ${succeeded === 1 ? 'request' : 'requests'} ${verbPast}.`);
      } else {
        setBulkFailures(failures);
        setSelectedIds(new Set(failures.map((item) => item.id)));
        toast.warning(
          `${succeeded} ${verbPast}, ${failures.length} failed. Review errors in the dialog.`,
        );
      }
    } finally {
      setBulkRunning(false);
      setBusyAction(null);
    }
  };

  const pendingQueueCount = kpis.pendingReview + kpis.approved;

  if (!canRead) {
    return (
      <AccessDeniedState
        title="MCP Approvals Restricted"
        description="You do not have permission to view AI agent MCP drafts or governance actions."
      />
    );
  }

  const selectedExpired = selectedAction ? isMcpDraftExpired(selectedAction) : false;
  const selectedReviewable = selectedAction ? isMcpDraftReviewable(selectedAction) : false;
  const selectedPublishable = selectedAction ? isMcpDraftPublishable(selectedAction) : false;
  const selectedUndoable = selectedAction ? isMcpActionUndoable(selectedAction) : false;
  const snapshotDiffs = selectedAction
    ? computeSnapshotDiffs(selectedAction.beforeSnapshot, selectedAction.afterSnapshot)
    : [];

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="size-5 text-primary" />
            <h2 className="font-headline text-2xl font-bold tracking-tight">MCP Draft Approvals</h2>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Review, approve, publish, reject, or undo proposed changes staged by connected AI agents
            before and after they mutate workspace data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {policy && (
            <div className="hidden sm:flex items-center gap-2 rounded-[4px] border border-border bg-card px-2.5 h-8 text-[11px] text-muted-foreground">
              <span>Mode:</span>
              <span className="font-semibold text-foreground">
                {formatMcpExecutionModeLabel(policy.defaultExecutionMode)}
              </span>
              <span className="text-border">|</span>
              <span>TTL: {policy.draftTtlHours}h</span>
            </div>
          )}
          {canPublish && allPendingActionIds.length > 0 && (
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={loading || busyAction !== null}
              onClick={() => openBulkDialog('APPROVE_AND_PUBLISH', allPendingActionIds)}
            >
              <CheckCheck className="size-3.5" />
              <span>Approve All Pending ({allPendingActionIds.length})</span>
            </Button>
          )}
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
          {canConfigure && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={openPolicyDialog}
            >
              <Settings className="size-3.5" />
              <span>MCP Policy</span>
            </Button>
          )}
        </div>
      </div>

      {!loading && policy && !policy.mcpEnabled && (
        <div className="rounded-[6px] border border-status-warning/40 bg-status-warning-bg/50 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="size-4 text-status-warning-fg shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-foreground">
                MCP access is currently disabled for {organization?.name}.
              </p>
              <p className="text-muted-foreground">
                Connected AI agents cannot call tools or stage new drafts while MCP is disabled.
                Existing draft records remain inspectable below.
              </p>
            </div>
          </div>
          {canConfigure && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              className="rounded-[4px]"
              onClick={openPolicyDialog}
            >
              Configure Policy
            </Button>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Pending Review</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-warning-fg">
            {kpis.pendingReview}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Approved, Ready to Publish</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-info-fg">
            {kpis.approved}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <span className="text-xs text-muted-foreground">Published &amp; Executed</span>
          <p className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {kpis.completed}
          </p>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Undoable Actions</span>
            {kpis.failed > 0 && (
              <span className="text-[10px] font-medium text-status-error-fg tabular-nums">
                {kpis.failed} failed
              </span>
            )}
          </div>
          <p className="font-headline text-2xl font-bold tabular-nums">{kpis.undoable}</p>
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
          {FILTER_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const showCount = tab.id === 'PENDING_QUEUE' && pendingQueueCount > 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedIds(new Set());
                  if (tab.id !== 'ALL' && tab.id !== 'PUBLISHED' && tab.id !== 'EXECUTED') {
                    setOnlyUndoable(false);
                  }
                }}
                className={cn(
                  'px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors inline-flex items-center gap-1.5',
                  isActive
                    ? 'bg-secondary border border-primary/40 text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-surface-subtle',
                )}
              >
                <span>{tab.label}</span>
                {showCount && (
                  <span className="font-mono text-[10px] tabular-nums text-status-warning-fg">
                    ({pendingQueueCount})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={onlyUndoable ? 'default' : 'outline'}
            size="sm"
            className="h-8 rounded-[4px] text-xs gap-1.5"
            onClick={() => {
              const next = !onlyUndoable;
              setOnlyUndoable(next);
              setSelectedIds(new Set());
              if (next && activeTab !== 'ALL') {
                setActiveTab('ALL');
              }
            }}
          >
            <RotateCcw className="size-3.5" />
            <span>Undoable Only</span>
          </Button>
          <div className="relative">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action #, tool, target..."
              className="h-8 w-56 pl-8 rounded-[4px] text-xs"
            />
          </div>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {canPublish && (selectableVisibleActions.length > 0 || selectedIds.size > 0) && (
        <div
          className={cn(
            'rounded-[6px] border px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 transition-colors',
            selectedIds.size > 0 ? 'bg-secondary/60 border-primary/40' : 'bg-card border-border',
          )}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-[4px] gap-1.5 text-xs"
                    disabled={selectableVisibleActions.length === 0 || busyAction !== null}
                  />
                }
              >
                <span>Select Options</span>
                <ChevronDown className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60 rounded-[6px]">
                <DropdownMenuLabel className="text-[11px] text-muted-foreground">
                  Quick Selection
                </DropdownMenuLabel>
                <DropdownMenuItem
                  className="text-xs"
                  onClick={() => applySelectionPreset('ALL_VISIBLE')}
                >
                  Select all visible ({selectableVisibleActions.length})
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-xs"
                  disabled={selectablePendingVisible.length === 0}
                  onClick={() => applySelectionPreset('PENDING_REVIEW')}
                >
                  Select pending review ({selectablePendingVisible.length})
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-xs"
                  disabled={selectableApprovedVisible.length === 0}
                  onClick={() => applySelectionPreset('APPROVED')}
                >
                  Select approved only ({selectableApprovedVisible.length})
                </DropdownMenuItem>
                {distinctSelectableTools.length > 1 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[11px] text-muted-foreground">
                      Select by Tool
                    </DropdownMenuLabel>
                    {distinctSelectableTools.map((tool) => (
                      <DropdownMenuItem
                        key={tool.toolName}
                        className="text-xs flex items-center justify-between gap-2"
                        onClick={() => applySelectionPreset(`tool:${tool.toolName}`)}
                      >
                        <span className="truncate">{formatMcpToolLabel(tool.toolName)}</span>
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {tool.count}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-xs"
                  disabled={selectedIds.size === 0}
                  onClick={() => applySelectionPreset('CLEAR')}
                >
                  Clear selection
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <span className="text-xs text-muted-foreground tabular-nums">
              {selectedIds.size > 0
                ? `${selectedIds.size} selected`
                : `${selectableVisibleActions.length} eligible for bulk review`}
            </span>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-[4px] gap-1.5 text-xs"
                disabled={selectedPublishableCount === 0 || busyAction !== null}
                onClick={() => openBulkDialog('APPROVE_AND_PUBLISH', Array.from(selectedIds))}
              >
                <CheckCheck className="size-3.5" />
                <span>Approve &amp; Publish ({selectedPublishableCount})</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px] gap-1.5 text-xs"
                disabled={selectedReviewableCount === 0 || busyAction !== null}
                onClick={() => openBulkDialog('APPROVE_ONLY', Array.from(selectedIds))}
              >
                <Check className="size-3.5" />
                <span>Approve Only ({selectedReviewableCount})</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px] gap-1.5 text-xs text-status-error-fg hover:text-status-error-fg"
                disabled={selectedReviewableCount === 0 || busyAction !== null}
                onClick={() => openBulkDialog('REJECT', Array.from(selectedIds))}
              >
                <X className="size-3.5" />
                <span>Reject ({selectedReviewableCount})</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 rounded-[4px] text-xs"
                disabled={busyAction !== null}
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Actions Table */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              {canPublish && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all eligible MCP requests"
                    checked={allVisibleSelected}
                    indeterminate={someVisibleSelected}
                    disabled={selectableVisibleActions.length === 0 || busyAction !== null}
                    onCheckedChange={(checked) => toggleAllVisibleSelection(Boolean(checked))}
                  />
                </TableHead>
              )}
              <TableHead className="text-[11px] uppercase">Action</TableHead>
              <TableHead className="text-[11px] uppercase">Tool &amp; Proposed Change</TableHead>
              <TableHead className="text-[11px] uppercase">Source</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase">Review / Note</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && filteredActions.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={canPublish ? 7 : 6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  <Loader2 className="size-4 animate-spin inline mr-2" />
                  Loading MCP actions...
                </TableCell>
              </TableRow>
            ) : filteredActions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canPublish ? 7 : 6} className="py-12 text-center">
                  <div className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
                    <CheckCircle2 className="size-5 text-muted-foreground/70" />
                    <p className="font-medium text-foreground">
                      {activeTab === 'PENDING_QUEUE'
                        ? 'No pending MCP drafts waiting for approval.'
                        : 'No MCP actions match the current filter.'}
                    </p>
                    <p className="text-[11px]">
                      {activeTab === 'PENDING_QUEUE'
                        ? 'When connected AI agents stage mutations for review, they will appear here.'
                        : 'Try switching tabs or clearing your search filter.'}
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filteredActions.map((row) => {
                const expired = isMcpDraftExpired(row);
                const reviewable = isMcpDraftReviewable(row);
                const publishable = isMcpDraftPublishable(row);
                const undoable = isMcpActionUndoable(row);
                const selectable = isRowBulkSelectable(row);
                const isSelected = selectedIds.has(row.id);
                const summary = getMcpActionSummary(row) ?? summarizeArgsPreview(row.inputArgs);
                const isRowBusy =
                  busyAction === `approve-${row.id}` ||
                  busyAction === `publish-${row.id}` ||
                  busyAction === `reject-${row.id}` ||
                  busyAction === `undo-${row.id}`;

                return (
                  <TableRow key={row.id} className={cn(isSelected && 'bg-secondary/30')}>
                    {canPublish && (
                      <TableCell>
                        <Checkbox
                          aria-label={`Select ${row.actionNumber}`}
                          checked={isSelected}
                          disabled={!selectable || busyAction !== null}
                          onCheckedChange={(checked) =>
                            toggleRowSelection(row.id, Boolean(checked))
                          }
                        />
                      </TableCell>
                    )}
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => openActionDialog(row)}
                        className="font-mono text-xs font-semibold text-primary hover:underline text-left"
                      >
                        {row.actionNumber}
                      </button>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {formatDateTime(row.createdAt)}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-sm">
                      <div className="text-xs font-medium text-foreground">
                        {formatMcpToolLabel(row.toolName)}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {row.toolName} · {formatMcpCategoryLabel(row.category)}
                      </div>
                      {(row.targetEntityType || row.targetEntityId) && (
                        <div className="font-mono text-[10px] text-muted-foreground mt-0.5">
                          Target: {row.targetEntityType ?? 'Entity'}
                          {row.targetEntityId ? ` (${row.targetEntityId.slice(0, 12)})` : ''}
                        </div>
                      )}
                      {summary && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                          {summary}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs text-foreground">{formatMcpPrincipalLabel(row)}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {formatMcpExecutionModeLabel(row.executionMode)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge
                          label={expired ? 'Expired' : formatMcpStatusLabel(row.status)}
                          tone={expired ? 'error' : getMcpStatusTone(row.status)}
                        />
                        {row.expiresAt &&
                          (row.status === 'DRAFT' ||
                            row.status === 'PENDING_APPROVAL' ||
                            row.status === 'APPROVED') && (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 font-mono text-[10px]',
                                expired ? 'text-status-error-fg' : 'text-muted-foreground',
                              )}
                            >
                              <Clock className="size-2.5" />
                              {expired ? 'Expired ' : 'Exp '}
                              {formatDateTime(row.expiresAt)}
                            </span>
                          )}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      {row.errorMessage ? (
                        <p
                          className="text-[11px] text-status-error-fg line-clamp-2"
                          title={row.errorMessage}
                        >
                          {row.errorMessage}
                        </p>
                      ) : row.reviewNote ? (
                        <p className="text-[11px] text-foreground line-clamp-2">{row.reviewNote}</p>
                      ) : row.undoReason ? (
                        <p className="text-[11px] text-muted-foreground line-clamp-2">
                          Undo: {row.undoReason}
                        </p>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] gap-1 text-[11px]"
                          onClick={() => openActionDialog(row)}
                        >
                          <Eye className="size-3" />
                          <span>Inspect</span>
                        </Button>
                        {reviewable && canPublish && (
                          <>
                            <Button
                              type="button"
                              size="xs"
                              className="rounded-[4px] gap-1 text-[11px]"
                              disabled={isRowBusy || expired || busyAction !== null}
                              onClick={() => void handleReview(row, true, true)}
                            >
                              {busyAction === `publish-${row.id}` ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <Check className="size-3" />
                              )}
                              <span>Approve &amp; Publish</span>
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              className="rounded-[4px] gap-1 text-[11px] text-status-error-fg hover:text-status-error-fg"
                              disabled={isRowBusy || busyAction !== null}
                              onClick={() => void handleReview(row, false, false)}
                            >
                              {busyAction === `reject-${row.id}` ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <X className="size-3" />
                              )}
                              <span>Reject</span>
                            </Button>
                          </>
                        )}
                        {!reviewable && publishable && canPublish && (
                          <Button
                            type="button"
                            size="xs"
                            className="rounded-[4px] gap-1 text-[11px]"
                            disabled={isRowBusy || busyAction !== null}
                            onClick={() => void handlePublish(row)}
                          >
                            {busyAction === `publish-${row.id}` ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Play className="size-3" />
                            )}
                            <span>Publish</span>
                          </Button>
                        )}
                        {undoable && canUndo && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            className="rounded-[4px] gap-1 text-[11px]"
                            disabled={isRowBusy || busyAction !== null}
                            onClick={() => openActionDialog(row)}
                          >
                            <RotateCcw className="size-3" />
                            <span>Undo</span>
                          </Button>
                        )}
                      </div>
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
              Load More Actions
            </Button>
          </div>
        )}
      </section>

      {/* Action Detail / Review Dialog */}
      <Dialog
        open={selectedAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedAction(null);
            setReviewNote('');
            setUndoReason('');
            setForceUndo(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto rounded-[8px]">
          {selectedAction && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2 pr-8">
                  <DialogTitle className="font-mono text-base">
                    {selectedAction.actionNumber}
                  </DialogTitle>
                  <StatusBadge
                    label={
                      selectedExpired ? 'Expired' : formatMcpStatusLabel(selectedAction.status)
                    }
                    tone={selectedExpired ? 'error' : getMcpStatusTone(selectedAction.status)}
                  />
                </div>
                <DialogDescription className="text-xs">
                  {formatMcpToolLabel(selectedAction.toolName)} ({selectedAction.toolName}) ·{' '}
                  {formatMcpCategoryLabel(selectedAction.category)} · Source:{' '}
                  {formatMcpPrincipalLabel(selectedAction)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] rounded-[6px] border border-border bg-surface-subtle p-3">
                  <div>
                    <span className="text-muted-foreground block">Execution Mode</span>
                    <span className="font-medium text-foreground">
                      {formatMcpExecutionModeLabel(selectedAction.executionMode)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Created</span>
                    <span className="font-mono text-foreground">
                      {formatDateTime(selectedAction.createdAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Expires</span>
                    <span
                      className={cn(
                        'font-mono',
                        selectedExpired ? 'text-status-error-fg' : 'text-foreground',
                      )}
                    >
                      {formatDateTime(selectedAction.expiresAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Rollback Strategy</span>
                    <span className="font-mono text-foreground">
                      {selectedAction.rollbackStrategy ?? 'None'}
                    </span>
                  </div>
                </div>

                {selectedExpired && (
                  <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3 py-2.5 text-xs text-status-error-fg flex items-start gap-2">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <span>
                      This staged draft has expired and cannot be published. You can reject it or
                      ask the AI agent to propose a fresh draft.
                    </span>
                  </div>
                )}

                {selectedAction.errorMessage && (
                  <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3 py-2.5 text-xs text-status-error-fg flex items-start gap-2">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Execution Error</p>
                      <p className="mt-0.5">{selectedAction.errorMessage}</p>
                    </div>
                  </div>
                )}

                {(selectedAction.reviewedAt ||
                  selectedAction.publishedAt ||
                  selectedAction.undoneAt) && (
                  <div className="rounded-[6px] border border-border bg-card p-3 space-y-1.5 text-xs">
                    {selectedAction.reviewedAt && (
                      <p>
                        <span className="text-muted-foreground">Reviewed:</span>{' '}
                        <span className="font-mono">
                          {formatDateTime(selectedAction.reviewedAt)}
                        </span>
                        {selectedAction.reviewNote ? ` — "${selectedAction.reviewNote}"` : ''}
                      </p>
                    )}
                    {selectedAction.publishedAt && (
                      <p>
                        <span className="text-muted-foreground">Published:</span>{' '}
                        <span className="font-mono">
                          {formatDateTime(selectedAction.publishedAt)}
                        </span>
                      </p>
                    )}
                    {selectedAction.undoneAt && (
                      <p>
                        <span className="text-muted-foreground">Undone:</span>{' '}
                        <span className="font-mono">{formatDateTime(selectedAction.undoneAt)}</span>
                        {selectedAction.undoReason ? ` — "${selectedAction.undoReason}"` : ''}
                      </p>
                    )}
                  </div>
                )}

                {selectedAction.previewSummary && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold text-foreground">Preview Summary</h4>
                    <pre className="rounded-[6px] border border-border bg-surface-subtle p-3 text-[11px] font-mono overflow-x-auto max-h-48">
                      {formatJson(selectedAction.previewSummary)}
                    </pre>
                  </div>
                )}

                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold text-foreground">Proposed Arguments</h4>
                  <pre className="rounded-[6px] border border-border bg-surface-subtle p-3 text-[11px] font-mono overflow-x-auto max-h-56">
                    {formatJson(selectedAction.inputArgs ?? {})}
                  </pre>
                </div>

                {snapshotDiffs.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold text-foreground">
                      Changed Fields (Before → After)
                    </h4>
                    <div className="rounded-[6px] border border-border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-surface-subtle">
                            <TableHead className="text-[10px] uppercase">Field</TableHead>
                            <TableHead className="text-[10px] uppercase">Before</TableHead>
                            <TableHead className="text-[10px] uppercase">After</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {snapshotDiffs.map((diff) => (
                            <TableRow key={diff.field}>
                              <TableCell className="font-mono text-[11px] font-medium">
                                {diff.field}
                              </TableCell>
                              <TableCell className="font-mono text-[11px] text-muted-foreground">
                                {formatCompactValue(diff.before)}
                              </TableCell>
                              <TableCell className="font-mono text-[11px] text-status-success-fg">
                                {formatCompactValue(diff.after)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                {(selectedAction.beforeSnapshot || selectedAction.afterSnapshot) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-foreground">Before Snapshot</h4>
                      <pre className="rounded-[6px] border border-border bg-surface-subtle p-3 text-[11px] font-mono overflow-x-auto max-h-48">
                        {formatJson(selectedAction.beforeSnapshot ?? {})}
                      </pre>
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-foreground">After Snapshot</h4>
                      <pre className="rounded-[6px] border border-border bg-surface-subtle p-3 text-[11px] font-mono overflow-x-auto max-h-48">
                        {formatJson(selectedAction.afterSnapshot ?? {})}
                      </pre>
                    </div>
                  </div>
                )}

                {selectedAction.resultSummary && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold text-foreground">Execution Result</h4>
                    <pre className="rounded-[6px] border border-border bg-surface-subtle p-3 text-[11px] font-mono overflow-x-auto max-h-48">
                      {formatJson(selectedAction.resultSummary)}
                    </pre>
                  </div>
                )}

                {(selectedReviewable || selectedPublishable) && canPublish && (
                  <div className="space-y-1.5 pt-2 border-t border-border">
                    <Label htmlFor="mcp-review-note" className="text-xs font-medium">
                      Review Note (optional)
                    </Label>
                    <Textarea
                      id="mcp-review-note"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Add context for approving, publishing, or rejecting this draft..."
                      className="text-xs min-h-[72px] rounded-[4px]"
                    />
                  </div>
                )}

                {selectedUndoable && canUndo && (
                  <div className="space-y-2.5 pt-2 border-t border-border">
                    <div className="space-y-1.5">
                      <Label htmlFor="mcp-undo-reason" className="text-xs font-medium">
                        Undo Reason (optional)
                      </Label>
                      <Textarea
                        id="mcp-undo-reason"
                        value={undoReason}
                        onChange={(e) => setUndoReason(e.target.value)}
                        placeholder="Explain why this change is being reverted..."
                        className="text-xs min-h-[68px] rounded-[4px]"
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
                          onCheckedChange={(checked) => setForceUndo(Boolean(checked))}
                        />
                        <span>Force rollback even if subsequent changes exist</span>
                      </label>
                    )}
                  </div>
                )}
              </div>

              <DialogFooter className="flex-wrap gap-2">
                {selectedReviewable && canPublish && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs text-status-error-fg hover:text-status-error-fg"
                      disabled={busyAction !== null}
                      onClick={() => void handleReview(selectedAction, false, false, reviewNote)}
                    >
                      {busyAction === `reject-${selectedAction.id}` ? (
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
                      disabled={busyAction !== null || selectedExpired}
                      onClick={() => void handleReview(selectedAction, true, false, reviewNote)}
                    >
                      {busyAction === `approve-${selectedAction.id}` ? (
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
                      disabled={busyAction !== null || selectedExpired}
                      onClick={() => void handleReview(selectedAction, true, true, reviewNote)}
                    >
                      {busyAction === `publish-${selectedAction.id}` ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Play className="size-3.5" />
                      )}
                      <span>Approve &amp; Publish</span>
                    </Button>
                  </>
                )}

                {!selectedReviewable && selectedPublishable && canPublish && (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[4px] gap-1.5 text-xs"
                    disabled={busyAction !== null}
                    onClick={() => void handlePublish(selectedAction, reviewNote)}
                  >
                    {busyAction === `publish-${selectedAction.id}` ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Play className="size-3.5" />
                    )}
                    <span>Publish Now</span>
                  </Button>
                )}

                {selectedUndoable && canUndo && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] gap-1.5 text-xs"
                    disabled={busyAction !== null}
                    onClick={() => void handleUndo(selectedAction)}
                  >
                    {busyAction === `undo-${selectedAction.id}` ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="size-3.5" />
                    )}
                    <span>Undo Action</span>
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MCP Policy Settings Dialog */}
      <Dialog open={policyDialogOpen} onOpenChange={setPolicyDialogOpen}>
        <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto rounded-[8px]">
          <DialogHeader>
            <DialogTitle>MCP Governance Policy</DialogTitle>
            <DialogDescription className="text-xs">
              Control whether AI agents can execute mutations directly or must stage drafts for
              approval in {organization?.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mcp-default-mode" className="text-xs font-medium">
                Default Execution Mode
              </Label>
              <Select
                value={policyDraft.defaultExecutionMode}
                onValueChange={(value) => {
                  if (value) {
                    setPolicyDraft((prev) => ({
                      ...prev,
                      defaultExecutionMode: value as McpExecutionMode,
                    }));
                  }
                }}
              >
                <SelectTrigger id="mcp-default-mode" className="h-9 rounded-[4px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MCP_EXECUTION_MODE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value} className="text-xs">
                      {option.label} — {option.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mcp-draft-ttl" className="text-xs font-medium">
                  Draft TTL (hours)
                </Label>
                <Input
                  id="mcp-draft-ttl"
                  type="number"
                  min={1}
                  max={720}
                  value={policyDraft.draftTtlHours}
                  onChange={(e) =>
                    setPolicyDraft((prev) => ({ ...prev, draftTtlHours: e.target.value }))
                  }
                  className="h-9 rounded-[4px] text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mcp-max-batch" className="text-xs font-medium">
                  Max Batch Size
                </Label>
                <Input
                  id="mcp-max-batch"
                  type="number"
                  min={1}
                  max={200}
                  value={policyDraft.maxBatchSize}
                  onChange={(e) =>
                    setPolicyDraft((prev) => ({ ...prev, maxBatchSize: e.target.value }))
                  }
                  className="h-9 rounded-[4px] text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-[6px] border border-border px-3">
              {renderPolicyFlagRow({
                id: 'mcp-enabled',
                title: 'Enable MCP Server Access',
                description: 'Allow connected OAuth clients and PATs to invoke MCP tools.',
                checked: policyDraft.mcpEnabled,
                onCheckedChange: (checked) =>
                  setPolicyDraft((prev) => ({ ...prev, mcpEnabled: checked })),
              })}
              {renderPolicyFlagRow({
                id: 'mcp-require-publish-approval',
                title: 'Require Human Approval to Publish',
                description: 'Enforce reviewer approval before staged drafts take effect.',
                checked: policyDraft.requireHumanApprovalForPublish,
                onCheckedChange: (checked) =>
                  setPolicyDraft((prev) => ({
                    ...prev,
                    requireHumanApprovalForPublish: checked,
                  })),
              })}
              {renderPolicyFlagRow({
                id: 'mcp-require-undo-approval',
                title: 'Require Human Approval to Undo',
                description: 'Stage rollback requests for approval instead of reverting instantly.',
                checked: policyDraft.requireHumanApprovalForUndo,
                onCheckedChange: (checked) =>
                  setPolicyDraft((prev) => ({ ...prev, requireHumanApprovalForUndo: checked })),
              })}
              {renderPolicyFlagRow({
                id: 'mcp-allow-drafts',
                title: 'Allow Draft Staged Actions',
                description: 'Permit agents to create draft proposals in this approval queue.',
                checked: policyDraft.allowDraftStagedActions,
                onCheckedChange: (checked) =>
                  setPolicyDraft((prev) => ({ ...prev, allowDraftStagedActions: checked })),
              })}
              {renderPolicyFlagRow({
                id: 'mcp-allow-sp-direct',
                title: 'Allow Service Principal Direct Execute',
                description:
                  'Let non-interactive service principals bypass staging when mode permits.',
                checked: policyDraft.allowServicePrincipalDirectExecute,
                onCheckedChange: (checked) =>
                  setPolicyDraft((prev) => ({
                    ...prev,
                    allowServicePrincipalDirectExecute: checked,
                  })),
              })}
              {renderPolicyFlagRow({
                id: 'mcp-log-reads',
                title: 'Log Read-Only Tool Calls',
                description: 'Record MCP read invocations in the workspace action audit history.',
                checked: policyDraft.logReadTools,
                onCheckedChange: (checked) =>
                  setPolicyDraft((prev) => ({ ...prev, logReadTools: checked })),
              })}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] text-xs"
              onClick={() => setPolicyDialogOpen(false)}
              disabled={savingPolicy}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] text-xs gap-1.5"
              onClick={() => void handleSavePolicy()}
              disabled={savingPolicy}
            >
              {savingPolicy && <Loader2 className="size-3.5 animate-spin" />}
              <span>Save Policy</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Approval Confirmation Dialog */}
      <Dialog
        open={bulkDialogOpen}
        onOpenChange={(open) => {
          if (!open && !bulkRunning) {
            setBulkDialogOpen(false);
            setBulkFailures([]);
            setBulkProgress(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto rounded-[8px]">
          <DialogHeader>
            <DialogTitle>
              {bulkMode === 'APPROVE_AND_PUBLISH'
                ? 'Bulk Approve & Publish MCP Requests'
                : bulkMode === 'APPROVE_ONLY'
                  ? 'Bulk Approve MCP Drafts'
                  : 'Bulk Reject MCP Drafts'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Apply a decision to {bulkEligibleTargets.length} eligible{' '}
              {bulkEligibleTargets.length === 1 ? 'request' : 'requests'} in sequence.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mcp-bulk-mode" className="text-xs font-medium">
                Bulk Action Option
              </Label>
              <Select
                value={bulkMode}
                disabled={bulkRunning}
                onValueChange={(value) => {
                  if (value) {
                    setBulkMode(value as BulkActionMode);
                    setBulkFailures([]);
                  }
                }}
              >
                <SelectTrigger id="mcp-bulk-mode" className="h-9 rounded-[4px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BULK_MODE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value} className="text-xs">
                      {option.label} — {option.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {bulkSkippedCount > 0 && (
              <div className="rounded-[6px] border border-status-warning/40 bg-status-warning-bg/50 px-3 py-2 text-xs text-foreground">
                {bulkSkippedCount} selected{' '}
                {bulkSkippedCount === 1 ? 'request is' : 'requests are'} not eligible for{' '}
                {BULK_MODE_OPTIONS.find((opt) => opt.value === bulkMode)?.label} and will be
                skipped.
              </div>
            )}

            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-foreground">
                Targeted Requests ({bulkEligibleTargets.length})
              </h4>
              <div className="rounded-[6px] border border-border divide-y divide-border max-h-48 overflow-y-auto">
                {bulkEligibleTargets.length === 0 ? (
                  <p className="p-3 text-xs text-muted-foreground">
                    No selected requests are eligible for this action option.
                  </p>
                ) : (
                  bulkEligibleTargets.map((row) => (
                    <div
                      key={row.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-foreground">
                          {row.actionNumber}
                        </span>
                        <span className="text-muted-foreground mx-1.5">·</span>
                        <span className="text-muted-foreground truncate">
                          {formatMcpToolLabel(row.toolName)}
                        </span>
                      </div>
                      <StatusBadge
                        label={formatMcpStatusLabel(row.status)}
                        tone={getMcpStatusTone(row.status)}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mcp-bulk-note" className="text-xs font-medium">
                Shared Review Note (optional)
              </Label>
              <Textarea
                id="mcp-bulk-note"
                value={bulkNote}
                disabled={bulkRunning}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="Applied to every request processed in this batch..."
                className="text-xs min-h-[72px] rounded-[4px]"
              />
            </div>

            {bulkRunning && bulkProgress && (
              <div className="rounded-[6px] border border-border bg-surface-subtle px-3 py-2 text-xs flex items-center gap-2">
                <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
                <span className="tabular-nums">
                  Processing {bulkProgress.current} of {bulkProgress.total}...
                </span>
              </div>
            )}

            {bulkFailures.length > 0 && (
              <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3 py-2.5 space-y-1.5">
                <p className="text-xs font-semibold text-status-error-fg">
                  {bulkFailures.length}{' '}
                  {bulkFailures.length === 1 ? 'request failed' : 'requests failed'}
                </p>
                <ul className="space-y-1 max-h-32 overflow-y-auto">
                  {bulkFailures.map((item) => (
                    <li key={item.id} className="text-[11px] text-status-error-fg">
                      <span className="font-mono font-semibold">{item.actionNumber}:</span>{' '}
                      {item.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <DialogFooter className="flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] text-xs"
              disabled={bulkRunning}
              onClick={() => {
                setBulkDialogOpen(false);
                setBulkFailures([]);
                setBulkProgress(null);
              }}
            >
              {bulkFailures.length > 0 ? 'Close' : 'Cancel'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={bulkMode === 'REJECT' ? 'outline' : 'default'}
              className={cn(
                'rounded-[4px] text-xs gap-1.5',
                bulkMode === 'REJECT' && 'text-status-error-fg hover:text-status-error-fg',
              )}
              disabled={bulkRunning || bulkEligibleTargets.length === 0}
              onClick={() => void handleRunBulkAction()}
            >
              {bulkRunning ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : bulkMode === 'REJECT' ? (
                <X className="size-3.5" />
              ) : (
                <CheckCheck className="size-3.5" />
              )}
              <span>
                {bulkMode === 'APPROVE_AND_PUBLISH'
                  ? `Approve & Publish (${bulkEligibleTargets.length})`
                  : bulkMode === 'APPROVE_ONLY'
                    ? `Approve Only (${bulkEligibleTargets.length})`
                    : `Reject (${bulkEligibleTargets.length})`}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
