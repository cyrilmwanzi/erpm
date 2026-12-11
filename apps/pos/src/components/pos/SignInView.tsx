import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  Settings2,
  Smartphone,
  Unlink,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/src/components/ui/select';
import { cn, isTauriRuntime } from '@/src/lib/utils';
import { DEFAULT_SCACE_API_URL, DEFAULT_SCACE_AUTH_URL } from '@/src/services/scaceSdk';
import type {
  ScaceAuthUser,
  ScaceBranchInfo,
  ScaceCheckInInput,
  ScaceDeviceCodeStart,
  ScaceDeviceContext,
  ScaceMachineAuthStatus,
  ScaceOrganizationSummary,
  ScacePairingInput,
  ScaceUserSignInInput,
} from '@/src/types/pos';

interface SignInViewProps {
  apiBaseUrl?: string;
  authPortalUrl?: string;
  // Web Auth (OAuth PKCE or Email Sign-In) + Org/Branch selection props
  webUser?: ScaceAuthUser | null;
  organizations?: ScaceOrganizationSummary[];
  selectedOrganizationId?: string | null;
  locations?: ScaceBranchInfo[];
  selectedLocationId?: string | null;
  locationsLoading?: boolean;
  oauthBusy?: boolean;
  oauthError?: string | null;
  onStartWebOAuth?: (params: { apiBaseUrl: string; authPortalUrl: string }) => Promise<void>;
  onSignInWebWithEmail?: (input: ScaceUserSignInInput) => Promise<void>;
  onSelectWebOrganization?: (organizationId: string) => Promise<void>;
  onConfirmWebBranch?: (locationId: string) => Promise<void>;
  onSignOutWeb?: () => Promise<void>;
  // Desktop Machine Auth + Desktop User Organization Login props
  isPaired?: boolean;
  deviceContext?: ScaceDeviceContext | null;
  machineAuthStatus?: ScaceMachineAuthStatus | null;
  desktopUser?: ScaceAuthUser | null;
  onSignInDesktopUser?: (input: ScaceUserSignInInput) => Promise<void>;
  onSelectDesktopOrganization?: (organizationId: string) => Promise<void>;
  onConfirmDesktopBranch?: (locationId: string) => Promise<void>;
  onSignOutDesktopUser?: () => Promise<void>;
  onRefreshLocations?: () => Promise<void>;
  onPairTerminal?: (input: ScacePairingInput) => Promise<void>;
  onStartDeviceCode?: (params: {
    apiBaseUrl: string;
    organizationSlug?: string;
    terminalName?: string;
  }) => Promise<ScaceDeviceCodeStart>;
  onPollDeviceCode?: (deviceCode: string) => Promise<{
    status: string;
    message?: string;
  }>;
  onOperatorCheckIn?: (input: ScaceCheckInInput) => Promise<void>;
  onUnpairTerminal?: () => Promise<void>;
}

export function SignInView({
  apiBaseUrl = DEFAULT_SCACE_API_URL,
  authPortalUrl = DEFAULT_SCACE_AUTH_URL,
  webUser = null,
  organizations = [],
  selectedOrganizationId = null,
  locations = [],
  selectedLocationId = null,
  locationsLoading = false,
  oauthBusy = false,
  oauthError = null,
  onStartWebOAuth,
  onSignInWebWithEmail,
  onSelectWebOrganization,
  onConfirmWebBranch,
  onSignOutWeb,
  isPaired = false,
  deviceContext = null,
  machineAuthStatus = null,
  desktopUser = null,
  onSignInDesktopUser,
  onSelectDesktopOrganization,
  onConfirmDesktopBranch,
  onSignOutDesktopUser,
  onRefreshLocations,
  onPairTerminal,
  onStartDeviceCode,
  onPollDeviceCode,
  onOperatorCheckIn,
  onUnpairTerminal,
}: SignInViewProps) {
  const inTauri = isTauriRuntime();

  const [cloudUrl, setCloudUrl] = useState(apiBaseUrl || DEFAULT_SCACE_API_URL);
  const [authUrl, setAuthUrl] = useState(authPortalUrl || DEFAULT_SCACE_AUTH_URL);
  const [showEndpoints, setShowEndpoints] = useState(false);
  const [branchSelection, setBranchSelection] = useState(selectedLocationId || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Web & Desktop user email sign-in state
  const [webAuthTab, setWebAuthTab] = useState<'oauth' | 'email'>('oauth');
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [showAccountPassword, setShowAccountPassword] = useState(false);

  // Desktop pairing tabs: setup code/token, RFC 8628 device code, or organization account sign-in
  const [pairingTab, setPairingTab] = useState<'setup' | 'device-code' | 'user-signin'>('setup');
  const [pairingCredentialInput, setPairingCredentialInput] = useState('');
  const [terminalName, setTerminalName] = useState('Front Counter Till #1');
  const [deviceOrgSlug, setDeviceOrgSlug] = useState('');
  const [deviceChallenge, setDeviceChallenge] = useState<ScaceDeviceCodeStart | null>(null);
  const [devicePollStatus, setDevicePollStatus] = useState<string>('idle');
  const [devicePollIntervalSec, setDevicePollIntervalSec] = useState<number>(5);
  const [copiedCode, setCopiedCode] = useState(false);

  // Desktop Operator Check-In state
  const [checkInMethod, setCheckInMethod] = useState<'pin' | 'badge'>('pin');
  const [operatorPin, setOperatorPin] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [badgeCode, setBadgeCode] = useState('');
  const [showOperatorPin, setShowOperatorPin] = useState(false);
  const [needsDisambiguation, setNeedsDisambiguation] = useState(false);

  useEffect(() => {
    setCloudUrl(apiBaseUrl || DEFAULT_SCACE_API_URL);
  }, [apiBaseUrl]);

  useEffect(() => {
    setAuthUrl(authPortalUrl || DEFAULT_SCACE_AUTH_URL);
  }, [authPortalUrl]);

  useEffect(() => {
    if (selectedLocationId && locations.some((l) => l.id === selectedLocationId)) {
      setBranchSelection(selectedLocationId);
      return;
    }
    if (locations.length > 0 && !locations.some((l) => l.id === branchSelection)) {
      setBranchSelection(locations[0].id);
    } else if (locations.length === 0) {
      setBranchSelection('');
    }
  }, [locations, selectedLocationId, branchSelection]);

  // RFC 8628 Device Code polling loop (Desktop only)
  useEffect(() => {
    if (!inTauri || isPaired || !deviceChallenge || !onPollDeviceCode) return;
    if (devicePollStatus === 'DENIED' || devicePollStatus === 'EXPIRED' || devicePollStatus === 'APPROVED') {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      try {
        const res = await onPollDeviceCode(deviceChallenge.deviceCode);
        if (cancelled) return;
        const normalized = res.status.toUpperCase();
        setDevicePollStatus(normalized);
        if (normalized === 'SLOW_DOWN') {
          setDevicePollIntervalSec((prev) => prev + 5);
        } else if (normalized === 'DENIED' || normalized === 'EXPIRED') {
          setErrorMsg(
            res.message ||
              (normalized === 'EXPIRED'
                ? 'Device authorization code expired. Request a new code.'
                : 'Device authorization was denied.'),
          );
        } else if (normalized === 'APPROVED') {
          setDeviceChallenge(null);
        }
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to check device authorization status.');
      }
    }, Math.max(2, devicePollIntervalSec) * 1000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    inTauri,
    isPaired,
    deviceChallenge,
    devicePollStatus,
    devicePollIntervalSec,
    onPollDeviceCode,
  ]);

  useEffect(() => {
    setSubmitting(false);
  }, [webUser, desktopUser, isPaired, oauthBusy]);

  const activeError = errorMsg || oauthError || '';
  const activeAccountUser = !inTauri ? webUser : !isPaired ? desktopUser : null;
  const activeOrgHandler = !inTauri ? onSelectWebOrganization : onSelectDesktopOrganization;
  const activeConfirmBranchHandler = !inTauri ? onConfirmWebBranch : onConfirmDesktopBranch;
  const activeSignOutHandler = !inTauri ? onSignOutWeb : onSignOutDesktopUser;

  const handleStartWebSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onStartWebOAuth) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await onStartWebOAuth({
        apiBaseUrl: cloudUrl.trim() || DEFAULT_SCACE_API_URL,
        authPortalUrl: authUrl.trim() || DEFAULT_SCACE_AUTH_URL,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Scace Auth sign-in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccountEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const handler = inTauri ? onSignInDesktopUser : onSignInWebWithEmail;
    if (!handler) return;
    const trimmedEmail = accountEmail.trim();
    if (!trimmedEmail || !accountPassword) {
      setErrorMsg('Enter your organization email and password.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      await handler({
        apiBaseUrl: cloudUrl.trim() || DEFAULT_SCACE_API_URL,
        email: trimmedEmail,
        password: accountPassword,
      });
      setAccountPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBranchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConfirmBranchHandler || !branchSelection) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await activeConfirmBranchHandler(branchSelection);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open branch workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePairingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onPairTerminal) return;
    const raw = pairingCredentialInput.trim();
    if (!raw) {
      setErrorMsg('Enter an 8-character setup code or scace_dsetup_ token.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const isToken = raw.startsWith('scace_dsetup_');
      await onPairTerminal({
        apiBaseUrl: cloudUrl.trim() || DEFAULT_SCACE_API_URL,
        setupToken: isToken ? raw : undefined,
        setupCode: isToken ? undefined : raw,
        terminalName: terminalName.trim() || undefined,
      });
      setPairingCredentialInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to pair terminal with Scace API.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartDeviceCodeFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onStartDeviceCode) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const started = await onStartDeviceCode({
        apiBaseUrl: cloudUrl.trim() || DEFAULT_SCACE_API_URL,
        organizationSlug: deviceOrgSlug.trim() || undefined,
        terminalName: terminalName.trim() || undefined,
      });
      setDeviceChallenge(started);
      setDevicePollStatus('PENDING');
      setDevicePollIntervalSec(Math.max(3, started.interval || 5));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to request device authorization code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualPollDeviceCode = async () => {
    if (!deviceChallenge || !onPollDeviceCode) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await onPollDeviceCode(deviceChallenge.deviceCode);
      const normalized = res.status.toUpperCase();
      setDevicePollStatus(normalized);
      if (normalized === 'APPROVED') {
        setDeviceChallenge(null);
      } else if (normalized === 'DENIED' || normalized === 'EXPIRED') {
        setErrorMsg(res.message || `Device code ${normalized.toLowerCase()}.`);
      } else {
        toast.info('Still awaiting approval in Scace Auth.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to poll device code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUserCode = async () => {
    if (!deviceChallenge) return;
    try {
      await navigator.clipboard.writeText(deviceChallenge.userCode);
      setCopiedCode(true);
      toast.success('Device code copied');
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      toast.error('Clipboard access unavailable');
    }
  };

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onOperatorCheckIn) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (checkInMethod === 'badge') {
        if (!badgeCode.trim()) {
          setErrorMsg('Scan or enter a staff badge code.');
          return;
        }
        await onOperatorCheckIn({ badgeCode: badgeCode.trim() });
      } else {
        if (!/^\d{4,12}$/.test(operatorPin.trim())) {
          setErrorMsg('Enter a 4–12 digit cashier PIN.');
          return;
        }
        await onOperatorCheckIn({
          pin: operatorPin.trim(),
          employeeCode: employeeCode.trim() || undefined,
        });
      }
      setOperatorPin('');
      setBadgeCode('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Staff check-in failed.';
      if (/multiple staff/i.test(msg)) {
        setNeedsDisambiguation(true);
      }
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnpair = async () => {
    if (!onUnpairTerminal) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await onUnpairTerminal();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-6">
      <main className="w-full max-w-[440px] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path d="M4 7l8-4 8 4-8 4-8-4z" />
                <path d="M4 12l8 4 8-4" />
                <path d="M4 17l8 4 8-4" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground leading-tight">Scace POS</p>
              <p className="text-[11px] text-muted-foreground">
                {inTauri
                  ? isPaired
                    ? `${deviceContext?.branch?.name ?? 'Bound Branch'} · ${deviceContext?.device?.deviceCode ?? 'Desktop Terminal'}`
                    : desktopUser
                      ? `${desktopUser.email || desktopUser.name || 'Signed In'} · Select Branch`
                      : 'Desktop Terminal & Organization Auth'
                  : webUser
                    ? `${webUser.email || webUser.name || 'Signed In'} · Select Branch`
                    : 'Web Register Sign-In'}
              </p>
            </div>
          </div>

          <span
            className={cn(
              'text-[11px] font-medium whitespace-nowrap',
              inTauri
                ? isPaired || desktopUser
                  ? 'text-success'
                  : 'text-info'
                : webUser
                  ? 'text-success'
                  : 'text-info',
            )}
          >
            {inTauri
              ? isPaired
                ? machineAuthStatus?.authKind === 'OAUTH_BEARER'
                  ? 'Device Authorized'
                  : 'Terminal Paired'
                : desktopUser
                  ? 'Account Authorized'
                  : 'Unpaired'
              : webUser
                ? 'Authorized'
                : webAuthTab === 'email'
                  ? 'Email Session'
                  : 'OAuth 2.1 PKCE'}
          </span>
        </div>

        {/* WEB POS AUTHORIZATION (Scace Auth OAuth 2.1 PKCE Redirect or Email Sign-In) */}
        {!inTauri && !webUser && (
          <section className="bg-card border border-border rounded-md p-6 flex flex-col gap-4">
            <div>
              <h1 className="font-display text-lg font-semibold text-foreground">
                Sign in to Scace POS
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Authenticate with your organization account, then choose your workspace organization
                and branch.
              </p>
            </div>

            {onSignInWebWithEmail && (
              <div
                role="tablist"
                aria-label="Web sign-in method"
                className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={webAuthTab === 'oauth'}
                  onClick={() => {
                    setWebAuthTab('oauth');
                    setErrorMsg('');
                  }}
                  className={cn(
                    'py-1.5 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                    webAuthTab === 'oauth'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Scace Auth
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={webAuthTab === 'email'}
                  onClick={() => {
                    setWebAuthTab('email');
                    setErrorMsg('');
                  }}
                  className={cn(
                    'py-1.5 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                    webAuthTab === 'email'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Email Sign-In
                </button>
              </div>
            )}

            {webAuthTab === 'oauth' ? (
              <form onSubmit={handleStartWebSignIn} className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">
                    Auth Portal:{' '}
                    <span className="font-mono-tabular text-foreground">{authUrl}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowEndpoints((v) => !v)}
                    className="text-[11px] font-medium text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Settings2 className="w-3 h-3" aria-hidden="true" />
                    <span>{showEndpoints ? 'Hide Hosts' : 'Configure Hosts'}</span>
                  </button>
                </div>

                {showEndpoints && (
                  <div className="rounded border border-border bg-surface-low p-3 flex flex-col gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="web-scace-api-url" className="text-[11px]">
                        Scace API Host
                      </Label>
                      <Input
                        id="web-scace-api-url"
                        type="url"
                        value={cloudUrl}
                        onChange={(e) => setCloudUrl(e.target.value)}
                        placeholder="https://api.scace.io"
                        className="h-8 font-mono-tabular text-xs bg-card"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="web-scace-auth-url" className="text-[11px]">
                        Scace Auth Portal
                      </Label>
                      <Input
                        id="web-scace-auth-url"
                        type="url"
                        value={authUrl}
                        onChange={(e) => setAuthUrl(e.target.value)}
                        placeholder="https://auth.scace.io"
                        className="h-8 font-mono-tabular text-xs bg-card"
                        required
                      />
                    </div>
                  </div>
                )}

                {activeError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                    {activeError}
                  </p>
                )}

                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting || oauthBusy}
                  className="w-full mt-1"
                >
                  {oauthBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{oauthBusy ? 'Completing Sign-In...' : 'Sign in with Scace Auth'}</span>
                </Button>
              </form>
            ) : (
              <form onSubmit={handleAccountEmailSubmit} className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground truncate">
                    API: <span className="font-mono-tabular text-foreground">{cloudUrl}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowEndpoints((v) => !v)}
                    className="text-[11px] font-medium text-primary hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Settings2 className="w-3 h-3" aria-hidden="true" />
                    <span>{showEndpoints ? 'Hide Host' : 'Configure Host'}</span>
                  </button>
                </div>

                {showEndpoints && (
                  <div className="rounded border border-border bg-surface-low p-3">
                    <div className="space-y-1">
                      <Label htmlFor="web-email-api-url" className="text-[11px]">
                        Scace API Host
                      </Label>
                      <Input
                        id="web-email-api-url"
                        type="url"
                        value={cloudUrl}
                        onChange={(e) => setCloudUrl(e.target.value)}
                        placeholder="https://api.scace.io"
                        className="h-8 font-mono-tabular text-xs bg-card"
                        required
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="web-user-email">Organization Email</Label>
                  <Input
                    id="web-user-email"
                    type="email"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    placeholder="cashier@company.com"
                    autoComplete="email"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="web-user-password">Password</Label>
                  <div className="relative">
                    <KeyRound
                      className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <Input
                      id="web-user-password"
                      type={showAccountPassword ? 'text' : 'password'}
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="Enter account password"
                      className="pl-9 pr-9"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountPassword((v) => !v)}
                      aria-label={showAccountPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showAccountPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {activeError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                    {activeError}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{submitting ? 'Signing In...' : 'Sign In with Email'}</span>
                </Button>
              </form>
            )}
          </section>
        )}

        {/* SHARED WORKSPACE & BRANCH SELECTION (Web Signed-In Users OR Desktop User Account Session) */}
        {activeAccountUser && (
          <section className="bg-card border border-border rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div className="min-w-0">
                <h1 className="font-display text-lg font-semibold text-foreground">
                  Select Workspace &amp; Branch
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  Signed in as{' '}
                  <span className="font-medium text-foreground">
                    {activeAccountUser.name || activeAccountUser.email || activeAccountUser.id}
                  </span>
                </p>
              </div>
              {activeSignOutHandler && (
                <button
                  type="button"
                  onClick={() => void activeSignOutHandler()}
                  className="text-[11px] font-medium text-muted-foreground hover:text-destructive inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>

            <form onSubmit={handleConfirmBranchSubmit} className="flex flex-col gap-3.5">
              {organizations.length > 0 ? (
                <div className="space-y-1.5">
                  <Label htmlFor="pos-workspace-org" className="text-xs flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Organization</span>
                  </Label>
                  <Select
                    value={selectedOrganizationId || organizations[0]?.id || ''}
                    onValueChange={(orgId) => {
                      if (activeOrgHandler) {
                        void activeOrgHandler(orgId);
                      }
                    }}
                  >
                    <SelectTrigger id="pos-workspace-org" className="text-xs">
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
              ) : (
                <p className="text-xs text-warning bg-warning/10 border border-warning/25 rounded px-3 py-2">
                  No organization membership found for this account yet.
                </p>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="pos-workspace-branch" className="text-xs flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Branch Location</span>
                  </Label>
                  {onRefreshLocations && (
                    <button
                      type="button"
                      onClick={() => void onRefreshLocations()}
                      disabled={locationsLoading}
                      className="text-[11px] text-primary hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={cn('w-3 h-3', locationsLoading && 'animate-spin')}
                        aria-hidden="true"
                      />
                      <span>Refresh</span>
                    </button>
                  )}
                </div>
                <Select
                  value={branchSelection}
                  onValueChange={setBranchSelection}
                  disabled={locationsLoading || locations.length === 0}
                >
                  <SelectTrigger id="pos-workspace-branch" className="text-xs">
                    <SelectValue
                      placeholder={
                        locationsLoading
                          ? 'Loading branches...'
                          : locations.length === 0
                            ? 'No active branches available'
                            : 'Select a branch...'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.code ? `${loc.code} · ${loc.name}` : loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {activeError && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                  {activeError}
                </p>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={submitting || locationsLoading || !branchSelection}
                className="w-full mt-1"
              >
                <Cloud className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Loading Register...' : 'Open Register'}</span>
              </Button>
            </form>
          </section>
        )}

        {/* DESKTOP POS AUTHORIZATION (Setup Code / Token + RFC 8628 Device Code + Account Sign-In) */}
        {inTauri && !isPaired && !desktopUser && (
          <section className="bg-card border border-border rounded-md p-6 flex flex-col gap-4">
            <div>
              <h1 className="font-display text-lg font-semibold text-foreground">
                Authorize Desktop Terminal
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Pair this machine with a setup credential, device code, or sign in to your
                organization account.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Desktop authorization method"
              className="grid grid-cols-3 gap-1 rounded-md bg-muted p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={pairingTab === 'setup'}
                onClick={() => {
                  setPairingTab('setup');
                  setErrorMsg('');
                }}
                className={cn(
                  'py-1.5 px-2 rounded-sm text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap',
                  pairingTab === 'setup'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Setup Code / Token
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pairingTab === 'device-code'}
                onClick={() => {
                  setPairingTab('device-code');
                  setErrorMsg('');
                }}
                className={cn(
                  'py-1.5 px-2 rounded-sm text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap',
                  pairingTab === 'device-code'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Device Code (RFC 8628)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pairingTab === 'user-signin'}
                onClick={() => {
                  setPairingTab('user-signin');
                  setErrorMsg('');
                }}
                className={cn(
                  'py-1.5 px-2 rounded-sm text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap',
                  pairingTab === 'user-signin'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Account Sign-In
              </button>
            </div>

            {pairingTab === 'setup' ? (
              <form onSubmit={handlePairingSubmit} className="flex flex-col gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="scace-api-url">Scace API Host</Label>
                  <Input
                    id="scace-api-url"
                    type="url"
                    value={cloudUrl}
                    onChange={(e) => setCloudUrl(e.target.value)}
                    placeholder="https://api.scace.io"
                    className="font-mono-tabular text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="scace-setup-credential">Setup Code or Setup Token</Label>
                  <div className="relative">
                    <Link2
                      className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <Input
                      id="scace-setup-credential"
                      type="text"
                      value={pairingCredentialInput}
                      onChange={(e) => setPairingCredentialInput(e.target.value)}
                      placeholder="ABCD-EFGH or scace_dsetup_..."
                      className="pl-9 font-mono-tabular text-xs"
                      autoComplete="off"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="scace-terminal-name">Terminal Label (Optional)</Label>
                  <Input
                    id="scace-terminal-name"
                    type="text"
                    value={terminalName}
                    onChange={(e) => setTerminalName(e.target.value)}
                    placeholder="Front Counter Till #1"
                    className="text-xs"
                  />
                </div>

                {activeError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                    {activeError}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                  <Cloud className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Pairing Terminal...' : 'Initialize & Pair Terminal'}</span>
                </Button>
              </form>
            ) : pairingTab === 'user-signin' ? (
              <form onSubmit={handleAccountEmailSubmit} className="flex flex-col gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="desktop-user-api-url">Scace API Host</Label>
                  <Input
                    id="desktop-user-api-url"
                    type="url"
                    value={cloudUrl}
                    onChange={(e) => setCloudUrl(e.target.value)}
                    placeholder="https://api.scace.io"
                    className="font-mono-tabular text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="desktop-user-email">Organization Email</Label>
                  <Input
                    id="desktop-user-email"
                    type="email"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    placeholder="cashier@company.com"
                    autoComplete="email"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="desktop-user-password">Password</Label>
                  <div className="relative">
                    <KeyRound
                      className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <Input
                      id="desktop-user-password"
                      type={showAccountPassword ? 'text' : 'password'}
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="Enter account password"
                      className="pl-9 pr-9"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountPassword((v) => !v)}
                      aria-label={showAccountPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showAccountPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {activeError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                    {activeError}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Signing In...' : 'Sign In to Organization'}</span>
                </Button>
              </form>
            ) : !deviceChallenge ? (
              <form onSubmit={handleStartDeviceCodeFlow} className="flex flex-col gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="scace-device-api-url">Scace API Host</Label>
                  <Input
                    id="scace-device-api-url"
                    type="url"
                    value={cloudUrl}
                    onChange={(e) => setCloudUrl(e.target.value)}
                    placeholder="https://api.scace.io"
                    className="font-mono-tabular text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="scace-device-org">Organization Slug (Optional)</Label>
                  <Input
                    id="scace-device-org"
                    type="text"
                    value={deviceOrgSlug}
                    onChange={(e) => setDeviceOrgSlug(e.target.value)}
                    placeholder="e.g. meridian-logistics"
                    className="font-mono-tabular text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="scace-device-terminal-name">Terminal Label (Optional)</Label>
                  <Input
                    id="scace-device-terminal-name"
                    type="text"
                    value={terminalName}
                    onChange={(e) => setTerminalName(e.target.value)}
                    placeholder="Front Counter Till #1"
                    className="text-xs"
                  />
                </div>

                {activeError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                    {activeError}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Requesting Code...' : 'Request Device Code'}</span>
                </Button>
              </form>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="rounded-md border border-border bg-surface-low p-4 text-center space-y-2">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                    Enter this code in Scace Auth
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-mono-tabular text-2xl font-bold tracking-widest text-foreground">
                      {deviceChallenge.userCode}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Copy device user code"
                      onClick={() => void handleCopyUserCode()}
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Visit{' '}
                    <span className="font-mono-tabular font-medium text-foreground break-all">
                      {deviceChallenge.verificationUri}
                    </span>{' '}
                    on another device and pick the branch for this terminal.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground px-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden="true" />
                    <span>
                      {devicePollStatus === 'SLOW_DOWN'
                        ? 'Slowing poll interval...'
                        : 'Waiting for authorization...'}
                    </span>
                  </span>
                  <a
                    href={deviceChallenge.verificationUriComplete || deviceChallenge.verificationUri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary font-medium hover:underline"
                  >
                    <span>Open Verification</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>

                {activeError && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                    {activeError}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDeviceChallenge(null);
                      setDevicePollStatus('idle');
                      setErrorMsg('');
                    }}
                  >
                    Start Over
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={submitting}
                    onClick={() => void handleManualPollDeviceCode()}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Check Approval Now</span>
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* DESKTOP STAFF CHECK-IN (Once Machine Is Authorized) */}
        {inTauri && isPaired && (
          <section className="bg-card border border-border rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-lg font-semibold text-foreground">
                  Cashier Check-In
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {deviceContext?.branch?.name ?? 'Bound Branch'} ·{' '}
                  {deviceContext?.device?.name || deviceContext?.device?.deviceCode || 'Terminal'}
                </p>
              </div>
              {onUnpairTerminal && (
                <button
                  type="button"
                  onClick={() => void handleUnpair()}
                  disabled={submitting}
                  className="text-[11px] font-medium text-muted-foreground hover:text-destructive inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Unlink className="w-3 h-3" aria-hidden="true" />
                  <span>Unpair</span>
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Operator check-in method"
              className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={checkInMethod === 'pin'}
                onClick={() => {
                  setCheckInMethod('pin');
                  setErrorMsg('');
                }}
                className={cn(
                  'py-1.5 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                  checkInMethod === 'pin'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Staff PIN
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={checkInMethod === 'badge'}
                onClick={() => {
                  setCheckInMethod('badge');
                  setErrorMsg('');
                }}
                className={cn(
                  'py-1.5 px-2.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                  checkInMethod === 'badge'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Badge Scan
              </button>
            </div>

            <form onSubmit={handleCheckInSubmit} className="flex flex-col gap-3.5">
              {checkInMethod === 'pin' ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="cloud-operator-pin">Cashier PIN (4–12 Digits)</Label>
                    <div className="relative">
                      <KeyRound
                        className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <Input
                        id="cloud-operator-pin"
                        type={showOperatorPin ? 'text' : 'password'}
                        inputMode="numeric"
                        value={operatorPin}
                        onChange={(e) => setOperatorPin(e.target.value)}
                        placeholder="Enter cashier PIN"
                        className="pl-9 pr-9 font-mono-tabular tracking-widest"
                        autoFocus
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowOperatorPin((v) => !v)}
                        aria-label={showOperatorPin ? 'Hide PIN' : 'Show PIN'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showOperatorPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {(needsDisambiguation || employeeCode.length > 0) && (
                    <div className="space-y-1.5">
                      <Label htmlFor="cloud-employee-code">Employee Code (Disambiguation)</Label>
                      <Input
                        id="cloud-employee-code"
                        type="text"
                        value={employeeCode}
                        onChange={(e) => setEmployeeCode(e.target.value)}
                        placeholder="e.g. EMP-014"
                        className="font-mono-tabular text-xs uppercase"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="cloud-badge-code">Staff Badge Code</Label>
                  <div className="relative">
                    <BadgeCheck
                      className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <Input
                      id="cloud-badge-code"
                      type="text"
                      value={badgeCode}
                      onChange={(e) => setBadgeCode(e.target.value)}
                      placeholder="Scan or enter BADGE-..."
                      className="pl-9 font-mono-tabular text-xs"
                      autoFocus
                      required
                    />
                  </div>
                </div>
              )}

              {activeError && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                  {activeError}
                </p>
              )}

              <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Checking In...' : 'Check In & Open Register'}</span>
              </Button>
            </form>
          </section>
        )}

        <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
          <span className="font-mono-tabular truncate">{cloudUrl}</span>
          <span className="shrink-0">
            {inTauri ? 'Desktop Rust Machine Auth' : 'Web OAuth PKCE · Scace SDK'}
          </span>
        </div>
      </main>
    </div>
  );
}
