import { useState } from "react";
import { Delete, KeyRound, LogIn, Server, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { BRANCH_OPTIONS } from "@/src/data/mockData";
import { useScace } from "@/src/store/useScaceStore";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/src/components/ui/tabs";
import { Badge } from "@/src/components/ui/badge";
import { Checkbox } from "@/src/components/ui/checkbox";

import { ROLE_DEFINITIONS, ROLE_ORDER } from "@/src/lib/permissions";
import type { RoleKey } from "@/src/types/scace";

export function SignInPage() {
  const { connection, signInUser, setBranch, navigate } = useScace();
  const isBakery = connection.facilityMode === "bakery";
  const branches = BRANCH_OPTIONS[connection.facilityMode];

  const [email, setEmail] = useState(isBakery ? "l.moretti@scace.io" : "m.alvarez@scace.io");
  const [password, setPassword] = useState("demo-session");
  const [roleKey, setRoleKey] = useState<RoleKey>("SUPERVISOR");
  const [badgeId, setBadgeId] = useState(isBakery ? "BDG-2088" : "BDG-4410");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [keepSession, setKeepSession] = useState(true);

  const handleAccountSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Enter a work email address");
      return;
    }
    signInUser({
      email: email.trim(),
      name: isBakery ? "L. Moretti" : "M. Alvarez",
      role: ROLE_DEFINITIONS[roleKey].label,
      roleKey,
      terminalId: isBakery ? "TERM-OVEN-01" : "TERM-SUP-01",
      facility: connection.facilityMode,
    });
    toast.success(`Signed in as ${ROLE_DEFINITIONS[roleKey].shortLabel}`);
    navigate(isBakery ? "b-command" : "f-command");
  };

  const handlePinUnlock = () => {
    if (pin.length < 4) {
      setPinError("Enter at least a 4-digit operator PIN (demo accepts any 4–6 digits).");
      return;
    }
    setPinError("");
    signInUser({
      badgeId: badgeId.trim() || "BDG-4410",
      name: isBakery ? "C. Dubois" : "J. Ortiz",
      role: isBakery ? "Line Baker" : "Line A-04 Operator",
      roleKey: "OPERATOR",
      terminalId: isBakery ? "TERM-OVEN-01" : "TERM-LINE-A2",
      facility: connection.facilityMode,
    });
    toast.success("Operator terminal unlocked");
    navigate(isBakery ? "b-station" : "f-operator");
  };

  const pushDigit = (d: string) => {
    if (pin.length < 6) {
      setPin((prev) => prev + d);
      setPinError("");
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
            <div className="font-mono text-[10px] text-muted-foreground">{isBakery ? "BAKERY · v4.2" : "MES · v4.2"} · api.scace.io</div>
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
              <div className="flex items-center gap-2">
                <img
                  src="/assets/aistudio/logo_bb241547.jpeg"
                  alt="Scace logo"
                  className="h-8 w-8 rounded-[6px] object-cover bg-black border border-border shadow-xs"
                />
                <Badge variant="success">CONNECTED INSTANCE</Badge>
              </div>
              <button
                type="button"
                onClick={() => navigate("setup")}
                className="font-mono text-[10px] text-primary hover:underline cursor-pointer"
              >
                Change API
              </button>
            </div>
            <div className="font-mono text-[11px] text-muted-foreground">{connection.baseUrl}</div>
            <CardTitle className="text-lg">Sign in to {isBakery ? "Scace Bakery" : "Scace Production"}</CardTitle>
            <CardDescription>
              Authenticate as a production manager, QA inspector, or unlock a shop-floor operator terminal.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="account">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="account">Work Account</TabsTrigger>
                <TabsTrigger value="pin">Operator PIN</TabsTrigger>
              </TabsList>

              <TabsContent value="account">
                <form onSubmit={handleAccountSignIn} className="space-y-3.5 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="work-email">Work Email</Label>
                    <Input id="work-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="work-password">Password</Label>
                    <Input id="work-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="scope-role">Permission Role</Label>
                    <select
                      id="scope-role"
                      value={roleKey}
                      onChange={(e) => setRoleKey(e.target.value as RoleKey)}
                      className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {ROLE_ORDER.map((rk) => (
                        <option key={rk} value={rk}>
                          {ROLE_DEFINITIONS[rk].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="scope-branch">Active Plant Scope</Label>
                    <select
                      id="scope-branch"
                      value={connection.branchId}
                      onChange={(e) => setBranch(e.target.value)}
                      className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.id} · {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Checkbox id="keep-shift" checked={keepSession} onCheckedChange={(v) => setKeepSession(Boolean(v))} />
                    <Label htmlFor="keep-shift" className="font-normal text-muted-foreground">
                      Keep session active for 12-hour shift
                    </Label>
                  </div>
                  <Button type="submit" className="w-full" size="lg">
                    <LogIn className="h-4 w-4" />
                    Sign In to Command Center
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="pin">
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between rounded-[4px] border border-border bg-background px-2.5 py-2">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {isBakery ? "TERM-OVEN-01 · Hearth Deck" : "TERM-LINE-A2 · Assembly"}
                    </span>
                    <Badge variant="success">KIOSK READY</Badge>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="badge-id">Operator Badge ID</Label>
                    <Input id="badge-id" className="font-mono" value={badgeId} onChange={(e) => setBadgeId(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>6-Digit Station PIN</Label>
                    <div className="flex h-9 items-center justify-center gap-2 rounded-[4px] border border-border bg-background font-mono text-lg tracking-[0.4em]">
                      {pin ? "•".repeat(pin.length) : <span className="text-xs tracking-normal text-outline">Tap digits below</span>}
                    </div>
                    {pinError && <p className="text-[11px] text-destructive">{pinError}</p>}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                      <Button key={d} variant="outline" size="lg" type="button" className="font-mono text-sm" onClick={() => pushDigit(d)}>
                        {d}
                      </Button>
                    ))}
                    <Button variant="ghost" size="lg" type="button" onClick={() => setPin("")} className="text-[11px]">
                      Clear
                    </Button>
                    <Button variant="outline" size="lg" type="button" className="font-mono text-sm" onClick={() => pushDigit("0")}>
                      0
                    </Button>
                    <Button variant="ghost" size="lg" type="button" onClick={() => setPin((p) => p.slice(0, -1))}>
                      <Delete className="h-4 w-4" />
                    </Button>
                  </div>
                  <Button type="button" className="w-full" size="lg" onClick={handlePinUnlock}>
                    <KeyRound className="h-4 w-4" />
                    Unlock Operator Station
                  </Button>
                </div>
              </TabsContent>
            </Tabs>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              Mock test environment active — no credentials leave this device.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
