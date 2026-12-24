import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Factory,
  Flame,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { getDefaultRouteForFacility } from "@/src/lib/routing";
import { isTauriDesktop } from "@/src/lib/tauriBridge";
import { Button } from "@scace/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@scace/ui/card";
import { Label } from "@scace/ui/label";
import { cn } from "@/src/lib/utils";
import type { FacilityMode } from "@/src/types/scace";

export function SetupPage() {
  const {
    connection,
    user,
    organizations,
    locations,
    isAuthenticated,
    isDeviceProvisioned,
    deviceContext,
    switchFacility,
    selectOrganization,
    refreshOrganizations,
    setBranch,
    testHealth,
    navigate,
  } = useScace();

  const [facility, setFacility] = useState<FacilityMode>(connection.facilityMode);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshingOrgs, setRefreshingOrgs] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const [connectionState, setConnectionState] = useState<"idle" | "ok" | "error">("idle");

  const desktop = isTauriDesktop();
  const targetRoute = getDefaultRouteForFacility(facility);

  const handleCheckConnection = async () => {
    setTesting(true);
    try {
      const res = await testHealth();
      if (res.ok) {
        setConnectionState("ok");
        toast.success("Connected");
      } else {
        setConnectionState("error");
        toast.error("Unable to reach server.");
      }
    } catch {
      setConnectionState("error");
      toast.error("Unable to reach server.");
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
    } finally {
      setSwitchingOrg(false);
    }
  };

  const handleSave = () => {
    setSaving(true);
    try {
      switchFacility(facility, false);
      toast.success("Workspace preferences saved");
      if (isAuthenticated && !connection.orgId) {
        toast.info("Select an organization before continuing.");
        return;
      }
      navigate(isAuthenticated ? targetRoute : "signin");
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
            <div className="text-[11px] text-muted-foreground">Workspace Preferences</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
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
        <Card className="w-full max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base">Workspace Preferences</CardTitle>
            <CardDescription>
              Choose your operating workspace and active location.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label>Facility View</Label>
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
                  <Factory
                    className={cn(
                      "h-4 w-4 mt-0.5 shrink-0",
                      facility === "factory" ? "text-primary" : "text-muted-foreground",
                    )}
                  />
                  <div>
                    <div className="text-xs font-semibold text-foreground">Factory &amp; Discrete Mfg</div>
                    <div className="text-[11px] text-muted-foreground">Work orders, assembly, and QA release</div>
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
                  <Flame
                    className={cn(
                      "h-4 w-4 mt-0.5 shrink-0",
                      facility === "bakery" ? "text-tertiary" : "text-muted-foreground",
                    )}
                  />
                  <div>
                    <div className="text-xs font-semibold text-foreground">Commercial Bakery</div>
                    <div className="text-[11px] text-muted-foreground">Bake schedules, ovens, and food safety</div>
                  </div>
                </button>
              </div>
            </div>

            {desktop && isDeviceProvisioned ? (
              <div className="rounded-[6px] border border-border bg-background p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Building2 className="h-3.5 w-3.5 text-primary" />
                  <span>Assigned Station</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {deviceContext?.device?.name ?? "Authorized Station"}
                  {deviceContext?.branch?.name ? ` · ${deviceContext.branch.name}` : ""}
                </p>
              </div>
            ) : (
              <div className="rounded-[6px] border border-border bg-background p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    <span>Organization &amp; Location</span>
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
                  <p className="text-xs text-muted-foreground">
                    Sign in to select your organization and active location.
                  </p>
                ) : organizations.length === 0 ? (
                  <div className="rounded-[6px] border border-warning/40 bg-warning-bg/50 p-3 text-xs text-warning-fg space-y-1">
                    <div className="font-semibold">No organizations found for this account</div>
                    <p className="text-[11px]">
                      Ask your administrator to invite {user.email} to an organization, then click Refresh.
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
                            {org.name}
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
                              {loc.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
              <div className="flex items-center gap-2.5">
                <Button variant="outline" size="sm" onClick={handleCheckConnection} disabled={testing || saving}>
                  <RefreshCw className={cn("h-3.5 w-3.5", testing && "animate-spin")} />
                  {testing ? "Checking..." : "Check Connection"}
                </Button>
                {connectionState === "ok" && (
                  <span className="inline-flex items-center gap-1 text-xs text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Connected
                  </span>
                )}
                {connectionState === "error" && (
                  <span className="inline-flex items-center gap-1 text-xs text-destructive">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Unable to reach server
                  </span>
                )}
              </div>

              <Button
                size="sm"
                onClick={handleSave}
                disabled={saving || testing || (isAuthenticated && !connection.orgId)}
              >
                {isAuthenticated ? "Save & Open Workspace" : "Save & Continue to Sign In"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
