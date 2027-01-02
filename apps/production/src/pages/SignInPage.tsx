import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Factory,
  Flame,
  KeyRound,
  LogIn,
  MonitorCheck,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import { useScace, type PasswordOtpChallenge } from "@/src/store/useScaceStore";
import { extractApiErrorMessage } from "@/src/lib/scaceApi";
import { isTauriDesktop } from "@/src/lib/tauriBridge";
import { cn } from "@/src/lib/utils";
import { Button } from "@scace/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@scace/ui/card";
import { Input } from "@scace/ui/input";
import { Label } from "@scace/ui/label";
import { Checkbox } from "@scace/ui/checkbox";
import type { FacilityMode } from "@/src/types/scace";

export function SignInPage() {
  const {
    connection,
    isDeviceProvisioned,
    deviceContext,
    switchFacility,
    provisionDevice,
    checkInWithPin,
    unpairDevice,
    startPasswordOtp,
    resendPasswordOtp,
    verifyPasswordOtp,
    authPortalUrl,
    oauthBusy,
    oauthError,
    startWebOAuth,
  } = useScace();

  const isBakery = connection.facilityMode === "bakery";
  const desktop = isTauriDesktop();
  const [showEmailFallback, setShowEmailFallback] = useState(false);

  // Desktop setup (unprovisioned) state
  const [setupCredential, setSetupCredential] = useState("");
  const [stationLabel, setStationLabel] = useState("");
  const [setupFacility, setSetupFacility] = useState<FacilityMode>(connection.facilityMode);

  // Desktop operator PIN sign-in state
  const [pin, setPin] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [showEmployeeCode, setShowEmployeeCode] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  // Web standard sign-in state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [challenge, setChallenge] = useState<PasswordOtpChallenge | null>(null);
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [expiresIn, setExpiresIn] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
      setExpiresIn((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = setupCredential.trim();
    if (!cleaned) {
      setErrorMsg("Enter the setup code or setup token from your administrator.");
      return;
    }
    setSubmitting(true);
    try {
      switchFacility(setupFacility, false);
      const ctx = await provisionDevice(cleaned, stationLabel.trim() || undefined);
      setSetupCredential("");
      setStationLabel("");
      toast.success(ctx.device?.name ? `${ctx.device.name} is ready for PIN sign-in.` : "Station connected.");
    } catch (err) {
      setErrorMsg(
        extractApiErrorMessage(err, "That setup code is invalid or expired. Ask your administrator for a new one."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePinSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanedPin = pin.replace(/\D/g, "");
    if (cleanedPin.length < 4) {
      setErrorMsg("Enter your operator PIN (at least 4 digits).");
      return;
    }
    setSubmitting(true);
    try {
      await checkInWithPin({
        pin: cleanedPin,
        employeeCode: employeeCode.trim() || undefined,
      });
      setPin("");
      setEmployeeCode("");
      toast.success("Signed in.");
    } catch (err) {
      const msg = extractApiErrorMessage(err, "Incorrect PIN. Please try again.");
      setErrorMsg(msg);
      if (msg.toLowerCase().includes("employee") || msg.toLowerCase().includes("multiple")) {
        setShowEmployeeCode(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlink = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await unpairDevice();
      setPin("");
      setEmployeeCode("");
      setConfirmUnlink(false);
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, "Unable to unlink this station right now."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg("Enter both your work email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const nextChallenge = await startPasswordOtp(email.trim(), password, rememberMe);
      setChallenge(nextChallenge);
      setOtp("");
      setCooldown(nextChallenge.resendCooldownSeconds);
      setExpiresIn(nextChallenge.expiresInSeconds);
      toast.success("Verification code sent to your email.");
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, "Unable to sign in. Check your email and password."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setErrorMsg(null);
    const cleanedOtp = otp.replace(/\D/g, "");
    if (cleanedOtp.length !== 6) {
      setErrorMsg("Enter the 6-digit verification code sent to your email.");
      return;
    }
    setSubmitting(true);
    try {
      await verifyPasswordOtp(challenge.challengeId, challenge.email, cleanedOtp, rememberMe);
      setPassword("");
      setOtp("");
      toast.success("Signed in successfully.");
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, "Invalid or expired verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!challenge || cooldown > 0 || resending) return;
    setErrorMsg(null);
    setResending(true);
    try {
      const next = await resendPasswordOtp(challenge.challengeId, challenge.email);
      setChallenge(next);
      setCooldown(next.resendCooldownSeconds);
      setExpiresIn(next.expiresInSeconds);
      toast.success("A new verification code has been sent.");
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, "Failed to resend verification code."));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-workspace flex flex-col">
      <header className="flex h-14 items-center justify-between border-b border-border bg-card px-6">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="Scace Production"
            className="h-7 w-7 rounded-[5px] object-cover bg-black border border-border shrink-0 shadow-xs"
          />
          <div className="leading-tight">
            <div className="font-display text-xs font-bold">
              {isBakery ? "Scace Bakery" : "Scace Production"}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {desktop
                ? isDeviceProvisioned
                  ? deviceContext?.branch?.name || deviceContext?.device?.name || "Authorized Station"
                  : "Station Setup"
                : "Operations Portal"}
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        {desktop && !isDeviceProvisioned ? (
          <Card className="w-full max-w-md">
            <CardHeader className="space-y-2">
              <div className="flex items-center gap-2 text-primary text-xs font-semibold">
                <MonitorCheck className="h-4 w-4" />
                <span>Set Up This Device</span>
              </div>
              <CardTitle className="text-lg">Authorize this station</CardTitle>
              <CardDescription>
                Enter the one-time setup code or setup token generated in Devices by your administrator.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2 rounded-[6px] border border-destructive/40 bg-destructive-bg/60 p-3 text-xs text-destructive-fg">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleProvision} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Workspace Mode</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSetupFacility("factory")}
                      disabled={submitting}
                      className={cn(
                        "flex items-center gap-2 rounded-[6px] border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer",
                        setupFacility === "factory"
                          ? "border-primary bg-secondary-container/40 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Factory className={cn("h-3.5 w-3.5 shrink-0", setupFacility === "factory" && "text-primary")} />
                      <span>Factory</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSetupFacility("bakery")}
                      disabled={submitting}
                      className={cn(
                        "flex items-center gap-2 rounded-[6px] border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer",
                        setupFacility === "bakery"
                          ? "border-tertiary bg-tertiary-container/40 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Flame className={cn("h-3.5 w-3.5 shrink-0", setupFacility === "bakery" && "text-tertiary")} />
                      <span>Bakery</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-credential">Setup Code or Setup Token</Label>
                  <Input
                    id="setup-credential"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Enter setup code or token"
                    className="font-mono tracking-wide"
                    value={setupCredential}
                    onChange={(e) => setSetupCredential(e.target.value)}
                    disabled={submitting}
                    autoFocus
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="station-label">Station Name (Optional)</Label>
                  <Input
                    id="station-label"
                    type="text"
                    placeholder="e.g. Deck Oven Line 1"
                    value={stationLabel}
                    onChange={(e) => setStationLabel(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <Button type="submit" className="w-full" size="lg" disabled={submitting || !setupCredential.trim()}>
                  <KeyRound className="h-4 w-4" />
                  {submitting ? "Connecting station..." : "Connect Device"}
                </Button>
              </form>

              <div className="pt-2 border-t border-border flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                <span>Once authorized, operators sign in with their personal PIN.</span>
              </div>
            </CardContent>
          </Card>
        ) : desktop && isDeviceProvisioned ? (
          <Card className="w-full max-w-md">
            <CardHeader className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">
                {deviceContext?.device?.name ?? "Production Station"}
                {deviceContext?.branch?.name ? ` · ${deviceContext.branch.name}` : ""}
              </div>
              <CardTitle className="text-lg">Operator Sign-In</CardTitle>
              <CardDescription>
                Enter your PIN to start working at this station.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2 rounded-[6px] border border-destructive/40 bg-destructive-bg/60 p-3 text-xs text-destructive-fg">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handlePinSignIn} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="operator-pin">PIN</Label>
                  <Input
                    id="operator-pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={12}
                    placeholder="••••"
                    className="font-mono text-center text-2xl tracking-[0.4em] h-12 tabular-nums"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
                    disabled={submitting}
                    autoFocus
                    required
                  />
                </div>

                {showEmployeeCode ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="employee-code">Employee Code (Optional)</Label>
                    <Input
                      id="employee-code"
                      type="text"
                      placeholder="e.g. EMP-104"
                      value={employeeCode}
                      onChange={(e) => setEmployeeCode(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowEmployeeCode(true)}
                    className="text-[11px] text-primary hover:underline cursor-pointer"
                  >
                    Add employee code
                  </button>
                )}

                <Button type="submit" className="w-full" size="lg" disabled={submitting || pin.length < 4}>
                  <LogIn className="h-4 w-4" />
                  {submitting ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              <div className="pt-3 border-t border-border">
                {!confirmUnlink ? (
                  <button
                    type="button"
                    onClick={() => setConfirmUnlink(true)}
                    className="mx-auto flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <Unlink className="h-3 w-3" />
                    <span>Unlink this station</span>
                  </button>
                ) : (
                  <div className="rounded-[6px] border border-border bg-surface-container/50 p-3 space-y-2 text-center">
                    <p className="text-[11px] text-muted-foreground">
                      Unlinking requires a new setup code from your administrator to use this station again.
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmUnlink(false)}
                        disabled={submitting}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => void handleUnlink()}
                        disabled={submitting}
                      >
                        Unlink Station
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="w-full max-w-md">
            <CardHeader className="space-y-2">
              <CardTitle className="text-lg">
                {challenge
                  ? "Enter verification code"
                  : `Sign in to ${isBakery ? "Scace Bakery" : "Scace Production"}`}
              </CardTitle>
              <CardDescription>
                {challenge
                  ? `We sent a 6-digit code to ${challenge.email}.`
                  : "Sign in with your Scace work email and password. A 6-digit verification code is required."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(errorMsg || oauthError) && (
                <div className="flex items-start gap-2 rounded-[6px] border border-destructive/40 bg-destructive-bg/60 p-3 text-xs text-destructive-fg">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg || oauthError}</span>
                </div>
              )}

              {!challenge && !showEmailFallback ? (
                <div className="space-y-3.5">
                  <Button
                    type="button"
                    className="w-full"
                    size="lg"
                    disabled={oauthBusy || submitting}
                    onClick={() => {
                      setErrorMsg(null);
                      void startWebOAuth({ authPortalUrl }).catch((err) => {
                        setErrorMsg(extractApiErrorMessage(err, "Unable to open Scace Auth portal."));
                      });
                    }}
                  >
                    <LogIn className="h-4 w-4" />
                    {oauthBusy ? "Connecting to Scace Auth..." : "Sign in with Scace Auth"}
                  </Button>
                  <p className="text-[11px] text-center text-muted-foreground">
                    Uses your Scace Auth portal session ({authPortalUrl})
                  </p>
                  <div className="pt-2 border-t border-border text-center">
                    <button
                      type="button"
                      onClick={() => setShowEmailFallback(true)}
                      className="text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline cursor-pointer"
                    >
                      Sign in with email code instead
                    </button>
                  </div>
                </div>
              ) : !challenge ? (
                <form onSubmit={handleStart} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="work-email">Work Email</Label>
                    <Input
                      id="work-email"
                      type="email"
                      autoComplete="username"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="work-password">Password</Label>
                    <Input
                      id="work-password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Checkbox
                      id="keep-shift"
                      checked={rememberMe}
                      onCheckedChange={(v) => setRememberMe(Boolean(v))}
                      disabled={submitting}
                    />
                    <Label htmlFor="keep-shift" className="font-normal text-muted-foreground">
                      Keep session active for this shift
                    </Label>
                  </div>
                  <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                    <LogIn className="h-4 w-4" />
                    {submitting ? "Verifying password..." : "Continue with Email Code"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    disabled={submitting}
                    onClick={() => setShowEmailFallback(false)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Scace Auth sign-in
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleVerify} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="otp-code">6-Digit Verification Code</Label>
                    <Input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      className="font-mono text-center text-lg tracking-[0.35em]"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      disabled={submitting}
                      autoFocus
                      required
                    />
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-mono tabular-nums">
                        {expiresIn > 0
                          ? `Expires in ${Math.floor(expiresIn / 60)}:${String(expiresIn % 60).padStart(2, "0")}`
                          : "Code expired — resend to continue"}
                      </span>
                      <button
                        type="button"
                        onClick={handleResend}
                        disabled={cooldown > 0 || resending}
                        className="inline-flex items-center gap-1 text-primary hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        {resending ? "Sending..." : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" className="w-full" size="lg" disabled={submitting || otp.length !== 6}>
                    <KeyRound className="h-4 w-4" />
                    {submitting ? "Verifying code..." : "Verify & Sign In"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setChallenge(null);
                      setOtp("");
                      setErrorMsg(null);
                    }}
                    disabled={submitting}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Use a different account
                  </Button>
                </form>
              )}

              <div className="pt-2 border-t border-border flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                <span>Your session is protected and encrypted automatically.</span>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
