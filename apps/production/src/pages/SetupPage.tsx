import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Factory,
  Flame,
  MapPin,
  Network,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import {
  DEFAULT_SCACE_API_URL,
  isTauriDesktop,
  validateApiBaseUrl,
} from "@/src/lib/tauriBridge";
import { getDefaultRouteForFacility, navToHash } from "@/src/lib/routing";
import { Button } from "@scace/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@scace/ui/card";
import { Input } from "@scace/ui/input";
import { Label } from "@scace/ui/label";
import { Switch } from "@scace/ui/switch";
import { Badge } from "@scace/ui/badge";
import { cn } from "@/src/lib/utils";
import type { FacilityMode } from "@/src/types/scace";

export function SetupPage() {
  const {
    connection,
    user,
    organizations,
    locations,
    isAuthenticated,
    switchFacility,
    selectOrganization,
    refreshOrganizations,
    setBranch,
    configureApiBaseUrl,
    updateConnection,
    testHealth,
    navigate,
  } = useScace();

  const [facility, setFacility] = useState<FacilityMode>(connection.facilityMode);
  const [baseUrl, setBaseUrl] = useState(connection.baseUrl || DEFAULT_SCACE_API_URL);
  const [orgSlug, setOrgSlug] = useState(connection.orgSlug || "");
  const [tlsPinning, setTlsPinning] = useState(connection.tlsPinning);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshingOrgs, setRefreshingOrgs] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const [probeLatency, setProbeLatency] = useState<number | null>(null);
  const [probeVersion, setProbeVersion] = useState(connection.schemaVersion || "—");
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probeStatus, setProbeStatus] = useState<"idle" | "ok" | "error">("idle");

  const desktop = isTauriDesktop();
  const targetRoute = getDefaultRouteForFacility(facility);
  const targetHash = navToHash({ route: targetRoute });

  let displayHost = "—";
  try {
    displayHost = new URL(baseUrl.trim()).host;
  } catch {
    displayHost = "Invalid URL";
  }

  const handleTest = async () => {
    const check = validateApiBaseUrl(baseUrl);
    if (!check.ok) {
      setUrlError(check.error);
      setProbeStatus("error");
      setProbeError(check.error);
      return;
    }
    setUrlError(null);
    setProbeError(null);
    setTesting(true);
    try {
      // Save allowlisted host to Rust backend first on desktop so the health probe can reach it
      if (desktop) {
        await configureApiBaseUrl(check.normalized);
      }
      const res = await testHealth(check.normalized);
      setProbeLatency(res.latencyMs);
      if (res.ok) {
        setProbeStatus("ok");
        setProbeVersion(res.version ?? "v1");
        setBaseUrl(check.normalized);
        toast.success(`Connected to ${displayHost} (${res.latencyMs} ms)`);
      } else {
        setProbeStatus("error");
        setProbeError(res.error ?? "Health endpoint did not return 200 OK.");
        toast.error(res.error ?? "API health check failed");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to configure API endpoint.";
      setProbeStatus("error");
      setProbeError(msg);
      toast.error(msg);
    } finally {
      setTesting(false);
    }
  };

  const handleRefreshOrgs = async () => {
    setRefreshingOrgs(true);
    try {
      await refreshOrganizations();
    } finally {
      setRefreshingOrgs(false);
    }
  };

  const handleOrgChange = async (nextOrgId: string) => {
    if (!nextOrgId || nextOrgId === connection.orgId) return;
    setSwitchingOrg(true);
    try {
      await selectOrganization(nextOrgId);
      const selected = organizations.find((o) => o.id === nextOrgId);
      if (selected) {
        setOrgSlug(selected.slug);
      }
    } finally {
      setSwitchingOrg(false);
    }
  };

  const handleSave = async () => {
    const check = validateApiBaseUrl(baseUrl);
    if (!check.ok) {
      setUrlError(check.error);
      return;
    }
    setUrlError(null);
    setSaving(true);
    try {
      const normalized = await configureApiBaseUrl(check.normalized);
      const cleanedSlug = orgSlug.trim().toLowerCase();
      updateConnection({
        baseUrl: normalized,
        facilityMode: facility,
        tlsPinning,
        mockMode: false,
        ...(!isAuthenticated ? { orgSlug: cleanedSlug } : {}),
      });
      switchFacility(facility, false);
      toast.success(`Configuration saved (${normalized})`);
      if (isAuthenticated && !connection.orgId) {
        toast.info("Select or join an organization before opening operational routes.");
        return;
      }
      navigate(isAuthenticated ? targetRoute : "signin");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save API configuration.";
      setUrlError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-workspace flex flex-col">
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
              <span>MES · Instance Setup</span>
              <span className="text-primary font-semibold">{displayHost}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info">{desktop ? "TAURI DESKTOP" : "WEB CLIENT"}</Badge>
          {isAuthenticated ? (
            <Button
              variant="outline"
              size="sm"
              disabled={!connection.orgId}
              onClick={() => navigate(targetRoute)}
            >
              Return to App
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => navigate("signin")}>
              Go to Sign In
            </Button>
          )}
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 gap-4">
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">Connect to Scace API</CardTitle>
              <CardDescription>
                Configure your live Scace API endpoint, organization scope, location, and facility operating view.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Default Facility View</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFacility("factory")}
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
                      <div className="text-[10px] font-mono text-muted-foreground">#/f/command · /api/v1/production</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFacility("bakery")}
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
                      <div className="text-[10px] font-mono text-muted-foreground">#/b/command · /api/v1/production</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="api-base">API Base Origin</Label>
                  <button
                    type="button"
                    onClick={() => {
                      setBaseUrl(DEFAULT_SCACE_API_URL);
                      setUrlError(null);
                    }}
                    className="font-mono text-[10px] text-primary hover:underline cursor-pointer"
                  >
                    Use api.scace.io
                  </button>
                </div>
                <Input
                  id="api-base"
                  className="font-mono"
                  placeholder="https://api.scace.io"
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    setUrlError(null);
                  }}
                />
                {urlError && (
                  <p className="text-[11px] text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {urlError}
                  </p>
                )}
                <p className="text-[11px] text-muted-foreground">
                  Allows <span className="font-mono">https://api.scace.io</span>, any configured HTTPS host, or local loopback dev (<span className="font-mono">http://localhost:PORT</span>).
                </p>
              </div>

              <div className="rounded-[6px] border border-border bg-background p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    Organization &amp; Location Setup
                  </div>
                  {isAuthenticated && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRefreshOrgs}
                      disabled={refreshingOrgs || switchingOrg}
                    >
                      <RefreshCw className={cn("h-3 w-3", refreshingOrgs && "animate-spin")} />
                      Refresh
                    </Button>
                  )}
                </div>

                {!isAuthenticated ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="org-slug">Preferred Organization Slug (Optional)</Label>
                    <Input
                      id="org-slug"
                      className="font-mono"
                      placeholder="e.g. acme-mfg"
                      value={orgSlug}
                      onChange={(e) => setOrgSlug(e.target.value)}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      After you sign in with Password + OTP, this workspace will automatically select the matching organization if available.
                    </p>
                  </div>
                ) : organizations.length === 0 ? (
                  <div className="rounded-[6px] border border-warning/40 bg-warning-bg/50 p-3 text-xs text-warning-fg space-y-1">
                    <div className="font-semibold">No organizations found for this account</div>
                    <p className="text-[11px]">
                      Ask your Scace administrator to invite <span className="font-mono">{user.email}</span> to an organization, then click Refresh.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="setup-org">Organization</Label>
                      <select
                        id="setup-org"
                        className="h-9 w-full rounded-[6px] border border-input bg-card px-2.5 text-xs text-foreground"
                        value={connection.orgId}
                        onChange={(e) => void handleOrgChange(e.target.value)}
                        disabled={switchingOrg}
                      >
                        {organizations.map((org) => (
                          <option key={org.id} value={org.id}>
                            {org.name} ({org.slug})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="setup-location" className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-muted-foreground" />
                        Active Location
                      </Label>
                      <select
                        id="setup-location"
                        className="h-9 w-full rounded-[6px] border border-input bg-card px-2.5 text-xs text-foreground"
                        value={connection.branchId}
                        onChange={(e) => setBranch(e.target.value)}
                        disabled={locations.length === 0 || switchingOrg}
                      >
                        {locations.length === 0 ? (
                          <option value="">No locations configured</option>
                        ) : (
                          locations.map((loc) => (
                            <option key={loc.id} value={loc.id}>
                              {loc.name} ({loc.code})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                  <span>
                    Entry Route: <span className="font-mono text-foreground">{targetHash}</span>
                  </span>
                  {isAuthenticated && connection.orgSlug && (
                    <span>
                      Active Org: <span className="font-mono text-foreground">{connection.orgSlug}</span> · Role:{" "}
                      <span className="font-mono text-foreground">{user.serverRole || user.role}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[6px] border border-border bg-background px-3 py-2.5">
                <div>
                  <div className="text-xs font-medium text-foreground">Enforce HTTPS &amp; Redirect Blocking</div>
                  <div className="text-[11px] text-muted-foreground">
                    Desktop proxy rejects non-HTTPS remote URLs, path traversal, and cross-origin redirects.
                  </div>
                </div>
                <Switch checked={tlsPinning} onCheckedChange={setTlsPinning} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                <Button variant="outline" onClick={handleTest} disabled={testing || saving}>
                  <Network className="h-3.5 w-3.5" />
                  {testing ? "Testing..." : "Test Connection"}
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={saving || testing || (isAuthenticated && !connection.orgId)}
                >
                  {saving
                    ? "Saving..."
                    : isAuthenticated
                      ? "Save & Open Workspace"
                      : "Save & Continue to Sign In"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 flex flex-col">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Diagnostics</CardTitle>
                <Badge
                  variant={probeStatus === "ok" ? "success" : probeStatus === "error" ? "destructive" : "neutral"}
                >
                  {probeStatus === "ok" ? "200 OK" : probeStatus === "error" ? "UNREACHABLE" : "NOT TESTED"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs flex-1">
              {[
                { label: "Target Host", value: displayHost },
                { label: "Round-Trip Latency", value: probeLatency !== null ? `${probeLatency} ms` : "—" },
                { label: "API Version", value: probeVersion },
                { label: "Organization", value: connection.orgSlug || orgSlug.trim() || "Unset" },
                { label: "Location", value: connection.branchName || "Unset" },
                { label: "Client SDK", value: "@scace/sdk (Live)" },
                { label: "Data Engine", value: "Live API Only" },
                { label: "Transport", value: desktop ? "Rust IPC Proxy" : "Browser Fetch" },
                { label: "Session Vault", value: desktop ? "OS Keyring" : "Memory Only" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between border-b border-border/60 pb-2 last:border-0">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="font-mono font-medium text-foreground tabular-nums truncate max-w-[160px]" title={row.value}>
                    {row.value}
                  </span>
                </div>
              ))}

              <div className="mt-3 rounded-[6px] border border-border bg-background p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {probeStatus === "error" ? (
                    <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-success" />
                  )}
                  Last Health Probe
                </div>
                <div className="font-mono text-[11px] text-foreground">
                  GET /api/v1/health{" "}
                  {probeStatus === "ok" && probeLatency !== null
                    ? `→ 200 OK (${probeLatency} ms)`
                    : probeStatus === "error"
                      ? "→ Failed"
                      : "→ Run test"}
                </div>
                {probeError ? (
                  <p className="text-[11px] text-destructive">{probeError}</p>
                ) : (
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-success shrink-0" />
                    Tokens are stored exclusively in the OS vault on desktop.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
