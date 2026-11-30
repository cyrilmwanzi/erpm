import {Link, useRouterState} from '@tanstack/react-router';
import {Layers, Menu, X} from 'lucide-react';
import {useEffect, useState, type ReactNode} from 'react';
import type {SiteSettingsData} from '@/lib/types';
import {SEED_SITE_SETTINGS} from '@/sanity/seed';

interface SiteLayoutProps {
  children: ReactNode;
  settings?: SiteSettingsData;
  fullFooter?: boolean;
  mainClassName?: string;
}

const NAV_LINKS = [
  {to: '/solutions', label: 'Solutions'},
  {to: '/integrations', label: 'Integrations'},
  {to: '/pricing', label: 'Pricing'},
  {to: '/blogs', label: 'Blogs'},
  {to: '/demo', label: 'Get a Demo'},
] as const;

export function SiteLayout({
  children,
  settings = SEED_SITE_SETTINGS,
  fullFooter = false,
  mainClassName = 'flex-1 flex flex-col',
}: SiteLayoutProps) {
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const pathname = useRouterState({select: (s) => s.location.pathname});
  const mobileMenuOpen = openedPath === pathname;

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenedPath(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="bg-brand-surface text-brand-ink font-body flex min-h-screen flex-col">
      {/* Top Navigation Bar */}
      <header className="bg-brand-surface-sage/95 border-brand-border sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b px-4 backdrop-blur-sm sm:px-8 lg:px-12">
        <div className="flex min-w-0 items-center gap-6 lg:gap-10">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <div className="bg-brand-forest text-brand-lime flex h-8 w-8 shrink-0 items-center justify-center rounded-sm">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-sm text-brand-ink">
              {settings.brandName}
            </span>
          </Link>

          <nav
            aria-label="Primary Site Navigation"
            className="hidden items-center gap-6 md:flex lg:gap-8"
          >
            {NAV_LINKS.map((item) => {
              const isActive =
                pathname === item.to || (item.to === '/blogs' && pathname.startsWith('/blogs'));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={`font-label text-label-md shrink-0 whitespace-nowrap transition-colors duration-150 ${
                    isActive
                      ? 'text-brand-forest decoration-brand-lime underline decoration-2 underline-offset-4'
                      : 'text-brand-ink-muted hover:text-brand-ink'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden shrink-0 items-center gap-3 md:flex">
          <Link
            to="/login"
            className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-surface-sage font-label text-label-md shrink-0 rounded-sm border px-4 py-2 whitespace-nowrap transition-colors duration-150"
          >
            Log In
          </Link>
          <Link
            to="/signup"
            className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md shrink-0 rounded-sm px-4 py-2 whitespace-nowrap transition-colors duration-150"
          >
            Start Now
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setOpenedPath((prev) => (prev === pathname ? null : pathname))}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="border-brand-border bg-brand-surface text-brand-ink flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border md:hidden"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-brand-border bg-brand-surface-sage flex flex-col gap-3 border-b px-4 py-4 md:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => {
              const isActive =
                pathname === item.to || (item.to === '/blogs' && pathname.startsWith('/blogs'));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={`font-label text-label-lg rounded-sm px-3 py-2.5 ${
                    isActive
                      ? 'bg-brand-surface text-brand-forest border-brand-border border'
                      : 'text-brand-ink hover:bg-brand-surface'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="border-brand-border grid grid-cols-2 gap-2.5 border-t pt-2">
            <Link
              to="/login"
              className="border-brand-border bg-brand-surface text-brand-ink font-label text-label-md rounded-sm border py-2.5 text-center"
            >
              Log In
            </Link>
            <Link
              to="/signup"
              className="bg-brand-forest text-brand-surface font-label text-label-md rounded-sm py-2.5 text-center"
            >
              Start Now
            </Link>
          </div>
        </div>
      )}

      <main className={mainClassName}>{children}</main>

      {/* Footer */}
      {fullFooter ? (
        <footer className="bg-brand-forest-deep text-brand-on-dark px-6 pt-12 pb-8 sm:px-8 lg:px-12">
          <div className="mx-auto flex max-w-[1060px] flex-col gap-10">
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
              <div className="flex flex-col gap-3 lg:col-span-4">
                <div className="flex items-center gap-2.5">
                  <div className="bg-brand-lime text-brand-on-lime flex h-7 w-7 items-center justify-center rounded-sm">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="font-headline text-headline-sm text-brand-on-dark">
                    {settings.brandName}
                  </span>
                </div>
                <p className="font-body text-body-sm text-brand-on-dark-muted">
                  {settings.contactEmail}
                </p>
                <p className="text-mono-sm text-brand-on-dark-muted font-mono tabular-nums">
                  {settings.contactPhone}
                </p>
              </div>

              <div className="flex flex-col gap-2.5 lg:col-span-3">
                <span className="font-label text-label-md text-brand-on-dark">Solutions</span>
                <Link
                  to="/solutions"
                  hash="erp"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Vektor ERP
                </Link>
                <Link
                  to="/solutions"
                  hash="pos"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Scace POS
                </Link>
                <Link
                  to="/solutions"
                  hash="production"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Vektor Production
                </Link>
                <Link
                  to="/solutions"
                  hash="workforce"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Workforce Android
                </Link>
              </div>

              <div className="flex flex-col gap-2.5 lg:col-span-3">
                <span className="font-label text-label-md text-brand-on-dark">Platform</span>
                <Link
                  to="/integrations"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Integrations
                </Link>
                <Link
                  to="/login"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Scace Auth &amp; SSO
                </Link>
                <Link
                  to="/workforce"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Mobile App
                </Link>
                <Link
                  to="/studio/$"
                  params={{_splat: ''}}
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Sanity Studio CMS
                </Link>
              </div>

              <div className="flex flex-col gap-2.5 lg:col-span-2">
                <span className="font-label text-label-md text-brand-on-dark">Resources</span>
                <Link
                  to="/blogs"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Operations Blog
                </Link>
                <Link
                  to="/pricing"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Pricing
                </Link>
                <Link
                  to="/demo"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Contact Sales
                </Link>
                <Link
                  to="/signup"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Free Trial
                </Link>
              </div>
            </div>

            <div className="border-brand-border-dark flex flex-col items-start justify-between gap-2 border-t pt-6 sm:flex-row sm:items-center">
              <span className="font-body text-body-sm text-brand-on-dark-muted">
                {settings.copyrightText}
              </span>
              <span className="text-mono-sm text-brand-on-dark-muted font-mono">
                {settings.regionsLabel}
              </span>
            </div>
          </div>
        </footer>
      ) : (
        <footer className="bg-brand-forest-deep text-brand-on-dark px-6 pt-12 pb-8 sm:px-8 lg:px-12">
          <div className="mx-auto flex max-w-[1060px] flex-col gap-8">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <div className="bg-brand-lime text-brand-on-lime flex h-7 w-7 items-center justify-center rounded-sm">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="font-headline text-headline-sm text-brand-on-dark">
                  {settings.brandName}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-5 sm:gap-6">
                <Link
                  to="/"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Home
                </Link>
                <Link
                  to="/solutions"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Solutions
                </Link>
                <Link
                  to="/integrations"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Integrations
                </Link>
                <Link
                  to="/pricing"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Pricing
                </Link>
                <Link
                  to="/blogs"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Blogs
                </Link>
                <Link
                  to="/demo"
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  Get a Demo
                </Link>
                <Link
                  to="/studio/$"
                  params={{_splat: ''}}
                  className="font-body text-body-sm text-brand-on-dark-muted hover:text-brand-on-dark"
                >
                  CMS Studio
                </Link>
              </div>
            </div>
            <div className="border-brand-border-dark flex flex-col items-start justify-between gap-2 border-t pt-6 sm:flex-row sm:items-center">
              <span className="font-body text-body-sm text-brand-on-dark-muted">
                {settings.copyrightText}
              </span>
              <span className="text-mono-sm text-brand-on-dark-muted font-mono">
                {settings.regionsLabel}
              </span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
