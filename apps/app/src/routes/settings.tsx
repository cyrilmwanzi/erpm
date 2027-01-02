import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Switch } from '@scace/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { createFileRoute } from '@tanstack/react-router';
import {
  AlertCircle,
  AlertTriangle,
  Loader2,
  Lock,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Sun,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { CustomerMatesSettingsPanel } from '@/components/erp/CustomerMatesSettingsPanel';
import { DocumentTemplatesSettingsPanel } from '@/components/erp/DocumentTemplatesSettingsPanel';
import { KraSettingsPanel } from '@/components/erp/KraSettingsPanel';
import {
  type ExpiryEnforcementMode,
  fetchExpiryPolicy,
  fetchLowStockPolicy,
  updateExpiryPolicy,
  updateLowStockPolicy,
} from '@/lib/alerts-replenishment-api';
import { useAuth } from '@/lib/auth-context';
import {
  DEFAULT_DOCUMENT_SETTINGS,
  type OrganizationDocumentSettings,
} from '@/lib/document-templates';
import { normalizeSupportedCurrency, SUPPORTED_CURRENCY_OPTIONS } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { type ThemePreference, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import {
  DEFAULT_ERP_PREFS,
  fetchOrganizationSettingsData,
  getApiErrorMessage,
  saveOrganizationSettingsData,
  saveOrgOperationalPrefs,
} from '@/lib/workspace-api';
import type { SupportedCurrency } from '@/types/erp';

export const Route = createFileRoute('/settings')({
  component: WorkspaceSettingsPage,
});

const FISCAL_MONTH_OPTIONS = [
  { month: 1, label: 'January 1 (Calendar Year)' },
  { month: 2, label: 'February 1 (NRF Retail)' },
  { month: 4, label: 'April 1' },
  { month: 7, label: 'July 1' },
] as const;

export function WorkspaceSettingsPage() {
  const { state, dispatch, refreshWorkspace } = useWorkspace();
  const { session, organization } = useAuth();
  const { preference, resolvedTheme, setPreference } = useTheme();

  const canReadSettings = hasErpPermission(session, { organizationSettings: ['read'] });
  const canUpdateSettings = hasErpPermission(session, { organizationSettings: ['update'] });

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [companyName, setCompanyName] = React.useState(organization?.name ?? 'Scace ERP');
  const [workspaceCode, setWorkspaceCode] = React.useState(organization?.slug ?? 'scace-ops');
  const [timezone, setTimezone] = React.useState('UTC');
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = React.useState('1');

  const [currency, setCurrency] = React.useState<SupportedCurrency>(state.settings.currency);
  const [taxRatePct, setTaxRatePct] = React.useState(String(state.settings.taxRatePct));
  const [defaultTaxClass, setDefaultTaxClass] = React.useState(DEFAULT_ERP_PREFS.defaultTaxClass);
  const [defaultPaymentTerms, setDefaultPaymentTerms] = React.useState(
    DEFAULT_ERP_PREFS.defaultPaymentTerms,
  );
  const [valuationMethod, setValuationMethod] = React.useState<
    'FIFO' | 'LIFO' | 'Weighted Average'
  >(state.settings.valuationMethod);
  const [negativeStockPolicy, setNegativeStockPolicy] = React.useState<'Block' | 'Warn' | 'Allow'>(
    DEFAULT_ERP_PREFS.negativeStockPolicy,
  );
  const [lowStockThreshold, setLowStockThreshold] = React.useState(
    String(DEFAULT_ERP_PREFS.lowStockThreshold),
  );
  const [autoApproveTransfersUnder, setAutoApproveTransfersUnder] = React.useState(
    String(DEFAULT_ERP_PREFS.autoApproveTransfersUnder),
  );
  const [digestNotifications, setDigestNotifications] = React.useState(true);
  const [strictDockVerification, setStrictDockVerification] = React.useState(true);
  const [stockMovementsFrozen, setStockMovementsFrozen] = React.useState(
    Boolean(state.settings.stockMovementsFrozen),
  );

  const [expiryWarningDays, setExpiryWarningDays] = React.useState('30');
  const [expiryCriticalDays, setExpiryCriticalDays] = React.useState('7');
  const [expiryEnforcementMode, setExpiryEnforcementMode] =
    React.useState<ExpiryEnforcementMode>('WARN_ONLY');
  const [autoQuarantineExpired, setAutoQuarantineExpired] = React.useState(false);
  const [policyDefaultReorderPoint, setPolicyDefaultReorderPoint] = React.useState('10');
  const [policyDefaultTargetStockQty, setPolicyDefaultTargetStockQty] = React.useState('');

  const [prefixOrder, setPrefixOrder] = React.useState(DEFAULT_ERP_PREFS.prefixes.order);
  const [prefixTransfer, setPrefixTransfer] = React.useState(DEFAULT_ERP_PREFS.prefixes.transfer);
  const [prefixGrn, setPrefixGrn] = React.useState(DEFAULT_ERP_PREFS.prefixes.grn);
  const [prefixPo, setPrefixPo] = React.useState(DEFAULT_ERP_PREFS.prefixes.po);

  const [posWebhook, setPosWebhook] = React.useState(true);
  const [carrierTrackingApi, setCarrierTrackingApi] = React.useState(true);
  const [erpRestApi, setErpRestApi] = React.useState(true);

  const [documentSettings, setDocumentSettings] =
    React.useState<OrganizationDocumentSettings>(DEFAULT_DOCUMENT_SETTINGS);
  const [activeTab, setActiveTab] = React.useState('general');

  const [confirmReset, setConfirmReset] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState(false);

  const loadSettings = React.useCallback(async () => {
    if (!canReadSettings) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrganizationSettingsData(session, organization?.id);
      setCompanyName(data.companyLegalName || data.organizationName);
      setWorkspaceCode(data.organizationSlug);
      setTimezone(data.timezone || 'UTC');
      setFiscalYearStartMonth(String(data.fiscalYearStartMonth || 1));

      setCurrency(normalizeSupportedCurrency(data.defaultCurrency));
      setTaxRatePct(String(data.prefs.taxRatePct));
      setDefaultTaxClass(data.prefs.defaultTaxClass);
      setDefaultPaymentTerms(data.prefs.defaultPaymentTerms);
      setValuationMethod(data.prefs.valuationMethod);
      setNegativeStockPolicy(data.prefs.negativeStockPolicy);
      setLowStockThreshold(String(data.prefs.lowStockThreshold));
      setAutoApproveTransfersUnder(String(data.prefs.autoApproveTransfersUnder));
      setDigestNotifications(data.prefs.digestNotifications);
      setStrictDockVerification(data.prefs.strictDockVerification);
      setStockMovementsFrozen(data.prefs.stockMovementsFrozen);

      setPrefixOrder(data.prefs.prefixes.order);
      setPrefixTransfer(data.prefs.prefixes.transfer);
      setPrefixGrn(data.prefs.prefixes.grn);
      setPrefixPo(data.prefs.prefixes.po);

      setPosWebhook(data.prefs.integrations.posWebhook);
      setCarrierTrackingApi(data.prefs.integrations.carrierTrackingApi);
      setErpRestApi(data.prefs.integrations.erpRestApi);
      setDocumentSettings(data.documentSettings ?? DEFAULT_DOCUMENT_SETTINGS);

      if (session) {
        const [expiryRes, lowStockRes] = await Promise.allSettled([
          fetchExpiryPolicy(session),
          fetchLowStockPolicy(session),
        ]);
        if (expiryRes.status === 'fulfilled') {
          setExpiryWarningDays(String(expiryRes.value.warningDays));
          setExpiryCriticalDays(String(expiryRes.value.criticalDays));
          setExpiryEnforcementMode(expiryRes.value.enforcementMode);
          setAutoQuarantineExpired(Boolean(expiryRes.value.autoQuarantineExpired));
        }
        if (lowStockRes.status === 'fulfilled') {
          setPolicyDefaultReorderPoint(String(lowStockRes.value.defaultReorderPoint));
          setPolicyDefaultTargetStockQty(
            lowStockRes.value.defaultTargetStockQty !== null &&
              lowStockRes.value.defaultTargetStockQty !== undefined
              ? String(lowStockRes.value.defaultTargetStockQty)
              : '',
          );
        }
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load organization settings.'));
    } finally {
      setLoading(false);
    }
  }, [canReadSettings, session, organization?.id]);

  React.useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdateSettings) {
      toast.error('Insufficient permissions to modify organization settings.');
      return;
    }
    setSaving(true);
    try {
      const parsedTax = Number.parseFloat(taxRatePct) || 8.25;
      const parsedLowStock = Number.parseInt(lowStockThreshold, 10) || 25;
      const parsedAutoApprove = Number.parseInt(autoApproveTransfersUnder, 10) || 50;
      const parsedMonth = Number.parseInt(fiscalYearStartMonth, 10) || 1;

      const cleanedDocumentSettings: OrganizationDocumentSettings = {
        ...documentSettings,
        brand: {
          ...documentSettings.brand,
          addressLines: documentSettings.brand.addressLines
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 6),
        },
      };

      await saveOrganizationSettingsData(
        session,
        {
          apiSettings: {
            companyLegalName: companyName.trim() || organization?.name || 'Scace',
            defaultCurrency: currency,
            timezone,
            fiscalYearStartMonth: parsedMonth,
            documentSettings: cleanedDocumentSettings,
          },
          prefs: {
            taxRatePct: parsedTax,
            defaultTaxClass,
            defaultPaymentTerms,
            valuationMethod,
            negativeStockPolicy,
            lowStockThreshold: parsedLowStock,
            autoApproveTransfersUnder: parsedAutoApprove,
            digestNotifications,
            strictDockVerification,
            stockMovementsFrozen,
            prefixes: {
              order: prefixOrder.trim() || 'ORD-',
              transfer: prefixTransfer.trim() || 'TRF-',
              grn: prefixGrn.trim() || 'GRN-',
              po: prefixPo.trim() || 'PO-',
            },
            integrations: {
              posWebhook,
              carrierTrackingApi,
              erpRestApi,
            },
          },
        },
        organization?.id,
      );

      const warnDays = Math.max(1, Number.parseInt(expiryWarningDays, 10) || 30);
      const critDays = Math.max(
        0,
        Math.min(warnDays, Number.parseInt(expiryCriticalDays, 10) || 7),
      );
      const defaultReorder = Math.max(0, Number.parseInt(policyDefaultReorderPoint, 10) || 0);
      const targetRaw = policyDefaultTargetStockQty.trim();
      const defaultTarget =
        targetRaw === '' ? null : Math.max(0, Number.parseInt(targetRaw, 10) || 0);

      if (session) {
        await Promise.allSettled([
          updateExpiryPolicy(session, {
            warningDays: warnDays,
            criticalDays: critDays,
            enforcementMode: expiryEnforcementMode,
            autoQuarantineExpired,
          }),
          updateLowStockPolicy(session, {
            defaultReorderPoint: defaultReorder,
            defaultTargetStockQty: defaultTarget,
          }),
        ]);
      }

      dispatch({
        type: 'UPDATE_SETTINGS',
        settings: {
          companyName: companyName.trim() || organization?.name || 'Scace',
          workspaceCode,
          timezone,
          currency,
          taxRatePct: parsedTax,
          valuationMethod,
          stockMovementsFrozen,
          digestNotifications,
          strictDockVerification,
        },
      });
      await refreshWorkspace();

      setSavedNotice(true);
      toast.success('Organization settings saved');
      window.setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to save organization settings.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStockFreeze = async (checked: boolean) => {
    if (!canUpdateSettings) {
      toast.error('Insufficient permissions to toggle stock freeze mode.');
      return;
    }
    setStockMovementsFrozen(checked);
    try {
      await saveOrganizationSettingsData(
        session,
        {
          apiSettings: {},
          prefs: { stockMovementsFrozen: checked },
        },
        organization?.id,
      );
      dispatch({
        type: 'UPDATE_SETTINGS',
        settings: { stockMovementsFrozen: checked },
      });
      await refreshWorkspace();
      if (checked) {
        toast.warning('Global Inventory Stock Freeze enabled');
      } else {
        toast.success('Inventory Stock Freeze lifted');
      }
    } catch (err) {
      setStockMovementsFrozen(!checked);
      toast.error(getApiErrorMessage(err, 'Unable to update stock freeze mode.'));
    }
  };

  const handleResetOperationalPrefs = async () => {
    if (organization?.id) {
      saveOrgOperationalPrefs(organization.id, DEFAULT_ERP_PREFS);
    }
    setConfirmReset(false);
    await loadSettings();
    await refreshWorkspace();
    toast.info('Operational preferences restored to defaults');
  };

  if (!canReadSettings) {
    return (
      <AccessDeniedState
        title="Settings Access Restricted"
        description="You do not have permission to view or manage organization workspace settings. Contact an organization administrator to update organizational policies or request access."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Workspace Settings</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Organization settings, accounting policies, document prefixes, integrations, and stock
            freeze controls
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] gap-1.5 text-xs"
            onClick={() => void loadSettings()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          <Button
            type="submit"
            form="settings-form"
            size="sm"
            disabled={saving || loading || !canUpdateSettings}
            className="rounded-[4px] gap-1.5 text-xs"
            title={!canUpdateSettings ? 'You do not have permission to save settings' : undefined}
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            <span>Save All Settings</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button size="xs" variant="outline" onClick={() => void loadSettings()}>
            Retry
          </Button>
        </div>
      )}

      {savedNotice && (
        <div className="px-3.5 py-2 rounded-[4px] bg-status-success-bg border border-status-success/30 text-status-success-fg text-xs font-medium">
          Organization settings saved and synced.
        </div>
      )}

      {stockMovementsFrozen && (
        <div className="px-4 py-2.5 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs font-medium flex items-center gap-2">
          <Lock className="size-4 shrink-0" />
          <span>
            Workspace Stock Freeze is active — manual stock adjustments, transfer dispatches, and
            dock putaways are blocked.
          </span>
        </div>
      )}

      {loading ? (
        <div className="bg-card border border-border rounded-[6px] py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Loading organization settings...</span>
        </div>
      ) : (
        <form
          id="settings-form"
          onSubmit={(e) => void handleSave(e)}
          className="bg-card border border-border rounded-[6px] overflow-hidden"
        >
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full gap-0">
            <TabsList variant="line" className="px-4 bg-card">
              <TabsTrigger value="general">General & Appearance</TabsTrigger>
              <TabsTrigger value="accounting">Accounting & Inventory</TabsTrigger>
              <TabsTrigger value="documents">Document Templates</TabsTrigger>
              <TabsTrigger value="prefixes">Prefixes & Integrations</TabsTrigger>
              <TabsTrigger value="crm">CustomerMates CRM</TabsTrigger>
              <TabsTrigger value="kra">KRA Tax Compliance</TabsTrigger>
              <TabsTrigger value="security">Stock Freeze & Reset</TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="p-5 space-y-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Organization Identity & Localization</h3>
                  <p className="text-xs text-muted-foreground">
                    Legal entity registration, fiscal calendar, and operating timezone
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-company-name" className="text-xs">
                      Company Legal / Display Name
                    </Label>
                    <Input
                      id="settings-company-name"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="h-9 rounded-[4px] text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-org-slug" className="text-xs">
                      Organization Slug
                    </Label>
                    <Input
                      id="settings-org-slug"
                      value={workspaceCode}
                      disabled
                      className="h-9 rounded-[4px] font-mono text-xs uppercase opacity-75"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-timezone" className="text-xs">
                      Primary Timezone
                    </Label>
                    <Select value={timezone} onValueChange={(v) => v && setTimezone(v)}>
                      <SelectTrigger
                        id="settings-timezone"
                        className="h-9 rounded-[4px] text-xs w-full"
                      >
                        <SelectValue>
                          {
                            (
                              {
                                'America/New_York': 'America/New_York (EST)',
                                'America/Chicago': 'America/Chicago (CST)',
                                'America/Los_Angeles': 'America/Los_Angeles (PST)',
                                'Europe/London': 'Europe/London (GMT)',
                                UTC: 'UTC (Coordinated Universal)',
                              } as Record<string, string>
                            )[timezone]
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="America/New_York">America/New_York (EST)</SelectItem>
                        <SelectItem value="America/Chicago">America/Chicago (CST)</SelectItem>
                        <SelectItem value="America/Los_Angeles">
                          America/Los_Angeles (PST)
                        </SelectItem>
                        <SelectItem value="Europe/London">Europe/London (GMT)</SelectItem>
                        <SelectItem value="UTC">UTC (Coordinated Universal)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-fiscal-month" className="text-xs">
                      Fiscal Year Start
                    </Label>
                    <Select
                      value={fiscalYearStartMonth}
                      onValueChange={(v) => v && setFiscalYearStartMonth(v)}
                    >
                      <SelectTrigger
                        id="settings-fiscal-month"
                        className="h-9 rounded-[4px] text-xs w-full"
                      >
                        <SelectValue>
                          {FISCAL_MONTH_OPTIONS.find(
                            (opt) => String(opt.month) === fiscalYearStartMonth,
                          )?.label ?? fiscalYearStartMonth}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {FISCAL_MONTH_OPTIONS.map((opt) => (
                          <SelectItem key={opt.month} value={String(opt.month)}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-border space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">Appearance & Theme Mode</h3>
                  <p className="text-xs text-muted-foreground">
                    System configuration is enabled by default. Currently rendering{' '}
                    <span className="font-mono font-semibold text-foreground">
                      {resolvedTheme === 'dark' ? 'Linear Dark' : 'Scace Light'}
                    </span>
                    .
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        id: 'system',
                        title: 'System Default',
                        desc: 'Matches OS dark/light preference',
                        icon: Monitor,
                      },
                      {
                        id: 'dark',
                        title: 'Linear Dark',
                        desc: 'Deep obsidian & crisp 1px borders',
                        icon: Moon,
                      },
                      {
                        id: 'light',
                        title: 'Scace Light',
                        desc: 'Clean white & deep cobalt accents',
                        icon: Sun,
                      },
                    ] as {
                      id: ThemePreference;
                      title: string;
                      desc: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }[]
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = preference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPreference(opt.id)}
                        className={cn(
                          'p-3.5 rounded-[6px] border text-left transition-colors',
                          active
                            ? 'bg-secondary border-primary text-foreground'
                            : 'bg-surface-subtle border-border text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <Icon className={cn('size-4 mb-2', active && 'text-primary')} />
                        <div className="text-xs font-semibold text-foreground">{opt.title}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="accounting" className="p-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold">Accounting & Inventory Policies</h3>
                <p className="text-xs text-muted-foreground">
                  Default costing ledger method, sales tax rules, and replenishment guardrails
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-currency" className="text-xs">
                    Reporting Currency
                  </Label>
                  <Select
                    value={currency}
                    onValueChange={(v) => v && setCurrency(normalizeSupportedCurrency(v))}
                  >
                    <SelectTrigger
                      id="settings-currency"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue>
                        {SUPPORTED_CURRENCY_OPTIONS.find((opt) => opt.value === currency)?.label ??
                          currency}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCY_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-valuation-method" className="text-xs">
                    Inventory Cost Method
                  </Label>
                  <Select
                    value={valuationMethod}
                    onValueChange={(v) =>
                      v && setValuationMethod(v as 'FIFO' | 'LIFO' | 'Weighted Average')
                    }
                  >
                    <SelectTrigger
                      id="settings-valuation-method"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue>
                        {
                          (
                            {
                              FIFO: 'FIFO (First-In, First-Out)',
                              LIFO: 'LIFO (Last-In, First-Out)',
                              'Weighted Average': 'Weighted Average',
                            } as Record<string, string>
                          )[valuationMethod]
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FIFO">FIFO (First-In, First-Out)</SelectItem>
                      <SelectItem value="LIFO">LIFO (Last-In, First-Out)</SelectItem>
                      <SelectItem value="Weighted Average">Weighted Average</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-tax-rate" className="text-xs">
                    Default Sales Tax Rate (%)
                  </Label>
                  <Input
                    id="settings-tax-rate"
                    type="number"
                    step="0.01"
                    value={taxRatePct}
                    onChange={(e) => setTaxRatePct(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-tax-class" className="text-xs">
                    Default Tax Class
                  </Label>
                  <Input
                    id="settings-tax-class"
                    value={defaultTaxClass}
                    onChange={(e) => setDefaultTaxClass(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-payment-terms" className="text-xs">
                    Default Supplier Payment Terms
                  </Label>
                  <Input
                    id="settings-payment-terms"
                    value={defaultPaymentTerms}
                    onChange={(e) => setDefaultPaymentTerms(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-negative-stock" className="text-xs">
                    Negative Stock Policy
                  </Label>
                  <Select
                    value={negativeStockPolicy}
                    onValueChange={(v) =>
                      v && setNegativeStockPolicy(v as 'Block' | 'Warn' | 'Allow')
                    }
                  >
                    <SelectTrigger
                      id="settings-negative-stock"
                      className="h-9 rounded-[4px] text-xs w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Block">Block (Prevent Dispatch Below Zero)</SelectItem>
                      <SelectItem value="Warn">Warn (Flag Operations Alert)</SelectItem>
                      <SelectItem value="Allow">Allow (Backorder Reconciliation)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-low-stock" className="text-xs">
                    Default Low-Stock Safety Buffer
                  </Label>
                  <Input
                    id="settings-low-stock"
                    type="number"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-auto-approve" className="text-xs">
                    Auto-Approve Transfers Under (Units)
                  </Label>
                  <Input
                    id="settings-auto-approve"
                    type="number"
                    value={autoApproveTransfersUnder}
                    onChange={(e) => setAutoApproveTransfersUnder(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-border space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Daily Operational Digest Alerts</p>
                    <p className="text-[11px] text-muted-foreground">
                      Surface low-stock SKUs and overdue tasks in the header alert popover
                    </p>
                  </div>
                  <Switch checked={digestNotifications} onCheckedChange={setDigestNotifications} />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Strict Dock Reception Verification</p>
                    <p className="text-[11px] text-muted-foreground">
                      Require line-item quantity entry before marking inbound POs received
                    </p>
                  </div>
                  <Switch
                    checked={strictDockVerification}
                    onCheckedChange={setStrictDockVerification}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-border space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Expiry &amp; Low-Stock Alert Policies</h3>
                  <p className="text-xs text-muted-foreground">
                    Organization-wide defaults for near-expiry alerts, expired stock handling, and
                    low-stock replenishment thresholds (delivered in-app only).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-expiry-mode" className="text-xs">
                      Expired Stock Enforcement
                    </Label>
                    <Select
                      value={expiryEnforcementMode}
                      onValueChange={(v) =>
                        v && setExpiryEnforcementMode(v as ExpiryEnforcementMode)
                      }
                    >
                      <SelectTrigger
                        id="settings-expiry-mode"
                        className="h-9 rounded-[4px] text-xs w-full"
                      >
                        <SelectValue>
                          {expiryEnforcementMode === 'WARN_ONLY' ? 'Warn Only' : 'Block Expired'}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="WARN_ONLY">
                          Warn Only (allow override in Production)
                        </SelectItem>
                        <SelectItem value="BLOCK_EXPIRED">
                          Block Expired (prevent allocation/consumption)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-expiry-warn" className="text-xs">
                      Near-Expiry Warning Window (Days)
                    </Label>
                    <Input
                      id="settings-expiry-warn"
                      type="number"
                      min="1"
                      value={expiryWarningDays}
                      onChange={(e) => setExpiryWarningDays(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-expiry-crit" className="text-xs">
                      Critical Expiry Window (Days)
                    </Label>
                    <Input
                      id="settings-expiry-crit"
                      type="number"
                      min="0"
                      value={expiryCriticalDays}
                      onChange={(e) => setExpiryCriticalDays(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-policy-reorder" className="text-xs">
                      Org Default Reorder Point
                    </Label>
                    <Input
                      id="settings-policy-reorder"
                      type="number"
                      min="0"
                      value={policyDefaultReorderPoint}
                      onChange={(e) => setPolicyDefaultReorderPoint(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-policy-target" className="text-xs">
                      Org Default Target Stock Qty
                    </Label>
                    <Input
                      id="settings-policy-target"
                      type="number"
                      min="0"
                      placeholder="Optional"
                      value={policyDefaultTargetStockQty}
                      onChange={(e) => setPolicyDefaultTargetStockQty(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <div>
                    <p className="font-medium">Auto-Quarantine Expired Lots</p>
                    <p className="text-[11px] text-muted-foreground">
                      Automatically move expired lot quantities into quarantine during expiry scans
                    </p>
                  </div>
                  <Switch
                    checked={autoQuarantineExpired}
                    onCheckedChange={setAutoQuarantineExpired}
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="documents" className="p-5">
              <DocumentTemplatesSettingsPanel
                value={documentSettings}
                onChange={setDocumentSettings}
                organizationName={companyName || organization?.name || 'Scace'}
                currency={currency}
                session={session}
                organizationId={organization?.id}
                disabled={!canUpdateSettings || saving}
              />
            </TabsContent>

            <TabsContent value="prefixes" className="p-5 space-y-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Document Numbering Prefixes</h3>
                  <p className="text-xs text-muted-foreground">
                    Formatting labels displayed across orders, manifests, POs, and goods receipts
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="prefix-order" className="text-xs">
                      Order Prefix
                    </Label>
                    <Input
                      id="prefix-order"
                      value={prefixOrder}
                      onChange={(e) => setPrefixOrder(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs uppercase"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prefix-transfer" className="text-xs">
                      Transfer Prefix
                    </Label>
                    <Input
                      id="prefix-transfer"
                      value={prefixTransfer}
                      onChange={(e) => setPrefixTransfer(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs uppercase"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prefix-po" className="text-xs">
                      Purchase Order Prefix
                    </Label>
                    <Input
                      id="prefix-po"
                      value={prefixPo}
                      onChange={(e) => setPrefixPo(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs uppercase"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prefix-grn" className="text-xs">
                      Goods Receipt (GRN)
                    </Label>
                    <Input
                      id="prefix-grn"
                      value={prefixGrn}
                      onChange={(e) => setPrefixGrn(e.target.value)}
                      className="h-9 rounded-[4px] font-mono text-xs uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-border space-y-3 text-xs">
                <div>
                  <h3 className="text-sm font-semibold">
                    Connected Channel Integrations & Webhooks
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Organization feature flags persisted on your Scace workspace settings
                  </p>
                </div>

                <div className="flex items-center justify-between p-3 rounded-[4px] bg-surface-subtle border border-border">
                  <div>
                    <p className="font-medium">Retail POS Checkout Webhook</p>
                    <p className="text-[11px] text-muted-foreground">
                      Deduct store stock immediately on POS sale completion
                    </p>
                  </div>
                  <Switch checked={posWebhook} onCheckedChange={setPosWebhook} />
                </div>

                <div className="flex items-center justify-between p-3 rounded-[4px] bg-surface-subtle border border-border">
                  <div>
                    <p className="font-medium">Carrier Tracking Telemetry Sync</p>
                    <p className="text-[11px] text-muted-foreground">
                      Pull carrier milestone events onto order fulfillment timelines
                    </p>
                  </div>
                  <Switch checked={carrierTrackingApi} onCheckedChange={setCarrierTrackingApi} />
                </div>

                <div className="flex items-center justify-between p-3 rounded-[4px] bg-surface-subtle border border-border">
                  <div>
                    <p className="font-medium">B2B Wholesale REST API</p>
                    <p className="text-[11px] text-muted-foreground">
                      Expose wholesale tier pricing and live hub availability to partner portals
                    </p>
                  </div>
                  <Switch checked={erpRestApi} onCheckedChange={setErpRestApi} />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="crm" className="p-5">
              <CustomerMatesSettingsPanel session={session} organizationId={organization?.id} />
            </TabsContent>

            <TabsContent value="kra" className="p-5">
              <KraSettingsPanel session={session} organizationId={organization?.id} />
            </TabsContent>

            <TabsContent value="security" className="p-5 space-y-5">
              <div className="p-4 rounded-[6px] border border-status-error/30 bg-status-error-bg/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-status-error-fg font-semibold text-sm">
                      <AlertTriangle className="size-4" />
                      <span>Inventory Stock Freeze Mode</span>
                    </div>
                    <p className="text-xs text-muted-foreground max-w-xl">
                      Temporarily locks all branch stock adjustments, inter-branch transfer
                      dispatches, and inbound PO dock putaways during physical cycle counts or
                      year-end audits.
                    </p>
                  </div>
                  <Switch
                    checked={stockMovementsFrozen}
                    onCheckedChange={(checked) => void handleToggleStockFreeze(checked)}
                  />
                </div>
              </div>

              <div className="p-4 rounded-[6px] border border-border bg-surface-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">Reset Client Operational Preferences</h3>
                    <p className="text-xs text-muted-foreground max-w-xl">
                      Restores local ERP display preferences (valuation method, numbering prefixes,
                      thresholds) and re-syncs organization settings from the server.
                    </p>
                  </div>
                  {confirmReset ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-[4px] text-xs"
                        onClick={() => setConfirmReset(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="rounded-[4px] text-xs"
                        onClick={() => void handleResetOperationalPrefs()}
                      >
                        Confirm Reset
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-[4px] gap-1.5 text-xs"
                      onClick={() => setConfirmReset(true)}
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Reset Preferences</span>
                    </Button>
                  )}
                </div>
              </div>
            </TabsContent>
          </Tabs>

          {activeTab !== 'crm' && activeTab !== 'kra' && (
            <div className="px-5 py-3 border-t border-border bg-surface-subtle/60 flex items-center justify-end gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={saving || loading}
                className="rounded-[4px] gap-1.5 text-xs"
              >
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                <span>Save Settings</span>
              </Button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
