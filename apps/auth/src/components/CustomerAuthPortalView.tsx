import { Link } from "@tanstack/react-router";
import { usePostHog } from "@posthog/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  AuthErrorAlert,
  AuthSplitLayout,
  AuthStatusBanner,
  PasswordField,
} from "./AuthLayout.js";
import { CustomerSelfServicePortal } from "./CustomerSelfServicePortal.js";
import {
  formatAuthError,
  getCustomerAuthDomain,
  identifyCustomer,
  posthogEnabled,
  type FormattedAuthError,
} from "../lib/api.js";
import {
  applyCustomerSessionToSdk,
  clearPendingCustomerOtpFlow,
  getCustomerBrowserSdk,
  loadPendingCustomerOtpFlow,
  restoreCustomerSessionFromCookie,
  savePendingCustomerOtpFlow,
  type CustomerAuthMode,
  type CustomerAuthSession,
  type CustomerOtpChannelValue,
  type CustomerPublicTenant,
} from "../lib/customer-auth.js";

export interface CustomerAuthPortalViewProps {
  orgSlug: string;
  redirectTo?: string;
  state?: string;
  initialMode?: CustomerAuthMode;
}

export function CustomerAuthPortalView({
  orgSlug,
  redirectTo,
  state,
  initialMode = "sign-in",
}: CustomerAuthPortalViewProps) {
  const posthog = usePostHog();
  const [tenantLoading, setTenantLoading] = useState(true);
  const [tenant, setTenant] = useState<CustomerPublicTenant | null>(null);
  const [tenantError, setTenantError] = useState<FormattedAuthError | null>(null);

  const [session, setSession] = useState<CustomerAuthSession | null>(null);
  const [handoffUrl, setHandoffUrl] = useState<string | null>(null);
  const [handoffBusy, setHandoffBusy] = useState(false);

  const [mode, setMode] = useState<CustomerAuthMode>(initialMode);
  const [signInMethod, setSignInMethod] = useState<"password" | "otp">("password");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<FormattedAuthError | null>(null);

  // Sign-in state
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [otpChannel, setOtpChannel] = useState<CustomerOtpChannelValue>("EMAIL");
  const [submitting, setSubmitting] = useState(false);

  // Registration state
  const [customerType, setCustomerType] = useState<"INDIVIDUAL" | "BUSINESS">(
    "INDIVIDUAL",
  );
  const [regName, setRegName] = useState("");
  const [regCompany, setRegCompany] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regVerifyChannel, setRegVerifyChannel] =
    useState<CustomerOtpChannelValue>("EMAIL");

  // OTP Verification state
  const [otpPurpose, setOtpPurpose] = useState<"REGISTER_VERIFY" | "SIGN_IN">(
    "SIGN_IN",
  );
  const [otpTargetChannel, setOtpTargetChannel] =
    useState<CustomerOtpChannelValue>("EMAIL");
  const [otpTargetIdentifier, setOtpTargetIdentifier] = useState("");
  const [otpMaskedDestination, setOtpMaskedDestination] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState(0);
  const [resendingOtp, setResendingOtp] = useState(false);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Forgot & Reset password state
  const [recoveryChannel, setRecoveryChannel] =
    useState<CustomerOtpChannelValue>("EMAIL");
  const [recoveryIdentifier, setRecoveryIdentifier] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);

  const performEcommerceHandoff = useCallback(
    async (slug: string) => {
      if (!redirectTo) return;
      setHandoffBusy(true);
      setError(null);
      try {
        const sdk = getCustomerBrowserSdk(slug);
        const res = await sdk.customerAuth.issueExchangeCode({
          redirectTo,
          ...(state ? { state } : {}),
        });
        setHandoffUrl(res.redirectUrl);
        window.location.assign(res.redirectUrl);
      } catch (err) {
        setError(formatAuthError(err));
        setHandoffBusy(false);
      }
    },
    [redirectTo, state],
  );

  const handleAuthenticated = useCallback(
    async (nextSession: CustomerAuthSession, loginMethod: string) => {
      const slug = nextSession.organization.slug;
      applyCustomerSessionToSdk(slug, nextSession);
      clearPendingCustomerOtpFlow(slug);
      identifyCustomer(posthog, nextSession);
      if (posthogEnabled) {
        posthog.capture("customer_signed_in", { login_method: loginMethod });
      }
      setSession(nextSession);

      if (redirectTo) {
        await performEcommerceHandoff(slug);
      }
    },
    [performEcommerceHandoff, posthog, redirectTo],
  );

  useEffect(() => {
    let cancelled = false;
    setTenantLoading(true);
    setTenantError(null);

    const sdk = getCustomerBrowserSdk(orgSlug);
    sdk.customerAuth
      .getTenantContext({ slug: orgSlug })
      .then(async (loadedTenant) => {
        if (cancelled) return;
        setTenant(loadedTenant);
        if (typeof document !== "undefined" && loadedTenant.name) {
          document.title = `${loadedTenant.name} — Customer Portal`;
        }

        const pending = loadPendingCustomerOtpFlow(loadedTenant.slug);
        if (pending && initialMode === "otp-verify") {
          setOtpTargetChannel(pending.channel);
          setOtpTargetIdentifier(pending.identifier);
          setOtpMaskedDestination(pending.destinationMasked ?? pending.identifier);
          setOtpPurpose(
            pending.purpose === "REGISTER_VERIFY" ? "REGISTER_VERIFY" : "SIGN_IN",
          );
        }

        const restored = await restoreCustomerSessionFromCookie(loadedTenant.slug);
        if (cancelled) return;
        if (restored) {
          identifyCustomer(posthog, restored);
          setSession(restored);
          if (redirectTo) {
            await performEcommerceHandoff(loadedTenant.slug);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setTenantError(formatAuthError(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTenantLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialMode, orgSlug, performEcommerceHandoff, posthog, redirectTo]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (tenantLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-light-surface p-4 sm:p-gutter-xl">
        <div className="max-w-[440px] w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 sm:p-gutter-xl flex flex-col gap-4">
          <div className="h-5 w-32 rounded bg-light-surface-container animate-pulse" />
          <div className="h-7 w-3/4 max-w-[256px] rounded bg-light-surface-container animate-pulse" />
          <div className="h-11 rounded bg-light-surface-container animate-pulse" />
          <div className="h-11 rounded bg-light-surface-container animate-pulse" />
        </div>
      </div>
    );
  }

  if (tenantError || !tenant) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-light-surface p-4 sm:p-gutter-xl">
        <div className="max-w-[460px] w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 sm:p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex items-center gap-2 text-light-error">
            <span
              className="material-symbols-outlined text-[20px] shrink-0"
              aria-hidden="true"
            >
              storefront
            </span>
            <span className="font-mono text-mono-sm break-words">
              404 · STOREFRONT PORTAL UNAVAILABLE
            </span>
          </div>
          <h1 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
            Customer portal not found
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant break-words">
            No organization storefront matches{" "}
            <span className="font-mono text-light-on-surface break-all">
              {orgSlug}
            </span>
            . Verify the store domain address or contact the merchant directly.
          </p>
          <AuthErrorAlert error={tenantError} />
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link
              to="/sign-in"
              className="w-full sm:w-auto text-center px-4 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors"
            >
              Scace Workspace Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (session && (handoffBusy || handoffUrl) && redirectTo) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-light-surface p-4 sm:p-gutter-xl">
        <div className="max-w-[440px] w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 sm:p-gutter-xl flex flex-col gap-4">
          <div className="flex items-center gap-2 text-light-primary min-w-0">
            <span
              className="material-symbols-outlined text-[20px] shrink-0"
              aria-hidden="true"
            >
              verified_user
            </span>
            <span className="font-label text-label-md truncate">
              {tenant.name}
            </span>
          </div>
          <h1 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
            Returning to storefront
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant break-words">
            Signed in as{" "}
            <span className="font-medium text-light-on-surface">
              {session.customer.name}
            </span>
            . Completing secure handoff back to the connected store.
          </p>
          <AuthErrorAlert error={error} />
          {handoffUrl ? (
            <a
              href={handoffUrl}
              className="w-full min-h-[44px] flex items-center justify-center py-2.5 px-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg text-center hover:bg-light-primary-container transition-colors"
            >
              Continue to Store
            </a>
          ) : (
            <button
              type="button"
              onClick={() => void performEcommerceHandoff(tenant.slug)}
              className="w-full min-h-[44px] py-2.5 px-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              Complete Storefront Sign-In
            </button>
          )}
        </div>
      </div>
    );
  }

  if (session && !redirectTo) {
    return (
      <CustomerSelfServicePortal
        tenant={tenant}
        session={session}
        onSignedOut={() => {
          setSession(null);
          setMode("sign-in");
          setStatusMessage("You have been signed out cleanly.");
        }}
      />
    );
  }

  async function handlePasswordLogin(e: FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      const res = await sdk.customerAuth.loginWithPassword({
        organizationSlug: tenant.slug,
        identifier: loginIdentifier.trim(),
        password: loginPassword,
      });
      await handleAuthenticated(res, "password");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestOtpSignIn(
    e?: FormEvent,
    overridePurpose: "SIGN_IN" | "REGISTER_VERIFY" = "SIGN_IN",
    overrideChannel?: CustomerOtpChannelValue,
    overrideIdentifier?: string,
  ) {
    e?.preventDefault();
    if (!tenant) return;
    const channelToUse = overrideChannel ?? otpChannel;
    const idToUse = (overrideIdentifier ?? loginIdentifier).trim();
    if (!idToUse) {
      setError({
        message: `Enter your ${channelToUse === "EMAIL" ? "email address" : "phone number"} first.`,
        needsEmailVerification: false,
      });
      return;
    }

    setError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      const res = await sdk.customerAuth.requestOtp({
        organizationSlug: tenant.slug,
        channel: channelToUse,
        identifier: idToUse,
        purpose: overridePurpose,
      });

      setOtpPurpose(overridePurpose);
      setOtpTargetChannel(channelToUse);
      setOtpTargetIdentifier(idToUse);
      setOtpMaskedDestination(res.destinationMasked || idToUse);
      setOtpDigits(["", "", "", "", "", ""]);
      setCooldown(30);

      savePendingCustomerOtpFlow({
        orgSlug: tenant.slug,
        channel: channelToUse,
        identifier: idToUse,
        purpose: overridePurpose,
        destinationMasked: res.destinationMasked,
        redirectTo,
        state,
      });

      setMode("otp-verify");
      setStatusMessage(
        `Enter the 6-digit verification code sent to ${res.destinationMasked || idToUse}.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setError(null);
    setStatusMessage(null);

    const email = regEmail.trim() || undefined;
    const phone = regPhone.trim() || undefined;
    if (!email && !phone) {
      setError({
        message: "Provide at least an email address or phone number to create an account.",
        needsEmailVerification: false,
      });
      return;
    }

    const effectiveChannel: CustomerOtpChannelValue =
      email && phone ? regVerifyChannel : email ? "EMAIL" : "PHONE";
    const targetIdentifier = effectiveChannel === "EMAIL" ? email! : phone!;

    setSubmitting(true);
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      const res = await sdk.customerAuth.register({
        organizationSlug: tenant.slug,
        name: regName.trim(),
        type: customerType,
        ...(customerType === "BUSINESS" && regCompany.trim()
          ? { companyName: regCompany.trim() }
          : {}),
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
        ...(regPassword ? { password: regPassword } : {}),
        channel: effectiveChannel,
      });

      if (posthogEnabled) {
        posthog.capture("customer_registered", {
          customer_type: customerType,
          verify_channel: effectiveChannel,
          has_password: Boolean(regPassword),
        });
      }

      setOtpPurpose("REGISTER_VERIFY");
      setOtpTargetChannel(res.channel);
      setOtpTargetIdentifier(targetIdentifier);
      setOtpMaskedDestination(res.destinationMasked);
      setOtpDigits(["", "", "", "", "", ""]);
      setCooldown(30);

      savePendingCustomerOtpFlow({
        orgSlug: tenant.slug,
        channel: res.channel,
        identifier: targetIdentifier,
        purpose: "REGISTER_VERIFY",
        destinationMasked: res.destinationMasked,
        redirectTo,
        state,
      });

      setMode("otp-verify");
      setStatusMessage(
        `Account created. Enter the 6-digit code sent to ${res.destinationMasked}.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  function handleOtpDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split("");
      setOtpDigits(Array.from({ length: 6 }, (_, i) => chars[i] ?? ""));
      otpInputRefs.current[Math.min(5, chars.length - 1)]?.focus();
      return;
    }
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    const chars = pasted.slice(0, 6).split("");
    setOtpDigits(Array.from({ length: 6 }, (_, i) => chars[i] ?? ""));
    otpInputRefs.current[Math.min(5, Math.max(0, chars.length - 1))]?.focus();
  }

  async function handleVerifyOtpSubmit(e: FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    const code = otpDigits.join("");
    if (code.length !== 6) {
      setError({
        message: "Enter all 6 digits of your verification code.",
        needsEmailVerification: false,
      });
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      const res =
        otpPurpose === "REGISTER_VERIFY"
          ? await sdk.customerAuth.verifyRegistration({
              organizationSlug: tenant.slug,
              channel: otpTargetChannel,
              identifier: otpTargetIdentifier,
              code,
            })
          : await sdk.customerAuth.verifyOtpSignIn({
              organizationSlug: tenant.slug,
              channel: otpTargetChannel,
              identifier: otpTargetIdentifier,
              code,
              purpose: "SIGN_IN",
            });

      await handleAuthenticated(
        res,
        otpPurpose === "REGISTER_VERIFY" ? "registration_otp" : "otp",
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (!tenant || !otpTargetIdentifier) return;
    setResendingOtp(true);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      const res = await sdk.customerAuth.requestOtp({
        organizationSlug: tenant.slug,
        channel: otpTargetChannel,
        identifier: otpTargetIdentifier,
        purpose: otpPurpose,
      });
      setCooldown(30);
      setStatusMessage(
        `A fresh 6-digit code was sent to ${res.destinationMasked || otpTargetIdentifier}.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setResendingOtp(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      await sdk.customerAuth.forgotPassword({
        organizationSlug: tenant.slug,
        channel: recoveryChannel,
        identifier: recoveryIdentifier.trim(),
      });
      setResetCode("");
      setResetNewPassword("");
      setResetConfirmPassword("");
      setMode("reset-password");
      setStatusMessage(
        `If an account matches ${recoveryIdentifier.trim()}, a 6-digit recovery code has been sent.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setError(null);
    if (resetNewPassword.length < 8) {
      setError({
        message: "New password must be at least 8 characters long.",
        needsEmailVerification: false,
      });
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError({
        message: "Passwords do not match.",
        needsEmailVerification: false,
      });
      return;
    }

    setSubmitting(true);
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      await sdk.customerAuth.resetPassword({
        organizationSlug: tenant.slug,
        channel: recoveryChannel,
        identifier: recoveryIdentifier.trim(),
        code: resetCode.trim(),
        newPassword: resetNewPassword,
      });
      setLoginIdentifier(recoveryIdentifier.trim());
      setLoginPassword("");
      setMode("sign-in");
      setSignInMethod("password");
      setStatusMessage(
        "Your password was updated. Sign in below with your new password.",
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  const switchMode = (next: CustomerAuthMode) => {
    setError(null);
    setStatusMessage(null);
    setMode(next);
  };

  return (
    <AuthSplitLayout
      panelSubtitle={tenant.companyLegalName || tenant.name}
      panelTitle={`Customer access for ${tenant.name}.`}
      panelDescription="Sign in or create your customer portal account to complete ecommerce checkouts, track shipments, and download invoices."
      panelFooterLeft={`${tenant.slug}.${getCustomerAuthDomain()}`}
      panelFooterRight={`Currency · ${tenant.defaultCurrency}`}
      panelBody={
        <div className="flex flex-col gap-gutter-sm pt-2">
          <div className="flex items-start sm:items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            >
              shopping_bag
            </span>
            <div className="min-w-0">
              <p className="font-label text-label-lg text-light-on-primary">
                Connected Checkout
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Single-use token handoff for linked ecommerce storefronts
              </p>
            </div>
          </div>
          <div className="flex items-start sm:items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            >
              receipt_long
            </span>
            <div className="min-w-0">
              <p className="font-label text-label-lg text-light-on-primary">
                Orders &amp; Invoices
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Real-time order history, balances, and PDF invoice statements
              </p>
            </div>
          </div>
          <div className="flex items-start sm:items-center gap-gutter-md p-gutter-md rounded-md bg-light-primary-container">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            >
              local_shipping
            </span>
            <div className="min-w-0">
              <p className="font-label text-label-lg text-light-on-primary">
                Live Deliveries
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                Track dispatches, courier attempts, and delivery confirmations
              </p>
            </div>
          </div>
        </div>
      }
      topBar={
        mode === "sign-up" ? (
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Already have a customer account?
            </span>
            <button
              type="button"
              onClick={() => switchMode("sign-in")}
              className="px-3 py-1.5 min-h-[36px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors duration-100 cursor-pointer shrink-0"
            >
              Sign In
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              New customer?
            </span>
            <button
              type="button"
              onClick={() => switchMode("sign-up")}
              className="px-3 py-1.5 min-h-[36px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors duration-100 cursor-pointer shrink-0"
            >
              Create Account
            </button>
          </div>
        )
      }
      bottomBar={
        <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
          <span className="font-body text-body-sm truncate">
            Customer Portal · {tenant.name}
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <button
              type="button"
              onClick={() => switchMode("forgot-password")}
              className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer py-1"
            >
              Reset Password
            </button>
            <Link
              to="/sign-in"
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap shrink-0 py-1"
            >
              Team Workspace Sign In
            </Link>
          </div>
        </div>
      }
    >
      {statusMessage ? (
        <AuthStatusBanner tone="info" icon="info" message={statusMessage} />
      ) : null}

      <AuthErrorAlert
        error={error}
        action={
          error?.needsEmailVerification && loginIdentifier.trim() ? (
            <button
              type="button"
              onClick={() =>
                void handleRequestOtpSignIn(
                  undefined,
                  "REGISTER_VERIFY",
                  loginIdentifier.includes("@") ? "EMAIL" : "PHONE",
                  loginIdentifier,
                )
              }
              className="font-label text-label-sm underline hover:opacity-80 cursor-pointer text-left"
            >
              Send 6-digit verification code now
            </button>
          ) : null
        }
      />

      {mode === "sign-in" ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface break-words">
              Sign in to {tenant.name}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {redirectTo
                ? "Sign in with your customer account to continue back to the store."
                : "Access your orders, invoices, deliveries, and customer profile."}
            </p>
          </div>

          <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-1 p-1 rounded-md border border-light-outline-variant bg-light-surface-container-low">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSignInMethod("password");
              }}
              className={`py-2 sm:py-1.5 px-2 rounded font-label text-label-md transition-colors duration-150 cursor-pointer ${
                signInMethod === "password"
                  ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              Password
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSignInMethod("otp");
              }}
              className={`py-2 sm:py-1.5 px-2 rounded font-label text-label-md transition-colors duration-150 cursor-pointer ${
                signInMethod === "otp"
                  ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              One-Time Code (OTP)
            </button>
          </div>

          {signInMethod === "password" ? (
            <form onSubmit={handlePasswordLogin} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="cust-login-id"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Email or Phone Number
                </label>
                <input
                  id="cust-login-id"
                  type="text"
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="you@example.com or +254712345678"
                  autoComplete="username"
                  required
                  className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                />
              </div>

              <PasswordField
                id="cust-login-pw"
                label="Password"
                value={loginPassword}
                onChange={setLoginPassword}
                placeholder="••••••••••••"
                autoComplete="current-password"
                showPassword={showLoginPassword}
                onToggleShow={() => setShowLoginPassword((prev) => !prev)}
                labelRight={
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryIdentifier(loginIdentifier);
                      setRecoveryChannel(
                        loginIdentifier.includes("@") || !loginIdentifier
                          ? "EMAIL"
                          : "PHONE",
                      );
                      switchMode("forgot-password");
                    }}
                    className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                }
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
              >
                <span className="font-label text-label-lg">
                  {submitting ? "Signing In..." : "Sign In"}
                </span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => void handleRequestOtpSignIn(e, "SIGN_IN")}
              className="flex flex-col gap-gutter-md"
            >
              <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2">
                {(["EMAIL", "PHONE"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setOtpChannel(ch)}
                    className={`min-h-[40px] py-2 px-2 rounded border font-label text-label-md transition-colors duration-100 cursor-pointer ${
                      otpChannel === ch
                        ? "border-light-primary bg-light-surface-container text-light-on-surface"
                        : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant"
                    }`}
                  >
                    {ch === "EMAIL" ? "Email OTP" : "SMS / Phone OTP"}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="cust-otp-id"
                  className="font-label text-label-md text-light-on-surface"
                >
                  {otpChannel === "EMAIL" ? "Email Address" : "Phone Number"}
                </label>
                <input
                  id="cust-otp-id"
                  type={otpChannel === "EMAIL" ? "email" : "tel"}
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder={
                    otpChannel === "EMAIL" ? "you@example.com" : "+254712345678"
                  }
                  required
                  className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
              >
                <span className="font-label text-label-lg">
                  {submitting ? "Sending Code..." : "Send 6-Digit Sign-In Code"}
                </span>
              </button>
            </form>
          )}
        </>
      ) : null}

      {mode === "sign-up" ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
              Create customer account
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant break-words">
              Register for {tenant.name} orders, invoices, and connected storefront checkouts.
            </p>
          </div>

          <form onSubmit={handleRegister} className="flex flex-col gap-gutter-md">
            <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-1 p-1 rounded-md border border-light-outline-variant bg-light-surface-container-low">
              {(["INDIVIDUAL", "BUSINESS"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCustomerType(t)}
                  className={`py-2 sm:py-1.5 px-2 rounded font-label text-label-md transition-colors duration-150 cursor-pointer ${
                    customerType === t
                      ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                      : "text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  {t === "INDIVIDUAL" ? "Personal / Retail" : "Business / B2B"}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-reg-name"
                className="font-label text-label-md text-light-on-surface"
              >
                Full Name
              </label>
              <input
                id="cust-reg-name"
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Jane Wanjiku"
                required
                className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            {customerType === "BUSINESS" ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="cust-reg-company"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Company Name
                </label>
                <input
                  id="cust-reg-company"
                  type="text"
                  value={regCompany}
                  onChange={(e) => setRegCompany(e.target.value)}
                  placeholder="Acme Hospitality Ltd"
                  required
                  className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md sm:gap-gutter-sm">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="cust-reg-email"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Email Address
                </label>
                <input
                  id="cust-reg-email"
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="buyer@example.com"
                  className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="cust-reg-phone"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Phone Number
                </label>
                <input
                  id="cust-reg-phone"
                  type="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="+254712345678"
                  className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                />
              </div>
            </div>

            {regEmail.trim() && regPhone.trim() ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Verify registration via
                </span>
                <div className="grid grid-cols-2 sm:flex items-center gap-2">
                  {(["EMAIL", "PHONE"] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setRegVerifyChannel(ch)}
                      className={`px-3 py-1.5 min-h-[36px] rounded border font-label text-label-sm cursor-pointer ${
                        regVerifyChannel === ch
                          ? "border-light-primary bg-light-surface-container text-light-on-surface"
                          : "border-light-outline-variant text-light-on-surface-variant"
                      }`}
                    >
                      {ch === "EMAIL" ? "Email" : "Phone SMS"}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <PasswordField
              id="cust-reg-pw"
              label="Password"
              value={regPassword}
              onChange={setRegPassword}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              minLength={8}
              required={false}
              hint="Minimum 8 characters (leave blank for OTP-only sign-in)"
              showPassword={showRegPassword}
              onToggleShow={() => setShowRegPassword((prev) => !prev)}
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
            >
              <span className="font-label text-label-lg">
                {submitting ? "Creating Account..." : "Create Account & Verify"}
              </span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>
        </>
      ) : null}

      {mode === "otp-verify" ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
              Enter 6-digit code
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty break-words">
              Enter the verification code sent to{" "}
              <span className="font-mono text-light-on-surface break-all">
                {otpMaskedDestination || otpTargetIdentifier}
              </span>
              .
            </p>
          </div>

          <form onSubmit={handleVerifyOtpSubmit} className="flex flex-col gap-gutter-md">
            <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5">
              {otpDigits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    otpInputRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  onPaste={handleOtpPaste}
                  aria-label={`Verification digit ${index + 1}`}
                  className={`w-full min-w-0 h-11 sm:h-12 text-center font-headline text-headline-sm sm:text-headline-md rounded border tabular-nums focus:outline-none transition-colors duration-100 ${
                    digit
                      ? "border-light-primary bg-light-surface-container-lowest text-light-on-surface"
                      : "border-light-outline-variant bg-light-surface-container-low text-light-on-surface focus:border-light-primary focus:bg-light-surface-container-lowest"
                  }`}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 py-1">
              <button
                type="button"
                onClick={() => switchMode("sign-in")}
                className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface cursor-pointer py-1"
              >
                Back to Sign In
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || resendingOtp}
                onClick={() => void handleResendOtp()}
                className="font-label text-label-sm text-light-primary hover:underline disabled:opacity-50 cursor-pointer py-1"
              >
                {resendingOtp
                  ? "Sending..."
                  : cooldown > 0
                    ? `Resend Code (${cooldown}s)`
                    : "Resend Code"}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || otpDigits.join("").length !== 6}
              className="w-full min-h-[44px] py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 flex items-center justify-center gap-2 transition-colors duration-100 cursor-pointer"
            >
              <span className="font-label text-label-lg">
                {submitting ? "Verifying..." : "Verify & Continue"}
              </span>
            </button>
          </form>
        </>
      ) : null}

      {mode === "forgot-password" ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
              Reset customer password
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant break-words">
              We&apos;ll send a 6-digit verification code to reset your password for{" "}
              {tenant.name}.
            </p>
          </div>

          <form onSubmit={handleForgotSubmit} className="flex flex-col gap-gutter-md">
            <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2">
              {(["EMAIL", "PHONE"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setRecoveryChannel(ch)}
                  className={`min-h-[40px] py-2 px-2 rounded border font-label text-label-md cursor-pointer ${
                    recoveryChannel === ch
                      ? "border-light-primary bg-light-surface-container text-light-on-surface"
                      : "border-light-outline-variant text-light-on-surface-variant"
                  }`}
                >
                  {ch === "EMAIL" ? "Email" : "Phone SMS"}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-forgot-id"
                className="font-label text-label-md text-light-on-surface"
              >
                {recoveryChannel === "EMAIL" ? "Email Address" : "Phone Number"}
              </label>
              <input
                id="cust-forgot-id"
                type={recoveryChannel === "EMAIL" ? "email" : "tel"}
                value={recoveryIdentifier}
                onChange={(e) => setRecoveryIdentifier(e.target.value)}
                placeholder={
                  recoveryChannel === "EMAIL" ? "you@example.com" : "+254712345678"
                }
                required
                className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg cursor-pointer"
            >
              {submitting ? "Sending Code..." : "Send Recovery Code"}
            </button>

            <button
              type="button"
              onClick={() => switchMode("sign-in")}
              className="min-h-[40px] font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
            >
              Back to Sign In
            </button>
          </form>
        </>
      ) : null}

      {mode === "reset-password" ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
              Set new customer password
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Enter your 6-digit recovery code and choose a new password.
            </p>
          </div>

          <form onSubmit={handleResetSubmit} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-reset-code"
                className="font-label text-label-md text-light-on-surface"
              >
                6-Digit Recovery Code
              </label>
              <input
                id="cust-reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                required
                className="w-full min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low font-mono tracking-[0.2em] sm:tracking-[0.25em] tabular-nums text-base sm:text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <PasswordField
              id="cust-reset-pw"
              label="New Password"
              value={resetNewPassword}
              onChange={setResetNewPassword}
              minLength={8}
              hint="Minimum 8 characters"
              showPassword={showResetPassword}
              onToggleShow={() => setShowResetPassword((p) => !p)}
            />

            <PasswordField
              id="cust-reset-confirm"
              label="Confirm Password"
              value={resetConfirmPassword}
              onChange={setResetConfirmPassword}
              minLength={8}
              showPassword={showResetPassword}
              onToggleShow={() => setShowResetPassword((p) => !p)}
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg cursor-pointer"
            >
              {submitting ? "Updating Password..." : "Update Password"}
            </button>
          </form>
        </>
      ) : null}
    </AuthSplitLayout>
  );
}