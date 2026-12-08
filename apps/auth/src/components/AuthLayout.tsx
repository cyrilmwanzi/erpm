import type { ReactNode } from "react";
import type { FormattedAuthError } from "../lib/api.js";

export interface AuthSplitLayoutProps {
  panelSubtitle: string;
  panelTitle: string;
  panelDescription: string;
  panelBody: ReactNode;
  panelFooterLeft: string;
  panelFooterRight?: string;
  topBar: ReactNode;
  formMaxWidthClass?: string;
  children: ReactNode;
  bottomBar: ReactNode;
}

export function AuthSplitLayout({
  panelSubtitle,
  panelTitle,
  panelDescription,
  panelBody,
  panelFooterLeft,
  panelFooterRight = "Scace Cloud v2.4",
  topBar,
  formMaxWidthClass = "max-w-[420px]",
  children,
  bottomBar,
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-12 bg-light-surface-container-lowest">
      {/* Left Brand & Context Panel — hidden on mobile/tablet (< lg) */}
      <aside className="hidden lg:flex lg:col-span-5 bg-light-primary text-light-on-primary p-gutter-xl flex-col justify-between gap-gutter-xl">
        <div className="flex flex-col gap-gutter-xl">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-8 h-8 rounded bg-light-primary-container text-light-on-primary flex items-center justify-center border border-light-outline shrink-0">
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                shield_lock
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-title text-title-md text-light-on-primary leading-tight">
                Scace Auth
              </p>
              <p className="font-label text-label-sm text-light-on-primary-container truncate">
                {panelSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-md pt-6">
            <h1 className="font-headline text-headline-lg text-light-on-primary text-balance">
              {panelTitle}
            </h1>
            <p className="font-body text-body-md text-light-on-primary-container text-pretty">
              {panelDescription}
            </p>
          </div>

          {panelBody}
        </div>

        <div className="pt-gutter-md border-t border-light-primary-container flex items-center justify-between gap-4">
          <span className="font-mono text-mono-sm text-light-on-primary-container truncate">
            {panelFooterLeft}
          </span>
          <span className="font-label text-label-sm text-light-on-primary-container whitespace-nowrap shrink-0">
            {panelFooterRight}
          </span>
        </div>
      </aside>

      {/* Right Interactive Form Panel */}
      <main className="lg:col-span-7 min-h-dvh min-w-0 flex flex-col justify-between p-4 sm:p-gutter-xl bg-light-surface-container-lowest gap-gutter-lg sm:gap-gutter-xl">
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
          {/* Compact mobile brand header (shown only while sidebar is hidden) */}
          <div className="flex lg:hidden items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                shield_lock
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-title text-title-sm text-light-on-surface leading-tight">
                Scace Auth
              </p>
              <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                {panelSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-gutter-sm ml-auto">
            {topBar}
          </div>
        </div>

        <div
          className={`w-full ${formMaxWidthClass} mx-auto flex flex-col gap-gutter-lg`}
        >
          {children}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-light-on-surface-variant">
          {bottomBar}
        </div>
      </main>
    </div>
  );
}

export function AuthErrorAlert({
  error,
  action,
}: {
  error: FormattedAuthError | null;
  action?: ReactNode;
}) {
  if (!error) return null;

  return (
    <div
      role="alert"
      className="p-gutter-md rounded-md bg-light-error-container text-light-on-error-container border border-light-error/25 flex flex-col gap-2"
    >
      <div className="flex items-start gap-2.5">
        <span
          className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
          aria-hidden="true"
        >
          error
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-body text-body-sm font-medium break-words">
            {error.message}
          </p>
          {error.requestId ? (
            <p className="font-mono text-[11px] opacity-80 mt-1 break-all">
              Ref: {error.requestId}
            </p>
          ) : null}
        </div>
      </div>
      {action ? <div className="pl-6">{action}</div> : null}
    </div>
  );
}

export function AuthStatusBanner({
  tone,
  icon,
  message,
}: {
  tone: "success" | "info" | "warning";
  icon: string;
  message: string;
}) {
  const toneClass =
    tone === "success"
      ? "bg-success-container text-on-success-container"
      : tone === "warning"
        ? "bg-warning-container text-on-warning-container"
        : "bg-info-container text-on-info-container";

  return (
    <div className={`p-gutter-md rounded-md ${toneClass} flex items-start gap-2.5`}>
      <span
        className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
        aria-hidden="true"
      >
        {icon}
      </span>
      <p className="font-body text-body-sm break-words min-w-0">{message}</p>
    </div>
  );
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  required = true,
  minLength,
  hint,
  labelRight,
  showPassword,
  onToggleShow,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  hint?: string;
  labelRight?: ReactNode;
  showPassword: boolean;
  onToggleShow: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="font-label text-label-md text-light-on-surface"
        >
          {label}
        </label>
        {labelRight}
      </div>
      <div className="relative">
        <input
          id={id}
          type={showPassword ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          className="w-full min-h-[44px] pl-3 pr-11 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none transition-colors duration-100"
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface rounded focus:outline-none focus:ring-1 focus:ring-light-primary cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            {showPassword ? "visibility_off" : "visibility"}
          </span>
        </button>
      </div>
      {hint ? (
        <span className="font-body text-body-sm text-light-on-surface-variant">
          {hint}
        </span>
      ) : null}
    </div>
  );
}