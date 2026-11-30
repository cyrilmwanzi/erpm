import {createFileRoute, Link, useNavigate} from '@tanstack/react-router';
import {CheckCircle2, KeyRound, Lock, ShieldCheck} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getSiteSettingsFn} from '@/server/cms.functions';

export const Route = createFileRoute('/login')({
  loader: () => getSiteSettingsFn(),
  head: () =>
    buildRouteHead({
      title: 'Log In — Scace Auth & Workspace SSO',
      description: 'Sign in to your Scace ERP, POS, Production, or Workforce workspace.',
      path: '/login',
      noIndex: true,
    }),
  component: LoginPage,
});

function LoginPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const navigate = useNavigate();
  const [mode, setMode] = useState<'email' | 'pin'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [signedInMessage, setSignedInMessage] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (mode === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Enter a valid work email address.');
        return;
      }
      if (password.trim().length < 6) {
        setError('Enter your password (at least 6 characters).');
        return;
      }
      setSignedInMessage(`Verified ${email.trim()}. Opening Vektor ERP workspace...`);
      setTimeout(() => {
        void navigate({to: '/erp'});
      }, 600);
      return;
    }

    if (!/^\d{4}$/.test(pin.trim())) {
      setError('Enter a 4-digit cashier terminal PIN.');
      return;
    }
    setSignedInMessage('Terminal PIN accepted. Launching Scace POS counter...');
    setTimeout(() => {
      void navigate({to: '/pos'});
    }, 600);
  };

  return (
    <SiteLayout
      settings={settings}
      mainClassName="flex-1 bg-brand-surface-sage hero-grid px-4 sm:px-8 py-12 sm:py-16 flex items-center justify-center"
    >
      <div className="bg-brand-surface border-brand-border flex w-full max-w-[440px] flex-col gap-6 rounded-lg border p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <span className="bg-brand-surface-sage border-brand-border inline-flex items-center gap-1.5 self-start rounded-full border px-2.5 py-1">
            <ShieldCheck className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-ink uppercase">SCACE AUTH</span>
          </span>
          <h1 className="font-headline text-headline-md text-brand-ink">
            Sign in to your workspace
          </h1>
          <p className="font-body text-body-sm text-brand-ink-muted">
            Access Vektor ERP, Scace POS counters, or Production Line controls.
          </p>
        </div>

        {/* Auth Mode Switch */}
        <div className="bg-brand-surface-sage border-brand-border grid grid-cols-2 gap-1 rounded-sm border p-1">
          <button
            type="button"
            onClick={() => {
              setMode('email');
              setError(null);
            }}
            className={`font-label text-label-md flex items-center justify-center gap-1.5 rounded-xs py-2 transition-colors ${
              mode === 'email'
                ? 'bg-brand-surface text-brand-forest shadow-xs'
                : 'text-brand-ink-muted hover:text-brand-ink'
            }`}
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SSO / Email</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pin');
              setError(null);
            }}
            className={`font-label text-label-md flex items-center justify-center gap-1.5 rounded-xs py-2 transition-colors ${
              mode === 'pin'
                ? 'bg-brand-surface text-brand-forest shadow-xs'
                : 'text-brand-ink-muted hover:text-brand-ink'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>POS Terminal PIN</span>
          </button>
        </div>

        {signedInMessage && (
          <output className="border-success bg-success-container text-on-success-container font-label text-label-md flex items-center gap-2 rounded-sm border px-4 py-3">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{signedInMessage}</span>
          </output>
        )}

        {error && (
          <div
            role="alert"
            className="font-label text-label-md rounded-sm border border-red-300 bg-red-50 px-4 py-2.5 text-red-900"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          {mode === 'email' ? (
            <>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="loginEmail" className="font-label text-label-md text-brand-ink">
                  Work Email
                </label>
                <input
                  id="loginEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="elena@nairobibakehouse.co.ke"
                  className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="loginPassword" className="font-label text-label-md text-brand-ink">
                  Password
                </label>
                <input
                  id="loginPassword"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
                />
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="posPin" className="font-label text-label-md text-brand-ink">
                4-Digit Cashier PIN
              </label>
              <input
                id="posPin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="border-brand-border bg-brand-surface text-headline-sm text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 text-center font-mono tracking-widest focus:ring-0"
              />
              <span className="font-body text-body-sm text-brand-ink-muted">
                Switches the active counter till in under 2 seconds.
              </span>
            </div>
          )}

          <button
            type="submit"
            className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-lg mt-1 w-full rounded-sm py-2.5 transition-colors"
          >
            {mode === 'email' ? 'Sign In to Workspace' : 'Unlock POS Terminal'}
          </button>
        </form>

        <p className="font-body text-body-sm text-brand-ink-muted border-brand-border border-t pt-2 text-center">
          New to Scace?{' '}
          <Link to="/signup" className="font-label text-brand-forest hover:underline">
            Start a 14-day free trial
          </Link>
        </p>
      </div>
    </SiteLayout>
  );
}
