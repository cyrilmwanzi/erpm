import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Switch } from '@scace/ui/switch';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Loader2,
  PlugZap,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import type { AuthSession } from '@/lib/auth';
import {
  type CrmConnectionStatus,
  type CrmProvisioningStatus,
  deleteCrmConnection,
  fetchCrmConnection,
  fetchPlatformCrmConfig,
  getApiErrorMessage,
  listPlatformCrmOrganizations,
  type PlatformCrmConfigStatus,
  type PlatformCrmOrganizationRow,
  type ProvisionMissingResult,
  provisionCrmWorkspace,
  provisionMissingPlatformCrms,
  provisionPlatformOrgCrm,
  resetCrmToManagedConnection,
  testCrmConnection,
  testPlatformCrmConnection,
  upsertCrmConnection,
  upsertPlatformCrmConfig,
} from '@/lib/crm-api';
import { hasErpPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export interface CustomerMatesSettingsPanelProps {
  session: AuthSession | null;
  organizationId?: string;
}

function StatusBadge({ status }: { status: CrmProvisioningStatus }) {
  if (status === 'PROVISIONED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-status-success/30 bg-status-success-bg px-2 py-0.5 text-[11px] font-medium text-status-success-fg">
        <CheckCircle2 className="size-3" />
        Provisioned
      </span>
    );
  }
  if (status === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-status-warning/30 bg-status-warning-bg px-2 py-0.5 text-[11px] font-medium text-status-warning-fg">
        <Clock className="size-3" />
        Pending
      </span>
    );
  }
  if (status === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-status-error/30 bg-status-error-bg px-2 py-0.5 text-[11px] font-medium text-status-error-fg">
        <XCircle className="size-3" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      Not Provisioned
    </span>
  );
}

function formatDateTime(value?: string | null): string {
  if (!value) return 'Never';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Never';
  return parsed.toLocaleString();
}

export function CustomerMatesSettingsPanel({
  session,
  organizationId,
}: CustomerMatesSettingsPanelProps) {
  const canConfigureCrm = hasErpPermission(session, { crm: ['configure'] });
  const isSystemAdmin = Boolean(session?.user?.isSystemAdmin);

  // Organization CRM state
  const [orgLoading, setOrgLoading] = React.useState(false);
  const [orgError, setOrgError] = React.useState<string | null>(null);
  const [connection, setConnection] = React.useState<CrmConnectionStatus | null>(null);
  const [orgAction, setOrgAction] = React.useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = React.useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = React.useState(false);

  // Custom connection override fields
  const [customBaseUrl, setCustomBaseUrl] = React.useState('');
  const [customWorkspaceId, setCustomWorkspaceId] = React.useState('');
  const [customApiKey, setCustomApiKey] = React.useState('');
  const [customWebhookSecret, setCustomWebhookSecret] = React.useState('');
  const [customSandboxMode, setCustomSandboxMode] = React.useState(false);
  const [customIsEnabled, setCustomIsEnabled] = React.useState(true);

  // Platform System Admin CRM state
  const [platformLoading, setPlatformLoading] = React.useState(false);
  const [platformError, setPlatformError] = React.useState<string | null>(null);
  const [platformConfig, setPlatformConfig] = React.useState<PlatformCrmConfigStatus | null>(null);
  const [platformAction, setPlatformAction] = React.useState<string | null>(null);

  const [platIsEnabled, setPlatIsEnabled] = React.useState(false);
  const [platAutoProvision, setPlatAutoProvision] = React.useState(true);
  const [platSandboxMode, setPlatSandboxMode] = React.useState(false);
  const [platBaseUrl, setPlatBaseUrl] = React.useState('');
  const [platApiKey, setPlatApiKey] = React.useState('');
  const [platWebhookSecret, setPlatWebhookSecret] = React.useState('');
  const [platSlugPrefix, setPlatSlugPrefix] = React.useState('scace-');

  // Platform org list state
  const [orgListLoading, setOrgListLoading] = React.useState(false);
  const [orgRows, setOrgRows] = React.useState<PlatformCrmOrganizationRow[]>([]);
  const [orgNextCursor, setOrgNextCursor] = React.useState<string | null>(null);
  const [orgSearch, setOrgSearch] = React.useState('');
  const [orgStatusFilter, setOrgStatusFilter] = React.useState<string>('ALL');
  const [provisioningOrgId, setProvisioningOrgId] = React.useState<string | null>(null);
  const [batchSummary, setBatchSummary] = React.useState<ProvisionMissingResult | null>(null);

  const hydrateCustomForm = React.useCallback((status: CrmConnectionStatus) => {
    setCustomBaseUrl(status.baseUrl ?? '');
    setCustomWorkspaceId(status.workspaceId ?? '');
    setCustomApiKey('');
    setCustomWebhookSecret('');
    setCustomSandboxMode(Boolean(status.sandboxMode));
    setCustomIsEnabled(Boolean(status.id ? status.isEnabled : true));
  }, []);

  const loadOrgConnection = React.useCallback(async () => {
    if (!session || !canConfigureCrm) return;
    setOrgLoading(true);
    setOrgError(null);
    try {
      const status = await fetchCrmConnection(session, organizationId);
      setConnection(status);
      hydrateCustomForm(status);
    } catch (err) {
      setOrgError(getApiErrorMessage(err, 'Unable to load CustomerMates CRM connection status.'));
    } finally {
      setOrgLoading(false);
    }
  }, [session, canConfigureCrm, organizationId, hydrateCustomForm]);

  const hydratePlatformForm = React.useCallback((cfg: PlatformCrmConfigStatus) => {
    setPlatIsEnabled(cfg.isEnabled);
    setPlatAutoProvision(cfg.autoProvisionOnOrgCreate);
    setPlatSandboxMode(cfg.defaultSandboxMode);
    setPlatBaseUrl(cfg.baseUrl ?? '');
    setPlatSlugPrefix(cfg.workspaceSlugPrefix || 'scace-');
    setPlatApiKey('');
    setPlatWebhookSecret('');
  }, []);

  const loadPlatformConfig = React.useCallback(async () => {
    if (!session || !isSystemAdmin) return;
    setPlatformLoading(true);
    setPlatformError(null);
    try {
      const cfg = await fetchPlatformCrmConfig(session);
      setPlatformConfig(cfg);
      hydratePlatformForm(cfg);
    } catch (err) {
      setPlatformError(getApiErrorMessage(err, 'Unable to load platform CustomerMates settings.'));
    } finally {
      setPlatformLoading(false);
    }
  }, [session, isSystemAdmin, hydratePlatformForm]);

  const loadPlatformOrganizations = React.useCallback(
    async (opts?: { cursor?: string; append?: boolean }) => {
      if (!session || !isSystemAdmin) return;
      setOrgListLoading(true);
      try {
        const statusParam =
          orgStatusFilter !== 'ALL' ? (orgStatusFilter as CrmProvisioningStatus) : undefined;
        const page = await listPlatformCrmOrganizations(session, {
          search: orgSearch,
          status: statusParam,
          limit: 25,
          cursor: opts?.cursor,
        });
        setOrgRows((prev) => (opts?.append ? [...prev, ...page.items] : page.items));
        setOrgNextCursor(page.nextCursor);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Unable to load organizations list.'));
      } finally {
        setOrgListLoading(false);
      }
    },
    [session, isSystemAdmin, orgSearch, orgStatusFilter],
  );

  React.useEffect(() => {
    void loadOrgConnection();
  }, [loadOrgConnection]);

  React.useEffect(() => {
    if (isSystemAdmin) {
      void loadPlatformConfig();
    }
  }, [isSystemAdmin, loadPlatformConfig]);

  React.useEffect(() => {
    if (!isSystemAdmin) return;
    const handle = window.setTimeout(() => {
      void loadPlatformOrganizations();
    }, 200);
    return () => window.clearTimeout(handle);
  }, [isSystemAdmin, loadPlatformOrganizations]);

  const handleProvisionOrg = async () => {
    if (!session) return;
    setOrgAction('provision');
    try {
      const outcome = await provisionCrmWorkspace(session, true);
      if (outcome.connection) {
        setConnection(outcome.connection);
        hydrateCustomForm(outcome.connection);
      } else {
        await loadOrgConnection();
      }
      if (outcome.provisioned) {
        toast.success(outcome.detail || 'CustomerMates workspace provisioned.');
      } else {
        toast.warning(outcome.detail || 'CustomerMates provisioning did not complete.');
      }
      if (isSystemAdmin) {
        void loadPlatformConfig();
        void loadPlatformOrganizations();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to provision CustomerMates workspace.'));
      await loadOrgConnection();
    } finally {
      setOrgAction(null);
    }
  };

  const handleTestOrg = async () => {
    if (!session) return;
    setOrgAction('test');
    try {
      const result = await testCrmConnection(session);
      setConnection(result.connection);
      if (result.reachable) {
        toast.success(result.detail || `CustomerMates reachable (${result.mode} mode).`);
      } else {
        toast.error(result.detail || 'CustomerMates connection test failed.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'CustomerMates connection test failed.'));
    } finally {
      setOrgAction(null);
    }
  };

  const handleSaveCustomConnection = async () => {
    if (!session) return;
    const trimmedUrl = customBaseUrl.trim();
    if (!trimmedUrl) {
      toast.error('Enter a valid CustomerMates base URL.');
      return;
    }
    const isExistingCustom = connection?.connectionMode === 'CUSTOM_OVERRIDE';
    if (!isExistingCustom && customApiKey.trim().length < 8) {
      toast.error('Enter a CustomerMates API key (at least 8 characters).');
      return;
    }

    setOrgAction('save-custom');
    try {
      const updated = await upsertCrmConnection(session, {
        baseUrl: trimmedUrl,
        workspaceId: customWorkspaceId.trim() || null,
        ...(customApiKey.trim().length > 0 ? { apiKey: customApiKey.trim() } : {}),
        ...(customWebhookSecret.trim().length > 0
          ? { webhookSecret: customWebhookSecret.trim() }
          : {}),
        sandboxMode: customSandboxMode,
        isEnabled: customIsEnabled,
      });
      setConnection(updated);
      hydrateCustomForm(updated);
      setShowCustomForm(false);
      toast.success('Custom CustomerMates connection saved.');
      if (isSystemAdmin) {
        void loadPlatformConfig();
        void loadPlatformOrganizations();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save custom CustomerMates connection.'));
    } finally {
      setOrgAction(null);
    }
  };

  const handleResetToManaged = async () => {
    if (!session) return;
    setOrgAction('reset');
    try {
      const outcome = await resetCrmToManagedConnection(session);
      if (outcome.connection) {
        setConnection(outcome.connection);
        hydrateCustomForm(outcome.connection);
      } else {
        await loadOrgConnection();
      }
      setShowCustomForm(false);
      toast.success(outcome.detail || 'Switched back to platform-managed CustomerMates workspace.');
      if (isSystemAdmin) {
        void loadPlatformConfig();
        void loadPlatformOrganizations();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to reset to platform-managed connection.'));
    } finally {
      setOrgAction(null);
    }
  };

  const handleDisconnect = async () => {
    if (!session) return;
    setOrgAction('delete');
    try {
      await deleteCrmConnection(session);
      setConfirmDisconnect(false);
      toast.success('CustomerMates connection removed.');
      await loadOrgConnection();
      if (isSystemAdmin) {
        void loadPlatformConfig();
        void loadPlatformOrganizations();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove CustomerMates connection.'));
    } finally {
      setOrgAction(null);
    }
  };

  const handleSavePlatformConfig = async () => {
    if (!session) return;
    if (platIsEnabled && !platSandboxMode && !platBaseUrl.trim()) {
      toast.error('Enter a CustomerMates base URL or enable Sandbox Mode.');
      return;
    }
    setPlatformAction('save');
    try {
      const updated = await upsertPlatformCrmConfig(session, {
        isEnabled: platIsEnabled,
        autoProvisionOnOrgCreate: platAutoProvision,
        defaultSandboxMode: platSandboxMode,
        baseUrl: platBaseUrl.trim() || null,
        workspaceSlugPrefix: platSlugPrefix.trim() || 'scace-',
        ...(platApiKey.trim().length > 0 ? { provisioningApiKey: platApiKey.trim() } : {}),
        ...(platWebhookSecret.trim().length > 0 ? { webhookSecret: platWebhookSecret.trim() } : {}),
      });
      setPlatformConfig(updated);
      hydratePlatformForm(updated);
      toast.success('Platform CustomerMates configuration saved.');
      if (canConfigureCrm) {
        void loadOrgConnection();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save platform CustomerMates configuration.'));
    } finally {
      setPlatformAction(null);
    }
  };

  const handleTestPlatform = async () => {
    if (!session) return;
    setPlatformAction('test');
    try {
      const result = await testPlatformCrmConnection(session);
      setPlatformConfig(result.config);
      if (result.reachable) {
        toast.success(result.detail || `Platform CustomerMates reachable (${result.mode} mode).`);
      } else {
        toast.error(result.detail || 'Platform CustomerMates connection test failed.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Platform CustomerMates connection test failed.'));
    } finally {
      setPlatformAction(null);
    }
  };

  const handleProvisionMissing = async () => {
    if (!session) return;
    setPlatformAction('batch');
    setBatchSummary(null);
    try {
      const res = await provisionMissingPlatformCrms(session);
      setBatchSummary(res);
      if (res.totalCandidates === 0) {
        toast.info('All organizations already have CustomerMates workspaces.');
      } else if (res.failedCount === 0) {
        toast.success(
          `Provisioned ${res.provisionedCount} of ${res.totalCandidates} organizations.`,
        );
      } else {
        toast.warning(
          `Provisioned ${res.provisionedCount} of ${res.totalCandidates}; ${res.failedCount} failed.`,
        );
      }
      await Promise.all([
        loadPlatformConfig(),
        loadPlatformOrganizations(),
        canConfigureCrm ? loadOrgConnection() : Promise.resolve(),
      ]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Batch provisioning failed.'));
    } finally {
      setPlatformAction(null);
    }
  };

  const handleProvisionSingleOrg = async (row: PlatformCrmOrganizationRow) => {
    if (!session) return;
    setProvisioningOrgId(row.organizationId);
    try {
      const outcome = await provisionPlatformOrgCrm(session, row.organizationId);
      if (outcome.provisioned) {
        toast.success(`Provisioned CustomerMates for ${row.organizationName}.`);
      } else {
        toast.warning(outcome.detail || `Could not provision ${row.organizationName}.`);
      }
      await Promise.all([
        loadPlatformConfig(),
        loadPlatformOrganizations(),
        row.organizationId === organizationId && canConfigureCrm
          ? loadOrgConnection()
          : Promise.resolve(),
      ]);
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, `Failed to provision CustomerMates for ${row.organizationName}.`),
      );
    } finally {
      setProvisioningOrgId(null);
    }
  };

  if (!canConfigureCrm && !isSystemAdmin) {
    return (
      <div className="rounded-[6px] border border-border bg-surface-subtle p-5 text-xs text-muted-foreground">
        Only organization administrators can view or configure CustomerMates CRM connections.
      </div>
    );
  }

  const isCustomOverride = connection?.connectionMode === 'CUSTOM_OVERRIDE';
  const orgProvisionLabel =
    connection?.provisioningStatus === 'FAILED'
      ? 'Retry Provisioning'
      : connection?.provisioningStatus === 'PROVISIONED'
        ? 'Re-verify / Re-provision'
        : 'Provision Workspace';

  return (
    <div className="space-y-6">
      {/* Organization Connection Section */}
      {canConfigureCrm && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Organization CustomerMates Workspace</h3>
              <p className="text-xs text-muted-foreground">
                Provision or manage the CustomerMates CRM workspace connected to this organization.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] gap-1.5 text-xs"
              onClick={() => void loadOrgConnection()}
              disabled={orgLoading || orgAction !== null}
            >
              <RefreshCw className={cn('size-3.5', orgLoading && 'animate-spin')} />
              <span>Refresh</span>
            </Button>
          </div>

          {orgError && (
            <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{orgError}</span>
            </div>
          )}

          {orgLoading && !connection ? (
            <div className="rounded-[6px] border border-border bg-surface-subtle py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              <span>Loading CustomerMates connection...</span>
            </div>
          ) : connection ? (
            <div className="rounded-[6px] border border-border bg-surface-subtle p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={connection.provisioningStatus} />
                  <span className="inline-flex items-center rounded-[4px] border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground">
                    {isCustomOverride ? 'Custom Override' : 'Platform-Managed'}
                  </span>
                  {connection.sandboxMode && (
                    <span className="inline-flex items-center rounded-[4px] border border-status-warning/30 bg-status-warning-bg px-2 py-0.5 text-[11px] font-medium text-status-warning-fg">
                      Sandbox
                    </span>
                  )}
                  <span
                    className={cn(
                      'inline-flex items-center rounded-[4px] px-2 py-0.5 text-[11px] font-medium',
                      connection.isEnabled
                        ? 'bg-status-success-bg text-status-success-fg'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {connection.isEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {connection.canProvision && (
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs"
                      onClick={() => void handleProvisionOrg()}
                      disabled={orgAction !== null}
                    >
                      {orgAction === 'provision' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <PlugZap className="size-3.5" />
                      )}
                      <span>{orgProvisionLabel}</span>
                    </Button>
                  )}
                  {connection.id && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs"
                      onClick={() => void handleTestOrg()}
                      disabled={orgAction !== null}
                    >
                      {orgAction === 'test' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Activity className="size-3.5" />
                      )}
                      <span>Test Connection</span>
                    </Button>
                  )}
                </div>
              </div>

              {!connection.platformConfigured && !isCustomOverride && (
                <div className="rounded-[4px] border border-status-warning/30 bg-status-warning-bg px-3 py-2 text-xs text-status-warning-fg">
                  Platform-managed CustomerMates is not configured yet. A system administrator can
                  enable it below, or you can attach a custom CustomerMates connection override.
                </div>
              )}

              {connection.lastProvisionError && (
                <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg">
                  Last provisioning error: {connection.lastProvisionError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="rounded-[4px] border border-border bg-card p-2.5">
                  <div className="text-[11px] text-muted-foreground">Workspace ID</div>
                  <div className="mt-0.5 font-mono text-xs break-all">
                    {connection.workspaceId || '—'}
                  </div>
                </div>
                <div className="rounded-[4px] border border-border bg-card p-2.5">
                  <div className="text-[11px] text-muted-foreground">External Slug</div>
                  <div className="mt-0.5 font-mono text-xs break-all">
                    {connection.externalWorkspaceSlug || '—'}
                  </div>
                </div>
                <div className="rounded-[4px] border border-border bg-card p-2.5">
                  <div className="text-[11px] text-muted-foreground">API Key</div>
                  <div className="mt-0.5 font-mono text-xs">
                    {connection.apiKeyMasked || 'Not set'}
                  </div>
                </div>
                <div className="rounded-[4px] border border-border bg-card p-2.5 sm:col-span-2">
                  <div className="text-[11px] text-muted-foreground">Base URL</div>
                  <div className="mt-0.5 font-mono text-xs break-all">
                    {connection.baseUrl || 'Not configured'}
                  </div>
                </div>
                <div className="rounded-[4px] border border-border bg-card p-2.5">
                  <div className="text-[11px] text-muted-foreground">Webhook Secret</div>
                  <div className="mt-0.5 text-xs">
                    {connection.hasWebhookSecret ? 'Configured' : 'Not set'}
                  </div>
                </div>
                <div className="rounded-[4px] border border-border bg-card p-2.5 sm:col-span-2">
                  <div className="text-[11px] text-muted-foreground">Webhook Callback Path</div>
                  <div className="mt-0.5 font-mono text-xs break-all">
                    {connection.webhookCallbackPath}
                  </div>
                </div>
                <div className="rounded-[4px] border border-border bg-card p-2.5">
                  <div className="text-[11px] text-muted-foreground">Last Tested</div>
                  <div className="mt-0.5 text-xs">
                    {formatDateTime(connection.lastTestedAt)}
                    {connection.lastTestStatus ? ` (${connection.lastTestStatus})` : ''}
                  </div>
                </div>
              </div>

              {connection.lastTestMessage && (
                <p className="text-[11px] text-muted-foreground">
                  Last probe message: {connection.lastTestMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] gap-1.5 text-xs"
                    onClick={() => setShowCustomForm((prev) => !prev)}
                  >
                    {showCustomForm ? (
                      <ChevronUp className="size-3.5" />
                    ) : (
                      <ChevronDown className="size-3.5" />
                    )}
                    <span>
                      {isCustomOverride ? 'Edit Custom Override' : 'Configure Custom Connection'}
                    </span>
                  </Button>
                  {connection.canResetToPlatform && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs"
                      onClick={() => void handleResetToManaged()}
                      disabled={orgAction !== null}
                    >
                      {orgAction === 'reset' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="size-3.5" />
                      )}
                      <span>Reset to Platform-Managed</span>
                    </Button>
                  )}
                </div>

                {connection.id &&
                  (confirmDisconnect ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-[4px] text-xs"
                        onClick={() => setConfirmDisconnect(false)}
                        disabled={orgAction !== null}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="rounded-[4px] text-xs"
                        onClick={() => void handleDisconnect()}
                        disabled={orgAction !== null}
                      >
                        {orgAction === 'delete' ? (
                          <Loader2 className="size-3.5 animate-spin mr-1" />
                        ) : null}
                        Confirm Remove
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs text-muted-foreground hover:text-status-error-fg"
                      onClick={() => setConfirmDisconnect(true)}
                      disabled={orgAction !== null}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Disconnect</span>
                    </Button>
                  ))}
              </div>

              {showCustomForm && (
                <div className="rounded-[6px] border border-border bg-card p-4 space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold">Custom CustomerMates Override</h4>
                    <p className="text-[11px] text-muted-foreground">
                      Connect this organization to a dedicated CustomerMates instance instead of the
                      shared platform workspace.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="crm-custom-base-url" className="text-xs">
                        CustomerMates Base URL
                      </Label>
                      <Input
                        id="crm-custom-base-url"
                        value={customBaseUrl}
                        onChange={(e) => setCustomBaseUrl(e.target.value)}
                        placeholder="https://crm.example.com"
                        className="h-9 rounded-[4px] text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="crm-custom-workspace-id" className="text-xs">
                        Workspace ID (optional)
                      </Label>
                      <Input
                        id="crm-custom-workspace-id"
                        value={customWorkspaceId}
                        onChange={(e) => setCustomWorkspaceId(e.target.value)}
                        placeholder="ws_..."
                        className="h-9 rounded-[4px] text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="crm-custom-api-key" className="text-xs">
                        API Key {isCustomOverride ? '(leave blank to keep existing)' : '(required)'}
                      </Label>
                      <Input
                        id="crm-custom-api-key"
                        type="password"
                        value={customApiKey}
                        onChange={(e) => setCustomApiKey(e.target.value)}
                        placeholder="cm_live_..."
                        className="h-9 rounded-[4px] text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="crm-custom-webhook-secret" className="text-xs">
                        Webhook Secret (optional)
                      </Label>
                      <Input
                        id="crm-custom-webhook-secret"
                        type="password"
                        value={customWebhookSecret}
                        onChange={(e) => setCustomWebhookSecret(e.target.value)}
                        placeholder="Leave blank to keep existing"
                        className="h-9 rounded-[4px] text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 text-xs">
                    <div className="flex items-center gap-2">
                      <Switch checked={customIsEnabled} onCheckedChange={setCustomIsEnabled} />
                      <span>Enable integration</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch checked={customSandboxMode} onCheckedChange={setCustomSandboxMode} />
                      <span>Sandbox mode</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-[4px] text-xs"
                      onClick={() => setShowCustomForm(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs"
                      onClick={() => void handleSaveCustomConnection()}
                      disabled={orgAction !== null}
                    >
                      {orgAction === 'save-custom' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      <span>Save Custom Connection</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Platform Administration Section (System Admins Only) */}
      {isSystemAdmin && (
        <div className="space-y-4 border-t border-border pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                <h3 className="text-sm font-semibold">Platform CustomerMates Administration</h3>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configure the shared single-instance CustomerMates server and provision workspaces
                for organizations that do not have a connection yet.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px] gap-1.5 text-xs"
                onClick={() => {
                  void loadPlatformConfig();
                  void loadPlatformOrganizations();
                }}
                disabled={platformLoading || platformAction !== null}
              >
                <RefreshCw className={cn('size-3.5', platformLoading && 'animate-spin')} />
                <span>Refresh</span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="rounded-[4px] gap-1.5 text-xs"
                onClick={() => void handleProvisionMissing()}
                disabled={
                  platformAction !== null ||
                  !platformConfig?.configured ||
                  !platformConfig?.isEnabled
                }
              >
                {platformAction === 'batch' ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Layers className="size-3.5" />
                )}
                <span>Provision Missing Workspaces</span>
              </Button>
            </div>
          </div>

          {platformError && (
            <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{platformError}</span>
            </div>
          )}

          {platformConfig && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                { label: 'Total Orgs', value: platformConfig.stats.totalOrganizations },
                { label: 'Provisioned', value: platformConfig.stats.provisionedManagedCount },
                { label: 'Missing', value: platformConfig.stats.unprovisionedCount },
                { label: 'Pending', value: platformConfig.stats.pendingManagedCount },
                { label: 'Failed', value: platformConfig.stats.failedManagedCount },
                { label: 'Custom', value: platformConfig.stats.customOverrideCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[4px] border border-border bg-surface-subtle p-2.5"
                >
                  <div className="text-[11px] text-muted-foreground">{stat.label}</div>
                  <div className="mt-0.5 font-mono text-base font-semibold">{stat.value}</div>
                </div>
              ))}
            </div>
          )}

          {batchSummary && (
            <div
              className={cn(
                'rounded-[6px] border px-3.5 py-2.5 text-xs space-y-1',
                batchSummary.failedCount === 0
                  ? 'border-status-success/30 bg-status-success-bg text-status-success-fg'
                  : 'border-status-warning/30 bg-status-warning-bg text-status-warning-fg',
              )}
            >
              <div className="font-medium">
                Batch run complete: {batchSummary.provisionedCount} provisioned,{' '}
                {batchSummary.failedCount} failed (out of {batchSummary.totalCandidates}{' '}
                candidates).
              </div>
            </div>
          )}

          <div className="rounded-[6px] border border-border bg-surface-subtle p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold">Shared Instance Configuration</div>
              {platformConfig && (
                <span className="text-[11px] text-muted-foreground font-mono">
                  source: {platformConfig.source}
                  {platformConfig.provisioningApiKeyMasked
                    ? ` · key: ${platformConfig.provisioningApiKeyMasked}`
                    : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="plat-crm-base-url" className="text-xs">
                  CustomerMates Base URL
                </Label>
                <Input
                  id="plat-crm-base-url"
                  value={platBaseUrl}
                  onChange={(e) => setPlatBaseUrl(e.target.value)}
                  placeholder="https://crm.scace.io"
                  className="h-9 rounded-[4px] text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plat-crm-api-key" className="text-xs">
                  Provisioning API Key (leave blank to keep existing)
                </Label>
                <Input
                  id="plat-crm-api-key"
                  type="password"
                  value={platApiKey}
                  onChange={(e) => setPlatApiKey(e.target.value)}
                  placeholder="Rotate key..."
                  className="h-9 rounded-[4px] text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plat-crm-webhook-secret" className="text-xs">
                  Webhook Secret (leave blank to keep existing)
                </Label>
                <Input
                  id="plat-crm-webhook-secret"
                  type="password"
                  value={platWebhookSecret}
                  onChange={(e) => setPlatWebhookSecret(e.target.value)}
                  placeholder="Rotate secret..."
                  className="h-9 rounded-[4px] text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plat-crm-slug-prefix" className="text-xs">
                  Workspace Slug Prefix
                </Label>
                <Input
                  id="plat-crm-slug-prefix"
                  value={platSlugPrefix}
                  onChange={(e) => setPlatSlugPrefix(e.target.value)}
                  placeholder="scace-"
                  className="h-9 rounded-[4px] text-xs font-mono"
                />
              </div>
              <div className="flex flex-col justify-end gap-2 text-xs pb-1">
                <div className="flex items-center gap-2">
                  <Switch checked={platIsEnabled} onCheckedChange={setPlatIsEnabled} />
                  <span>Enable platform CustomerMates</span>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={platAutoProvision} onCheckedChange={setPlatAutoProvision} />
                  <span>Auto-provision on organization creation</span>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={platSandboxMode} onCheckedChange={setPlatSandboxMode} />
                  <span>Default sandbox mode</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="text-[11px] text-muted-foreground">
                Last probe: {formatDateTime(platformConfig?.lastTestedAt)}
                {platformConfig?.lastTestStatus ? ` (${platformConfig.lastTestStatus})` : ''}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] gap-1.5 text-xs"
                  onClick={() => void handleTestPlatform()}
                  disabled={platformAction !== null || !platformConfig?.configured}
                >
                  {platformAction === 'test' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Activity className="size-3.5" />
                  )}
                  <span>Test Platform Connection</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="rounded-[4px] gap-1.5 text-xs"
                  onClick={() => void handleSavePlatformConfig()}
                  disabled={platformAction !== null}
                >
                  {platformAction === 'save' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  <span>Save Platform Config</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Organization Provisioning Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold">Organization Provisioning Status</h4>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={orgSearch}
                    onChange={(e) => setOrgSearch(e.target.value)}
                    placeholder="Search organization..."
                    className="h-8 w-48 pl-8 rounded-[4px] text-xs"
                  />
                </div>
                <Select value={orgStatusFilter} onValueChange={(v) => v && setOrgStatusFilter(v)}>
                  <SelectTrigger className="h-8 w-40 rounded-[4px] text-xs">
                    <SelectValue>
                      {
                        (
                          {
                            ALL: 'All Statuses',
                            NOT_PROVISIONED: 'Not Provisioned',
                            FAILED: 'Failed',
                            PENDING: 'Pending',
                            PROVISIONED: 'Provisioned',
                          } as Record<string, string>
                        )[orgStatusFilter]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="NOT_PROVISIONED">Not Provisioned</SelectItem>
                    <SelectItem value="FAILED">Failed</SelectItem>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="PROVISIONED">Provisioned</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[6px] border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-subtle text-[11px] font-medium text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Organization</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Workspace</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {orgListLoading && orgRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                        <Loader2 className="size-4 animate-spin inline mr-2" />
                        Loading organizations...
                      </td>
                    </tr>
                  ) : orgRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                        No organizations match the current filter.
                      </td>
                    </tr>
                  ) : (
                    orgRows.map((row) => {
                      const isRowCustom = row.connectionMode === 'CUSTOM_OVERRIDE';
                      const isBusy = provisioningOrgId === row.organizationId;
                      return (
                        <tr key={row.organizationId} className="hover:bg-surface-subtle/50">
                          <td className="px-3 py-2">
                            <div className="font-medium">{row.organizationName}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {row.organizationSlug}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <StatusBadge status={row.provisioningStatus} />
                            {row.lastProvisionError && (
                              <div className="mt-1 text-[10px] text-status-error-fg max-w-xs truncate">
                                {row.lastProvisionError}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-muted-foreground">
                            {isRowCustom ? 'Custom Override' : 'Platform-Managed'}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px]">
                            {row.workspaceId || row.externalWorkspaceSlug || '—'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant={
                                row.provisioningStatus === 'PROVISIONED' ? 'outline' : 'default'
                              }
                              className="rounded-[4px] gap-1 text-[11px]"
                              disabled={
                                isBusy ||
                                isRowCustom ||
                                !platformConfig?.configured ||
                                !platformConfig?.isEnabled
                              }
                              title={
                                isRowCustom ? 'Organization uses a custom override' : undefined
                              }
                              onClick={() => void handleProvisionSingleOrg(row)}
                            >
                              {isBusy ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <PlugZap className="size-3" />
                              )}
                              <span>
                                {row.provisioningStatus === 'FAILED'
                                  ? 'Retry'
                                  : row.provisioningStatus === 'PROVISIONED'
                                    ? 'Re-provision'
                                    : 'Provision'}
                              </span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {orgNextCursor && (
              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] text-xs"
                  onClick={() =>
                    void loadPlatformOrganizations({ cursor: orgNextCursor, append: true })
                  }
                  disabled={orgListLoading}
                >
                  {orgListLoading ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                  Load More Organizations
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
