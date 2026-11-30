import {createFileRoute} from '@tanstack/react-router';
import {useServerFn} from '@tanstack/react-start';
import {CalendarDays, CheckCircle2} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import {OptimizedImage} from '@/components/OptimizedImage';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import {SEED_SITE_SETTINGS} from '@/sanity/seed';
import {getSiteSettingsFn, submitDemoLeadFn} from '@/server/cms.functions';

export const Route = createFileRoute('/demo')({
  loader: () => getSiteSettingsFn(),
  head: () =>
    buildRouteHead({
      title: 'Get a Demo — Scace Operations Suite',
      description:
        'Book a tailored 25-minute Scace walkthrough with our Nairobi solutions engineers for Vektor ERP, Scace POS, Production, and Workforce Android.',
      path: '/demo',
    }),
  component: DemoPage,
});

const MODULE_OPTIONS = [
  'Vektor ERP & Stock',
  'Scace POS & M-Pesa',
  'Vektor Production',
  'Workforce Android',
] as const;

function DemoPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const submitLead = useServerFn(submitDemoLeadFn);

  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [branchCount, setBranchCount] = useState('3 – 10 locations');
  const [selectedModules, setSelectedModules] = useState<string[]>([
    'Vektor ERP & Stock',
    'Scace POS & M-Pesa',
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    leadId: string;
    persistedToSanity: boolean;
  } | null>(null);

  const toggleModule = (mod: string) => {
    setSelectedModules((prev) =>
      prev.includes(mod) ? prev.filter((item) => item !== mod) : [...prev, mod],
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (fullName.trim().length < 2) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail.trim())) {
      setErrorMessage('Please enter a valid work email address.');
      return;
    }
    if (companyName.trim().length < 2) {
      setErrorMessage('Please enter your company name.');
      return;
    }
    if (selectedModules.length === 0) {
      setErrorMessage('Select at least one Scace module to cover.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitLead({
        data: {
          fullName: fullName.trim(),
          workEmail: workEmail.trim(),
          companyName: companyName.trim(),
          branchCount,
          selectedModules,
        },
      });
      setConfirmation({
        leadId: result.leadId,
        persistedToSanity: result.persistedToSanity,
      });
    } catch {
      setErrorMessage('Unable to submit right now. Please verify your details and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SiteLayout
      settings={settings}
      mainClassName="flex-1 bg-brand-surface-sage hero-grid px-4 sm:px-8 lg:px-12 py-12 sm:py-14"
    >
      <div className="mx-auto grid max-w-[1060px] grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left Pitch */}
        <div className="flex flex-col gap-6 pt-2 lg:col-span-5">
          <span className="bg-brand-surface border-brand-border inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1">
            <CalendarDays className="text-brand-forest h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm text-brand-ink uppercase">
              BOOK A WALKTHROUGH
            </span>
          </span>

          <h1 className="font-headline text-headline-lg text-brand-ink text-balance">
            See how Scace fits your{' '}
            <span className="decoration-brand-lime underline decoration-4 underline-offset-4">
              exact
            </span>{' '}
            workflow
          </h1>

          <p className="font-body text-body-md text-brand-ink-muted text-pretty">
            Schedule a tailored 25-minute session with our Nairobi solutions engineers. We&apos;ll
            map your branch transfers, POS terminals, and production BOMs—most teams go live within
            48 hours.
          </p>

          <div className="bg-brand-surface border-brand-border flex flex-col gap-2.5 rounded-md border p-5">
            <span className="font-label text-label-sm text-brand-forest uppercase">
              WHAT WE&apos;LL COVER
            </span>
            <div className="font-body text-body-sm text-brand-ink flex items-center gap-2">
              <CheckCircle2 className="text-success h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Multi-branch stock transfers &amp; supplier POs</span>
            </div>
            <div className="font-body text-body-sm text-brand-ink flex items-center gap-2">
              <CheckCircle2 className="text-success h-4 w-4 shrink-0" aria-hidden="true" />
              <span>M-Pesa STK Push &amp; KRA eTIMS counter checkout</span>
            </div>
            <div className="font-body text-body-sm text-brand-ink flex items-center gap-2">
              <CheckCircle2 className="text-success h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Recipe BOMs &amp; Scace Workforce Android rosters</span>
            </div>
          </div>

          <div className="bg-brand-surface border-brand-border flex flex-col gap-3 rounded-md border p-5">
            <div className="flex items-center gap-3">
              <OptimizedImage
                media={{
                  fallbackKey: 'marcusAvatar',
                  fallbackInitials: 'MV',
                  alt: 'Marcus Vance, Solutions Lead East Africa',
                }}
                width={80}
                height={80}
                className="border-brand-border h-10 w-10 rounded-full border object-cover"
                fallbackClassName="w-10 h-10 rounded-full border border-brand-border text-label-sm"
              />
              <div>
                <p className="font-title text-title-md text-brand-ink">Marcus Vance</p>
                <p className="font-body text-body-sm text-brand-ink-muted">
                  Solutions Lead · East Africa
                </p>
              </div>
            </div>
            <p className="text-mono-sm text-brand-ink-muted font-mono tabular-nums">
              {settings.contactEmail} · {settings.contactPhone}
            </p>
          </div>
        </div>

        {/* Right Demo Booking Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-brand-surface border-brand-border flex flex-col gap-5 rounded-lg border p-6 sm:p-8 lg:col-span-7"
        >
          <h2 className="font-headline text-headline-sm text-brand-ink">
            Request a Personalized Demo
          </h2>

          {confirmation && (
            <output className="border-success bg-success-container text-on-success-container flex items-center gap-2 rounded-sm border px-4 py-3">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md">
                Demo request received! We&apos;ve sent calendar options to {workEmail}.
              </span>
            </output>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="font-label text-label-md rounded-sm border border-red-300 bg-red-50 px-4 py-3 text-red-900"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="demoName" className="font-label text-label-md text-brand-ink">
                Full Name
              </label>
              <input
                id="demoName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Elena Rostova"
                className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="demoEmail" className="font-label text-label-md text-brand-ink">
                Work Email
              </label>
              <input
                id="demoEmail"
                type="email"
                required
                value={workEmail}
                onChange={(e) => setWorkEmail(e.target.value)}
                placeholder="elena@company.co.ke"
                className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="demoCompany" className="font-label text-label-md text-brand-ink">
                Company Name
              </label>
              <input
                id="demoCompany"
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Nairobi Bakehouse Ltd"
                className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="demoBranches" className="font-label text-label-md text-brand-ink">
                Branches / Locations
              </label>
              <select
                id="demoBranches"
                value={branchCount}
                onChange={(e) => setBranchCount(e.target.value)}
                className="border-brand-border bg-brand-surface font-body text-body-md text-brand-ink focus:border-brand-forest w-full rounded-sm border px-3.5 py-2.5 focus:ring-0"
              >
                <option value="1 – 2 locations">1 – 2 locations</option>
                <option value="3 – 10 locations">3 – 10 locations</option>
                <option value="10+ locations">10+ locations</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-label text-label-md text-brand-ink">Modules you want to see</span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {MODULE_OPTIONS.map((mod) => {
                const checked = selectedModules.includes(mod);
                return (
                  <label
                    key={mod}
                    className="border-brand-border bg-brand-surface-sage flex cursor-pointer items-center gap-2 rounded-sm border p-2.5"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleModule(mod)}
                      className="text-brand-forest h-4 w-4 rounded focus:ring-0"
                    />
                    <span className="font-body text-body-sm text-brand-ink">{mod}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-lg mt-2 w-full rounded-sm py-3 transition-colors duration-150 disabled:opacity-60"
          >
            {submitting ? 'Booking Demo...' : 'Book Live Demo'}
          </button>
        </form>
      </div>
    </SiteLayout>
  );
}
