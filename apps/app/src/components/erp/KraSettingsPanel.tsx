import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Switch } from '@scace/ui/switch';
import { Link } from '@tanstack/react-router';
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { type AuthSession, createAuthenticatedScaceClient } from '@/lib/auth';
import {
  type BillingPlanKraRow,
  fetchOrgKraConfig,
  fetchPlatformKraConfig,
  formatKraProviderLabel,
  getApiErrorMessage,
  initializeKraDevice,
  KRA_PIN_REGEX,
  KRA_PROVIDER_OPTIONS,
  type KraAvailabilityMode,
  type KraEnvironment,
  type KraFailureMode,
  type KraProviderType,
  listPlatformKraOrganizations,
  listPlatformKraPlans,
  type OrganizationKraStatus,
  type PlatformKraConfigStatus,
  type PlatformKraOrganizationRow,
  setPlatformOrgKraOverride,
  setPlatformPlanKraFeature,
  upsertOrgKraBranches,
  upsertOrgKraConfig,
  upsertPlatformKraConfig,
} from '@/lib/kra-api';
import { hasErpPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export interface KraSettingsPanelProps {
  session: AuthSession | null;
  organizationId?: string;
}

interface LocationOption {
  id: string;
  name: string;
  code: string;
  type: string;
}

interface EditableBranchRow {
  locationId: string | null;
  branchId: string;
  branchName: string;
  deviceSerialNumber: string;
  cmcKey: string;
  maskedCmcKey: string | null;
  sdcId: string | null;
  mrcNo: string | null;
  isInitialized: boolean;
}

export function KraSettingsPanel({ session, organizationId }: KraSettingsPanelProps) {
  const canReadKra = hasErpPermission(session, { kra: ['read'] });
  const canConfigureKra = hasErpPermission(session, { kra: ['configure'] });
  const isSystemAdmin = Boolean(session?.user?.isSystemAdmin);

  // Organization KRA config state
  const [orgLoading, setOrgLoading] = React.useState(false);
  const [orgError, setOrgError] = React.useState<string | null>(null);
  const [orgStatus, setOrgStatus] = React.useState<OrganizationKraStatus | null>(null);
  const [locations, setLocations] = React.useState<LocationOption[]>([]);
  const [orgAction, setOrgAction] = React.useState<string | null>(null);

  const [isEnabled, setIsEnabled] = React.useState(false);
  const [provider, setProvider] = React.useState<KraProviderType>('DIRECT_ETIMS');
  const [environment, setEnvironment] = React.useState<KraEnvironment>('SANDBOX');
  const [failureMode, setFailureMode] = React.useState<KraFailureMode>('ASYNC_RETRY');
  const [autoSyncItems, setAutoSyncItems] = React.useState(true);
  const [autoSyncStock, setAutoSyncStock] = React.useState(true);
  const [kraPin, setKraPin] = React.useState('');
  const [taxpayerName, setTaxpayerName] = React.useState('');
  const [defaultBranchId, setDefaultBranchId] = React.useState('00');
  const [deviceSerialNumber, setDeviceSerialNumber] = React.useState('');
  const [cmcKey, setCmcKey] = React.useState('');
  const [apiKey, setApiKey] = React.useState('');
  const [apiSecret, setApiSecret] = React.useState('');
  const [customEndpointUrl, setCustomEndpointUrl] = React.useState('');
  const [customWebhookSecret, setCustomWebhookSecret] = React.useState('');
  const [branchRows, setBranchRows] = React.useState<EditableBranchRow[]>([]);

  // System Admin state
  const [platLoading, setPlatLoading] = React.useState(false);
  const [platError, setPlatError] = React.useState<string | null>(null);
  const [platConfig, setPlatConfig] = React.useState<PlatformKraConfigStatus | null>(null);
  const [platAction, setPlatAction] = React.useState<string | null>(null);
  const [platAvailabilityMode, setPlatAvailabilityMode] =
    React.useState<KraAvailabilityMode>('PLAN_GATED');
  const [platAllowedProviders, setPlatAllowedProviders] = React.useState<KraProviderType[]>([
    'DIRECT_ETIMS',
    'DIGITAX',
    'CUSTOM_REST',
  ]);
  const [platDefaultProvider, setPlatDefaultProvider] =
    React.useState<KraProviderType>('DIRECT_ETIMS');
  const [platDefaultEnv, setPlatDefaultEnv] = React.useState<KraEnvironment>('SANDBOX');
  const [platAllowOrgCustomRest, setPlatAllowOrgCustomRest] = React.useState(true);
  const [platApiKey, setPlatApiKey] = React.useState('');
  const [platEtimsBaseUrl, setPlatEtimsBaseUrl] = React.useState('');
  const [platDigitaxBaseUrl, setPlatDigitaxBaseUrl] = React.useState('');
  const [platCustomRestUrl, setPlatCustomRestUrl] = React.useState('');

  const [plans, setPlans] = React.useState<BillingPlanKraRow[]>([]);
  const [togglingPlanId, setTogglingPlanId] = React.useState<string | null>(null);

  const [orgRows, setOrgRows] = React.useState<PlatformKraOrganizationRow[]>([]);
  const [orgListLoading, setOrgListLoading] = React.useState(false);
  const [orgNextCursor, setOrgNextCursor] = React.useState<string | null>(null);
  const [orgSearch, setOrgSearch] = React.useState('');
  const [updatingOverrideOrgId, setUpdatingOverrideOrgId] = React.useState<string | null>(null);

  const hydrateOrgForm = React.useCallback((status: OrganizationKraStatus) => {
    const cfg = status.config;
    setIsEnabled(Boolean(cfg?.isEnabled));
    setProvider(cfg?.provider ?? status.entitlement.defaultProvider ?? 'DIRECT_ETIMS');
    setEnvironment(cfg?.environment ?? status.entitlement.defaultEnvironment ?? 'SANDBOX');
    setFailureMode(cfg?.failureMode ?? 'ASYNC_RETRY');
    setAutoSyncItems(cfg ? cfg.autoSyncItems : true);
    setAutoSyncStock(cfg ? cfg.autoSyncStock : true);
    setKraPin(cfg?.kraPin ?? '');
    setTaxpayerName(cfg?.taxpayerName ?? '');
    setDefaultBranchId(cfg?.defaultBranchId ?? '00');
    setDeviceSerialNumber(cfg?.deviceSerialNumber ?? '');
    setCmcKey('');
    setApiKey('');
    setApiSecret('');
    setCustomEndpointUrl(cfg?.customEndpointUrl ?? '');
    setCustomWebhookSecret('');
    setBranchRows(
      (status.branches ?? []).map((b) => ({
        locationId: b.locationId,
        branchId: b.branchId,
        branchName: b.branchName ?? '',
        deviceSerialNumber: b.deviceSerialNumber ?? '',
        cmcKey: '',
        maskedCmcKey: b.maskedCmcKey,
        sdcId: b.sdcId,
        mrcNo: b.mrcNo,
        isInitialized: b.isInitialized,
      })),
    );
  }, []);

  const hydratePlatformForm = React.useCallback((cfg: PlatformKraConfigStatus) => {
    setPlatAvailabilityMode(cfg.availabilityMode);
    setPlatAllowedProviders(cfg.allowedProviders);
    setPlatDefaultProvider(cfg.defaultProvider);
    setPlatDefaultEnv(cfg.defaultEnvironment);
    setPlatAllowOrgCustomRest(cfg.allowOrgCustomRest);
    setPlatApiKey('');
    setPlatEtimsBaseUrl(cfg.platformEtimsBaseUrl ?? '');
    setPlatDigitaxBaseUrl(cfg.platformDigitaxBaseUrl ?? '');
    setPlatCustomRestUrl(cfg.platformCustomRestUrl ?? '');
  }, []);

  const loadOrgStatus = React.useCallback(async () => {
    if (!session || !canReadKra || !organizationId) return;
    setOrgLoading(true);
    setOrgError(null);
    try {
      const sdk = createAuthenticatedScaceClient(session);
      const [status, locRes] = await Promise.all([
        fetchOrgKraConfig(session, organizationId),
        sdk.locations.listLocations({ limit: 100 }).catch(() => ({ items: [] })),
      ]);
      setOrgStatus(status);
      hydrateOrgForm(status);
      setLocations(
        (locRes.items ?? []).map((l) => ({
          id: l.id,
          name: l.name,
          code: l.code,
          type: String(l.type),
        })),
      );
    } catch (err) {
      setOrgError(getApiErrorMessage(err, 'Unable to load KRA eTIMS configuration.'));
    } finally {
      setOrgLoading(false);
    }
  }, [session, canReadKra, organizationId, hydrateOrgForm]);

  const loadPlatformData = React.useCallback(async () => {
    if (!session || !isSystemAdmin) return;
    setPlatLoading(true);
    setPlatError(null);
    try {
      const [cfg, planList] = await Promise.all([
        fetchPlatformKraConfig(session),
        listPlatformKraPlans(session),
      ]);
      setPlatConfig(cfg);
      hydratePlatformForm(cfg);
      setPlans(planList);
    } catch (err) {
      setPlatError(getApiErrorMessage(err, 'Unable to load system KRA platform settings.'));
    } finally {
      setPlatLoading(false);
    }
  }, [session, isSystemAdmin, hydratePlatformForm]);

  const loadPlatformOrganizations = React.useCallback(
    async (opts?: { cursor?: string; append?: boolean }) => {
      if (!session || !isSystemAdmin) return;
      setOrgListLoading(true);
      try {
        const page = await listPlatformKraOrganizations(session, {
          search: orgSearch,
          limit: 25,
          cursor: opts?.cursor,
        });
        setOrgRows((prev) => (opts?.append ? [...prev, ...page.items] : page.items));
        setOrgNextCursor(page.nextCursor);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Unable to load organization KRA entitlement list.'));
      } finally {
        setOrgListLoading(false);
      }
    },
    [session, isSystemAdmin, orgSearch],
  );

  React.useEffect(() => {
    void loadOrgStatus();
  }, [loadOrgStatus]);

  React.useEffect(() => {
    if (isSystemAdmin) {
      void loadPlatformData();
    }
  }, [isSystemAdmin, loadPlatformData]);

  React.useEffect(() => {
    if (!isSystemAdmin) return;
    const handle = window.setTimeout(() => {
      void loadPlatformOrganizations();
    }, 200);
    return () => window.clearTimeout(handle);
  }, [isSystemAdmin, loadPlatformOrganizations]);

  const normalizedPin = kraPin.trim().toUpperCase();
  const pinValid = normalizedPin.length === 0 || KRA_PIN_REGEX.test(normalizedPin);
  const entitlement = orgStatus?.entitlement;
  const allowedProviders = entitlement?.allowedProviders ?? [
    'DIRECT_ETIMS',
    'DIGITAX',
    'CUSTOM_REST',
  ];

  const handleSaveOrgConfig = async () => {
    if (!session || !canConfigureKra) return;
    if (normalizedPin && !KRA_PIN_REGEX.test(normalizedPin)) {
      toast.error(
        'KRA PIN must match Kenya Revenue Authority format (e.g. P051234567X or A001234567Z).',
      );
      return;
    }
    if (isEnabled && !normalizedPin) {
      toast.error('Enter your organization KRA PIN before enabling eTIMS compliance.');
      return;
    }
    setOrgAction('save');
    try {
      const updated = await upsertOrgKraConfig(
        session,
        {
          isEnabled,
          provider,
          environment,
          failureMode,
          autoSyncItems,
          autoSyncStock,
          kraPin: normalizedPin || null,
          taxpayerName: taxpayerName.trim() || null,
          defaultBranchId: defaultBranchId.trim() || '00',
          deviceSerialNumber: deviceSerialNumber.trim() || null,
          ...(cmcKey.trim() ? { cmcKey: cmcKey.trim() } : {}),
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
          ...(apiSecret.trim() ? { apiSecret: apiSecret.trim() } : {}),
          customEndpointUrl: customEndpointUrl.trim() || null,
          ...(customWebhookSecret.trim()
            ? { customWebhookSecret: customWebhookSecret.trim() }
            : {}),
        },
        organizationId,
      );
      setOrgStatus(updated);
      hydrateOrgForm(updated);
      toast.success('KRA organization compliance configuration saved.');
      if (isSystemAdmin) {
        void loadPlatformOrganizations();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save KRA configuration.'));
    } finally {
      setOrgAction(null);
    }
  };

  const handleSaveBranches = async () => {
    if (!session || !canConfigureKra || branchRows.length === 0) return;
    setOrgAction('branches');
    try {
      const updated = await upsertOrgKraBranches(
        session,
        branchRows.map((row) => ({
          locationId: row.locationId || null,
          branchId: row.branchId.trim().padStart(2, '0'),
          branchName: row.branchName.trim() || null,
          deviceSerialNumber: row.deviceSerialNumber.trim() || null,
          ...(row.cmcKey.trim() ? { cmcKey: row.cmcKey.trim() } : {}),
        })),
        organizationId,
      );
      setOrgStatus(updated);
      hydrateOrgForm(updated);
      toast.success('KRA branch unit mappings saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save branch unit mappings.'));
    } finally {
      setOrgAction(null);
    }
  };

  const handleInitAndTest = async () => {
    if (!session || !canConfigureKra) return;
    setOrgAction('test');
    try {
      const res = await initializeKraDevice(
        session,
        defaultBranchId.trim() || undefined,
        organizationId,
      );
      toast.success(
        `${res.detail} (${res.mode.toUpperCase()} · Branch ${res.branchId}${res.sdcId ? ` · SDC ${res.sdcId}` : ''})`,
      );
      await loadOrgStatus();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'KRA connection test & initialization failed.'));
      await loadOrgStatus();
    } finally {
      setOrgAction(null);
    }
  };

  const handleSavePlatformConfig = async () => {
    if (!session || !isSystemAdmin) return;
    if (platAllowedProviders.length === 0) {
      toast.error('Select at least one enabled KRA provider.');
      return;
    }
    setPlatAction('save');
    try {
      const updated = await upsertPlatformKraConfig(session, {
        availabilityMode: platAvailabilityMode,
        allowedProviders: platAllowedProviders,
        defaultProvider: platAllowedProviders.includes(platDefaultProvider)
          ? platDefaultProvider
          : platAllowedProviders[0],
        defaultEnvironment: platDefaultEnv,
        allowOrgCustomRest: platAllowOrgCustomRest,
        ...(platApiKey.trim() ? { platformApiKey: platApiKey.trim() } : {}),
        platformEtimsBaseUrl: platEtimsBaseUrl.trim() || null,
        platformDigitaxBaseUrl: platDigitaxBaseUrl.trim() || null,
        platformCustomRestUrl: platCustomRestUrl.trim() || null,
      });
      setPlatConfig(updated);
      hydratePlatformForm(updated);
      toast.success('Platform KRA availability & provider policy updated.');
      await Promise.all([loadOrgStatus(), loadPlatformOrganizations()]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save platform KRA policy.'));
    } finally {
      setPlatAction(null);
    }
  };

  const handleTogglePlanKra = async (plan: BillingPlanKraRow, enabled: boolean) => {
    if (!session || !isSystemAdmin) return;
    setTogglingPlanId(plan.id);
    try {
      const updatedPlans = await setPlatformPlanKraFeature(session, plan.id, enabled);
      setPlans(updatedPlans);
      toast.success(`${plan.name}: KRA compliance ${enabled ? 'enabled' : 'disabled'}.`);
      await Promise.all([loadOrgStatus(), loadPlatformOrganizations()]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update billing plan KRA entitlement.'));
    } finally {
      setTogglingPlanId(null);
    }
  };

  const handleSetOrgOverride = async (orgId: string, mode: 'DEFAULT' | 'ALLOW' | 'BLOCK') => {
    if (!session || !isSystemAdmin) return;
    const kraCompliance = mode === 'DEFAULT' ? null : mode === 'ALLOW';
    setUpdatingOverrideOrgId(orgId);
    try {
      await setPlatformOrgKraOverride(
        session,
        orgId,
        kraCompliance,
        mode === 'DEFAULT'
          ? 'Cleared explicit KRA override'
          : mode === 'ALLOW'
            ? 'Explicitly granted KRA compliance access by system admin'
            : 'Explicitly restricted KRA compliance access by system admin',
      );
      toast.success('Updated organization KRA entitlement.');
      await Promise.all([loadOrgStatus(), loadPlatformOrganizations()]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update organization override.'));
    } finally {
      setUpdatingOverrideOrgId(null);
    }
  };

  const addBranchRow = () => {
    const usedIds = new Set(branchRows.map((b) => b.branchId));
    let nextNum = branchRows.length;
    while (usedIds.has(String(nextNum).padStart(2, '0')) && nextNum < 99) {
      nextNum += 1;
    }
    setBranchRows((prev) => [
      ...prev,
      {
        locationId: null,
        branchId: String(nextNum).padStart(2, '0'),
        branchName: `Branch ${String(nextNum).padStart(2, '0')}`,
        deviceSerialNumber: '',
        cmcKey: '',
        maskedCmcKey: null,
        sdcId: null,
        mrcNo: null,
        isInitialized: false,
      },
    ]);
  };

  const togglePlatProvider = (prov: KraProviderType, checked: boolean) => {
    setPlatAllowedProviders((prev) => {
      if (checked) {
        return prev.includes(prov) ? prev : [...prev, prov];
      }
      return prev.filter((p) => p !== prov);
    });
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Organization KRA eTIMS Setup */}
      {canReadKra && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-sm font-semibold">KRA eTIMS Tax Compliance</h3>
                {orgStatus?.config?.isEnabled ? (
                  <StatusBadge label="Active" />
                ) : (
                  <StatusBadge label="Disabled" tone="neutral" />
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Two-layer compliance opt-in: system admins control plan/platform availability, and
                organization admins configure KRA PIN, provider credentials, and branch units.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px] gap-1.5 text-xs"
                onClick={() => void loadOrgStatus()}
                disabled={orgLoading || orgAction !== null}
              >
                <RefreshCw className={cn('size-3.5', orgLoading && 'animate-spin')} />
                <span>Refresh</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px] gap-1.5 text-xs"
                render={<Link to="/compliance" />}
              >
                <span>Open KRA Ledger</span>
                <ExternalLink className="size-3" />
              </Button>
            </div>
          </div>

          {orgError && (
            <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{orgError}</span>
            </div>
          )}

          {/* Layer 1 Entitlement Banner */}
          {entitlement && (
            <div
              className={cn(
                'rounded-[6px] border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3',
                entitlement.platformAllowed
                  ? 'border-status-success/30 bg-status-success-bg/50'
                  : 'border-status-warning/40 bg-status-warning-bg/50',
              )}
            >
              <div className="flex items-start gap-2.5">
                {entitlement.platformAllowed ? (
                  <CheckCircle2 className="size-4 text-status-success-fg shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="size-4 text-status-warning-fg shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="font-semibold text-foreground">
                    {entitlement.platformAllowed
                      ? 'Platform Entitlement Granted'
                      : 'Platform Entitlement Required'}
                  </div>
                  <p className="text-muted-foreground">
                    {entitlement.platformAllowed
                      ? `Mode: ${entitlement.availabilityMode === 'ALL_ORGS' ? 'Available to all organizations' : `Plan-gated (${entitlement.planName})`} · Allowed providers: ${entitlement.allowedProviders.map(formatKraProviderLabel).join(', ')}`
                      : entitlement.reason}
                  </p>
                </div>
              </div>
              {orgStatus && (
                <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums text-muted-foreground">
                  <span>Fiscalized: {orgStatus.stats.fiscalized}</span>
                  <span>Queued: {orgStatus.stats.pending}</span>
                  <span>Failed: {orgStatus.stats.failed}</span>
                </div>
              )}
            </div>
          )}

          {/* Primary Configuration Card */}
          <div className="rounded-[6px] border border-border bg-surface-subtle p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Enable KRA Compliance for This Organization
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Fiscalizes issued invoices, POS receipts, void/refund credit notes, and stock
                  movements using your configured provider.
                </p>
              </div>
              <Switch
                checked={isEnabled}
                disabled={!canConfigureKra || (!entitlement?.platformAllowed && !isEnabled)}
                onCheckedChange={setIsEnabled}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kra-pin" className="text-xs">
                  Taxpayer KRA PIN
                </Label>
                <Input
                  id="kra-pin"
                  value={kraPin}
                  disabled={!canConfigureKra}
                  onChange={(e) => setKraPin(e.target.value.toUpperCase())}
                  placeholder="P051234567X"
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs uppercase',
                    !pinValid && 'border-destructive focus-visible:ring-destructive/30',
                  )}
                />
                {!pinValid ? (
                  <p className="text-[11px] text-status-error-fg">
                    Format: A or P + 9 digits + letter (e.g. P051234567X)
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="kra-taxpayer-name" className="text-xs">
                  Registered Taxpayer Name
                </Label>
                <Input
                  id="kra-taxpayer-name"
                  value={taxpayerName}
                  disabled={!canConfigureKra}
                  onChange={(e) => setTaxpayerName(e.target.value)}
                  placeholder="Legal entity name"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="kra-provider" className="text-xs">
                  Tax Integration Provider
                </Label>
                <Select
                  value={provider}
                  disabled={!canConfigureKra}
                  onValueChange={(v) => v && setProvider(v as KraProviderType)}
                >
                  <SelectTrigger id="kra-provider" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>{formatKraProviderLabel(provider)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {KRA_PROVIDER_OPTIONS.filter((opt) => allowedProviders.includes(opt.value)).map(
                      (opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="kra-env" className="text-xs">
                  Target Environment
                </Label>
                <Select
                  value={environment}
                  disabled={!canConfigureKra}
                  onValueChange={(v) => v && setEnvironment(v as KraEnvironment)}
                >
                  <SelectTrigger id="kra-env" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {
                        (
                          {
                            SANDBOX: 'Sandbox (Verification / UAT)',
                            PRODUCTION: 'Production (Live KRA eTIMS)',
                          } as Record<string, string>
                        )[environment]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SANDBOX">Sandbox (Verification / UAT)</SelectItem>
                    <SelectItem value="PRODUCTION">Production (Live KRA eTIMS)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="kra-failure-mode" className="text-xs">
                  Outage Failure Mode
                </Label>
                <Select
                  value={failureMode}
                  disabled={!canConfigureKra}
                  onValueChange={(v) => v && setFailureMode(v as KraFailureMode)}
                >
                  <SelectTrigger id="kra-failure-mode" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>
                      {
                        (
                          {
                            ASYNC_RETRY: 'Async Queue & Retry (Keep POS/Invoices Flowing)',
                            STRICT_BLOCK: 'Strict Block (Require Immediate CU Signature)',
                          } as Record<string, string>
                        )[failureMode]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ASYNC_RETRY">
                      Async Queue &amp; Retry (Keep POS/Invoices Flowing)
                    </SelectItem>
                    <SelectItem value="STRICT_BLOCK">
                      Strict Block (Require Immediate CU Signature)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="kra-default-branch" className="text-xs">
                    Default bhfId
                  </Label>
                  <Input
                    id="kra-default-branch"
                    value={defaultBranchId}
                    disabled={!canConfigureKra}
                    onChange={(e) => setDefaultBranchId(e.target.value)}
                    placeholder="00"
                    maxLength={4}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kra-device-serial" className="text-xs">
                    Device Serial (dvcSrlNo)
                  </Label>
                  <Input
                    id="kra-device-serial"
                    value={deviceSerialNumber}
                    disabled={!canConfigureKra}
                    onChange={(e) => setDeviceSerialNumber(e.target.value)}
                    placeholder="Auto if empty"
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Credentials section contextualized to selected provider */}
            <div className="pt-3 border-t border-border space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Provider Credentials (Encrypted at Rest · Leave Blank to Preserve Existing)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {provider === 'DIRECT_ETIMS' && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="kra-cmc-key" className="text-xs">
                        CMC Key{' '}
                        {orgStatus?.config?.maskedCmcKey ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({orgStatus.config.maskedCmcKey})
                          </span>
                        ) : null}
                      </Label>
                      <Input
                        id="kra-cmc-key"
                        type="password"
                        value={cmcKey}
                        disabled={!canConfigureKra}
                        onChange={(e) => setCmcKey(e.target.value)}
                        placeholder={
                          orgStatus?.config?.hasCmcKey
                            ? 'Leave blank to keep stored CMC key'
                            : 'eTIMS Communication Key'
                        }
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="kra-api-key" className="text-xs">
                        Gateway Client ID / Key{' '}
                        {orgStatus?.config?.maskedApiKey ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({orgStatus.config.maskedApiKey})
                          </span>
                        ) : null}
                      </Label>
                      <Input
                        id="kra-api-key"
                        type="password"
                        value={apiKey}
                        disabled={!canConfigureKra}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="Optional OAuth client key"
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="kra-api-secret" className="text-xs">
                        Gateway Client Secret{' '}
                        {orgStatus?.config?.maskedApiSecret ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({orgStatus.config.maskedApiSecret})
                          </span>
                        ) : null}
                      </Label>
                      <Input
                        id="kra-api-secret"
                        type="password"
                        value={apiSecret}
                        disabled={!canConfigureKra}
                        onChange={(e) => setApiSecret(e.target.value)}
                        placeholder="Optional OAuth secret"
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                  </>
                )}

                {provider === 'DIGITAX' && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="kra-digitax-key" className="text-xs">
                        DigiTax API Key{' '}
                        {orgStatus?.config?.maskedApiKey ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({orgStatus.config.maskedApiKey})
                          </span>
                        ) : null}
                      </Label>
                      <Input
                        id="kra-digitax-key"
                        type="password"
                        value={apiKey}
                        disabled={!canConfigureKra}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="Uses platform key if blank"
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="kra-digitax-secret" className="text-xs">
                        DigiTax API Secret{' '}
                        {orgStatus?.config?.maskedApiSecret ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({orgStatus.config.maskedApiSecret})
                          </span>
                        ) : null}
                      </Label>
                      <Input
                        id="kra-digitax-secret"
                        type="password"
                        value={apiSecret}
                        disabled={!canConfigureKra}
                        onChange={(e) => setApiSecret(e.target.value)}
                        placeholder="Optional bearer secret"
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                  </>
                )}

                {provider === 'CUSTOM_REST' && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="kra-custom-url" className="text-xs">
                        Custom Tax Middleware Endpoint URL (HTTPS in Production)
                      </Label>
                      <Input
                        id="kra-custom-url"
                        value={customEndpointUrl}
                        disabled={!canConfigureKra}
                        onChange={(e) => setCustomEndpointUrl(e.target.value)}
                        placeholder="https://tax-proxy.example.com/kra"
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="kra-custom-hmac" className="text-xs">
                        HMAC Signing Secret{' '}
                        {orgStatus?.config?.maskedCustomWebhookSecret ? (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({orgStatus.config.maskedCustomWebhookSecret})
                          </span>
                        ) : null}
                      </Label>
                      <Input
                        id="kra-custom-hmac"
                        type="password"
                        value={customWebhookSecret}
                        disabled={!canConfigureKra}
                        onChange={(e) => setCustomWebhookSecret(e.target.value)}
                        placeholder="X-Scace-Kra-Signature-256 secret"
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="kra-custom-apikey" className="text-xs">
                        Bearer API Key (Optional)
                      </Label>
                      <Input
                        id="kra-custom-apikey"
                        type="password"
                        value={apiKey}
                        disabled={!canConfigureKra}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="Authorization Bearer token"
                        className="h-9 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={autoSyncItems}
                    disabled={!canConfigureKra}
                    onCheckedChange={setAutoSyncItems}
                  />
                  <span>Auto-sync catalog items to KRA on publish</span>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={autoSyncStock}
                    disabled={!canConfigureKra}
                    onCheckedChange={setAutoSyncStock}
                  />
                  <span>Auto-report stock movements &amp; GRNs</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canConfigureKra && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs"
                      disabled={orgAction !== null || !orgStatus?.config?.kraPin}
                      onClick={() => void handleInitAndTest()}
                    >
                      {orgAction === 'test' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Activity className="size-3.5" />
                      )}
                      <span>Initialize &amp; Test Connection</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs"
                      disabled={orgAction !== null}
                      onClick={() => void handleSaveOrgConfig()}
                    >
                      {orgAction === 'save' ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      <span>Save KRA Configuration</span>
                    </Button>
                  </>
                )}
              </div>
            </div>

            {orgStatus?.config?.lastConnectionTestAt && (
              <div className="text-[11px] text-muted-foreground border-t border-border pt-2.5 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Last check: {new Date(orgStatus.config.lastConnectionTestAt).toLocaleString()} ·{' '}
                  <strong
                    className={cn(
                      orgStatus.config.lastConnectionStatus === 'OK'
                        ? 'text-status-success-fg'
                        : 'text-status-error-fg',
                    )}
                  >
                    {orgStatus.config.lastConnectionStatus || 'Unknown'}
                  </strong>
                  {orgStatus.config.lastConnectionError
                    ? ` — ${orgStatus.config.lastConnectionError}`
                    : ''}
                </span>
                {orgStatus.config.lastInitializedAt && (
                  <span className="font-mono">
                    Initialized: {new Date(orgStatus.config.lastInitializedAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Branch Unit (bhfId) Mappings */}
          {orgStatus?.config && (
            <div className="rounded-[6px] border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-surface-subtle/60">
                <div className="flex items-center gap-2">
                  <Building2 className="size-4 text-muted-foreground" />
                  <div>
                    <h4 className="text-xs font-semibold">
                      KRA Branch Units (bhfId) &amp; SDC / MRC Mapping
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      Map Scace locations to 2-digit eTIMS branch IDs (00 = Head Office).
                    </p>
                  </div>
                </div>
                {canConfigureKra && (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="rounded-[4px] gap-1 text-xs"
                      onClick={addBranchRow}
                    >
                      <Plus className="size-3" />
                      <span>Add Branch Unit</span>
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      className="rounded-[4px] gap-1 text-xs"
                      disabled={orgAction !== null || branchRows.length === 0}
                      onClick={() => void handleSaveBranches()}
                    >
                      {orgAction === 'branches' ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Save className="size-3" />
                      )}
                      <span>Save Branches</span>
                    </Button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-subtle text-[11px] font-medium text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">bhfId</th>
                      <th className="px-3 py-2">Scace Location</th>
                      <th className="px-3 py-2">Branch Label</th>
                      <th className="px-3 py-2">Device Serial</th>
                      <th className="px-3 py-2">SDC / MRC</th>
                      <th className="px-3 py-2">CMC Override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {branchRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                          Save your KRA configuration above to create your default 00 Head Office
                          branch unit.
                        </td>
                      </tr>
                    ) : (
                      branchRows.map((row, idx) => (
                        <tr key={`${row.branchId}-${idx}`}>
                          <td className="px-3 py-2 w-24">
                            <Input
                              value={row.branchId}
                              disabled={!canConfigureKra}
                              maxLength={4}
                              onChange={(e) =>
                                setBranchRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, branchId: e.target.value } : r,
                                  ),
                                )
                              }
                              className="h-8 rounded-[4px] font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 min-w-[180px]">
                            <Select
                              value={row.locationId || '__none__'}
                              disabled={!canConfigureKra}
                              onValueChange={(val) =>
                                setBranchRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          locationId: !val || val === '__none__' ? null : val,
                                        }
                                      : r,
                                  ),
                                )
                              }
                            >
                              <SelectTrigger className="h-8 rounded-[4px] text-xs w-full">
                                <SelectValue>
                                  {row.locationId
                                    ? (locations.find((l) => l.id === row.locationId)?.name ??
                                      'Assigned')
                                    : 'Unassigned (Default)'}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">Unassigned (Fallback)</SelectItem>
                                {locations.map((loc) => (
                                  <SelectItem key={loc.id} value={loc.id}>
                                    {loc.code ? `${loc.code} — ${loc.name}` : loc.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-3 py-2 min-w-[150px]">
                            <Input
                              value={row.branchName}
                              disabled={!canConfigureKra}
                              onChange={(e) =>
                                setBranchRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, branchName: e.target.value } : r,
                                  ),
                                )
                              }
                              placeholder="Branch name"
                              className="h-8 rounded-[4px] text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 min-w-[160px]">
                            <Input
                              value={row.deviceSerialNumber}
                              disabled={!canConfigureKra}
                              onChange={(e) =>
                                setBranchRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, deviceSerialNumber: e.target.value } : r,
                                  ),
                                )
                              }
                              placeholder="Inherit org serial"
                              className="h-8 rounded-[4px] font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            {row.isInitialized
                              ? `${row.sdcId || 'SDC'} / ${row.mrcNo || 'MRC'}`
                              : 'Not initialized'}
                          </td>
                          <td className="px-3 py-2 min-w-[150px]">
                            <Input
                              type="password"
                              value={row.cmcKey}
                              disabled={!canConfigureKra}
                              onChange={(e) =>
                                setBranchRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, cmcKey: e.target.value } : r,
                                  ),
                                )
                              }
                              placeholder={
                                row.maskedCmcKey ? `Stored (${row.maskedCmcKey})` : 'Optional'
                              }
                              className="h-8 rounded-[4px] font-mono text-xs"
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section 2: System Admin Platform Policy & Plan/Org Controls */}
      {isSystemAdmin && (
        <div className="space-y-5 border-t border-border pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                <h3 className="text-sm font-semibold">
                  System Admin — Platform KRA Policy &amp; Entitlements
                </h3>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Control global availability (all organizations vs billing plan gated), restrict
                selectable tax providers enforced by server env, and override specific
                organizations.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px] gap-1.5 text-xs"
              onClick={() => {
                void loadPlatformData();
                void loadPlatformOrganizations();
              }}
              disabled={platLoading || platAction !== null}
            >
              <RefreshCw className={cn('size-3.5', platLoading && 'animate-spin')} />
              <span>Refresh Policy</span>
            </Button>
          </div>

          {platError && (
            <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-3.5 py-2.5 text-xs text-status-error-fg flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{platError}</span>
            </div>
          )}

          {platConfig && (
            <div className="rounded-[6px] border border-border bg-surface-subtle p-4 space-y-4">
              {/* Server env capabilities summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-[11px] text-muted-foreground">
                <span>
                  Server env allowed providers:{' '}
                  <strong className="font-mono text-foreground">
                    {platConfig.envConfig.enabledProviders.join(', ')}
                  </strong>{' '}
                  · Outbox worker:{' '}
                  <strong className="text-foreground">
                    {platConfig.envConfig.outboxWorkerEnabled ? 'Enabled' : 'Disabled'}
                  </strong>
                </span>
                <span className="font-mono tabular-nums">
                  Timeout {platConfig.envConfig.requestTimeoutMs}ms · Private URLs:{' '}
                  {platConfig.envConfig.allowPrivateUrls ? 'Allowed' : 'Blocked'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="plat-kra-avail" className="text-xs">
                    Platform Availability Mode
                  </Label>
                  <Select
                    value={platAvailabilityMode}
                    onValueChange={(v) => v && setPlatAvailabilityMode(v as KraAvailabilityMode)}
                  >
                    <SelectTrigger id="plat-kra-avail" className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue>
                        {
                          (
                            {
                              PLAN_GATED: 'Billing Plan Gated (+ Admin Overrides)',
                              ALL_ORGS: 'Available to All Organizations',
                            } as Record<string, string>
                          )[platAvailabilityMode]
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PLAN_GATED">
                        Billing Plan Gated (+ Admin Overrides)
                      </SelectItem>
                      <SelectItem value="ALL_ORGS">Available to All Organizations</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plat-kra-def-prov" className="text-xs">
                    Default Provider
                  </Label>
                  <Select
                    value={platDefaultProvider}
                    onValueChange={(v) => v && setPlatDefaultProvider(v as KraProviderType)}
                  >
                    <SelectTrigger
                      id="plat-kra-def-prov"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue>{formatKraProviderLabel(platDefaultProvider)}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {KRA_PROVIDER_OPTIONS.filter((opt) =>
                        platConfig.envConfig.enabledProviders.includes(opt.value),
                      ).map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plat-kra-def-env" className="text-xs">
                    Default Environment
                  </Label>
                  <Select
                    value={platDefaultEnv}
                    onValueChange={(v) => v && setPlatDefaultEnv(v as KraEnvironment)}
                  >
                    <SelectTrigger
                      id="plat-kra-def-env"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue>
                        {
                          (
                            { SANDBOX: 'Sandbox', PRODUCTION: 'Production' } as Record<
                              string,
                              string
                            >
                          )[platDefaultEnv]
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SANDBOX">Sandbox</SelectItem>
                      <SelectItem value="PRODUCTION">Production</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Enabled Tax Providers for Organizations</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {KRA_PROVIDER_OPTIONS.map((opt) => {
                    const envEnabled = platConfig.envConfig.enabledProviders.includes(opt.value);
                    const checked = platAllowedProviders.includes(opt.value) && envEnabled;
                    return (
                      <Label
                        key={opt.value}
                        className={cn(
                          'flex items-start gap-2.5 p-2.5 rounded-[4px] border text-xs',
                          envEnabled
                            ? 'bg-card border-border cursor-pointer'
                            : 'bg-muted/40 border-border opacity-60 cursor-not-allowed',
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={!envEnabled}
                          onCheckedChange={(v) => togglePlatProvider(opt.value, v === true)}
                        />
                        <div className="space-y-0.5">
                          <div className="font-medium text-foreground">{opt.label}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {envEnabled
                              ? opt.description
                              : 'Disabled in server environment variables'}
                          </div>
                        </div>
                      </Label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-border">
                <div className="space-y-1.5">
                  <Label htmlFor="plat-kra-api-key" className="text-xs">
                    Platform TSP API Key{' '}
                    {platConfig.maskedPlatformApiKey ? (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        ({platConfig.maskedPlatformApiKey})
                      </span>
                    ) : null}
                  </Label>
                  <Input
                    id="plat-kra-api-key"
                    type="password"
                    value={platApiKey}
                    onChange={(e) => setPlatApiKey(e.target.value)}
                    placeholder="Optional shared TSP key"
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plat-kra-etims-url" className="text-xs">
                    Override eTIMS Base URL
                  </Label>
                  <Input
                    id="plat-kra-etims-url"
                    value={platEtimsBaseUrl}
                    onChange={(e) => setPlatEtimsBaseUrl(e.target.value)}
                    placeholder={platConfig.envConfig.etimsSandboxUrl || 'Env default'}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plat-kra-digitax-url" className="text-xs">
                    Override DigiTax Base URL
                  </Label>
                  <Input
                    id="plat-kra-digitax-url"
                    value={platDigitaxBaseUrl}
                    onChange={(e) => setPlatDigitaxBaseUrl(e.target.value)}
                    placeholder={platConfig.envConfig.digitaxBaseUrl || 'Env default'}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plat-kra-custom-url" className="text-xs">
                    Default Custom REST URL
                  </Label>
                  <Input
                    id="plat-kra-custom-url"
                    value={platCustomRestUrl}
                    onChange={(e) => setPlatCustomRestUrl(e.target.value)}
                    placeholder={platConfig.envConfig.customRestDefaultUrl || 'Optional'}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                <div className="flex items-center gap-2 text-xs">
                  <Switch
                    checked={platAllowOrgCustomRest}
                    onCheckedChange={setPlatAllowOrgCustomRest}
                  />
                  <span>Allow organizations to supply custom REST middleware URLs</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="rounded-[4px] gap-1.5 text-xs"
                  disabled={platAction !== null}
                  onClick={() => void handleSavePlatformConfig()}
                >
                  {platAction === 'save' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  <span>Save Platform KRA Policy</span>
                </Button>
              </div>
            </div>
          )}

          {/* Billing Plans Feature Entitlements */}
          {plans.length > 0 && (
            <div className="rounded-[6px] border border-border overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-surface-subtle/60">
                <h4 className="text-xs font-semibold">Billing Plan KRA Compliance Gate</h4>
                <p className="text-[11px] text-muted-foreground">
                  Applies when Availability Mode is set to Billing Plan Gated.
                </p>
              </div>
              <div className="divide-y divide-border bg-card">
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <span className="font-semibold">{plan.name}</span>{' '}
                      <span className="font-mono text-[11px] text-muted-foreground">
                        ({plan.code})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {togglingPlanId === plan.id && (
                        <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                      )}
                      <Switch
                        checked={plan.kraCompliance}
                        disabled={togglingPlanId === plan.id}
                        onCheckedChange={(checked) => void handleTogglePlanKra(plan, checked)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Organization Adoption & Entitlement Override Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold">Organization KRA Entitlements &amp; Status</h4>
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder="Search organization..."
                  className="h-8 w-56 pl-8 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-[6px] border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-subtle text-[11px] font-medium text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Organization</th>
                    <th className="px-3 py-2">Plan</th>
                    <th className="px-3 py-2">Platform Gate</th>
                    <th className="px-3 py-2">Org Config</th>
                    <th className="px-3 py-2">Submissions</th>
                    <th className="px-3 py-2 text-right">Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {orgListLoading && orgRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                        <Loader2 className="size-4 animate-spin inline mr-2" />
                        Loading organizations...
                      </td>
                    </tr>
                  ) : orgRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                        No organizations match your search.
                      </td>
                    </tr>
                  ) : (
                    orgRows.map((row) => {
                      const overrideValue =
                        row.overrideKraCompliance === true
                          ? 'ALLOW'
                          : row.overrideKraCompliance === false
                            ? 'BLOCK'
                            : 'DEFAULT';
                      return (
                        <tr key={row.organizationId} className="hover:bg-surface-subtle/50">
                          <td className="px-3 py-2">
                            <div className="font-medium">{row.name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {row.slug}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-[11px]">{row.planName}</td>
                          <td className="px-3 py-2">
                            <StatusBadge
                              label={row.platformAllowed ? 'Allowed' : 'Blocked'}
                              tone={row.platformAllowed ? 'success' : 'neutral'}
                            />
                          </td>
                          <td className="px-3 py-2 text-[11px]">
                            {row.orgConfig ? (
                              <div className="space-y-0.5">
                                <div className="font-medium">
                                  {row.orgConfig.isEnabled ? 'Enabled' : 'Disabled'} ·{' '}
                                  {formatKraProviderLabel(row.orgConfig.provider)}
                                </div>
                                <div className="font-mono text-[10px] text-muted-foreground">
                                  {row.orgConfig.kraPin || 'No PIN'} · {row.orgConfig.environment}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">Not configured</span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] tabular-nums">
                            {row.counts.fiscalized} ok · {row.counts.pending} q ·{' '}
                            {row.counts.failed} err
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Select
                              value={overrideValue}
                              disabled={updatingOverrideOrgId === row.organizationId}
                              onValueChange={(v) =>
                                v &&
                                void handleSetOrgOverride(
                                  row.organizationId,
                                  v as 'DEFAULT' | 'ALLOW' | 'BLOCK',
                                )
                              }
                            >
                              <SelectTrigger className="h-7 w-32 ml-auto rounded-[4px] text-[11px]">
                                <SelectValue>
                                  {
                                    (
                                      {
                                        DEFAULT: 'Follow Plan',
                                        ALLOW: 'Force Allow',
                                        BLOCK: 'Force Block',
                                      } as Record<string, string>
                                    )[overrideValue]
                                  }
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="DEFAULT">Follow Plan</SelectItem>
                                <SelectItem value="ALLOW">Force Allow</SelectItem>
                                <SelectItem value="BLOCK">Force Block</SelectItem>
                              </SelectContent>
                            </Select>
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
                  disabled={orgListLoading}
                  onClick={() =>
                    void loadPlatformOrganizations({ cursor: orgNextCursor, append: true })
                  }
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
