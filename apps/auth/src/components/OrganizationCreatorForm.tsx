import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { usePostHog } from "@posthog/react";
import {
  CURRENCY_OPTIONS,
  TENANT_APP_DOMAIN,
  buildTenantAppUrl,
  detectBrowserTimezone,
  formatAuthError,
  getBrowserSdk,
  getTimezoneOptions,
  posthogEnabled,
  sanitizeSlugInput,
  slugifyOrganizationName,
  validateTenantSlug,
  type FormattedAuthError,
  type OrganizationModuleSelection,
} from "../lib/api.js";
import { AuthErrorAlert } from "./AuthLayout.js";

export type SlugAvailabilityStatus =
  | "idle"
  | "invalid"
  | "reserved"
  | "checking"
  | "available"
  | "taken"
  | "error";

export interface OrganizationCreatorSummary {
  name: string;
  slug: string;
  tenantUrl: string;
  slugStatus: SlugAvailabilityStatus;
  features: OrganizationModuleSelection;
  defaultCurrency: string;
  timezone: string;
}

export interface CreatedOrganizationResult {
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  tenantUrl: string;
  features: OrganizationModuleSelection;
  defaultCurrency: string;
  timezone: string;
  crmStatus?: {
    provisioned: boolean;
    status: string;
    workspaceSlug: string | null;
    detail?: string;
  };
}

export interface OrganizationCreatorFormProps {
  initialName?: string;
  autoNavigate?: boolean;
  redirectTo?: string;
  submitLabel?: string;
  cancelLabel?: string;
  onSummaryChange?: (summary: OrganizationCreatorSummary) => void;
  onSuccess?: (result: CreatedOrganizationResult) => void;
  onCancel?: () => void;
}

type ModulePreset = "full" | "erp" | "pos" | "custom";

const MODULE_ITEMS: Array<{
  key: keyof OrganizationModuleSelection;
  title: string;
  description: string;
}> = [
  {
    key: "erp",
    title: "Vektor ERP",
    description: "Inventory, procurement, suppliers, orders & invoicing",
  },
  {
    key: "pos",
    title: "Scace POS",
    description: "Counter checkout, registers, shifts & M-Pesa STK Push",
  },
  {
    key: "production",
    title: "Vektor Production",
    description: "Bills of material, batch runs, QC checkpoints & costing",
  },
];

function getActivePreset(features: OrganizationModuleSelection): ModulePreset {
  if (features.erp && features.pos && features.production) return "full";
  if (features.erp && !features.pos && features.production) return "erp";
  if (!features.erp && features.pos && !features.production) return "pos";
  return "custom";
}

export function OrganizationCreatorForm({
  initialName = "",
  autoNavigate = true,
  redirectTo,
  submitLabel = "Create Organization & Launch",
  cancelLabel = "Cancel",
  onSummaryChange,
  onSuccess,
  onCancel,
}: OrganizationCreatorFormProps) {
  const posthog = usePostHog();
  const detectedTimezone = useMemo(() => detectBrowserTimezone(), []);
  const timezoneOptions = useMemo(
    () => getTimezoneOptions(detectedTimezone),
    [detectedTimezone],
  );

  const [name, setName] = useState(initialName);
  const [slug, setSlug] = useState(() => slugifyOrganizationName(initialName));
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  const [slugStatus, setSlugStatus] = useState<SlugAvailabilityStatus>(() =>
    initialName.trim() ? "checking" : "idle",
  );
  const [slugFeedback, setSlugFeedback] = useState<string>("");

  const [features, setFeatures] = useState<OrganizationModuleSelection>({
    erp: true,
    pos: true,
    production: true,
  });
  const [defaultCurrency, setDefaultCurrency] = useState("KES");
  const [timezone, setTimezone] = useState(detectedTimezone);

  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const [provisioned, setProvisioned] = useState<CreatedOrganizationResult | null>(
    null,
  );

  const checkSeqRef = useRef(0);

  const cleanName = name.trim();
  const cleanSlug = slug.trim().toLowerCase();
  const tenantUrl = cleanSlug
    ? `https://${cleanSlug}.${TENANT_APP_DOMAIN}`
    : `https://your-org.${TENANT_APP_DOMAIN}`;

  useEffect(() => {
    onSummaryChange?.({
      name: cleanName || "Untitled Organization",
      slug: cleanSlug,
      tenantUrl,
      slugStatus,
      features,
      defaultCurrency,
      timezone,
    });
  }, [
    cleanName,
    cleanSlug,
    tenantUrl,
    slugStatus,
    features,
    defaultCurrency,
    timezone,
    onSummaryChange,
  ]);

  useEffect(() => {
    const seq = ++checkSeqRef.current;

    if (!cleanSlug) {
      setSlugStatus("idle");
      setSlugFeedback("Choose a subdomain slug for your organization workspace.");
      return;
    }

    const validation = validateTenantSlug(cleanSlug);
    if (!validation.valid) {
      setSlugStatus(validation.reserved ? "reserved" : "invalid");
      setSlugFeedback(validation.reason ?? "Invalid organization slug.");
      return;
    }

    setSlugStatus("checking");
    setSlugFeedback(`Checking ${validation.cleanSlug}.${TENANT_APP_DOMAIN}...`);

    const timer = window.setTimeout(async () => {
      try {
        const sdk = getBrowserSdk();
        const result = await sdk.auth.checkOrganizationSlug({
          slug: validation.cleanSlug,
        });
        if (checkSeqRef.current !== seq) return;
        if (result?.status) {
          setSlugStatus("available");
          setSlugFeedback(
            `Available at https://${validation.cleanSlug}.${TENANT_APP_DOMAIN}`,
          );
        } else {
          setSlugStatus("taken");
          setSlugFeedback("This workspace slug is already in use.");
        }
      } catch (err) {
        if (checkSeqRef.current !== seq) return;
        const formatted = formatAuthError(err);
        if (formatted.statusCode === 400 || formatted.statusCode === 409) {
          setSlugStatus("taken");
          setSlugFeedback("This workspace slug is already taken. Try another.");
        } else {
          setSlugStatus("error");
          setSlugFeedback(
            formatted.message || "Unable to verify slug availability right now.",
          );
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [cleanSlug]);

  function handleNameChange(nextName: string) {
    setName(nextName);
    setError(null);
    if (!slugManuallyEdited) {
      setSlug(slugifyOrganizationName(nextName));
    }
  }

  function handleSlugChange(rawValue: string) {
    const sanitized = sanitizeSlugInput(rawValue);
    setSlugManuallyEdited(true);
    setSlug(sanitized);
    setError(null);
  }

  function handleResetSlugFromName() {
    setSlugManuallyEdited(false);
    setSlug(slugifyOrganizationName(name));
    setError(null);
  }

  function applyPreset(preset: Exclude<ModulePreset, "custom">) {
    setError(null);
    if (preset === "full") {
      setFeatures({ erp: true, pos: true, production: true });
    } else if (preset === "erp") {
      setFeatures({ erp: true, pos: false, production: true });
    } else {
      setFeatures({ erp: false, pos: true, production: false });
    }
  }

  function toggleModule(key: keyof OrganizationModuleSelection) {
    setError(null);
    setFeatures((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.erp && !next.pos && !next.production) {
        return prev;
      }
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (cleanName.length < 2) {
      setError({
        message: "Enter an organization name of at least 2 characters.",
        needsEmailVerification: false,
      });
      return;
    }

    const slugValidation = validateTenantSlug(cleanSlug);
    if (!slugValidation.valid) {
      setSlugStatus(slugValidation.reserved ? "reserved" : "invalid");
      setSlugFeedback(slugValidation.reason ?? "Invalid workspace slug.");
      setError({
        message: slugValidation.reason ?? "Enter a valid workspace slug.",
        needsEmailVerification: false,
      });
      return;
    }

    if (!features.erp && !features.pos && !features.production) {
      setError({
        message: "Enable at least one product module for your organization.",
        needsEmailVerification: false,
      });
      return;
    }

    if (slugStatus === "taken") {
      setError({
        message: `The slug "${slugValidation.cleanSlug}" is already taken. Choose a different subdomain.`,
        needsEmailVerification: false,
      });
      return;
    }

    setSubmitting(true);
    setSubmitStep("Verifying workspace slug...");

    try {
      const sdk = getBrowserSdk();

      if (slugStatus !== "available") {
        try {
          const check = await sdk.auth.checkOrganizationSlug({
            slug: slugValidation.cleanSlug,
          });
          if (!check?.status) {
            setSlugStatus("taken");
            setSlugFeedback("This workspace slug is already taken. Try another.");
            setError({
              message: `The slug "${slugValidation.cleanSlug}" is already in use.`,
              needsEmailVerification: false,
            });
            return;
          }
          setSlugStatus("available");
        } catch (checkErr) {
          const formattedCheck = formatAuthError(checkErr);
          if (
            formattedCheck.statusCode === 400 ||
            formattedCheck.statusCode === 409
          ) {
            setSlugStatus("taken");
            setSlugFeedback("This workspace slug is already taken. Try another.");
            setError({
              message: `The slug "${slugValidation.cleanSlug}" is already in use.`,
              needsEmailVerification: false,
            });
            return;
          }
          throw checkErr;
        }
      }

      setSubmitStep("Creating organization...");
      const created = await sdk.auth.createOrganization({
        name: cleanName,
        slug: slugValidation.cleanSlug,
      });

      if (!created?.id) {
        throw new Error("Organization creation did not return an organization ID.");
      }

      const resolvedSlug = created.slug || slugValidation.cleanSlug;

      setSubmitStep("Activating workspace session...");
      await sdk.auth.setActiveOrganization({ organizationId: created.id });
      sdk.setOrganizationId(created.id);

      setSubmitStep("Applying currency, timezone & modules...");
      await sdk.organizations.updateSettings({
        companyLegalName: cleanName,
        defaultCurrency,
        timezone,
        features,
      });

      let crmStatus: CreatedOrganizationResult["crmStatus"];
      try {
        setSubmitStep("Provisioning CustomerMates CRM workspace...");
        const crmRes = (await sdk.crm.provisionWorkspace({ forceRetry: false })) as {
          provisioned?: boolean;
          status?: string;
          externalWorkspaceSlug?: string | null;
          detail?: string;
        } | null;
        if (crmRes) {
          crmStatus = {
            provisioned: Boolean(crmRes.provisioned),
            status: crmRes.status ?? "PROVISIONED",
            workspaceSlug: crmRes.externalWorkspaceSlug ?? null,
            detail: crmRes.detail,
          };
        }
      } catch {
        // Non-blocking when platform CustomerMates is unconfigured or deferred
        crmStatus = {
          provisioned: false,
          status: "DEFERRED",
          workspaceSlug: null,
        };
      }

      const resolvedTenantUrl = buildTenantAppUrl(resolvedSlug);
      const launchTargetUrl = redirectTo || resolvedTenantUrl;
      const outcome: CreatedOrganizationResult = {
        organization: {
          id: created.id,
          name: created.name || cleanName,
          slug: resolvedSlug,
        },
        tenantUrl: resolvedTenantUrl,
        features,
        defaultCurrency,
        timezone,
        crmStatus,
      };

      if (posthogEnabled) {
        posthog.capture("organization_created", {
          source: "workspace_creator",
          module_erp: features.erp,
          module_pos: features.pos,
          module_production: features.production,
          default_currency: defaultCurrency,
          timezone,
        });
      }

      setProvisioned(outcome);
      setSubmitStep(
        redirectTo
          ? "Redirecting to destination..."
          : `Launching ${resolvedSlug}.${TENANT_APP_DOMAIN}...`,
      );
      onSuccess?.(outcome);

      if (autoNavigate && typeof window !== "undefined") {
        window.setTimeout(() => {
          window.location.assign(launchTargetUrl);
        }, 250);
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
      setSubmitStep(null);
    }
  }

  if (provisioned) {
    return (
      <div className="p-gutter-lg rounded-md border border-light-primary/30 bg-light-surface-container-low flex flex-col gap-gutter-md">
        <div className="flex items-start gap-3">
          <span
            className="material-symbols-outlined text-[22px] text-success shrink-0 mt-0.5"
            aria-hidden="true"
          >
            check_circle
          </span>
          <div className="min-w-0">
            <h3 className="font-title text-title-md text-light-on-surface">
              {provisioned.organization.name} is ready
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
              Redirecting you to your organization app at{" "}
              <span className="font-mono text-light-on-surface">
                {provisioned.tenantUrl}
              </span>
              .
            </p>
          </div>
        </div>

        <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-body-sm">
            <span className="text-light-on-surface-variant">Workspace URL</span>
            <span className="font-mono text-mono-sm text-light-on-surface truncate">
              {provisioned.tenantUrl}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-body-sm">
            <span className="text-light-on-surface-variant">Defaults</span>
            <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
              {provisioned.defaultCurrency} · {provisioned.timezone}
            </span>
          </div>
          {provisioned.crmStatus && provisioned.crmStatus.status !== "DEFERRED" ? (
            <div className="flex items-center justify-between gap-2 text-body-sm">
              <span className="text-light-on-surface-variant">CustomerMates CRM</span>
              <span
                className={`font-mono text-mono-sm truncate ${
                  provisioned.crmStatus.provisioned
                    ? "text-success"
                    : "text-warning"
                }`}
              >
                {provisioned.crmStatus.provisioned
                  ? provisioned.crmStatus.workspaceSlug || "Provisioned"
                  : provisioned.crmStatus.status}
              </span>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={redirectTo || provisioned.tenantUrl}
            className="flex-1 min-w-[200px] py-2.5 px-4 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors duration-100"
          >
            <span>
              {redirectTo
                ? "Continue to Workspace"
                : `Open ${provisioned.organization.slug}.${TENANT_APP_DOMAIN}`}
            </span>
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              open_in_new
            </span>
          </a>
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              Stay on Workspaces
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const activePreset = getActivePreset(features);
  const canSubmit =
    !submitting &&
    cleanName.length >= 2 &&
    validateTenantSlug(cleanSlug).valid &&
    slugStatus !== "taken" &&
    slugStatus !== "invalid" &&
    slugStatus !== "reserved";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
      <AuthErrorAlert error={error} />

      {/* Organization Name */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="create-org-name"
          className="font-label text-label-md text-light-on-surface"
        >
          Organization Name
        </label>
        <input
          id="create-org-name"
          type="text"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          placeholder="Vektor Operations Ltd"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={100}
          className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
        />
      </div>

      {/* Organization Slug */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="create-org-slug"
            className="font-label text-label-md text-light-on-surface"
          >
            Organization Slug
          </label>
          {slugManuallyEdited && name.trim().length > 0 ? (
            <button
              type="button"
              onClick={handleResetSlugFromName}
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sync from name
            </button>
          ) : null}
        </div>

        <div className="flex items-stretch rounded border border-light-outline-variant bg-light-surface-container-low focus-within:bg-light-surface-container-lowest focus-within:border-light-primary transition-colors duration-100 overflow-hidden">
          <span className="px-2.5 py-2 font-mono text-mono-sm text-light-on-surface-variant bg-light-surface-container border-r border-light-outline-variant select-none flex items-center shrink-0">
            https://
          </span>
          <input
            id="create-org-slug"
            type="text"
            value={slug}
            onChange={(e) => handleSlugChange(e.target.value)}
            placeholder="vektor-operations"
            required
            minLength={2}
            maxLength={48}
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            aria-describedby="create-org-slug-status"
            className="flex-1 min-w-0 px-2.5 py-2 bg-transparent font-mono text-mono-sm text-light-on-surface focus:outline-none"
          />
          <span className="px-2.5 py-2 font-mono text-mono-sm text-light-on-surface-variant bg-light-surface-container border-l border-light-outline-variant select-none flex items-center shrink-0">
            .{TENANT_APP_DOMAIN}
          </span>
        </div>

        <div
          id="create-org-slug-status"
          aria-live="polite"
          className="flex items-center gap-1.5 min-h-[18px]"
        >
          {slugStatus === "checking" ? (
            <>
              <span
                className="material-symbols-outlined text-[15px] text-light-on-surface-variant animate-spin"
                aria-hidden="true"
              >
                progress_activity
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {slugFeedback}
              </span>
            </>
          ) : slugStatus === "available" ? (
            <>
              <span
                className="material-symbols-outlined text-[15px] text-success"
                aria-hidden="true"
              >
                check_circle
              </span>
              <span className="font-body text-body-sm text-success">
                {slugFeedback}
              </span>
            </>
          ) : slugStatus === "taken" ||
            slugStatus === "invalid" ||
            slugStatus === "reserved" ? (
            <>
              <span
                className="material-symbols-outlined text-[15px] text-light-error"
                aria-hidden="true"
              >
                error
              </span>
              <span className="font-body text-body-sm text-light-error">
                {slugFeedback}
              </span>
            </>
          ) : slugStatus === "error" ? (
            <>
              <span
                className="material-symbols-outlined text-[15px] text-warning"
                aria-hidden="true"
              >
                warning
              </span>
              <span className="font-body text-body-sm text-warning">
                {slugFeedback}
              </span>
            </>
          ) : (
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {slugFeedback ||
                `Your workspace opens at https://<slug>.${TENANT_APP_DOMAIN}`}
            </span>
          )}
        </div>
      </div>

      {/* Modules to Enable */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label text-label-md text-light-on-surface">
            Modules to Enable
          </span>
          <div className="flex items-center gap-1 p-0.5 rounded bg-light-surface-container border border-light-outline-variant">
            {(
              [
                { id: "full", label: "Full Suite" },
                { id: "erp", label: "ERP + Prod" },
                { id: "pos", label: "POS Only" },
              ] as const
            ).map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-2 py-1 rounded-sm font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-100 ${
                    active
                      ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                      : "text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {MODULE_ITEMS.map((item) => {
            const enabled = features[item.key];
            return (
              <label
                key={item.key}
                className={`p-2.5 rounded border flex items-start gap-2.5 cursor-pointer transition-colors duration-100 ${
                  enabled
                    ? "border-light-primary bg-light-surface-container-lowest"
                    : "border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container"
                }`}
              >
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => toggleModule(item.key)}
                  className="mt-0.5 h-4 w-4 rounded border-light-outline text-light-primary focus:ring-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface">
                      {item.title}
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant whitespace-nowrap">
                      {enabled ? "Enabled" : "Off"}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {item.description}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* Default Currency & Timezone */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="create-org-currency"
            className="font-label text-label-md text-light-on-surface"
          >
            Default Currency
          </label>
          <select
            id="create-org-currency"
            value={defaultCurrency}
            onChange={(e) => setDefaultCurrency(e.target.value)}
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
          >
            {CURRENCY_OPTIONS.map((currency) => (
              <option key={currency.code} value={currency.code}>
                {currency.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="create-org-timezone"
            className="font-label text-label-md text-light-on-surface"
          >
            Timezone
          </label>
          <select
            id="create-org-timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
          >
            {timezoneOptions.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={!canSubmit}
          className="flex-1 min-w-[220px] py-2.5 px-4 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <span className="font-label text-label-lg">
            {submitStep ?? submitLabel}
          </span>
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </button>

        {onCancel ? (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="px-4 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {cancelLabel}
          </button>
        ) : null}
      </div>
    </form>
  );
}
