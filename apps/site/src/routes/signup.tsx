import {createFileRoute, Link, useNavigate} from '@tanstack/react-router';
import {CheckCircle2, Sparkles} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getSiteSettingsFn} from '@/server/cms.functions';

export const Route = createFileRoute('/signup')({
  loader: () => getSiteSettingsFn(),
  head: () =>
    buildRouteHead({
      title: 'Start Free Trial — Scace Operations Suite',
      description:
        'Create your 14-day Scace workspace with multi-branch ERP, M-Pesa POS, and Workforce Android included.',
      path: '/signup',
      noIndex: true,
    }),
  component: SignupPage,
});

function SignupPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [plan, setPlan] = useState('Growth · Ksh 18,500/mo');
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState(false);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail.trim())) {
      setError('Enter a valid work email.');
      return;
    }
    if (organization.trim().length < 2) {
      setError('Enter your business or organization name.');
      return;
    }

    setCreated(true);
    setTimeout(() => {
      void navigate({to: '/erp'});
    }, 800);
  };

  return (
    <SiteLayout
      settings={settings}
      mainClassName="flex-1 bg-brand-surface-sage hero-grid px-4 sm:px-8 py-12 sm:py-16 flex items-center justify-center"
    >
      <div className="bg-brand-surface border-brand-border flex w-full max-w-[500px] flex-col gap-6 rounded-lg border p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <span className="bg-brand-surface-sage border-brand-border inline-flex items-center gap-1.5 self-start rounded-full border px-2.5 py-1">
            <Sparkles className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-ink uppercase">
              14-DAY FREE TRIAL
            </span>
          </span>
          <h1 className="font-headline text-headline-md text-brand-ink">
            Provision your Scace organization
          </h1>
          <p className="font-body text-body-sm text-brand-ink-muted">
            No card required. Pre-loaded with Ksh currency, M-Pesa Daraja sandbox, and multi-branch
            ledgers.
          </p>
        </div>

        {created && (
          <output className="border-success bg-success-container text-on-success-container font-label text-label-md flex items-center gap-2 rounded-sm border px-4 py-3">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Workspace provisioned for {organization}. Redirecting to Vektor ERP...</span>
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
          <div className="flex flex-col gap-1.5">
            <label htmlFor="signupName" className="font-label text-label-md text-brand-ink">
              Full Name
            </label>
            <input
              id="signupName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Amina Wanjiku"
              className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="signupEmail" className="font-label text-label-md text-brand-ink">
              Work Email
            </label>
            <input
              id="signupEmail"
              type="email"
              value={workEmail}
              onChange={(e) => setWorkEmail(e.target.value)}
              placeholder="amina@savannahmart.co.ke"
              className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="signupOrg" className="font-label text-label-md text-brand-ink">
                Business Name
              </label>
              <input
                id="signupOrg"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="Savannah Mart Ltd"
                className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="signupPlan" className="font-label text-label-md text-brand-ink">
                Trial Tier
              </label>
              <select
                id="signupPlan"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
              >
                <option value="Starter · Ksh 6,500/mo">Starter · Ksh 6,500/mo</option>
                <option value="Growth · Ksh 18,500/mo">Growth · Ksh 18,500/mo</option>
                <option value="Enterprise · Ksh 45,000/mo">Enterprise · Ksh 45,000/mo</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-lg mt-1 w-full rounded-sm py-3 transition-colors"
          >
            Launch 14-Day Free Trial
          </button>
        </form>

        <p className="font-body text-body-sm text-brand-ink-muted border-brand-border border-t pt-2 text-center">
          Already have a Scace account?{' '}
          <Link to="/login" className="font-label text-brand-forest hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </SiteLayout>
  );
}
