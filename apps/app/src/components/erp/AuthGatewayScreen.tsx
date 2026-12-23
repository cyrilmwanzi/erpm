import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Warehouse,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  buildSafeAuthPortalUrl,
  buildTenantAppUrl,
  getAuthPortalUrl,
  getTenantAppDomain,
} from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';

export function AuthGatewayScreen() {
  const {
    session,
    organizations,
    tenantSlug,
    signIn,
    signOut,
    switchOrganization,
    retryCookieSession,
    retryProfileLoad,
  } = useAuth();
  const [submitting, setSubmitting] = React.useState(false);
  const [checkingCookie, setCheckingCookie] = React.useState(false);
  const [retryingProfile, setRetryingProfile] = React.useState(false);
  const [switchingOrgId, setSwitchingOrgId] = React.useState<string | null>(null);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const authPortalUrl = getAuthPortalUrl();
  const tenantAppDomain = getTenantAppDomain();

  const currentHref = typeof window !== 'undefined' ? window.location.href : undefined;
  const portalSignInUrl = buildSafeAuthPortalUrl('/sign-in', currentHref);
  const portalWorkspacesUrl = buildSafeAuthPortalUrl('/workspaces');
  const portalCreateOrgUrl = buildSafeAuthPortalUrl('/create-organization');
  const portalVerifyEmailUrl = buildSafeAuthPortalUrl('/verify-email', currentHref);

  const hasAccessGate = Boolean(
    session &&
      (session.profileLoadError ||
        session.tenantAccessError ||
        session.emailVerificationRequired ||
        (!session.organization && organizations.length === 0)),
  );

  const handleSignIn = async () => {
    setAuthError(null);
    setSubmitting(true);
    try {
      await signIn();
    } catch (err) {
      console.error('Failed to initiate Scace Auth OAuth sign-in:', err);
      setAuthError(err instanceof Error ? err.message : 'Unable to initiate Scace Auth sign-in.');
      setSubmitting(false);
    }
  };

  const handleRetryCookieSession = async () => {
    if (!retryCookieSession) return;
    setAuthError(null);
    setCheckingCookie(true);
    try {
      const next = await retryCookieSession();
      if (!next) {
        setAuthError(
          'No active Scace Auth cookie session was detected. Sign in with Scace Auth or open the Auth Portal.',
        );
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify cookie session.');
    } finally {
      setCheckingCookie(false);
    }
  };

  const handleRetryProfileLoad = async () => {
    const retryFn = retryProfileLoad ?? retryCookieSession;
    if (!retryFn) return;
    setAuthError(null);
    setRetryingProfile(true);
    try {
      const next = await retryFn();
      if (!next) {
        setAuthError('Your session expired. Please sign in again.');
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Unable to load your account profile. Please try again.',
      );
    } finally {
      setRetryingProfile(false);
    }
  };

  const handleSelectWorkspace = async (orgId: string) => {
    setAuthError(null);
    setSwitchingOrgId(orgId);
    try {
      await switchOrganization(orgId);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to switch active workspace.');
    } finally {
      setSwitchingOrgId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface-canvas text-foreground p-4 md:p-8">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between py-2 gap-4">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-[4px] bg-primary text-primary-foreground flex items-center justify-center font-headline text-base font-bold">
            S
          </div>
          <div>
            <span className="font-headline text-lg font-semibold tracking-tight text-foreground">
              Scace
            </span>
            <span className="ml-2 font-mono text-[11px] text-muted-foreground uppercase tracking-widest">
              Operations ERP
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {tenantSlug ? (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-[4px] bg-surface-subtle border border-border font-mono text-[11px] text-foreground">
              {tenantSlug}.{tenantAppDomain}
            </span>
          ) : null}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
            <Lock className="size-3.5" />
            <span>OAuth 2.0 PKCE Protected</span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto my-auto py-12">
        {hasAccessGate && session ? (
          <div className="max-w-xl mx-auto bg-surface-base border border-border rounded-[6px] p-6 space-y-5 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="size-9 rounded-[4px] bg-status-error-bg text-status-error-fg flex items-center justify-center shrink-0">
                <AlertTriangle className="size-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h1 className="font-headline text-xl font-bold text-foreground">
                  {session.profileLoadError
                    ? 'Unable to Load Your Profile'
                    : session.emailVerificationRequired
                      ? 'Email Verification Required'
                      : session.tenantAccessError?.status === 'not_found'
                        ? 'Workspace Not Found'
                        : session.tenantAccessError
                          ? 'Workspace Access Denied'
                          : 'No Active Organization'}
                </h1>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {session.profileLoadError
                    ? session.profileLoadError.message
                    : session.emailVerificationRequired
                      ? `Your account (${session.user.email || session.user.name}) must verify its email address before accessing organization operations.`
                      : session.tenantAccessError?.message ||
                        `Signed in as ${session.user.email || session.user.name}, but your account does not belong to any organization yet.`}
                </p>
              </div>
            </div>

            {session.profileLoadError && authError ? (
              <div className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs">
                {authError}
              </div>
            ) : null}

            {organizations.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                  Your Authorized Workspaces
                </p>
                <div className="space-y-2">
                  {organizations.map((org) =>
                    tenantSlug ? (
                      <a
                        key={org.id}
                        href={buildTenantAppUrl(org.slug)}
                        className="flex items-center justify-between gap-3 p-3 rounded-[4px] bg-surface-subtle border border-border hover:border-border-strong transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {org.name}
                          </p>
                          <p className="text-[11px] font-mono text-muted-foreground truncate">
                            {org.slug}.{tenantAppDomain}
                          </p>
                        </div>
                        <ExternalLink className="size-3.5 text-primary shrink-0" />
                      </a>
                    ) : (
                      <button
                        key={org.id}
                        type="button"
                        disabled={switchingOrgId === org.id}
                        onClick={() => void handleSelectWorkspace(org.id)}
                        className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-[4px] bg-surface-subtle border border-border hover:border-border-strong transition-colors disabled:opacity-60"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {org.name}
                          </p>
                          <p className="text-[11px] font-mono text-muted-foreground truncate">
                            {org.slug}
                          </p>
                        </div>
                        <ArrowRight className="size-3.5 text-primary shrink-0" />
                      </button>
                    ),
                  )}
                </div>
                {authError ? (
                  <div className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs">
                    {authError}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
              {session.profileLoadError ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={retryingProfile}
                  onClick={() => void handleRetryProfileLoad()}
                  className="gap-1.5 rounded-[4px]"
                >
                  <RefreshCw className={`size-3.5 ${retryingProfile ? 'animate-spin' : ''}`} />
                  <span>{retryingProfile ? 'Retrying...' : 'Retry'}</span>
                </Button>
              ) : session.emailVerificationRequired ? (
                <a
                  href={portalVerifyEmailUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-primary text-primary-foreground text-xs font-medium hover:opacity-90"
                >
                  <span>Verify Email</span>
                  <ExternalLink className="size-3.5" />
                </a>
              ) : organizations.length === 0 ? (
                <a
                  href={portalCreateOrgUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-primary text-primary-foreground text-xs font-medium hover:opacity-90"
                >
                  <span>Create Organization</span>
                  <ExternalLink className="size-3.5" />
                </a>
              ) : (
                <a
                  href={portalWorkspacesUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] bg-primary text-primary-foreground text-xs font-medium hover:opacity-90"
                >
                  <span>Open Workspaces</span>
                  <ExternalLink className="size-3.5" />
                </a>
              )}

              {!session.profileLoadError && retryCookieSession ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={checkingCookie}
                  onClick={() => void handleRetryCookieSession()}
                  className="gap-1.5 rounded-[4px]"
                >
                  <RefreshCw className="size-3.5" />
                  <span>{checkingCookie ? 'Checking...' : 'Recheck Access'}</span>
                </Button>
              ) : null}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void signOut()}
                className="gap-1.5 rounded-[4px] text-status-error"
              >
                <LogOut className="size-3.5" />
                <span>Sign Out</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-7 space-y-6">
              <div className="space-y-2">
                <span className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
                  {tenantSlug
                    ? `Tenant Workspace · ${tenantSlug}.${tenantAppDomain}`
                    : 'Enterprise Multi-Branch Platform'}
                </span>
                <h1 className="font-headline text-3xl sm:text-4xl font-bold tracking-tight text-foreground leading-[1.15]">
                  Mission-critical inventory, procurement, and workforce operations.
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed pt-1">
                  Real-time stock valuation across retail and flagship hubs, automated purchase
                  orders, task kanban dispatch, and strict corporate role tenancy.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-start gap-3 text-xs text-foreground">
                  <CheckCircle2 className="size-4 shrink-0 text-status-success mt-0.5" />
                  <div>
                    <span className="font-semibold">Unified Multi-Branch Catalog:</span> Track
                    serialized stock, raw materials, and service items with automatic zone reorder
                    points.
                  </div>
                </div>
                <div className="flex items-start gap-3 text-xs text-foreground">
                  <CheckCircle2 className="size-4 shrink-0 text-status-success mt-0.5" />
                  <div>
                    <span className="font-semibold">Enterprise Workforce &amp; Shifts:</span>{' '}
                    Geofenced shift coverage, real-time task SLAs, and multi-branch zone
                    assignments.
                  </div>
                </div>
                <div className="flex items-start gap-3 text-xs text-foreground">
                  <CheckCircle2 className="size-4 shrink-0 text-status-success mt-0.5" />
                  <div>
                    <span className="font-semibold">Centralized Identity &amp; RBAC:</span> Single
                    sign-on across Android, POS, and Web via Scace Auth.
                  </div>
                </div>
              </div>

              <div className="pt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Button
                  onClick={handleSignIn}
                  disabled={submitting}
                  size="lg"
                  className="gap-2 font-medium shadow-sm h-11 px-6 rounded-[4px]"
                >
                  {submitting ? (
                    <>
                      <span className="size-4 rounded-full border-2 border-primary-foreground border-t-transparent animate-spin" />
                      <span>Redirecting to Scace Auth...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="size-4" />
                      <span>Sign in with Scace Auth</span>
                      <ArrowRight className="size-4 ml-1 opacity-70" />
                    </>
                  )}
                </Button>

                {retryCookieSession ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={checkingCookie}
                    onClick={() => void handleRetryCookieSession()}
                    className="gap-2 h-11 px-4 rounded-[4px]"
                  >
                    <RefreshCw className="size-3.5" />
                    <span>{checkingCookie ? 'Checking Session...' : 'Use Portal Session'}</span>
                  </Button>
                ) : null}
              </div>

              {authError ? (
                <div className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs">
                  {authError}
                </div>
              ) : null}

              <p className="text-[11px] text-muted-foreground font-mono">
                Uses shared <span className="underline">{authPortalUrl}</span> session cookies,{' '}
                <a href="/sign-in" className="underline hover:text-foreground">
                  Password + OTP Sign In
                </a>
                , or{' '}
                <a href={portalSignInUrl} className="underline hover:text-foreground">
                  Scace Auth Portal
                </a>
                .
              </p>
            </div>

            <div className="md:col-span-5 bg-surface-base border border-border rounded-[6px] p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <ShieldCheck className="size-4 text-primary" />
                  <span>Security &amp; Compliance</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground uppercase">v1.2</span>
              </div>

              <div className="space-y-3 text-xs text-muted-foreground">
                <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border flex items-center gap-3">
                  <Building2 className="size-4 text-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">Multi-Tenant Isolation</p>
                    <p className="text-[11px] truncate">
                      Organization-scoped branches &amp; orders
                    </p>
                  </div>
                </div>
                <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border flex items-center gap-3">
                  <Warehouse className="size-4 text-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">Audit-Grade Traceability</p>
                    <p className="text-[11px] truncate">
                      Immutable change logs &amp; stock transfers
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 text-[11px] text-muted-foreground leading-normal border-t border-border">
                Please authenticate using your verified employee or manager account to load
                operational data.
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="max-w-6xl w-full mx-auto py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>© 2026 Scace Inc. All rights reserved.</p>
        <p className="font-mono text-[11px]">Enterprise Resource Planning</p>
      </footer>
    </div>
  );
}
