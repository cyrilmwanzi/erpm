import { useState } from 'react';
import {
  BadgeCheck,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  LogIn,
  MonitorOff,
  Unlink,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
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
import { DEFAULT_SCACE_API_URL } from '@/src/services/scaceSdk';
import type {
  AuthRequest,
  PosConnectionMode,
  ScaceCheckInInput,
  ScaceDeviceContext,
  ScacePairingInput,
} from '@/src/types/pos';

interface SignInViewProps {
  defaultBranchRegister: string;
  defaultEmail: string;
  onSignIn: (req: AuthRequest) => Promise<void>;
  connectionMode?: PosConnectionMode;
  isPaired?: boolean;
  apiBaseUrl?: string;
  deviceContext?: ScaceDeviceContext | null;
  onSwitchConnectionMode?: (mode: PosConnectionMode) => Promise<void>;
  onPairTerminal?: (input: ScacePairingInput) => Promise<void>;
  onOperatorCheckIn?: (input: ScaceCheckInInput) => Promise<void>;
  onUnpairTerminal?: () => Promise<void>;
}

const TERMINALS = [
  'BR-04 Chicago · Register #02',
  'BR-04 Chicago · Register #01',
  'HQ-01 Manhattan · Counter #01',
];

export function SignInView({
  defaultBranchRegister,
  defaultEmail,
  onSignIn,
  connectionMode = 'demo',
  isPaired = false,
  apiBaseUrl = DEFAULT_SCACE_API_URL,
  deviceContext = null,
  onSwitchConnectionMode,
  onPairTerminal,
  onOperatorCheckIn,
  onUnpairTerminal,
}: SignInViewProps) {
  const [branchRegister, setBranchRegister] = useState(
    TERMINALS.includes(defaultBranchRegister) ? defaultBranchRegister : TERMINALS[0],
  );
  const [email, setEmail] = useState(defaultEmail || 'elena.rostova@vektor-ops.com');
  const [passwordOrPin, setPasswordOrPin] = useState('123456');
  const [showPin, setShowPin] = useState(false);
  const [keepBound, setKeepBound] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  // Cloud Pairing state
  const [cloudUrl, setCloudUrl] = useState(apiBaseUrl || DEFAULT_SCACE_API_URL);
  const [pairingCredentialInput, setPairingCredentialInput] = useState('');
  const [terminalName, setTerminalName] = useState('Front Counter Till #1');

  // Cloud Operator Check-In state
  const [checkInMethod, setCheckInMethod] = useState<'pin' | 'badge'>('pin');
  const [operatorPin, setOperatorPin] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [badgeCode, setBadgeCode] = useState('');
  const [showOperatorPin, setShowOperatorPin] = useState(false);
  const [needsDisambiguation, setNeedsDisambiguation] = useState(false);

  const inTauri = isTauriRuntime();
  const isCloudMode = connectionMode === 'cloud';

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await onSignIn({
        branchRegister,
        email,
        passwordOrPin,
        keepBound,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in to register.');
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

  const handleSwitchMode = async (mode: PosConnectionMode) => {
    if (!onSwitchConnectionMode) return;
    setErrorMsg('');
    await onSwitchConnectionMode(mode);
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
                {isCloudMode
                  ? isPaired
                    ? `${deviceContext?.branch?.name ?? 'Cloud Branch'} · ${deviceContext?.device?.deviceCode ?? 'Paired Terminal'}`
                    : 'Cloud Terminal Pairing'
                  : 'Local Demo Mode'}
              </p>
            </div>
          </div>

          <span
            className={cn(
              'text-[11px] font-medium whitespace-nowrap',
              isCloudMode ? (isPaired ? 'text-success' : 'text-info') : 'text-warning',
            )}
          >
            {isCloudMode
              ? isPaired
                ? inTauri
                  ? 'Keychain Paired'
                  : 'Cloud Ready'
                : 'Unpaired'
              : 'Local Demo'}
          </span>
        </div>

        {isCloudMode && !isPaired && (
          <section className="bg-card border border-border rounded-md p-6 flex flex-col gap-4">
            <div>
              <h1 className="font-display text-lg font-semibold text-foreground">
                Pair Terminal to Scace Cloud
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Enter the one-time setup code or token generated in the Scace Admin Portal.
              </p>
            </div>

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

              {errorMsg && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                <Cloud className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Pairing Terminal...' : 'Initialize & Pair Terminal'}</span>
              </Button>
            </form>

            {onSwitchConnectionMode && (
              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  Testing without a setup code?
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSwitchMode('demo')}
                >
                  <MonitorOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Continue in Local Demo</span>
                </Button>
              </div>
            )}
          </section>
        )}

        {isCloudMode && isPaired && (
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

              {errorMsg && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Checking In...' : 'Check In & Open Register'}</span>
              </Button>
            </form>

            {onSwitchConnectionMode && (
              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">Need offline demo data?</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSwitchMode('demo')}
                >
                  Switch to Local Demo
                </Button>
              </div>
            )}
          </section>
        )}

        {!isCloudMode && (
          <section className="bg-card border border-border rounded-md p-6 flex flex-col gap-4">
            <div>
              <h1 className="font-display text-lg font-semibold text-foreground">
                Sign in to Register
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Authenticate in Local Demo Mode to open a cashier shift
              </p>
            </div>

            <form onSubmit={handleDemoSubmit} className="flex flex-col gap-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="pos-terminal">Branch &amp; Register</Label>
                <Select value={branchRegister} onValueChange={setBranchRegister}>
                  <SelectTrigger id="pos-terminal">
                    <SelectValue placeholder="Select terminal" />
                  </SelectTrigger>
                  <SelectContent>
                    {TERMINALS.map((term) => (
                      <SelectItem key={term} value={term}>
                        {term}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pos-email">Staff Email or Operator ID</Label>
                <Input
                  id="pos-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pos-password">Password or 6-Digit PIN</Label>
                  <button
                    type="button"
                    onClick={() => setResetOpen(true)}
                    className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Reset PIN
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="pos-password"
                    type={showPin ? 'text' : 'password'}
                    value={passwordOrPin}
                    onChange={(e) => setPasswordOrPin(e.target.value)}
                    className="pr-9"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                <Checkbox
                  checked={keepBound}
                  onCheckedChange={(checked) => setKeepBound(Boolean(checked))}
                />
                <span className="text-xs text-muted-foreground">
                  Keep terminal bound to BR-04 Chicago
                </span>
              </label>

              {errorMsg && (
                <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Opening Shift...' : 'Sign In & Open Shift'}</span>
              </Button>
            </form>

            {onSwitchConnectionMode && (
              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  Connect to live Scace branch?
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSwitchMode('cloud')}
                >
                  <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Use Scace Cloud</span>
                </Button>
              </div>
            )}
          </section>
        )}

        <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
          <span className="font-mono-tabular truncate">
            {isCloudMode ? cloudUrl : 'TERM-CHI-02 · Demo PIN: 123456'}
          </span>
          <span className="shrink-0">
            {isCloudMode
              ? inTauri
                ? 'Rust Keychain + HTTPS'
                : 'Direct Browser HTTPS'
              : inTauri
                ? 'Rust SQLite'
                : 'IndexedDB Web'}
          </span>
        </div>
      </main>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Operator PIN</DialogTitle>
            <DialogDescription>Local Demo Terminal · BR-04 Chicago</DialogDescription>
          </DialogHeader>
          <div className="p-6 text-xs text-muted-foreground space-y-2">
            <p>
              For this demonstration terminal, the default cashier PIN for{' '}
              <span className="font-medium text-foreground">{email}</span> is{' '}
              <span className="font-mono-tabular font-medium text-foreground">123456</span>.
            </p>
            <p>Supervisor refund approval PIN in Terminal Settings defaults to 999999.</p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                setPasswordOrPin('123456');
                setResetOpen(false);
                toast.success('Demo operator PIN restored (123456).');
              }}
            >
              Restore Demo PIN
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
