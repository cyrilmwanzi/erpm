import { createFileRoute } from '@tanstack/react-router';
import { AlertTriangle, Lock, Monitor, Moon, RotateCcw, Save, Sun } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWorkspace } from '@/lib/store';
import { type ThemePreference, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/settings')({
  component: WorkspaceSettingsPage,
});

function WorkspaceSettingsPage() {
  const { state, dispatch } = useWorkspace();
  const { preference, resolvedTheme, setPreference } = useTheme();

  const [companyName, setCompanyName] = React.useState(state.settings.companyName);
  const [workspaceCode, setWorkspaceCode] = React.useState(state.settings.workspaceCode);
  const [taxId, setTaxId] = React.useState(state.settings.taxId ?? 'US-EIN 84-3920144');
  const [timezone, setTimezone] = React.useState(
    state.settings.timezone ?? 'America/New_York (EST)',
  );
  const [fiscalYearStart, setFiscalYearStart] = React.useState(
    state.settings.fiscalYearStart ?? 'January 1',
  );

  const [currency, setCurrency] = React.useState(state.settings.currency);
  const [taxRatePct, setTaxRatePct] = React.useState(String(state.settings.taxRatePct));
  const [defaultTaxClass, setDefaultTaxClass] = React.useState(
    state.settings.defaultTaxClass ?? 'Standard Apparel & Goods (8.25%)',
  );
  const [defaultPaymentTerms, setDefaultPaymentTerms] = React.useState(
    state.settings.defaultPaymentTerms ?? 'Net 30',
  );
  const [valuationMethod, setValuationMethod] = React.useState(state.settings.valuationMethod);
  const [negativeStockPolicy, setNegativeStockPolicy] = React.useState<'Block' | 'Warn' | 'Allow'>(
    state.settings.negativeStockPolicy ?? 'Warn',
  );
  const [lowStockThreshold, setLowStockThreshold] = React.useState(
    String(state.settings.lowStockThreshold),
  );
  const [autoApproveTransfersUnder, setAutoApproveTransfersUnder] = React.useState(
    String(state.settings.autoApproveTransfersUnder),
  );
  const [digestNotifications, setDigestNotifications] = React.useState(
    state.settings.digestNotifications,
  );
  const [strictDockVerification, setStrictDockVerification] = React.useState(
    state.settings.strictDockVerification,
  );

  const [prefixOrder, setPrefixOrder] = React.useState(state.settings.prefixes?.order ?? 'ORD-');
  const [prefixTransfer, setPrefixTransfer] = React.useState(
    state.settings.prefixes?.transfer ?? 'TRF-',
  );
  const [prefixGrn, setPrefixGrn] = React.useState(state.settings.prefixes?.grn ?? 'GRN-');
  const [prefixPo, setPrefixPo] = React.useState(state.settings.prefixes?.po ?? 'PO-');

  const [posWebhook, setPosWebhook] = React.useState(
    state.settings.integrations?.posWebhook ?? true,
  );
  const [carrierTrackingApi, setCarrierTrackingApi] = React.useState(
    state.settings.integrations?.carrierTrackingApi ?? true,
  );
  const [erpRestApi, setErpRestApi] = React.useState(
    state.settings.integrations?.erpRestApi ?? true,
  );

  const [confirmReset, setConfirmReset] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState(false);

  const frozen = Boolean(state.settings.stockMovementsFrozen);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({
      type: 'UPDATE_SETTINGS',
      settings: {
        companyName: companyName.trim() || 'Scace',
        workspaceCode: workspaceCode.trim() || 'SCACE-OPS-01',
        taxId: taxId.trim() || 'US-EIN 84-3920144',
        timezone,
        fiscalYearStart,
        currency,
        taxRatePct: Number.parseFloat(taxRatePct) || 8.25,
        defaultTaxClass,
        defaultPaymentTerms,
        valuationMethod,
        negativeStockPolicy,
        lowStockThreshold: Number.parseInt(lowStockThreshold, 10) || 25,
        autoApproveTransfersUnder: Number.parseInt(autoApproveTransfersUnder, 10) || 50,
        digestNotifications,
        strictDockVerification,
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
    });
    setSavedNotice(true);
    toast.success('Workspace settings saved');
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Workspace Settings</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Appearance defaults, accounting policies, document prefixes, integrations, and stock
            freeze controls
          </p>
        </div>
        <Button
          type="submit"
          form="settings-form"
          size="sm"
          className="rounded-[4px] gap-1.5 text-xs"
        >
          <Save className="size-3.5" />
          <span>Save All Settings</span>
        </Button>
      </div>

      {savedNotice && (
        <div className="px-3.5 py-2 rounded-[4px] bg-status-success-bg border border-status-success/30 text-status-success-fg text-xs font-medium">
          Workspace settings saved to local storage.
        </div>
      )}

      {frozen && (
        <div className="px-4 py-2.5 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs font-medium flex items-center gap-2">
          <Lock className="size-4 shrink-0" />
          <span>
            Workspace Stock Freeze is active — manual stock adjustments, transfer dispatches, and
            dock putaways are blocked.
          </span>
        </div>
      )}

      <form
        id="settings-form"
        onSubmit={handleSave}
        className="bg-card border border-border rounded-[6px] overflow-hidden"
      >
        <Tabs defaultValue="general" className="w-full gap-0">
          <TabsList variant="line" className="px-4 bg-card">
            <TabsTrigger value="general">General & Appearance</TabsTrigger>
            <TabsTrigger value="accounting">Accounting & Inventory</TabsTrigger>
            <TabsTrigger value="prefixes">Prefixes & Integrations</TabsTrigger>
            <TabsTrigger value="security">Stock Freeze & Reset</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="p-5 space-y-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold">Workspace Identity & Localization</h3>
                <p className="text-xs text-muted-foreground">
                  Legal entity registration, fiscal calendar, and operating timezone
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Workspace Display Name</Label>
                  <Input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="h-9 rounded-[4px] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Workspace Code</Label>
                  <Input
                    value={workspaceCode}
                    onChange={(e) => setWorkspaceCode(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Tax / EIN Registration</Label>
                  <Input
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Primary Timezone</Label>
                  <Select value={timezone} onValueChange={(v) => v && setTimezone(v)}>
                    <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="America/New_York (EST)">America/New_York (EST)</SelectItem>
                      <SelectItem value="America/Chicago (CST)">America/Chicago (CST)</SelectItem>
                      <SelectItem value="America/Los_Angeles (PST)">
                        America/Los_Angeles (PST)
                      </SelectItem>
                      <SelectItem value="UTC">UTC (Coordinated Universal)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Fiscal Year Start</Label>
                  <Select value={fiscalYearStart} onValueChange={(v) => v && setFiscalYearStart(v)}>
                    <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="January 1">January 1 (Calendar Year)</SelectItem>
                      <SelectItem value="February 1">February 1 (NRF Retail)</SelectItem>
                      <SelectItem value="April 1">April 1</SelectItem>
                      <SelectItem value="July 1">July 1</SelectItem>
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
                <Label className="text-xs">Reporting Currency</Label>
                <Select
                  value={currency}
                  onValueChange={(v) => v && setCurrency(v as 'USD' | 'EUR' | 'GBP')}
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Inventory Cost Method</Label>
                <Select
                  value={valuationMethod}
                  onValueChange={(v) =>
                    v && setValuationMethod(v as 'FIFO' | 'LIFO' | 'Weighted Average')
                  }
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FIFO">FIFO (First-In, First-Out)</SelectItem>
                    <SelectItem value="LIFO">LIFO (Last-In, First-Out)</SelectItem>
                    <SelectItem value="Weighted Average">Weighted Average</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Default Sales Tax Rate (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={taxRatePct}
                  onChange={(e) => setTaxRatePct(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Default Tax Class</Label>
                <Input
                  value={defaultTaxClass}
                  onChange={(e) => setDefaultTaxClass(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Default Supplier Payment Terms</Label>
                <Input
                  value={defaultPaymentTerms}
                  onChange={(e) => setDefaultPaymentTerms(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Negative Stock Policy</Label>
                <Select
                  value={negativeStockPolicy}
                  onValueChange={(v) =>
                    v && setNegativeStockPolicy(v as 'Block' | 'Warn' | 'Allow')
                  }
                >
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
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
                <Label className="text-xs">Default Low-Stock Safety Buffer</Label>
                <Input
                  type="number"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Auto-Approve Transfers Under (Units)</Label>
                <Input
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
          </TabsContent>

          <TabsContent value="prefixes" className="p-5 space-y-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold">Document Numbering Prefixes</h3>
                <p className="text-xs text-muted-foreground">
                  Applied automatically when generating orders, manifests, POs, and goods receipts
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Order Prefix</Label>
                  <Input
                    value={prefixOrder}
                    onChange={(e) => setPrefixOrder(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Transfer Prefix</Label>
                  <Input
                    value={prefixTransfer}
                    onChange={(e) => setPrefixTransfer(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Purchase Order Prefix</Label>
                  <Input
                    value={prefixPo}
                    onChange={(e) => setPrefixPo(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Goods Receipt (GRN)</Label>
                  <Input
                    value={prefixGrn}
                    onChange={(e) => setPrefixGrn(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-border space-y-3 text-xs">
              <div>
                <h3 className="text-sm font-semibold">Connected Channel Integrations & Webhooks</h3>
                <p className="text-xs text-muted-foreground">
                  Control real-time inventory sync endpoints across retail POS and carriers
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
                    Pull FedEx, UPS, and DHL milestone events onto order timelines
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
                  checked={frozen}
                  onCheckedChange={(checked) => {
                    dispatch({
                      type: 'UPDATE_SETTINGS',
                      settings: { stockMovementsFrozen: checked },
                    });
                    if (checked) {
                      toast.warning('Global Inventory Stock Freeze enabled');
                    } else {
                      toast.success('Inventory Stock Freeze lifted');
                    }
                  }}
                />
              </div>
            </div>

            <div className="p-4 rounded-[6px] border border-border bg-surface-subtle space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">Reset Local Workspace Data</h3>
                  <p className="text-xs text-muted-foreground max-w-xl">
                    Restores the seeded Scace workspace inventory, purchase orders, staff roster,
                    and audit ledger to initial defaults in browser storage.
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
                      onClick={() => {
                        dispatch({ type: 'RESET_WORKSPACE' });
                        setConfirmReset(false);
                        toast.info('Workspace reset to seeded defaults');
                      }}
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
                    <span>Reset Demo Data</span>
                  </Button>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <div className="px-5 py-3 border-t border-border bg-surface-subtle/60 flex items-center justify-end gap-2">
          <Button type="submit" size="sm" className="rounded-[4px] gap-1.5 text-xs">
            <Save className="size-3.5" />
            <span>Save Settings</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
