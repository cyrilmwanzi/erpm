import type { WorkflowsCreateCustomWorkflowInput, WorkflowsListRunsQuery } from '@scace/sdk';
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
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@scace/ui/sheet';
import { Switch } from '@scace/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute } from '@tanstack/react-router';
import {
  Activity,
  AlertCircle,
  Boxes,
  Clock,
  Layers,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Workflow,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { CustomWorkflowSheet } from '@/components/erp/CustomWorkflowSheet';
import { StatusBadge } from '@/components/erp/StatusBadge';
import {
  type SavePolicyFormValues,
  WorkflowPolicySheet,
} from '@/components/erp/WorkflowPolicySheet';
import { useAuth } from '@/lib/auth-context';
import { hasErpPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import {
  CUSTOM_RULE_STEP_LABELS,
  CUSTOM_RULE_TRIGGER_LABELS,
  type CustomRuleTriggerType,
  type CustomWorkflowRecord,
  cancelWorkflowRun,
  createCustomWorkflowRule,
  deleteCustomWorkflowRule,
  fetchWorkflowRunDetail,
  fetchWorkflowRuns,
  fetchWorkflowsOverview,
  formatCategoryLabel,
  formatDurationMs,
  formatScheduleSummary,
  formatTriggerModeLabel,
  formatWorkflowRunStatus,
  getApiErrorMessage,
  getStatusToneForWorkflowStatus,
  pauseWorkflowSchedule,
  provisionWorkflowBundle,
  resetWorkflowPolicy,
  resumeWorkflowSchedule,
  signalWorkflowRun,
  startWorkflowRun,
  triggerCustomWorkflowRule,
  triggerWorkflowPolicy,
  updateCustomWorkflowRule,
  upsertWorkflowPolicy,
  type WorkflowAutomationType,
  type WorkflowBundleCode,
  type WorkflowCategory,
  type WorkflowExecutionStatus,
  type WorkflowPolicyRecord,
  type WorkflowRunDetail,
  type WorkflowRunRecord,
  type WorkflowsOverviewData,
} from '@/lib/workflows-api';

export const Route = createFileRoute('/workflows')({
  component: WorkflowsPage,
});

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getRunDurationMs(run: WorkflowRunRecord): number | null {
  if (!run.startedAt || !run.completedAt) return null;
  const start = new Date(run.startedAt).getTime();
  const end = new Date(run.completedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return end - start;
}

export function WorkflowsPage() {
  const { session, organization } = useAuth();

  const canReadWorkflows = hasErpPermission(session, { workflow: ['read'] });
  const canManageWorkflows = hasErpPermission(session, { workflow: ['manage'] });

  const [overview, setOverview] = React.useState<WorkflowsOverviewData | null>(null);
  const [runs, setRuns] = React.useState<WorkflowRunRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [runsLoading, setRunsLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const [activeTab, setActiveTab] = React.useState<'catalog' | 'custom' | 'runs'>('catalog');

  // Catalog filters
  const [catalogSearch, setCatalogSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<'ALL' | WorkflowCategory>('ALL');
  const [policyStateFilter, setPolicyStateFilter] = React.useState<
    'ALL' | 'CUSTOMIZED' | 'DISABLED'
  >('ALL');

  // Custom workflow search
  const [customSearch, setCustomSearch] = React.useState('');

  // Runs filters
  const [runTypeFilter, setRunTypeFilter] = React.useState<string>('ALL');
  const [runStatusFilter, setRunStatusFilter] = React.useState<string>('ALL');

  // Policy Customization Sheet
  const [editingPolicyType, setEditingPolicyType] = React.useState<WorkflowAutomationType | null>(
    null,
  );
  const [policySheetSaving, setPolicySheetSaving] = React.useState(false);
  const [policySheetResetting, setPolicySheetResetting] = React.useState(false);
  const [policySheetTriggering, setPolicySheetTriggering] = React.useState(false);

  // Provision Bundle Dialog
  const [provisionOpen, setProvisionOpen] = React.useState(false);
  const [selectedBundle, setSelectedBundle] = React.useState<WorkflowBundleCode>('STARTER');
  const [selectedBundleTypes, setSelectedBundleTypes] = React.useState<WorkflowAutomationType[]>(
    [],
  );
  const [provisionEnableSchedules, setProvisionEnableSchedules] = React.useState(true);
  const [provisionResetExisting, setProvisionResetExisting] = React.useState(false);
  const [provisioning, setProvisioning] = React.useState(false);

  // Custom Rule Builder Sheet
  const [customSheetOpen, setCustomSheetOpen] = React.useState(false);
  const [editingCustomWorkflow, setEditingCustomWorkflow] =
    React.useState<CustomWorkflowRecord | null>(null);
  const [customSaving, setCustomSaving] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<CustomWorkflowRecord | null>(null);
  const [deletingCustom, setDeletingCustom] = React.useState(false);

  // Run Inspection Sheet
  const [inspectRunDetail, setInspectRunDetail] = React.useState<WorkflowRunDetail | null>(null);
  const [inspectOpen, setInspectOpen] = React.useState(false);
  const [inspectLoading, setInspectLoading] = React.useState(false);

  // Signal Dialog
  const [signalTargetRun, setSignalTargetRun] = React.useState<WorkflowRunRecord | null>(null);
  const [signalName, setSignalName] = React.useState('');
  const [signalPayloadText, setSignalPayloadText] = React.useState('{}');
  const [signaling, setSignaling] = React.useState(false);

  // Ad-hoc Start Run Dialog
  const [startRunOpen, setStartRunOpen] = React.useState(false);
  const [startRunType, setStartRunType] = React.useState<WorkflowAutomationType>('EXPIRY_SCAN');
  const [startRunEntityType, setStartRunEntityType] = React.useState('');
  const [startRunEntityId, setStartRunEntityId] = React.useState('');
  const [startRunForce, setStartRunForce] = React.useState(true);
  const [startRunPayloadText, setStartRunPayloadText] = React.useState('{}');
  const [startingRun, setStartingRun] = React.useState(false);

  const loadRunsData = React.useCallback(
    async (opts?: { showLoader?: boolean }) => {
      if (!session || !organization?.id) return;
      if (opts?.showLoader) setRunsLoading(true);
      try {
        const query: WorkflowsListRunsQuery = { limit: 40 };
        if (runTypeFilter !== 'ALL') {
          query.workflowType = runTypeFilter as WorkflowAutomationType;
        }
        if (runStatusFilter !== 'ALL') {
          query.status = runStatusFilter as WorkflowExecutionStatus;
        }
        const res = await fetchWorkflowRuns(session, query);
        setRuns(res.items);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Failed to load workflow execution runs.'));
      } finally {
        if (opts?.showLoader) setRunsLoading(false);
      }
    },
    [session, organization?.id, runTypeFilter, runStatusFilter],
  );

  const loadAll = React.useCallback(async () => {
    if (!canReadWorkflows || !session || !organization?.id) {
      setLoading(false);
      setLoadError(
        !canReadWorkflows
          ? 'You do not have permission to view workflows.'
          : 'No active organization context selected.',
      );
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const [overviewRes, runsRes] = await Promise.all([
        fetchWorkflowsOverview(session),
        fetchWorkflowRuns(session, {
          limit: 40,
          ...(runTypeFilter !== 'ALL'
            ? { workflowType: runTypeFilter as WorkflowAutomationType }
            : {}),
          ...(runStatusFilter !== 'ALL'
            ? { status: runStatusFilter as WorkflowExecutionStatus }
            : {}),
        }),
      ]);
      setOverview(overviewRes);
      setRuns(runsRes.items);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Unable to load organization workflows.'));
    } finally {
      setLoading(false);
    }
  }, [canReadWorkflows, session, organization?.id, runTypeFilter, runStatusFilter]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Keep bundle selection synced when bundles arrive or bundle selector changes
  const openProvisionModal = (bundleCode: WorkflowBundleCode = 'STARTER') => {
    setSelectedBundle(bundleCode);
    const bundleSpec = overview?.bundles.find((b) => b.code === bundleCode);
    setSelectedBundleTypes(
      bundleSpec
        ? (bundleSpec.workflowTypes.filter((t) => t !== 'CUSTOM_RULE') as WorkflowAutomationType[])
        : [],
    );
    setProvisionEnableSchedules(bundleSpec?.enableSchedules ?? true);
    setProvisionResetExisting(false);
    setProvisionOpen(true);
  };

  const handleBundleSelectionChange = (code: WorkflowBundleCode) => {
    setSelectedBundle(code);
    const bundleSpec = overview?.bundles.find((b) => b.code === code);
    setSelectedBundleTypes(
      bundleSpec
        ? (bundleSpec.workflowTypes.filter((t) => t !== 'CUSTOM_RULE') as WorkflowAutomationType[])
        : [],
    );
    setProvisionEnableSchedules(bundleSpec?.enableSchedules ?? true);
  };

  const handleQuickProvisionStarter = async () => {
    if (!session) return;
    setBusyKey('quick-provision');
    try {
      const res = await provisionWorkflowBundle(session, {
        bundle: 'STARTER',
        enableSchedules: true,
        resetExisting: false,
      });
      toast.success(
        `Provisioned ${res.provisionedCount} workflow policies (${res.syncedSchedulesCount} schedules synced).`,
      );
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to provision starter workflows.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmProvision = async () => {
    if (!session) return;
    if (selectedBundleTypes.length === 0) {
      toast.error('Select at least one workflow to provision.');
      return;
    }
    setProvisioning(true);
    try {
      const res = await provisionWorkflowBundle(session, {
        bundle: selectedBundle,
        workflowTypes: selectedBundleTypes,
        enableSchedules: provisionEnableSchedules,
        resetExisting: provisionResetExisting,
      });
      toast.success(
        `Created ${res.provisionedCount}, updated ${res.updatedCount}, skipped ${res.skippedCount}.`,
      );
      setProvisionOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Provisioning workflows failed.'));
    } finally {
      setProvisioning(false);
    }
  };

  const handleTogglePolicyEnabled = async (policy: WorkflowPolicyRecord, nextEnabled: boolean) => {
    if (!session) return;
    setBusyKey(`toggle:${policy.workflowType}`);
    try {
      await upsertWorkflowPolicy(session, policy.workflowType, { isEnabled: nextEnabled });
      toast.success(
        `${policy.title} ${nextEnabled ? 'enabled' : 'disabled'} for ${organization?.name ?? 'organization'}.`,
      );
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not update workflow status.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePolicySchedule = async (policy: WorkflowPolicyRecord) => {
    if (!session) return;
    setBusyKey(`sched:${policy.workflowType}`);
    try {
      if (policy.scheduleEnabled) {
        await pauseWorkflowSchedule(session, policy.workflowType);
        toast.success(`Paused recurring schedule for ${policy.title}.`);
      } else {
        await resumeWorkflowSchedule(session, policy.workflowType);
        toast.success(`Resumed recurring schedule for ${policy.title}.`);
      }
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update schedule state.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleTriggerPolicy = async (policy: WorkflowPolicyRecord) => {
    if (!session) return;
    setBusyKey(`trigger:${policy.workflowType}`);
    try {
      const res = await triggerWorkflowPolicy(session, policy.workflowType);
      if ('deduplicated' in res && res.deduplicated) {
        toast.info(`Run deduplicated — active/recent execution ${res.workflowId} already exists.`);
      } else {
        toast.success(`Dispatched ${policy.title}.`);
      }
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to trigger workflow.'));
    } finally {
      setBusyKey(null);
    }
  };

  const editingPolicy = React.useMemo(
    () => overview?.policies.find((p) => p.workflowType === editingPolicyType) ?? null,
    [overview?.policies, editingPolicyType],
  );

  const handleSavePolicySheet = async (values: SavePolicyFormValues) => {
    if (!session || !editingPolicy) return;
    setPolicySheetSaving(true);
    try {
      await upsertWorkflowPolicy(session, editingPolicy.workflowType, values);
      toast.success(`Saved policy configuration for ${editingPolicy.title}.`);
      setEditingPolicyType(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save workflow policy.'));
    } finally {
      setPolicySheetSaving(false);
    }
  };

  const handleResetPolicySheet = async () => {
    if (!session || !editingPolicy) return;
    setPolicySheetResetting(true);
    try {
      await resetWorkflowPolicy(session, editingPolicy.workflowType);
      toast.success(`Reset ${editingPolicy.title} back to catalog defaults.`);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to reset workflow policy.'));
    } finally {
      setPolicySheetResetting(false);
    }
  };

  const handleTriggerFromSheet = async () => {
    if (!session || !editingPolicy) return;
    setPolicySheetTriggering(true);
    try {
      await triggerWorkflowPolicy(session, editingPolicy.workflowType);
      toast.success(`Triggered ${editingPolicy.title}.`);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to trigger workflow.'));
    } finally {
      setPolicySheetTriggering(false);
    }
  };

  // Custom Rule CRUD Handlers
  const handleSaveCustomWorkflow = async (
    payload: WorkflowsCreateCustomWorkflowInput,
    editingId?: string,
  ) => {
    if (!session) return;
    setCustomSaving(true);
    try {
      if (editingId) {
        await updateCustomWorkflowRule(session, editingId, payload);
        toast.success(`Updated custom rule "${payload.name}".`);
      } else {
        await createCustomWorkflowRule(session, payload);
        toast.success(`Created custom rule "${payload.name}".`);
      }
      setCustomSheetOpen(false);
      setEditingCustomWorkflow(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save custom workflow rule.'));
    } finally {
      setCustomSaving(false);
    }
  };

  const handleToggleCustomEnabled = async (rule: CustomWorkflowRecord, nextEnabled: boolean) => {
    if (!session) return;
    setBusyKey(`cw-toggle:${rule.id}`);
    try {
      await updateCustomWorkflowRule(session, rule.id, { isEnabled: nextEnabled });
      toast.success(`${rule.name} ${nextEnabled ? 'enabled' : 'disabled'}.`);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to toggle custom workflow.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleTriggerCustomRule = async (rule: CustomWorkflowRecord) => {
    if (!session) return;
    setBusyKey(`cw-run:${rule.id}`);
    try {
      await triggerCustomWorkflowRule(session, rule.id);
      toast.success(`Dispatched custom rule "${rule.name}".`);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to execute custom workflow.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDeleteCustom = async () => {
    if (!session || !deleteTarget) return;
    setDeletingCustom(true);
    try {
      await deleteCustomWorkflowRule(session, deleteTarget.id);
      toast.success(`Deleted custom workflow "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete custom workflow.'));
    } finally {
      setDeletingCustom(false);
    }
  };

  // Run inspection / Signal / Cancel / Start
  const handleInspectRun = async (run: WorkflowRunRecord) => {
    if (!session) return;
    setInspectOpen(true);
    setInspectLoading(true);
    setInspectRunDetail(null);
    try {
      const detail = await fetchWorkflowRunDetail(session, run.workflowId);
      setInspectRunDetail(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load run details.'));
      setInspectOpen(false);
    } finally {
      setInspectLoading(false);
    }
  };

  const openSignalModal = (run: WorkflowRunRecord) => {
    const policy = overview?.policies.find((p) => p.workflowType === run.workflowType);
    setSignalTargetRun(run);
    setSignalName(policy?.signals[0] ?? '');
    setSignalPayloadText('{}');
  };

  const handleSendSignal = async () => {
    if (!session || !signalTargetRun) return;
    if (!signalName.trim()) {
      toast.error('Signal name is required.');
      return;
    }
    let parsedPayload: unknown;
    try {
      const trimmed = signalPayloadText.trim();
      parsedPayload = trimmed ? JSON.parse(trimmed) : undefined;
    } catch {
      toast.error('Signal payload must be valid JSON.');
      return;
    }
    setSignaling(true);
    try {
      const res = await signalWorkflowRun(
        session,
        signalTargetRun.workflowId,
        signalName.trim(),
        parsedPayload,
      );
      if (res.signaled) {
        toast.success(`Sent signal "${signalName}" to ${signalTargetRun.workflowId}.`);
      } else {
        toast.info('Temporal offline — signal skipped in fallback mode.');
      }
      setSignalTargetRun(null);
      await loadRunsData({ showLoader: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to dispatch signal.'));
    } finally {
      setSignaling(false);
    }
  };

  const handleCancelRun = async (run: WorkflowRunRecord) => {
    if (!session) return;
    setBusyKey(`cancel:${run.workflowId}`);
    try {
      await cancelWorkflowRun(session, run.workflowId);
      toast.success(`Cancelled workflow run ${run.workflowId}.`);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to cancel workflow run.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleStartAdhocRun = async () => {
    if (!session) return;
    let parsedInput: Record<string, unknown> = {};
    try {
      const trimmed = startRunPayloadText.trim();
      if (trimmed) {
        const val = JSON.parse(trimmed);
        if (typeof val !== 'object' || val === null || Array.isArray(val)) {
          toast.error('Run input JSON must be an object.');
          return;
        }
        parsedInput = val as Record<string, unknown>;
      }
    } catch {
      toast.error('Run input must be valid JSON.');
      return;
    }

    setStartingRun(true);
    try {
      const res = await startWorkflowRun(session, {
        workflowType: startRunType,
        ...(startRunEntityType.trim() ? { entityType: startRunEntityType.trim() } : {}),
        ...(startRunEntityId.trim() ? { entityId: startRunEntityId.trim() } : {}),
        forceRun: startRunForce,
        allowDuplicate: true,
        input: parsedInput,
      });
      if ('deduplicated' in res && res.deduplicated) {
        toast.info(`Deduplicated active/recent execution (${res.workflowId}).`);
      } else {
        toast.success(`Started ${startRunType} (${res.workflowId ?? res.status}).`);
      }
      setStartRunOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to start workflow execution.'));
    } finally {
      setStartingRun(false);
    }
  };

  const metricsByType = React.useMemo(() => {
    const map = new Map<string, WorkflowsOverviewData['metrics']['byWorkflowType'][number]>();
    for (const row of overview?.metrics.byWorkflowType ?? []) {
      map.set(row.workflowType, row);
    }
    return map;
  }, [overview?.metrics.byWorkflowType]);

  const filteredPolicies = React.useMemo(() => {
    const list = overview?.policies ?? [];
    const q = catalogSearch.trim().toLowerCase();
    return list.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (policyStateFilter === 'CUSTOMIZED' && !p.persisted) return false;
      if (policyStateFilter === 'DISABLED' && p.isEnabled) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.workflowType.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [overview?.policies, catalogSearch, categoryFilter, policyStateFilter]);

  const filteredCustomWorkflows = React.useMemo(() => {
    const list = overview?.customWorkflows ?? [];
    const q = customSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (cw) =>
        cw.name.toLowerCase().includes(q) ||
        cw.code.toLowerCase().includes(q) ||
        (cw.description ?? '').toLowerCase().includes(q),
    );
  }, [overview?.customWorkflows, customSearch]);

  const locationNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of overview?.locations ?? []) {
      map.set(loc.id, `${loc.code} · ${loc.name}`);
    }
    return map;
  }, [overview?.locations]);

  const unprovisionedCount = React.useMemo(
    () => (overview?.policies ?? []).filter((p) => !p.persisted).length,
    [overview?.policies],
  );

  if (!canReadWorkflows) {
    return (
      <AccessDeniedState
        title="Workflows & Automation Restricted"
        description="You do not have permission to view or manage automated workflow policies, scheduled jobs, and execution runs. Please contact an organization administrator."
      />
    );
  }

  if (loading && !overview) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-foreground">
          Loading organization workflows &amp; automation policies...
        </p>
      </div>
    );
  }

  if (loadError && !overview) {
    return (
      <div className="rounded-[6px] border border-border bg-card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="size-5 text-status-error shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-headline text-base font-semibold text-foreground">
              Failed to load Workflows
            </h2>
            <p className="text-xs text-muted-foreground">{loadError}</p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={() => void loadAll()} className="gap-1.5">
          <RefreshCw className="size-3.5" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  const totals = overview?.metrics.totals;
  const runtimeStatus = overview?.status;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline text-2xl font-semibold tracking-tight text-foreground">
              Workflows &amp; Automation
            </h1>
            {runtimeStatus && (
              <StatusBadge
                label={runtimeStatus.connected ? 'Temporal Connected' : 'Fallback Audit Mode'}
                tone={runtimeStatus.connected ? 'success' : 'warning'}
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Customize built-in ERP automation SLAs, provision organization bundles, and build custom
            operational rule workflows.
            {runtimeStatus && (
              <>
                {' '}
                · Queue <span className="font-mono text-foreground">{runtimeStatus.taskQueue}</span>{' '}
                · Namespace{' '}
                <span className="font-mono text-foreground">{runtimeStatus.namespace}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAll()}
            disabled={loading}
            className="whitespace-nowrap shrink-0 gap-1.5"
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {canManageWorkflows && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingCustomWorkflow(null);
                  setCustomSheetOpen(true);
                }}
                className="whitespace-nowrap shrink-0 gap-1.5"
              >
                <Plus className="size-3.5" />
                <span>New Custom Rule</span>
              </Button>
              <Button
                size="sm"
                onClick={() => openProvisionModal('STARTER')}
                className="whitespace-nowrap shrink-0 gap-1.5"
              >
                <Boxes className="size-3.5" />
                <span>Provision Bundle</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Efficiency KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-[6px] border border-border bg-card p-3.5 space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Active Policies
          </span>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="font-headline text-2xl font-semibold text-foreground">
              {totals?.enabledPoliciesCount ?? 0}
            </span>
            <span className="text-xs text-muted-foreground">
              / {totals?.totalCatalogWorkflows ?? 0} built-in
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {totals?.configuredPoliciesCount ?? 0} customized for org
          </p>
        </div>

        <div className="rounded-[6px] border border-border bg-card p-3.5 space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Active Schedules
          </span>
          <div className="font-headline text-2xl font-semibold text-foreground tabular-nums">
            {totals?.activeSchedulesCount ?? 0}
          </div>
          <p className="text-[11px] text-muted-foreground">Recurring Temporal timers</p>
        </div>

        <div className="rounded-[6px] border border-border bg-card p-3.5 space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Custom Org Rules
          </span>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="font-headline text-2xl font-semibold text-foreground">
              {totals?.enabledCustomWorkflowsCount ?? 0}
            </span>
            <span className="text-xs text-muted-foreground">
              / {totals?.customWorkflowsCount ?? 0} rules
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">Tailored trigger pipelines</p>
        </div>

        <div className="rounded-[6px] border border-border bg-card p-3.5 space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Execution Success
          </span>
          <div className="font-headline text-2xl font-semibold text-foreground tabular-nums">
            {totals?.overallSuccessRatePct ?? 100}%
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {totals?.totalRuns ?? 0} total runs · {totals?.failedRuns ?? 0} failed
          </p>
        </div>

        <div className="rounded-[6px] border border-border bg-card p-3.5 space-y-1 col-span-2 lg:col-span-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Avg Run Duration
          </span>
          <div className="font-headline text-2xl font-semibold text-foreground tabular-nums">
            {formatDurationMs(totals?.avgDurationMs)}
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {totals?.runningRuns ?? 0} currently running
          </p>
        </div>
      </div>

      {/* Provisioning Onboarding Banner when unconfigured defaults remain */}
      {unprovisionedCount > 0 && (
        <div className="rounded-[6px] border border-border bg-surface-subtle p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="size-8 rounded-[4px] border border-border bg-surface-base flex items-center justify-center shrink-0">
              <Sparkles className="size-4 text-primary" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                {unprovisionedCount} built-in workflow{unprovisionedCount === 1 ? '' : 's'} using
                implicit defaults
              </h2>
              <p className="text-xs text-muted-foreground">
                Provision a recommended bundle to persist explicit SLA policies, deduplication
                windows, and recurring Temporal schedules for{' '}
                {organization?.name ?? 'this organization'}.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={() => openProvisionModal('FULL_ENTERPRISE')}
              className="whitespace-nowrap shrink-0"
            >
              Choose Bundle
            </Button>
            <Button
              size="sm"
              onClick={() => void handleQuickProvisionStarter()}
              disabled={busyKey === 'quick-provision'}
              className="whitespace-nowrap shrink-0 gap-1.5"
            >
              {busyKey === 'quick-provision' && <Loader2 className="size-3.5 animate-spin" />}
              <span>Provision Core Starter</span>
            </Button>
          </div>
        </div>
      )}

      {/* Main Workspace Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab((v as 'catalog' | 'custom' | 'runs') ?? 'catalog')}
      >
        <TabsList variant="line">
          <TabsTrigger value="catalog">
            <Workflow className="size-3.5" />
            <span>Built-in Workflows</span>
            <TabBadge>{overview?.policies.length ?? 0}</TabBadge>
          </TabsTrigger>
          <TabsTrigger value="custom">
            <Layers className="size-3.5" />
            <span>Custom Org Rules</span>
            <TabBadge>{overview?.customWorkflows.length ?? 0}</TabBadge>
          </TabsTrigger>
          <TabsTrigger value="runs">
            <Activity className="size-3.5" />
            <span>Execution Runs &amp; Signals</span>
            <TabBadge>{runs.length}</TabBadge>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Built-in Workflow Catalog & Org Policies */}
        <TabsContent value="catalog" className="pt-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-72">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Search workflows, SLAs, or triggers..."
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <Select
                value={policyStateFilter}
                onValueChange={(v) =>
                  setPolicyStateFilter((v as 'ALL' | 'CUSTOMIZED' | 'DISABLED') ?? 'ALL')
                }
              >
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue>
                    {
                      (
                        {
                          ALL: 'All states',
                          CUSTOMIZED: 'Org customized',
                          DISABLED: 'Disabled only',
                        } as Record<string, string>
                      )[policyStateFilter]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All states</SelectItem>
                  <SelectItem value="CUSTOMIZED">Org customized</SelectItem>
                  <SelectItem value="DISABLED">Disabled only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Tabs
              value={categoryFilter}
              onValueChange={(v) => setCategoryFilter((v as 'ALL' | WorkflowCategory) ?? 'ALL')}
            >
              <TabsList>
                <TabsTrigger value="ALL">All</TabsTrigger>
                <TabsTrigger value="SCHEDULER">Schedulers</TabsTrigger>
                <TabsTrigger value="COMMERCE_OPS">Commerce</TabsTrigger>
                <TabsTrigger value="TENANT_BILLING">Billing</TabsTrigger>
                <TabsTrigger value="WORKFORCE_CRM">Workforce</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {filteredPolicies.length === 0 ? (
            <div className="rounded-[6px] border border-border bg-card p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                No workflows match the active filters
              </p>
              <p className="text-xs text-muted-foreground">
                Clear the search query or category filter to view all organization workflows.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {filteredPolicies.map((policy) => {
                const typeMetrics = metricsByType.get(policy.workflowType);
                const dedupeVal =
                  typeof policy.effectiveConfig.dedupeWindowSeconds === 'number'
                    ? policy.effectiveConfig.dedupeWindowSeconds
                    : policy.defaultDedupeWindowSeconds;
                const toggleBusy = busyKey === `toggle:${policy.workflowType}`;
                const schedBusy = busyKey === `sched:${policy.workflowType}`;
                const trigBusy = busyKey === `trigger:${policy.workflowType}`;

                return (
                  <div
                    key={policy.workflowType}
                    className="rounded-[6px] border border-border bg-card p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-headline text-[15px] font-semibold text-foreground">
                              {policy.title}
                            </h3>
                            <StatusBadge
                              label={policy.isEnabled ? 'Active' : 'Disabled'}
                              tone={policy.isEnabled ? 'success' : 'neutral'}
                            />
                          </div>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {formatCategoryLabel(policy.category)} ·{' '}
                            {formatTriggerModeLabel(policy.triggerMode)} · {policy.stages.length}{' '}
                            stages · Dedupe {dedupeVal}s ·{' '}
                            <span className="font-mono">
                              {policy.persisted ? 'Org Customized' : 'Catalog Default'}
                            </span>
                          </p>
                        </div>

                        <Switch
                          aria-label={`Enable ${policy.title}`}
                          checked={policy.isEnabled}
                          disabled={toggleBusy}
                          onCheckedChange={(checked) =>
                            void handleTogglePolicyEnabled(policy, checked)
                          }
                        />
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {policy.description}
                      </p>

                      {/* Defined Stage Pipeline Summary */}
                      <div className="rounded-[4px] border border-border bg-surface-subtle px-3 py-2 text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-1">
                        <span className="font-semibold text-foreground">Stages:</span>
                        {policy.stages.map((stage, idx) => (
                          <React.Fragment key={stage.key}>
                            {idx > 0 && <span className="text-muted-foreground/60">→</span>}
                            <span className="text-foreground/90">
                              {idx + 1}. {stage.title}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-[11px] text-muted-foreground space-y-0.5 tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <Clock className="size-3 shrink-0" />
                          <span>{formatScheduleSummary(policy)}</span>
                        </div>
                        <div>
                          {typeMetrics ? (
                            <span>
                              {typeMetrics.totalRuns} runs · {typeMetrics.successRatePct}% success ·
                              Avg {formatDurationMs(typeMetrics.avgDurationMs)}
                            </span>
                          ) : (
                            <span>No executions recorded yet</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {policy.supportsSchedule && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!policy.isEnabled || schedBusy}
                            onClick={() => void handleTogglePolicySchedule(policy)}
                            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0 gap-1"
                          >
                            {schedBusy ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : policy.scheduleEnabled ? (
                              <Pause className="size-3" />
                            ) : (
                              <Play className="size-3" />
                            )}
                            <span>{policy.scheduleEnabled ? 'Pause' : 'Resume'}</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!policy.isEnabled || trigBusy}
                          onClick={() => void handleTriggerPolicy(policy)}
                          className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0 gap-1"
                        >
                          {trigBusy ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Play className="size-3" />
                          )}
                          <span>Run Now</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setEditingPolicyType(policy.workflowType)}
                          className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0 gap-1"
                        >
                          <SlidersHorizontal className="size-3" />
                          <span>Customize</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Organization-Specific Custom Rule Workflows */}
        <TabsContent value="custom" className="pt-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={customSearch}
                onChange={(e) => setCustomSearch(e.target.value)}
                placeholder="Search custom workflows by name or code..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Button
              size="sm"
              onClick={() => {
                setEditingCustomWorkflow(null);
                setCustomSheetOpen(true);
              }}
              className="whitespace-nowrap shrink-0 gap-1.5"
            >
              <Plus className="size-3.5" />
              <span>Create Custom Rule</span>
            </Button>
          </div>

          {filteredCustomWorkflows.length === 0 ? (
            <div className="rounded-[6px] border border-border bg-card p-10 text-center space-y-3">
              <div className="mx-auto size-10 rounded-[4px] border border-border bg-surface-subtle flex items-center justify-center">
                <Layers className="size-5 text-muted-foreground" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-sm font-semibold text-foreground">
                  {overview?.customWorkflows.length === 0
                    ? 'No custom organization workflows yet'
                    : 'No custom workflows match your search'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Build organization-specific threshold rules—such as low-stock escalations, expiry
                  alerts, or SLA breach automations—with ordered actions.
                </p>
              </div>
              {overview?.customWorkflows.length === 0 && (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingCustomWorkflow(null);
                    setCustomSheetOpen(true);
                  }}
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" />
                  <span>Create First Custom Rule</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {filteredCustomWorkflows.map((rule) => {
                const triggerLabel =
                  CUSTOM_RULE_TRIGGER_LABELS[rule.triggerType as CustomRuleTriggerType] ??
                  rule.triggerType;
                const branchLabel = rule.conditions?.locationId
                  ? (locationNameById.get(rule.conditions.locationId) ?? rule.conditions.locationId)
                  : 'All branches';

                return (
                  <div
                    key={rule.id}
                    className="rounded-[6px] border border-border bg-card p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-headline text-[15px] font-semibold text-foreground">
                              {rule.name}
                            </h3>
                            <StatusBadge
                              label={rule.isEnabled ? 'Active' : 'Disabled'}
                              tone={rule.isEnabled ? 'success' : 'neutral'}
                            />
                            {rule.lastStatus && (
                              <StatusBadge
                                label={formatWorkflowRunStatus(rule.lastStatus)}
                                tone={getStatusToneForWorkflowStatus(rule.lastStatus)}
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            <span className="font-mono">{rule.code}</span> · {rule.category} ·{' '}
                            {triggerLabel} · Scope: {branchLabel}
                          </p>
                        </div>

                        <Switch
                          aria-label={`Enable ${rule.name}`}
                          checked={rule.isEnabled}
                          disabled={busyKey === `cw-toggle:${rule.id}`}
                          onCheckedChange={(checked) =>
                            void handleToggleCustomEnabled(rule, checked)
                          }
                        />
                      </div>

                      {rule.description && (
                        <p className="text-xs text-muted-foreground">{rule.description}</p>
                      )}

                      <div className="rounded-[4px] border border-border bg-surface-subtle px-3 py-2 text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-1">
                        <span className="font-semibold text-foreground">
                          Pipeline ({rule.steps.length}):
                        </span>
                        {rule.steps.map((step, idx) => (
                          <React.Fragment key={step.id}>
                            {idx > 0 && <span className="text-muted-foreground/60">→</span>}
                            <span className="text-foreground/90">
                              {idx + 1}. {step.label || CUSTOM_RULE_STEP_LABELS[step.type]}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-[11px] text-muted-foreground tabular-nums space-y-0.5">
                        <div>
                          {formatScheduleSummary({
                            supportsSchedule: true,
                            scheduleEnabled: rule.scheduleEnabled,
                            cronExpression: rule.cronExpression,
                            intervalMinutes: rule.intervalMinutes,
                            timezone: rule.timezone,
                          })}{' '}
                          · Dedupe {rule.dedupeWindowSeconds}s
                        </div>
                        <div>Last run: {formatTimestamp(rule.lastTriggeredAt)}</div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!rule.isEnabled || busyKey === `cw-run:${rule.id}`}
                          onClick={() => void handleTriggerCustomRule(rule)}
                          className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0 gap-1"
                        >
                          {busyKey === `cw-run:${rule.id}` ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Play className="size-3" />
                          )}
                          <span>Run Now</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingCustomWorkflow(rule);
                            setCustomSheetOpen(true);
                          }}
                          className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0 gap-1"
                        >
                          <Pencil className="size-3" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${rule.name}`}
                          onClick={() => setDeleteTarget(rule)}
                          className="text-status-error hover:text-status-error"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: Execution Runs & Signals */}
        <TabsContent value="runs" className="pt-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={runTypeFilter} onValueChange={(v) => setRunTypeFilter(v ?? 'ALL')}>
                <SelectTrigger className="h-8 w-52 text-xs">
                  <SelectValue>
                    {runTypeFilter === 'ALL'
                      ? 'All workflow types'
                      : runTypeFilter === 'CUSTOM_RULE'
                        ? 'Custom Rule'
                        : ((overview?.policies ?? []).find((p) => p.workflowType === runTypeFilter)
                            ?.title ?? runTypeFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All workflow types</SelectItem>
                  {(overview?.policies ?? []).map((p) => (
                    <SelectItem key={p.workflowType} value={p.workflowType}>
                      {p.title}
                    </SelectItem>
                  ))}
                  <SelectItem value="CUSTOM_RULE">Custom Rule</SelectItem>
                </SelectContent>
              </Select>

              <Select value={runStatusFilter} onValueChange={(v) => setRunStatusFilter(v ?? 'ALL')}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue>
                    {runStatusFilter === 'ALL'
                      ? 'All statuses'
                      : runStatusFilter === 'RUNNING'
                        ? 'Running'
                        : runStatusFilter === 'COMPLETED'
                          ? 'Completed'
                          : runStatusFilter === 'FALLBACK_EXECUTED'
                            ? 'Fallback Executed'
                            : runStatusFilter === 'FAILED'
                              ? 'Failed'
                              : 'Cancelled'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All statuses</SelectItem>
                  <SelectItem value="RUNNING">Running</SelectItem>
                  <SelectItem value="COMPLETED">Completed</SelectItem>
                  <SelectItem value="FALLBACK_EXECUTED">Fallback Executed</SelectItem>
                  <SelectItem value="FAILED">Failed</SelectItem>
                  <SelectItem value="CANCELLED">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadRunsData({ showLoader: true })}
                disabled={runsLoading}
                className="whitespace-nowrap shrink-0 gap-1.5"
              >
                <RefreshCw className={cn('size-3.5', runsLoading && 'animate-spin')} />
                <span>Refresh Runs</span>
              </Button>
              <Button
                size="sm"
                onClick={() => setStartRunOpen(true)}
                className="whitespace-nowrap shrink-0 gap-1.5"
              >
                <Play className="size-3.5" />
                <span>Start Run</span>
              </Button>
            </div>
          </div>

          <div className="rounded-[6px] border border-border bg-card overflow-hidden">
            {runs.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-foreground">No workflow runs recorded</p>
                <p className="text-xs text-muted-foreground">
                  Trigger a built-in policy or custom rule workflow to inspect execution history and
                  timings here.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Workflow Execution</TableHead>
                    <TableHead>Trigger &amp; Entity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run) => {
                    const policyMeta = overview?.policies.find(
                      (p) => p.workflowType === run.workflowType,
                    );
                    const supportsSignals =
                      run.status === 'RUNNING' ||
                      Boolean(policyMeta && policyMeta.signals.length > 0);
                    return (
                      <TableRow key={run.id}>
                        <TableCell>
                          <div className="space-y-0.5">
                            <div className="text-xs font-semibold text-foreground">
                              {policyMeta?.title ?? run.workflowType}
                            </div>
                            <div className="font-mono text-[11px] text-muted-foreground truncate max-w-[260px]">
                              {run.workflowId}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs text-foreground">{run.triggerSource}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {run.entityType ? `${run.entityType} · ${run.entityId ?? '—'}` : '—'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            label={formatWorkflowRunStatus(run.status)}
                            tone={getStatusToneForWorkflowStatus(run.status)}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {formatDurationMs(getRunDurationMs(run))}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {formatTimestamp(run.startedAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleInspectRun(run)}
                              className="h-7 px-2 text-xs"
                            >
                              Inspect
                            </Button>
                            {supportsSignals && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openSignalModal(run)}
                                className="h-7 px-2 text-xs gap-1"
                              >
                                <Send className="size-3" />
                                <span>Signal</span>
                              </Button>
                            )}
                            {run.status === 'RUNNING' && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyKey === `cancel:${run.workflowId}`}
                                onClick={() => void handleCancelRun(run)}
                                className="h-7 px-2 text-xs text-status-error hover:text-status-error gap-1"
                              >
                                <Square className="size-3" />
                                <span>Cancel</span>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Policy Customization & Stage Blueprint Sheet */}
      <WorkflowPolicySheet
        policy={editingPolicy}
        open={Boolean(editingPolicyType)}
        saving={policySheetSaving}
        resetting={policySheetResetting}
        triggering={policySheetTriggering}
        onOpenChange={(open) => {
          if (!open) setEditingPolicyType(null);
        }}
        onSave={handleSavePolicySheet}
        onReset={handleResetPolicySheet}
        onTrigger={handleTriggerFromSheet}
      />

      {/* Custom Rule Builder Sheet */}
      <CustomWorkflowSheet
        open={customSheetOpen}
        editingWorkflow={editingCustomWorkflow}
        policies={overview?.policies ?? []}
        locations={overview?.locations ?? []}
        saving={customSaving}
        onOpenChange={(open) => {
          setCustomSheetOpen(open);
          if (!open) setEditingCustomWorkflow(null);
        }}
        onSubmit={handleSaveCustomWorkflow}
      />

      {/* Provision Bundle Dialog */}
      <Dialog open={provisionOpen} onOpenChange={setProvisionOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-headline">Provision Organization Workflows</DialogTitle>
            <DialogDescription className="text-xs">
              Persist built-in workflow policies, SLA defaults, and Temporal schedules for{' '}
              {organization?.name ?? 'this organization'}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Select Recommended Bundle</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(overview?.bundles ?? []).map((bundle) => {
                  const active = selectedBundle === bundle.code;
                  return (
                    <button
                      key={bundle.code}
                      type="button"
                      onClick={() => handleBundleSelectionChange(bundle.code)}
                      className={cn(
                        'text-left rounded-[4px] border p-3 transition-colors space-y-1',
                        active
                          ? 'border-primary bg-secondary/40'
                          : 'border-border bg-card hover:bg-surface-hover',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">{bundle.name}</span>
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {bundle.workflowTypes.length} workflows
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-2">
                        {bundle.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">
                Included Workflows ({selectedBundleTypes.length} selected)
              </Label>
              <div className="max-h-48 overflow-y-auto rounded-[4px] border border-border divide-y divide-border bg-card">
                {(overview?.policies ?? []).map((p) => {
                  const checked = selectedBundleTypes.includes(p.workflowType);
                  const checkboxId = `prov-wf-${p.workflowType}`;
                  return (
                    <label
                      key={p.workflowType}
                      htmlFor={checkboxId}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs cursor-pointer hover:bg-surface-hover"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          id={checkboxId}
                          checked={checked}
                          onCheckedChange={(next) => {
                            setSelectedBundleTypes((prev) =>
                              next
                                ? Array.from(new Set([...prev, p.workflowType]))
                                : prev.filter((item) => item !== p.workflowType),
                            );
                          }}
                        />
                        <span className="font-medium text-foreground truncate">{p.title}</span>
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                        {p.persisted ? 'Configured' : 'Default'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label
                htmlFor="prov-enable-schedules"
                className="flex items-center gap-2 text-xs text-foreground cursor-pointer"
              >
                <Checkbox
                  id="prov-enable-schedules"
                  checked={provisionEnableSchedules}
                  onCheckedChange={(v) => setProvisionEnableSchedules(Boolean(v))}
                />
                <span>Enable recurring Temporal schedules where supported</span>
              </label>
              <label
                htmlFor="prov-reset-existing"
                className="flex items-center gap-2 text-xs text-foreground cursor-pointer"
              >
                <Checkbox
                  id="prov-reset-existing"
                  checked={provisionResetExisting}
                  onCheckedChange={(v) => setProvisionResetExisting(Boolean(v))}
                />
                <span>Overwrite already-customized policies with catalog defaults</span>
              </label>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProvisionOpen(false)}
              disabled={provisioning}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={() => void handleConfirmProvision()} disabled={provisioning}>
              {provisioning && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              <span>Provision Workflows</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Custom Rule Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline">Delete Custom Workflow Rule</DialogTitle>
            <DialogDescription className="text-xs">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-foreground">{deleteTarget?.name}</span>? Its
              Temporal schedule will be removed and no further runs will trigger.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteTarget(null)}
              disabled={deletingCustom}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void handleConfirmDeleteCustom()}
              disabled={deletingCustom}
            >
              {deletingCustom && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              <span>Delete Rule</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Run Detail Inspection Sheet */}
      <Sheet open={inspectOpen} onOpenChange={setInspectOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl p-0 flex flex-col bg-surface-base border-l border-border"
        >
          <SheetHeader className="px-5 py-4 border-b border-border pr-12">
            <SheetTitle className="font-headline text-lg font-semibold">
              Execution Run Log
            </SheetTitle>
            <SheetDescription className="font-mono text-xs truncate">
              {inspectRunDetail?.run.workflowId ?? 'Loading execution telemetry...'}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {inspectLoading || !inspectRunDetail ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="size-5 animate-spin text-primary" />
              </div>
            ) : (
              <>
                <div className="rounded-[4px] border border-border bg-card p-3.5 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Status</span>
                    <div className="mt-1">
                      <StatusBadge
                        label={formatWorkflowRunStatus(inspectRunDetail.run.status)}
                        tone={getStatusToneForWorkflowStatus(inspectRunDetail.run.status)}
                      />
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Workflow Type</span>
                    <span className="font-mono font-medium">
                      {inspectRunDetail.run.workflowType}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Trigger Source</span>
                    <span className="font-medium">{inspectRunDetail.run.triggerSource}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Started</span>
                    <span className="tabular-nums">
                      {formatTimestamp(inspectRunDetail.run.startedAt)}
                    </span>
                  </div>
                </div>

                {inspectRunDetail.run.errorMessage && (
                  <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg p-3 text-xs text-status-error-fg">
                    <span className="font-semibold block mb-1">Error Message</span>
                    <pre className="whitespace-pre-wrap font-mono text-[11px]">
                      {inspectRunDetail.run.errorMessage}
                    </pre>
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Effective Input Payload
                  </span>
                  <pre className="rounded-[4px] border border-border bg-surface-subtle p-3 font-mono text-[11px] overflow-x-auto max-h-60">
                    {JSON.stringify(inspectRunDetail.run.input ?? {}, null, 2)}
                  </pre>
                </div>

                {inspectRunDetail.run.result !== null &&
                  inspectRunDetail.run.result !== undefined && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Execution Result
                      </span>
                      <pre className="rounded-[4px] border border-border bg-surface-subtle p-3 font-mono text-[11px] overflow-x-auto max-h-60">
                        {JSON.stringify(inspectRunDetail.run.result, null, 2)}
                      </pre>
                    </div>
                  )}

                {inspectRunDetail.temporalExecution && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Live Temporal Execution State
                    </span>
                    <pre className="rounded-[4px] border border-border bg-surface-subtle p-3 font-mono text-[11px] overflow-x-auto">
                      {JSON.stringify(inspectRunDetail.temporalExecution, null, 2)}
                    </pre>
                  </div>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Send Signal Dialog */}
      <Dialog
        open={Boolean(signalTargetRun)}
        onOpenChange={(open) => !open && setSignalTargetRun(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline">Send Workflow Signal</DialogTitle>
            <DialogDescription className="font-mono text-xs truncate">
              {signalTargetRun?.workflowId}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            {(() => {
              const policy = overview?.policies.find(
                (p) => p.workflowType === signalTargetRun?.workflowType,
              );
              const knownSignals = policy?.signals ?? [];
              return (
                <>
                  {knownSignals.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Known Workflow Signals</Label>
                      <Select value={signalName} onValueChange={(v) => setSignalName(v ?? '')}>
                        <SelectTrigger className="h-8 text-xs font-mono">
                          <SelectValue placeholder="Choose signal" />
                        </SelectTrigger>
                        <SelectContent>
                          {knownSignals.map((sig) => (
                            <SelectItem key={sig} value={sig}>
                              {sig}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="signal-name-input" className="text-xs">
                      Signal Name
                    </Label>
                    <Input
                      id="signal-name-input"
                      value={signalName}
                      onChange={(e) => setSignalName(e.target.value)}
                      placeholder="e.g. orderPaymentConfirmed"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signal-payload-input" className="text-xs">
                      Signal JSON Payload
                    </Label>
                    <Textarea
                      id="signal-payload-input"
                      rows={4}
                      value={signalPayloadText}
                      onChange={(e) => setSignalPayloadText(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                </>
              );
            })()}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSignalTargetRun(null)}
              disabled={signaling}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={() => void handleSendSignal()} disabled={signaling}>
              {signaling && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              <span>Dispatch Signal</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Start Ad-hoc Run Dialog */}
      <Dialog open={startRunOpen} onOpenChange={setStartRunOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline">Start Workflow Execution</DialogTitle>
            <DialogDescription className="text-xs">
              Manually enqueue a workflow execution with organization policy enforcement.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs">Workflow Type</Label>
              <Select
                value={startRunType}
                onValueChange={(v) =>
                  setStartRunType((v as WorkflowAutomationType) ?? 'EXPIRY_SCAN')
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue>
                    {(overview?.policies ?? []).find((p) => p.workflowType === startRunType)
                      ?.title ?? startRunType}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(overview?.policies ?? []).map((p) => (
                    <SelectItem key={p.workflowType} value={p.workflowType}>
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="start-entity-type" className="text-xs">
                  Entity Type (optional)
                </Label>
                <Input
                  id="start-entity-type"
                  value={startRunEntityType}
                  onChange={(e) => setStartRunEntityType(e.target.value)}
                  placeholder="Order"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="start-entity-id" className="text-xs">
                  Entity ID (optional)
                </Label>
                <Input
                  id="start-entity-id"
                  value={startRunEntityId}
                  onChange={(e) => setStartRunEntityId(e.target.value)}
                  placeholder="ord_123"
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="start-payload-json" className="text-xs">
                Input JSON Overrides
              </Label>
              <Textarea
                id="start-payload-json"
                rows={4}
                value={startRunPayloadText}
                onChange={(e) => setStartRunPayloadText(e.target.value)}
                className="font-mono text-xs"
              />
            </div>

            <label
              htmlFor="start-run-force-checkbox"
              className="flex items-center gap-2 text-xs text-foreground cursor-pointer"
            >
              <Checkbox
                id="start-run-force-checkbox"
                checked={startRunForce}
                onCheckedChange={(v) => setStartRunForce(Boolean(v))}
              />
              <span>Bypass deduplication cooldown for this manual execution</span>
            </label>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStartRunOpen(false)}
              disabled={startingRun}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={() => void handleStartAdhocRun()} disabled={startingRun}>
              {startingRun && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              <span>Start Workflow</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
