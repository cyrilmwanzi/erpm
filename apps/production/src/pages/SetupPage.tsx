import { useState } from "react";
import { ArrowRight, CheckCircle2, Factory, Flame, KeyRound, Network, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { BRANCH_OPTIONS } from "@/src/data/mockData";
import { useScace } from "@/src/store/useScaceStore";
import { isTauriDesktop, saveDesktopCredential, scaceProxyRequest } from "@/src/lib/tauriBridge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Switch } from "@/src/components/ui/switch";
import { Badge } from "@/src/components/ui/badge";
import { cn } from "@/src/lib/utils";
import type { FacilityMode } from "@/src/types/scace";

export function SetupPage() {
  const { connection, updateConnection, switchFacility, navigate } = useScace();
  const [facility, setFacility] = useState<FacilityMode>(connection.facilityMode);
  const [baseUrl, setBaseUrl] = useState(connection.baseUrl);
  const [branchId, setBranchId] = useState(connection.branchId);
  const [tlsPinning, setTlsPinning] = useState(connection.tlsPinning);
  const [apiToken, setApiToken] = useState("");
  const [testing, setTesting] = useState(false);
  const [probeLatency, setProbeLatency] = useState(18);
  const [probeStatus, setProbeStatus] = useState("200 OK · Verified");

  const desktop = isTauriDesktop();
  const currentBranches = BRANCH_OPTIONS[facility];

  const handleFacilityChange = (mode: FacilityMode) => {
    setFacility(mode);
    setBranchId(BRANCH_OPTIONS[mode][0].id);
    setBaseUrl(mode === "bakery" ? "https://api.scace.io/v4/bakery" : "https://api.scace.io/v4/production");
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await scaceProxyRequest({ method: "GET", path: "/health" }, { ...connection, baseUrl, mockMode: true });
      setProbeLatency(res.latencyMs);
      setProbeStatus(`${res.status} OK · ${res.source === "tauri-proxy" ? "Rust Proxy" : "Mock Verified"}`);
      toast.success(`Health check passed (${res.latencyMs} ms)`);
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (apiToken.trim()) {
      const stored = await saveDesktopCredential("scace_api_token", apiToken.trim());
      if (stored) {
        toast.success("API token stored securely in desktop OS vault");
      } else {
        toast.info("Web mock mode active — token was not stored in browser storage");
      }
      setApiToken("");
    }
    const chosen = currentBranches.find((b) => b.id === branchId) ?? currentBranches[0];
    switchFacility(facility, false);
    updateConnection({
      baseUrl: baseUrl.trim() || connection.baseUrl,
      facilityMode: facility,
      branchId: chosen.id,
      branchName: chosen.name,
      orgId: chosen.orgId,
      tlsPinning,
      mockMode: true,
      lastCheckedAt: new Date().toISOString(),
    });
    navigate("signin");
  };

  return (
    <div className="min-h-screen bg-workspace flex flex-col">
      {/* Slim Header */}
      <header className="flex h-14 items-center justify-between border-b border-border bg-card px-6">
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/aistudio/logo_bb241547.jpeg"
            alt="Scace Production"
            className="h-7 w-7 rounded-[5px] object-cover bg-black border border-border shrink-0 shadow-xs"
          />
          <div className="leading-tight">
            <div className="font-display text-xs font-bold">Scace Production</div>
            <div className="font-mono text-[10px] text-muted-foreground flex items-center gap-1.5">
              <span>MES · v4.2 · Instance Setup</span>
              <span className="text-emerald-600 font-semibold">api.scace.io</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info">{desktop ? "TAURI DESKTOP" : "WEB PREVIEW"}</Badge>
          <Button variant="outline" size="sm" onClick={() => navigate(facility === "bakery" ? "b-command" : "f-command")}>
            Return to App
          </Button>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Left Form */}
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">Connect to Scace API</CardTitle>
              <CardDescription>
                Choose your facility operating profile and verify connectivity to <span className="font-mono">api.scace.io</span>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Facility Mode Toggle */}
              <div className="space-y-1.5">
                <Label>Facility Profile</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleFacilityChange("factory")}
                    className={cn(
                      "flex items-start gap-2.5 rounded-[6px] border p-3 text-left transition-colors cursor-pointer",
                      facility === "factory"
                        ? "border-primary bg-secondary-container/40"
                        : "border-border bg-background hover:bg-surface-container",
                    )}
                  >
                    <Factory className={cn("h-4 w-4 mt-0.5 shrink-0", facility === "factory" ? "text-primary" : "text-muted-foreground")} />
                    <div>
                      <div className="text-xs font-semibold text-foreground">Factory &amp; Discrete Mfg</div>
                      <div className="text-[10px] font-mono text-muted-foreground">BR-NYC-01 · ORG-SCACE-MFG-01</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFacilityChange("bakery")}
                    className={cn(
                      "flex items-start gap-2.5 rounded-[6px] border p-3 text-left transition-colors cursor-pointer",
                      facility === "bakery"
                        ? "border-tertiary bg-tertiary-container/40"
                        : "border-border bg-background hover:bg-surface-container",
                    )}
                  >
                    <Flame className={cn("h-4 w-4 mt-0.5 shrink-0", facility === "bakery" ? "text-tertiary" : "text-muted-foreground")} />
                    <div>
                      <div className="text-xs font-semibold text-foreground">Commercial Bakery</div>
                      <div className="text-[10px] font-mono text-muted-foreground">BAK-NYC-01 · ORG-SCACE-BAK-01</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="api-base">API Base Endpoint</Label>
                  <Input
                    id="api-base"
                    className="font-mono"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="branch-id">Primary Location</Label>
                  <select
                    id="branch-id"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {currentBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.id} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="vault-token" className="flex items-center gap-1">
                    <KeyRound className="h-3 w-3 text-muted-foreground" />
                    Desktop Token (Optional)
                  </Label>
                  <Input
                    id="vault-token"
                    type="password"
                    placeholder={desktop ? "Stored in OS Vault" : "Ignored in mock mode"}
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[6px] border border-border bg-background px-3 py-2.5">
                <div>
                  <div className="text-xs font-medium text-foreground">Strict TLS Pinning &amp; Host Allowlist</div>
                  <div className="text-[11px] text-muted-foreground">
                    Reject non-HTTPS endpoints and lock desktop proxy strictly to <span className="font-mono">api.scace.io</span>.
                  </div>
                </div>
                <Switch checked={tlsPinning} onCheckedChange={setTlsPinning} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                <Button variant="outline" onClick={handleTest} disabled={testing}>
                  <Network className="h-3.5 w-3.5" />
                  {testing ? "Testing..." : "Test Connection"}
                </Button>
                <Button onClick={handleSave}>
                  Save &amp; Continue to Sign In
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Right Diagnostics */}
          <Card className="lg:col-span-2 flex flex-col">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Diagnostics</CardTitle>
                <Badge variant="success">{probeStatus}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs flex-1">
              {[
                { label: "Resolved Host", value: "api.scace.io" },
                { label: "Round-Trip Latency", value: `${probeLatency} ms` },
                { label: "MES API Schema", value: connection.schemaVersion },
                { label: "Transport Security", value: "TLS 1.3 · Valid" },
                { label: "Data Engine", value: "Mock Dataset (Active)" },
                { label: "Desktop Proxy", value: desktop ? "Rust IPC Ready" : "Scaffolded (src-tauri)" },
                { label: "Granted Scopes", value: "ebr:write · qa:gate" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between border-b border-border/60 pb-2 last:border-0">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">{row.value}</span>
                </div>
              ))}

              <div className="mt-3 rounded-[6px] border border-border bg-background p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-success" />
                  Last Health Probe
                </div>
                <div className="font-mono text-[11px] text-foreground">
                  GET /health → 200 OK ({probeLatency} ms)
                </div>
                <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-success shrink-0" />
                  Mock-only testing mode active for both web &amp; desktop builds.
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
