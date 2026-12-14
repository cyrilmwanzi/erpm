import { ArrowRight, Building2, CheckCircle2, Lock, ShieldCheck, Warehouse } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { getAuthPortalUrl } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';

export function AuthGatewayScreen() {
  const { signIn } = useAuth();
  const [submitting, setSubmitting] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const authPortalUrl = getAuthPortalUrl();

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

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface-canvas text-foreground p-4 md:p-8">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between py-2">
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
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
          <Lock className="size-3.5" />
          <span>OAuth 2.0 PKCE Protected</span>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto my-auto py-12">
        <div className="grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 space-y-6">
            <div className="space-y-2">
              <span className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
                Enterprise Multi-Branch Platform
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
                  <span className="font-semibold">Enterprise Workforce & Shifts:</span> Geofenced
                  shift coverage, real-time task SLAs, and multi-branch zone assignments.
                </div>
              </div>
              <div className="flex items-start gap-3 text-xs text-foreground">
                <CheckCircle2 className="size-4 shrink-0 text-status-success mt-0.5" />
                <div>
                  <span className="font-semibold">Centralized Identity & RBAC:</span> Single sign-on
                  across Android, POS, and Web via Scace Auth.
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
            </div>

            {authError ? (
              <div className="p-3 rounded-[4px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs">
                {authError}
              </div>
            ) : null}

            <p className="text-[11px] text-muted-foreground font-mono">
              Redirects to <span className="underline">{authPortalUrl}</span> for secure
              authentication.
            </p>
          </div>

          <div className="md:col-span-5 bg-surface-base border border-border rounded-[6px] p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <ShieldCheck className="size-4 text-primary" />
                <span>Security & Compliance</span>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground uppercase">v1.2</span>
            </div>

            <div className="space-y-3 text-xs text-muted-foreground">
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border flex items-center gap-3">
                <Building2 className="size-4 text-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">Multi-Tenant Isolation</p>
                  <p className="text-[11px] truncate">Organization-scoped branches & orders</p>
                </div>
              </div>
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border flex items-center gap-3">
                <Warehouse className="size-4 text-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">Audit-Grade Traceability</p>
                  <p className="text-[11px] truncate">Immutable change logs & stock transfers</p>
                </div>
              </div>
            </div>

            <div className="pt-2 text-[11px] text-muted-foreground leading-normal border-t border-border">
              Please authenticate using your verified employee or manager account to load
              operational data.
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>© 2026 Scace Inc. All rights reserved.</p>
        <p className="font-mono text-[11px]">Enterprise Resource Planning</p>
      </footer>
    </div>
  );
}
