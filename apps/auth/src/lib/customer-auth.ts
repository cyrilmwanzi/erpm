import {
  createScaceClient,
  type CustomerAuthGetTenantContextResponse,
  type CustomerAuthListSessionsResponse,
  type CustomerAuthLoginWithPasswordResponse,
  type CustomerPortalGetDeliveryResponse,
  type CustomerPortalGetOrderResponse,
  type CustomerPortalGetProfileResponse,
  type CustomerPortalListDeliveriesResponse,
  type CustomerPortalListInvoicesResponse,
  type CustomerPortalListOrdersResponse,
  type ScaceSdk,
} from "@scace/sdk";
import { resolveBrowserSdkBaseUrl } from "./api.js";

export type CustomerPublicTenant = CustomerAuthGetTenantContextResponse;
export type CustomerAuthSession = CustomerAuthLoginWithPasswordResponse;
export type CustomerPortalProfile = CustomerPortalGetProfileResponse;
export type CustomerOrdersResponse = CustomerPortalListOrdersResponse;
export type CustomerOrderDetail = CustomerPortalGetOrderResponse;
export type CustomerInvoicesResponse = CustomerPortalListInvoicesResponse;
export type CustomerDeliveriesResponse = CustomerPortalListDeliveriesResponse;
export type CustomerDeliveryDetail = CustomerPortalGetDeliveryResponse;
export type CustomerSessionsResponse = CustomerAuthListSessionsResponse;

export type CustomerAuthMode =
  | "sign-in"
  | "sign-up"
  | "otp-verify"
  | "forgot-password"
  | "reset-password";

export type CustomerOtpChannelValue = "EMAIL" | "PHONE";

export interface PendingCustomerOtpFlow {
  orgSlug: string;
  channel: CustomerOtpChannelValue;
  identifier: string;
  purpose: "REGISTER_VERIFY" | "SIGN_IN" | "PASSWORD_RESET";
  destinationMasked?: string;
  redirectTo?: string;
  state?: string;
}

const CUSTOMER_SDK_MAP = new Map<string, ScaceSdk>();
let inMemoryCustomerSession: CustomerAuthSession | null = null;

function customerPendingKey(orgSlug: string): string {
  return `scace.customer.pending_otp:${orgSlug}`;
}

export function getCustomerBrowserSdk(orgSlug?: string): ScaceSdk {
  const key = (orgSlug || "__default__").trim().toLowerCase();
  let sdk = CUSTOMER_SDK_MAP.get(key);
  if (!sdk) {
    const headers: Record<string, string> = {};
    if (orgSlug && orgSlug.trim().length > 0) {
      headers["X-Organization-Slug"] = orgSlug.trim().toLowerCase();
    }
    sdk = createScaceClient({
      baseUrl: resolveBrowserSdkBaseUrl(false),
      auth: { type: "none" },
      credentials: "include",
      headers,
    });
    CUSTOMER_SDK_MAP.set(key, sdk);
  }
  return sdk;
}

export function applyCustomerSessionToSdk(
  orgSlug: string,
  session: CustomerAuthSession,
): void {
  inMemoryCustomerSession = session;
  const sdk = getCustomerBrowserSdk(orgSlug);
  sdk.setCustomerToken(session.accessToken, {
    refreshToken: session.refreshToken,
    useCookieRefresh: true,
    onTokenRefreshed: (tokens) => {
      if (inMemoryCustomerSession) {
        inMemoryCustomerSession = {
          ...inMemoryCustomerSession,
          accessToken: tokens.accessToken,
          expiresAt: tokens.expiresAt,
          refreshToken: tokens.refreshToken,
          refreshExpiresAt: tokens.refreshExpiresAt,
        };
      }
    },
  });
}

export function getInMemoryCustomerSession(
  orgSlug: string,
): CustomerAuthSession | null {
  if (
    inMemoryCustomerSession &&
    inMemoryCustomerSession.organization.slug.toLowerCase() ===
      orgSlug.trim().toLowerCase()
  ) {
    return inMemoryCustomerSession;
  }
  return null;
}

export function clearInMemoryCustomerSession(orgSlug?: string): void {
  inMemoryCustomerSession = null;
  if (orgSlug) {
    getCustomerBrowserSdk(orgSlug).clearAuth();
  } else {
    for (const sdk of CUSTOMER_SDK_MAP.values()) {
      sdk.clearAuth();
    }
  }
}

export async function restoreCustomerSessionFromCookie(
  orgSlug: string,
): Promise<CustomerAuthSession | null> {
  const existing = getInMemoryCustomerSession(orgSlug);
  if (existing) {
    return existing;
  }
  const sdk = getCustomerBrowserSdk(orgSlug);
  try {
    const refreshed = await sdk.customerAuth.refresh({});
    if (
      !refreshed?.accessToken ||
      refreshed.organization?.slug?.toLowerCase() !==
        orgSlug.trim().toLowerCase()
    ) {
      return null;
    }
    applyCustomerSessionToSdk(orgSlug, refreshed);
    return refreshed;
  } catch {
    return null;
  }
}

export function savePendingCustomerOtpFlow(flow: PendingCustomerOtpFlow): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      customerPendingKey(flow.orgSlug),
      JSON.stringify(flow),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPendingCustomerOtpFlow(
  orgSlug: string,
): PendingCustomerOtpFlow | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(customerPendingKey(orgSlug));
    if (!raw) return null;
    return JSON.parse(raw) as PendingCustomerOtpFlow;
  } catch {
    return null;
  }
}

export function clearPendingCustomerOtpFlow(orgSlug: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(customerPendingKey(orgSlug));
  } catch {
    // Ignore storage errors
  }
}

export function formatMoneyCents(cents: number, currency = "USD"): string {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency.toUpperCase()} ${amount.toFixed(2)}`;
  }
}

export function formatShortDate(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatStatusLabel(raw: string | null | undefined): string {
  if (!raw) return "Unknown";
  return raw
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
