import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
} from "../components/AuthLayout.js";
import {
  formatAuthError,
  getBrowserSdk,
  type FormattedAuthError,
  type MeProfile,
} from "../lib/api.js";

interface BranchLocationOption {
  id: string;
  code: string;
  name: string;
  type: "RETAIL_STORE" | "WAREHOUSE";
  isDefault: boolean;
}

export const Route = createFileRoute("/oauth/device")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { user_code?: string } => ({
    user_code:
      typeof search.user_code === "string"
        ? search.user_code
        : typeof search.userCode === "string"
          ? search.userCode
          : "",
  }),
  head: () => ({
    meta: [{ title: "Authorize Device — Scace Auth" }],
  }),
  component: DeviceAuthorizationPage,
});

function DeviceAuthorizationPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [userCode, setUserCode] = useState(search.user_code ?? "");
  const [deviceName, setDeviceName] = useState("");
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [locations, setLocations] = useState<BranchLocationOption[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("");
  const [loadingContext, setLoadingContext] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  const loadLocationsForOrg = useCallback(async (orgId: string) => {
    if (!orgId) {
      setLocations([]);
      setSelectedLocationId("");
      return;
    }
    const sdk = getBrowserSdk();
    sdk.setOrganizationId(orgId);
    const res = await sdk.locations.listLocations(
      { status: "ACTIVE", limit: 100 },
      { headers: { "X-Organization-Id": orgId } },
    );
    const items = (res?.items ?? []) as BranchLocationOption[];
    setLocations(items);
    const defaultLoc =
      items.find((l) => l.isDefault && l.type === "RETAIL_STORE") ??
      items.find((l) => l.type === "RETAIL_STORE") ??
      items.find((l) => l.isDefault) ??
      items[0];
    setSelectedLocationId(defaultLoc?.id ?? "");
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      setLoadingContext(true);
      try {
        const sdk = getBrowserSdk();
        const me = (await sdk.auth.me()) as MeProfile;
        if (cancelled) return;
        setProfile(me);
        const orgId =
          me.activeOrganizationId ?? me.organizations[0]?.id ?? "";
        setSelectedOrgId(orgId);
        if (orgId) {
          if (me.activeOrganizationId !== orgId) {
            await sdk.auth.setActiveOrganization({ organizationId: orgId });
          }
          await loadLocationsForOrg(orgId);
        }
      } catch (err) {
        if (cancelled) return;
        const formatted = formatAuthError(err);
        if (formatted.statusCode === 401) {
          const cleaned = (search.user_code ?? "").trim().toUpperCase();
          await navigate({
            to: "/sign-in",
            search: {
              redirectTo: `/oauth/device${cleaned ? `?user_code=${encodeURIComponent(cleaned)}` : ""}`,
            },
          });
          return;
        }
        setError(formatted);
      } finally {
        if (!cancelled) {
          setLoadingContext(false);
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadLocationsForOrg, navigate, search.user_code]);

  async function handleWorkspaceChange(nextOrgId: string) {
    if (!nextOrgId || nextOrgId === selectedOrgId) return;
    setError(null);
    setSelectedOrgId(nextOrgId);
    try {
      const sdk = getBrowserSdk();
      await sdk.auth.setActiveOrganization({ organizationId: nextOrgId });
      await loadLocationsForOrg(nextOrgId);
    } catch (err) {
      setError(formatAuthError(err));
    }
  }

  async function submitDecision(decision: "APPROVE" | "DENY") {
    setError(null);
    setStatusMessage(null);
    const cleanedCode = userCode.trim().toUpperCase();
    if (cleanedCode.length < 4) {
      setError({
        message: "Enter the pairing code displayed on your POS or production terminal.",
        needsEmailVerification: false,
      });
      return;
    }

    setSubmitting(true);
    try {
      const sdk = getBrowserSdk();
      if (selectedOrgId) {
        sdk.setOrganizationId(selectedOrgId);
      }
      await sdk.auth.oauth.verifyDeviceCode(
        {
          userCode: cleanedCode,
          decision,
          ...(selectedLocationId ? { locationId: selectedLocationId } : {}),
          ...(deviceName.trim() ? { deviceName: deviceName.trim() } : {}),
        },
        selectedOrgId
          ? { headers: { "X-Organization-Id": selectedOrgId } }
          : undefined,
      );
      const selectedBranch = locations.find((l) => l.id === selectedLocationId);
      setStatusMessage(
        decision === "APPROVE"
          ? `Terminal code ${cleanedCode} has been approved${selectedBranch ? ` for ${selectedBranch.name}` : ""}. You can return to the POS register.`
          : `Terminal code ${cleanedCode} was denied.`,
      );
      setUserCode("");
    } catch (err) {
      const formatted = formatAuthError(err);
      if (formatted.statusCode === 401) {
        await navigate({
          to: "/sign-in",
          search: {
            redirectTo: `/oauth/device${cleanedCode ? `?user_code=${encodeURIComponent(cleanedCode)}` : ""}`,
          },
        });
        return;
      }
      setError(formatted);
    } finally {
      setSubmitting(false);
    }
  }

  function handleApproveSubmit(e: FormEvent) {
    e.preventDefault();
    void submitDecision("APPROVE");
  }

  return (
    <AuthSplitLayout
      panelSubtitle="Terminal & Device Authorization"
      panelTitle="Pair a POS register or floor terminal."
      panelDescription="Supervisors can approve RFC 8628 device verification codes for shared checkout counters and bind them to a branch."
      panelFooterLeft="RFC 8628 · DEVICE CODE"
      panelBody={
        <div className="p-gutter-lg rounded-md bg-light-primary-container flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-md">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary"
              aria-hidden="true"
            >
              point_of_sale
            </span>
            <div>
              <p className="font-label text-label-lg text-light-on-primary">
                Branch &amp; Kiosk Controls
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Requires an active workspace session with device approval permissions.
              </p>
            </div>
          </div>
        </div>
      }
      topBar={
        <Link
          to="/workspaces"
          className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors duration-100"
        >
          Workspaces
        </Link>
      }
      bottomBar={
        <>
          <span className="font-body text-body-sm">
            Protected by Scace Zero-Trust Auth
          </span>
          <Link
            to="/sign-in"
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Standard Work Sign-In
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-headline-lg text-light-on-surface">
          Approve POS Terminal Code
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Enter the code displayed on the device screen and select its assigned branch location.
        </p>
      </div>

      {statusMessage ? (
        <AuthStatusBanner
          tone="success"
          icon="check_circle"
          message={statusMessage}
        />
      ) : null}

      <AuthErrorAlert error={error} />

      <form onSubmit={handleApproveSubmit} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="device-user-code"
            className="font-label text-label-md text-light-on-surface"
          >
            Terminal Verification Code
          </label>
          <input
            id="device-user-code"
            type="text"
            value={userCode}
            onChange={(e) => setUserCode(e.target.value.toUpperCase())}
            placeholder="ABCD-1234"
            required
            className="w-full px-3 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-headline-md font-mono tracking-widest uppercase focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
          />
        </div>

        {profile && profile.organizations.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="device-workspace"
              className="font-label text-label-md text-light-on-surface"
            >
              Workspace Organization
            </label>
            <select
              id="device-workspace"
              value={selectedOrgId}
              onChange={(e) => void handleWorkspaceChange(e.target.value)}
              disabled={loadingContext || submitting}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
            >
              {profile.organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.slug})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {locations.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="device-location"
              className="font-label text-label-md text-light-on-surface"
            >
              Branch / Location Binding
            </label>
            <select
              id="device-location"
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              disabled={loadingContext || submitting}
              className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.code}) — {loc.type === "RETAIL_STORE" ? "Retail Branch" : "Warehouse"}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="device-label"
            className="font-label text-label-md text-light-on-surface"
          >
            Terminal Label (Optional)
          </label>
          <input
            id="device-label"
            type="text"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder="Westlands Counter 02"
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void submitDecision("DENY")}
            className="py-2.5 px-4 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-lg disabled:opacity-60 cursor-pointer"
          >
            Deny
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="py-2.5 px-4 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-60 cursor-pointer"
          >
            {submitting ? "Approving..." : "Approve Terminal"}
          </button>
        </div>
      </form>
    </AuthSplitLayout>
  );
}
