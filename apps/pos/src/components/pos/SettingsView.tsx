import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cloud,
  Lock,
  LogOut,
  Printer,
  RefreshCw,
  ScanBarcode,
  ScrollText,
  Trash2,
  Unlink,
  Unplug,
  Usb,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@scace/ui/select';
import { Switch } from '@scace/ui/switch';
import { cn, formatKsh, isTauriRuntime } from '@/src/lib/utils';
import { DEFAULT_SCACE_API_URL } from '@/src/services/scaceSdk';
import {
  connectWebSerialPrinter,
  disconnectWebSerialPrinter,
  getWebSerialPrinterLabel,
  hasConnectedWebSerialPrinter,
  isWebSerialSupported,
  reconnectWebSerialPrinter,
} from '@/src/services/webHardware';
import type {
  FulfillmentPolicySettings,
  PreorderProductionRouting,
  PrintJob,
  ScaceAuthUser,
  ScaceBranchInfo,
  ScaceDeviceContext,
  ScaceMachineAuthStatus,
  ScaceOrganizationSummary,
  SerialPortInfoDto,
  ShiftSession,
  TerminalSettings,
} from '@/src/types/pos';

interface SettingsViewProps {
  shift: ShiftSession;
  settings: TerminalSettings;
  salesCountToday: number;
  serialPorts: SerialPortInfoDto[];
  printJobs?: PrintJob[];
  apiBaseUrl?: string;
  isPaired?: boolean;
  cloudOnline?: boolean;
  deviceContext?: ScaceDeviceContext | null;
  machineAuthStatus?: ScaceMachineAuthStatus | null;
  webUser?: ScaceAuthUser | null;
  desktopUser?: ScaceAuthUser | null;
  organizations?: ScaceOrganizationSummary[];
  activeOrganization?: ScaceOrganizationSummary | null;
  locations?: ScaceBranchInfo[];
  activeLocationId?: string | null;
  onSelectOrganization?: (organizationId: string) => Promise<void>;
  onSelectBranchLocation?: (locationId: string) => Promise<void>;
  onSignOutWeb?: () => Promise<void>;
  onSignOutDesktopUser?: () => Promise<void>;
  onSaveApiBaseUrl?: (url: string) => Promise<void>;
  onTestCloudHealth?: () => Promise<{ ok: boolean; message?: string }>;
  onUnpairTerminal?: () => Promise<void>;
  onSaveSettings: (next: TerminalSettings) => Promise<void>;
  onLockTerminal: () => Promise<void>;
  onOpenDrawerTest: () => Promise<void>;
  onPrintZReport: () => Promise<void>;
  onTriggerTestScan: (code: string) => Promise<void>;
  onOpenReceiptCustomization?: () => void;
  onRetryPrintJob?: (jobId: string) => Promise<void>;
  onDismissPrintJob?: (jobId: string) => Promise<void>;
  onClearCompletedPrintJobs?: () => Promise<void>;
  onRunPrinterDiagnostics?: (draftSettings: TerminalSettings) => Promise<void>;
  fulfillmentPolicy?: FulfillmentPolicySettings;
  onSaveFulfillmentPolicy?: (patch: Partial<FulfillmentPolicySettings>) => Promise<void>;
}

export function SettingsView({
  shift,
  settings,
  salesCountToday,
  serialPorts,
  printJobs = [],
  apiBaseUrl = DEFAULT_SCACE_API_URL,
  isPaired = false,
  cloudOnline = true,
  deviceContext = null,
  machineAuthStatus = null,
  webUser = null,
  desktopUser = null,
  organizations = [],
  activeOrganization = null,
  locations = [],
  activeLocationId = null,
  onSelectOrganization,
  onSelectBranchLocation,
  onSignOutWeb,
  onSignOutDesktopUser,
  onSaveApiBaseUrl,
  onTestCloudHealth,
  onUnpairTerminal,
  onSaveSettings,
  onLockTerminal,
  onOpenDrawerTest,
  onPrintZReport,
  onTriggerTestScan,
  onOpenReceiptCustomization,
  onRetryPrintJob,
  onDismissPrintJob,
  onClearCompletedPrintJobs,
  onRunPrinterDiagnostics,
  fulfillmentPolicy,
  onSaveFulfillmentPolicy,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<TerminalSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [apiUrlInput, setApiUrlInput] = useState(apiBaseUrl || DEFAULT_SCACE_API_URL);
  const [testingHealth, setTestingHealth] = useState(false);
  const [webSerialConnected, setWebSerialConnected] = useState(hasConnectedWebSerialPrinter());
  const [webSerialLabel, setWebSerialLabel] = useState(getWebSerialPrinterLabel());
  const [reconnectingSerial, setReconnectingSerial] = useState(false);
  const [runningDiagnostics, setRunningDiagnostics] = useState(false);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const inTauri = isTauriRuntime();

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    setApiUrlInput(apiBaseUrl || DEFAULT_SCACE_API_URL);
  }, [apiBaseUrl]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleTestHealth = async () => {
    if (!onTestCloudHealth) return;
    setTestingHealth(true);
    try {
      if (onSaveApiBaseUrl && apiUrlInput.trim() !== apiBaseUrl) {
        await onSaveApiBaseUrl(apiUrlInput.trim());
      }
      const res = await onTestCloudHealth();
      if (res.ok) {
        toast.success(`Connected to ${apiUrlInput.trim()}`);
      } else {
        toast.error(res.message || 'Scace API health check failed');
      }
    } finally {
      setTestingHealth(false);
    }
  };

  const handleConnectWebSerial = async () => {
    const res = await connectWebSerialPrinter(draft.printerBaud || 9600);
    setWebSerialConnected(hasConnectedWebSerialPrinter());
    setWebSerialLabel(getWebSerialPrinterLabel());
    if (res.ok) {
      toast.success(res.message);
    } else {
      toast.error(res.message);
    }
  };

  const handleReconnectWebSerial = async () => {
    setReconnectingSerial(true);
    try {
      const res = await reconnectWebSerialPrinter(draft.printerBaud || 9600);
      setWebSerialConnected(hasConnectedWebSerialPrinter());
      setWebSerialLabel(getWebSerialPrinterLabel());
      if (res.ok) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setReconnectingSerial(false);
    }
  };

  const handleDisconnectWebSerial = async () => {
    await disconnectWebSerialPrinter();
    setWebSerialConnected(false);
    setWebSerialLabel('');
    toast.info('Web Serial printer disconnected');
  };

  const handleRunDiagnostics = async () => {
    if (!onRunPrinterDiagnostics) return;
    setRunningDiagnostics(true);
    try {
      await onRunPrinterDiagnostics(draft);
    } finally {
      setRunningDiagnostics(false);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    if (!onRetryPrintJob) return;
    setRetryingJobId(jobId);
    try {
      await onRetryPrintJob(jobId);
    } finally {
      setRetryingJobId(null);
    }
  };

  const failedJobsCount = printJobs.filter((j) => j.status === 'failed').length;
  const completedJobsCount = printJobs.filter((j) => j.status === 'completed').length;
  const terminalCode =
    deviceContext?.device?.deviceCode || (inTauri ? 'DESKTOP-POS' : 'WEB-POS');
  const branchBadge =
    deviceContext?.branch?.code || shift.branchName || draft.branchLocation;
  const signedInAccount = !inTauri ? webUser : desktopUser;
  const signOutHandler = !inTauri ? onSignOutWeb : onSignOutDesktopUser;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">Terminal &amp; Register Settings</h1>
          <span className="font-mono-tabular text-xs px-2 py-0.5 rounded bg-surface-container text-muted-foreground">
            {terminalCode} · {branchBadge}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onLockTerminal}>
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{inTauri && isPaired ? 'Lock Terminal' : 'Switch Branch'}</span>
          </Button>
          <Button type="button" size="sm" disabled={saving} onClick={handleSave}>
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start overflow-y-auto">
        {/* Left Column */}
        <section className="lg:col-span-5 flex flex-col gap-4">
          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5 gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="font-display text-[15px] font-semibold text-foreground">
                  Scace Cloud Connection
                </h2>
              </div>
              <span
                className={cn(
                  'text-[11px] font-medium',
                  cloudOnline ? 'text-success' : 'text-destructive',
                )}
              >
                {cloudOnline
                  ? inTauri
                    ? isPaired
                      ? 'Machine Authorized'
                      : desktopUser
                        ? 'Account Signed In'
                        : 'Online (Unpaired)'
                    : 'SDK Connected'
                  : 'Cloud Offline'}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-api-url" className="text-[11px]">
                Scace API Host
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="settings-api-url"
                  type="url"
                  value={apiUrlInput}
                  onChange={(e) => setApiUrlInput(e.target.value)}
                  placeholder="https://api.scace.io"
                  className="h-8 text-xs font-mono-tabular flex-1"
                />
                {onTestCloudHealth && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={testingHealth}
                    onClick={() => void handleTestHealth()}
                    className="h-8 px-2.5 text-[11px] shrink-0"
                  >
                    <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{testingHealth ? 'Checking...' : 'Test Health'}</span>
                  </Button>
                )}
              </div>
            </div>

            {signedInAccount && (
              <div className="rounded border border-border bg-surface-low p-2.5 text-[11px] space-y-1">
                <p className="font-medium text-foreground">
                  {signedInAccount.name || signedInAccount.email}
                  {activeOrganization ? ` · ${activeOrganization.name}` : ''}
                </p>
                <p className="font-mono-tabular text-muted-foreground truncate">
                  {signedInAccount.email} ·{' '}
                  {inTauri ? 'Desktop Account Session' : 'Scace Web Auth'}
                </p>
              </div>
            )}

            {inTauri && isPaired && deviceContext && (
              <div className="rounded border border-border bg-surface-low p-2.5 text-[11px] space-y-1">
                <p className="font-medium text-foreground">
                  {deviceContext.branch?.name} ·{' '}
                  <span className="font-mono-tabular">{deviceContext.device?.deviceCode}</span>
                </p>
                <p className="font-mono-tabular text-muted-foreground truncate">
                  Auth: {machineAuthStatus?.authKind || 'DEVICE_CREDENTIAL'} · Idle Lock:{' '}
                  {deviceContext.device?.idleTimeoutMinutes ?? 30}m
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {signedInAccount && signOutHandler && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void signOutHandler()}
                  className="text-xs text-muted-foreground hover:text-destructive"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </Button>
              )}
              {inTauri && isPaired && onUnpairTerminal && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void onUnpairTerminal()}
                  className="text-xs text-muted-foreground hover:text-destructive"
                >
                  <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unpair Terminal</span>
                </Button>
              )}
            </div>
          </article>

          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <h2 className="font-display text-[15px] font-semibold text-foreground">
                Register &amp; Branch
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-success-container text-on-success-container text-[11px] font-medium">
                {inTauri ? 'Rust Machine Backend' : 'Scace Web SDK'}
              </span>
            </div>

            {organizations.length > 0 && onSelectOrganization && (
              <div className="space-y-1">
                <Label className="text-[11px]">Organization Workspace</Label>
                <Select
                  value={activeOrganization?.id || organizations[0]?.id || ''}
                  onValueChange={(orgId) => {
                    if (orgId) void onSelectOrganization(orgId);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Select organization..." />
                  </SelectTrigger>
                  <SelectContent>
                    {organizations.map((org) => (
                      <SelectItem key={org.id} value={org.id}>
                        {org.name}
                        {org.role ? ` (${org.role})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px]">Branch Location</Label>
                {locations.length > 0 && onSelectBranchLocation ? (
                  <Select
                    value={activeLocationId || locations[0]?.id || ''}
                    onValueChange={(locId) => {
                      if (!locId) return;
                      const matched = locations.find((l) => l.id === locId);
                      if (matched) {
                        setDraft({ ...draft, branchLocation: matched.name });
                      }
                      void onSelectBranchLocation(locId);
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select branch...">
                        {(() => {
                          const loc = locations.find(
                            (l) => l.id === (activeLocationId || locations[0]?.id || ''),
                          );
                          return loc
                            ? loc.code
                              ? `${loc.code} · ${loc.name}`
                              : loc.name
                            : draft.branchLocation || undefined;
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((loc) => (
                        <SelectItem key={loc.id} value={loc.id}>
                          {loc.code ? `${loc.code} · ${loc.name}` : loc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={deviceContext?.branch?.name || shift.branchName || draft.branchLocation}
                    readOnly
                    className="h-8 text-xs bg-surface-low"
                  />
                )}
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Register Number</Label>
                <Input
                  value={draft.registerNumber}
                  onChange={(e) => setDraft({ ...draft, registerNumber: e.target.value })}
                  className="h-8 text-xs font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Price List</Label>
                <Select
                  value={draft.priceList}
                  onValueChange={(v) => {
                    if (v !== null) setDraft({ ...draft, priceList: v });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Enterprise Tier">Enterprise Tier</SelectItem>
                    <SelectItem value="Standard Retail">Standard Retail</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Default Tax Rate (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={draft.taxRate}
                  onChange={(e) =>
                    setDraft({ ...draft, taxRate: Number(e.target.value) || 0 })
                  }
                  className="h-8 text-xs font-mono-tabular"
                />
              </div>
            </div>
          </article>

          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
            <h2 className="font-display text-[15px] font-semibold text-foreground">
              Payment &amp; Mobile Money
            </h2>
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-foreground">M-Pesa STK Push</p>
                  <p className="text-xs text-muted-foreground">
                    Till {draft.mpesaTill} · Instant Daraja callback
                  </p>
                </div>
                <Switch
                  checked={draft.mpesaEnabled}
                  onCheckedChange={(v) => setDraft({ ...draft, mpesaEnabled: v })}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-foreground">Auto-Open Cash Drawer</p>
                  <p className="text-xs text-muted-foreground">Trigger RJ12 kick on cash tender</p>
                </div>
                <Switch
                  checked={draft.autoOpenDrawer}
                  onCheckedChange={(v) => setDraft({ ...draft, autoOpenDrawer: v })}
                />
              </div>
            </div>
          </article>
        </section>

        {/* Right Column */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <h2 className="font-display text-[15px] font-semibold text-foreground">
                Peripherals &amp; Receipts
              </h2>
              <span className="text-[11px] font-medium text-success">
                {inTauri
                  ? `${serialPorts.length} serial ports detected · HID active`
                  : webSerialConnected
                    ? `Connected · ${webSerialLabel || 'Web Serial ESC/POS'}`
                    : 'Not paired · Web HID & Camera ready'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px]">Thermal Receipt Printer</Label>
                <Select
                  value={draft.printerName}
                  onValueChange={(v) => {
                    if (v !== null) setDraft({ ...draft, printerName: v });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Epson TM-T88VII (80mm USB)">
                      Epson TM-T88VII (80mm USB)
                    </SelectItem>
                    <SelectItem value="Star TSP143III (LAN)">Star TSP143III (LAN)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Barcode Scanner</Label>
                <Select
                  value={draft.scannerName}
                  onValueChange={(v) => {
                    if (v !== null) setDraft({ ...draft, scannerName: v });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Honeywell Xenon 1950g (HID)">
                      Honeywell Xenon 1950g (HID)
                    </SelectItem>
                    <SelectItem value="Zebra DS2208 (USB)">Zebra DS2208 (USB)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Printer Transport Mode</Label>
                <Select
                  value={draft.printerType}
                  onValueChange={(v) => {
                    if (v !== null) setDraft({ ...draft, printerType: v });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tcp">ESC/POS Network TCP (Port 9100)</SelectItem>
                    <SelectItem value="serial">ESC/POS USB / Serial Port</SelectItem>
                    <SelectItem value="browser">80mm Thermal Browser Print</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {draft.printerType === 'tcp' ? 'Printer IP:Port' : 'Serial Port / Device'}
                </Label>
                <Input
                  value={draft.printerTarget}
                  onChange={(e) => setDraft({ ...draft, printerTarget: e.target.value })}
                  placeholder={draft.printerType === 'tcp' ? '192.168.1.50:9100' : 'COM3 or /dev/ttyUSB0'}
                  className="h-8 text-xs font-mono-tabular"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!inTauri && isWebSerialSupported() && (
                <>
                  <Button type="button" variant="outline" size="sm" onClick={handleConnectWebSerial}>
                    <Usb className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{webSerialConnected ? 'Pair Different Serial Port' : 'Pair Web Serial Printer'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reconnectingSerial}
                    onClick={handleReconnectWebSerial}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{reconnectingSerial ? 'Reconnecting...' : 'Reconnect'}</span>
                  </Button>
                  {webSerialConnected && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleDisconnectWebSerial}
                    >
                      <Unplug className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Disconnect</span>
                    </Button>
                  )}
                </>
              )}
              {onRunPrinterDiagnostics && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={runningDiagnostics}
                  onClick={handleRunDiagnostics}
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{runningDiagnostics ? 'Testing...' : 'Test Print & Diagnostics'}</span>
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={onOpenDrawerTest}>
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Test RJ12 Drawer Kick</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onTriggerTestScan('6901234540121')}
              >
                <ScanBarcode className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Test Barcode Scan</span>
              </Button>
              {onOpenReceiptCustomization && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenReceiptCustomization}
                >
                  <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Customize Receipt Layout</span>
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-3 pt-3 border-t border-border">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-foreground">Auto-Print Customer Receipt</p>
                  <p className="text-xs text-muted-foreground">
                    Print thermal slip immediately after payment
                  </p>
                </div>
                <Switch
                  checked={draft.autoPrintReceipt}
                  onCheckedChange={(v) => setDraft({ ...draft, autoPrintReceipt: v })}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-foreground">Send Digital Receipt via Email</p>
                  <p className="text-xs text-muted-foreground">
                    Email PDF invoice when customer account is linked
                  </p>
                </div>
                <Switch
                  checked={draft.emailDigitalReceipt}
                  onCheckedChange={(v) => setDraft({ ...draft, emailDigitalReceipt: v })}
                />
              </div>
            </div>
          </article>

          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <h2 className="font-display text-[15px] font-semibold text-foreground">
                Shift &amp; Security Controls
              </h2>
              <span className="font-mono-tabular text-xs text-muted-foreground">
                Open since {shift.openedAt}
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Require Manager PIN for Refunds
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Enforce 6-digit supervisor approval on voids &amp; returns
                  </p>
                </div>
                <Switch
                  checked={draft.requireManagerPinForRefunds}
                  onCheckedChange={(v) =>
                    setDraft({ ...draft, requireManagerPinForRefunds: v })
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Blind Cash Count at Shift Close
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Hide expected drawer balance until cashier submits count
                  </p>
                </div>
                <Switch
                  checked={draft.blindCashCount}
                  onCheckedChange={(v) => setDraft({ ...draft, blindCashCount: v })}
                />
              </div>
            </div>

            <div className="pt-3 border-t border-border flex items-center justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs font-medium text-foreground">
                  Active Cashier: {shift.cashierName}
                </p>
                <p className="font-mono-tabular text-xs text-muted-foreground">
                  Drawer Float: {formatKsh(shift.openingFloat)} · {salesCountToday} sales today
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={onPrintZReport}>
                Close Shift &amp; Z-Report
              </Button>
            </div>
          </article>

          {fulfillmentPolicy && onSaveFulfillmentPolicy && (
            <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div>
                  <h2 className="font-display text-[15px] font-semibold text-foreground">
                    Preorder &amp; Pickup Policy
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Organization-wide rules shared across POS and Production
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="preorder-routing-select"
                    className="text-xs font-medium text-foreground"
                  >
                    When should preorders enter Production?
                  </Label>
                  <Select
                    value={fulfillmentPolicy.preorderProductionRouting}
                    onValueChange={(v) => {
                      if (!v) return;
                      void onSaveFulfillmentPolicy({
                        preorderProductionRouting: v as PreorderProductionRouting,
                      });
                    }}
                  >
                    <SelectTrigger id="preorder-routing-select" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AUTO_ON_SUBMIT">
                        Automatically on submit
                      </SelectItem>
                      <SelectItem value="AUTO_AFTER_DEPOSIT">
                        Automatically after deposit is paid
                      </SelectItem>
                      <SelectItem value="MANUAL_PUSH">
                        Manual push to Production
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      Require Full Payment Before Pickup
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Block customer pickup handoff until remaining balance reaches zero
                    </p>
                  </div>
                  <Switch
                    checked={fulfillmentPolicy.requireFullPaymentForPickup}
                    onCheckedChange={(v) =>
                      void onSaveFulfillmentPolicy({
                        requireFullPaymentForPickup: v,
                      })
                    }
                  />
                </div>
              </div>
            </article>
          )}

          <article className="bg-card border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5 gap-2">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-foreground">
                  Print Queue &amp; Diagnostics
                </h2>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {failedJobsCount} failed · {printJobs.length} total tracked
                </p>
              </div>
              {completedJobsCount > 0 && onClearCompletedPrintJobs && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void onClearCompletedPrintJobs()}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>Clear Completed</span>
                </Button>
              )}
            </div>

            {printJobs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                No queued or failed print jobs. Hardware print failures log here for retry.
              </p>
            ) : (
              <div className="divide-y divide-border rounded border border-border bg-surface-low/40">
                {printJobs.map((job) => {
                  const isFailed = job.status === 'failed';
                  return (
                    <div
                      key={job.id}
                      className="px-3 py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-tabular text-xs font-semibold text-foreground">
                            {job.referenceNumber}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium',
                              isFailed
                                ? 'bg-destructive/15 text-destructive'
                                : 'bg-success-container text-on-success-container',
                            )}
                          >
                            {isFailed && <AlertTriangle className="w-3 h-3" aria-hidden="true" />}
                            <span>{isFailed ? 'Failed' : 'Completed'}</span>
                          </span>
                          <span className="font-mono-tabular text-[11px] text-muted-foreground">
                            {job.jobType} · {job.paperWidth} · {job.attempts}{' '}
                            {job.attempts === 1 ? 'attempt' : 'attempts'}
                          </span>
                        </div>
                        {job.lastError && (
                          <p className="text-[11px] text-destructive mt-1 break-words">
                            {job.lastError}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isFailed && onRetryPrintJob && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={retryingJobId === job.id}
                            onClick={() => void handleRetryJob(job.id)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            <span>{retryingJobId === job.id ? 'Retrying...' : 'Retry'}</span>
                          </Button>
                        )}
                        {onDismissPrintJob && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void onDismissPrintJob(job.id)}
                            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                          >
                            Dismiss
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </section>
      </main>
    </div>
  );
}
