import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, KeyRound, LogIn, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useScace, type PasswordOtpChallenge } from "@/src/store/useScaceStore";
import { extractApiErrorMessage } from "@/src/lib/scaceApi";
import { isTauriDesktop } from "@/src/lib/tauriBridge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Badge } from "@/src/components/ui/badge";
import { Checkbox } from "@/src/components/ui/checkbox";

export function SignInPage() {
  const {
    connection,
    startPasswordOtp,
    resendPasswordOtp,
    verifyPasswordOtp,
    navigate,
  } = useScace();
  const isBakery = connection.facilityMode === "bakery";
  const desktop = isTauriDesktop();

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
      setErrorMsg(extractApiErrorMessage(err, "Unable to sign in. Check your credentials and API endpoint."));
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
            src="/assets/aistudio/logo_bb241547.jpeg"
            alt="Scace logo"
            className="h-7 w-7 rounded-[5px] object-cover bg-black border border-border shrink-0 shadow-xs"
          />
          <div className="leading-tight">
            <div className="font-display text-xs font-bold">{isBakery ? "Scace Bakery" : "Scace Production"}</div>
            <div className="font-mono text-[10px] text-muted-foreground">{connection.baseUrl}</div>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate("setup")}>
          <Server className="h-3.5 w-3.5" />
          API Setup
        </Button>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between">
              <Badge variant="info">{desktop ? "TAURI KEYRING AUTH" : "LIVE API AUTH"}</Badge>
              <button
                type="button"
                onClick={() => navigate("setup")}
                className="font-mono text-[10px] text-primary hover:underline cursor-pointer"
              >
                Change API
              </button>
            </div>
            <div className="font-mono text-[11px] text-muted-foreground">{connection.baseUrl}</div>
            <CardTitle className="text-lg">
              {challenge ? "Enter verification code" : `Sign in to ${isBakery ? "Scace Bakery" : "Scace Production"}`}
            </CardTitle>
            <CardDescription>
              {challenge
                ? `We sent a 6-digit code to ${challenge.email}.`
                : "Sign in with your Scace work email and password. A 6-digit email verification code is required."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-[6px] border border-destructive/40 bg-destructive-bg/60 p-3 text-xs text-destructive-fg">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!challenge ? (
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

            <div className="pt-2 border-t border-border flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              {desktop
                ? "Session token is stored securely in your operating system keyring."
                : "Session token is held in memory only for this browser tab."}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
