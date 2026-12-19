import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { handleOAuthCallback } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';

export const Route = createFileRoute('/callback')({
  component: OAuthCallbackPage,
});

function OAuthCallbackPage() {
  const navigate = useNavigate();
  const { setSession, signIn } = useAuth();
  const [status, setStatus] = React.useState<'processing' | 'success' | 'error'>('processing');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const exchangePromiseRef = React.useRef<Promise<{
    session: Awaited<ReturnType<typeof handleOAuthCallback>>['session'];
    returnPath: string;
  }> | null>(null);

  React.useEffect(() => {
    let active = true;

    async function processCallback() {
      try {
        if (!exchangePromiseRef.current) {
          const search = typeof window !== 'undefined' ? window.location.search : '';
          const searchParams = new URLSearchParams(search);
          exchangePromiseRef.current = handleOAuthCallback(searchParams);
        }
        const { session, returnPath } = await exchangePromiseRef.current;

        if (!active) return;
        setSession(session);
        setStatus('success');

        setTimeout(() => {
          if (active) {
            const target = returnPath || '/';
            if (target.includes('?')) {
              navigate({ href: target });
            } else {
              navigate({ to: target });
            }
          }
        }, 400);
      } catch (err) {
        if (!active) return;
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : 'Authentication failed.');
      }
    }

    processCallback();

    return () => {
      active = false;
    };
  }, [navigate, setSession]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
      <div className="max-w-md w-full bg-surface-base border border-border rounded-[6px] p-6 shadow-sm text-center space-y-4">
        {status === 'processing' && (
          <div className="space-y-3 py-4">
            <Loader2 className="size-8 text-primary animate-spin mx-auto" />
            <h2 className="font-headline text-lg font-semibold text-foreground">
              Authenticating session...
            </h2>
            <p className="text-xs text-muted-foreground">
              Verifying security tokens and synchronizing workspace permissions.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-3 py-4">
            <CheckCircle2 className="size-8 text-status-success mx-auto" />
            <h2 className="font-headline text-lg font-semibold text-foreground">
              Sign in verified
            </h2>
            <p className="text-xs text-muted-foreground">
              Redirecting to your Scace ERP workspace...
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4 py-2">
            <AlertCircle className="size-8 text-status-error mx-auto" />
            <div className="space-y-1">
              <h2 className="font-headline text-lg font-semibold text-foreground">
                Authentication Error
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {errorMessage || 'Unable to complete OAuth authorization code exchange.'}
              </p>
            </div>
            <div className="pt-2 flex justify-center gap-3">
              <Button
                variant="default"
                size="sm"
                onClick={() => signIn()}
                className="rounded-[4px]"
              >
                Try Again
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate({ to: '/' })}
                className="rounded-[4px]"
              >
                Return to Overview
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
