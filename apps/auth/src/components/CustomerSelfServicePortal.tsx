import { useCallback, useEffect, useState, type FormEvent } from "react";
import { usePostHog } from "@posthog/react";
import { AuthErrorAlert, AuthStatusBanner, PasswordField } from "./AuthLayout.js";
import {
  formatAuthError,
  getCustomerAuthDomain,
  posthogEnabled,
  resetPostHogIdentity,
  type FormattedAuthError,
} from "../lib/api.js";
import {
  clearInMemoryCustomerSession,
  formatDateTime,
  formatMoneyCents,
  formatShortDate,
  formatStatusLabel,
  getCustomerBrowserSdk,
  type CustomerAuthSession,
  type CustomerDeliveriesResponse,
  type CustomerDeliveryDetail,
  type CustomerInvoicesResponse,
  type CustomerOrderDetail,
  type CustomerOrdersResponse,
  type CustomerPortalProfile,
  type CustomerPublicTenant,
  type CustomerSessionsResponse,
} from "../lib/customer-auth.js";

type PortalSection = "orders" | "invoices" | "deliveries" | "account";

export interface CustomerSelfServicePortalProps {
  tenant: CustomerPublicTenant;
  session: CustomerAuthSession;
  onSignedOut: () => void;
}

export function CustomerSelfServicePortal({
  tenant,
  session,
  onSignedOut,
}: CustomerSelfServicePortalProps) {
  const posthog = usePostHog();
  const [section, setSection] = useState<PortalSection>("orders");
  const [signingOut, setSigningOut] = useState(false);
  const [globalError, setGlobalError] = useState<FormattedAuthError | null>(null);

  async function handleSignOut() {
    setSigningOut(true);
    setGlobalError(null);
    if (posthogEnabled) {
      posthog.capture("customer_signed_out");
    }
    try {
      const sdk = getCustomerBrowserSdk(tenant.slug);
      await sdk.customerAuth.logout({});
    } catch {
      // Clear local session even if server logout call failed
    } finally {
      clearInMemoryCustomerSession(tenant.slug);
      resetPostHogIdentity(posthog);
      setSigningOut(false);
      onSignedOut();
    }
  }

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Strict 3-Zone Top Navigation Contract */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-[1200px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <div className="whitespace-nowrap shrink-0">
            <span className="font-headline text-headline-md text-light-on-surface whitespace-nowrap">
              {tenant.name}
            </span>
          </div>

          <nav
            aria-label="Customer portal sections"
            className="flex items-center gap-6 overflow-x-auto"
          >
            {(
              [
                { id: "orders", label: "Orders" },
                { id: "invoices", label: "Invoices" },
                { id: "deliveries", label: "Deliveries" },
                { id: "account", label: "Account" },
              ] as const
            ).map((tab) => {
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSection(tab.id)}
                  className={`py-1.5 font-label text-label-lg whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 cursor-pointer ${
                    active
                      ? "border-light-primary text-light-on-surface font-semibold"
                      : "border-transparent text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline font-body text-body-sm text-light-on-surface-variant truncate max-w-[180px]">
              {session.customer.name}
            </span>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingOut ? "Signing Out..." : "Sign Out"}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-6 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-light-outline-variant">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              {section === "orders"
                ? "Orders"
                : section === "invoices"
                  ? "Invoices & Statements"
                  : section === "deliveries"
                    ? "Deliveries & Shipments"
                    : "Account & Security"}
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-1 font-body text-body-sm text-light-on-surface-variant">
              <span>{session.customer.companyName || session.customer.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{session.customer.code}</span>
              <span aria-hidden="true">·</span>
              <span>{tenant.slug}.{getCustomerAuthDomain()}</span>
            </div>
          </div>
        </div>

        <AuthErrorAlert error={globalError} />

        {section === "orders" ? (
          <OrdersSection orgSlug={tenant.slug} />
        ) : section === "invoices" ? (
          <InvoicesSection orgSlug={tenant.slug} />
        ) : section === "deliveries" ? (
          <DeliveriesSection orgSlug={tenant.slug} />
        ) : (
          <AccountSection
            orgSlug={tenant.slug}
            session={session}
            onSignedOutAll={onSignedOut}
          />
        )}
      </main>
    </div>
  );
}

function OrdersSection({ orgSlug }: { orgSlug: string }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const [data, setData] = useState<CustomerOrdersResponse | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrderDetail | null>(
    null,
  );
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const res = await sdk.customerPortal.listOrders({
        ...(statusFilter !== "ALL"
          ? {
              status: statusFilter as
                | "DRAFT"
                | "CONFIRMED"
                | "FULFILLED"
                | "COMPLETED"
                | "CANCELLED",
            }
          : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        limit: 25,
      });
      setData(res);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  }, [orgSlug, statusFilter, search]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function handleInspectOrder(orderId: string) {
    setLoadingDetail(true);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const detail = await sdk.customerPortal.getOrder(orderId);
      setSelectedOrder(detail);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoadingDetail(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md border border-light-outline-variant bg-light-surface-container-low">
          {(["ALL", "CONFIRMED", "FULFILLED", "COMPLETED", "CANCELLED"] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded font-label text-label-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                    : "text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                {st === "ALL" ? "All Orders" : formatStatusLabel(st)}
              </button>
            ),
          )}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order # or PO #..."
          aria-label="Search orders"
          className="w-full md:w-64 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
        />
      </div>

      <AuthErrorAlert error={error} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            selectedOrder || loadingDetail ? "lg:col-span-7" : "lg:col-span-12"
          } rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-x-auto`}
        >
          {loading ? (
            <div className="p-5 flex flex-col gap-3">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-10 rounded bg-light-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : !data?.items?.length ? (
            <div className="p-8 text-center flex flex-col items-center gap-2">
              <p className="font-title text-title-md text-light-on-surface">
                No orders found
              </p>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                {search || statusFilter !== "ALL"
                  ? "Adjust your order status filter or search query to inspect earlier orders."
                  : "Orders placed through connected storefronts or sales teams will appear here."}
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant">
                  <th className="py-2.5 px-4">Order</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Paid</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((order) => {
                  const isSelected = selectedOrder?.id === order.id;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => void handleInspectOrder(order.id)}
                      className={`border-b last:border-b-0 border-light-outline-variant cursor-pointer transition-colors duration-100 ${
                        isSelected
                          ? "bg-light-surface-container"
                          : "hover:bg-light-surface-container-low"
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                          {order.orderNumber}
                        </div>
                        {order.customerPoNumber ? (
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            PO {order.customerPoNumber}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-4 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {formatShortDate(order.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-label text-label-md text-light-on-surface">
                        {formatStatusLabel(order.status)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {formatMoneyCents(order.totalCents, order.currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {formatMoneyCents(order.paidAmountCents, order.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {loadingDetail ? (
          <div className="lg:col-span-5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-3">
            <div className="h-6 w-40 rounded bg-light-surface-container animate-pulse" />
            <div className="h-24 rounded bg-light-surface-container animate-pulse" />
          </div>
        ) : selectedOrder ? (
          <aside className="lg:col-span-5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-light-outline-variant">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface font-mono tabular-nums">
                  {selectedOrder.orderNumber}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant pt-0.5">
                  {formatStatusLabel(selectedOrder.status)} ·{" "}
                  {formatDateTime(selectedOrder.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="p-1 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <p className="font-label text-label-md text-light-on-surface">
                Line Items
              </p>
              <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
                {selectedOrder.lines.map((line) => (
                  <div
                    key={line.id}
                    className="px-3 py-2 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-body-md text-light-on-surface truncate">
                        {line.name}
                      </p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        {line.sku} · Qty {line.quantity}
                      </p>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums shrink-0">
                      {formatMoneyCents(
                        line.lineTotalCents,
                        selectedOrder.currency,
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-light-outline-variant flex flex-col gap-1.5 font-body text-body-sm">
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatMoneyCents(
                    selectedOrder.subtotalCents,
                    selectedOrder.currency,
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Tax</span>
                <span className="font-mono tabular-nums">
                  {formatMoneyCents(
                    selectedOrder.taxCents,
                    selectedOrder.currency,
                  )}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-light-on-surface pt-1 border-t border-light-outline-variant">
                <span>Order Total</span>
                <span className="font-mono tabular-nums">
                  {formatMoneyCents(
                    selectedOrder.totalCents,
                    selectedOrder.currency,
                  )}
                </span>
              </div>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function InvoicesSection({ orgSlug }: { orgSlug: string }) {
  const posthog = usePostHog();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const [data, setData] = useState<CustomerInvoicesResponse | null>(null);
  const [previewHtml, setPreviewHtml] = useState<{
    invoiceNumber: string;
    html: string;
  } | null>(null);
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const res = await sdk.customerPortal.listInvoices({
        ...(statusFilter !== "ALL"
          ? {
              status: statusFilter as
                | "DRAFT"
                | "ISSUED"
                | "PARTIALLY_PAID"
                | "PAID"
                | "VOID",
            }
          : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        limit: 25,
      });
      setData(res);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  }, [orgSlug, statusFilter, search]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  async function handleViewHtml(invoiceId: string, invoiceNumber: string) {
    setBusyInvoiceId(invoiceId);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const html = await sdk.customerPortal.getInvoiceHtml(invoiceId);
      setPreviewHtml({ invoiceNumber, html });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusyInvoiceId(null);
    }
  }

  async function handleDownloadPdf(invoiceId: string, invoiceNumber: string) {
    setBusyInvoiceId(invoiceId);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const res = await sdk.customerPortal.getInvoicePdf(invoiceId);
      const blob = res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `invoice-${invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "_")}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (posthogEnabled) {
        posthog.capture("customer_invoice_downloaded", { format: "pdf" });
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusyInvoiceId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md border border-light-outline-variant bg-light-surface-container-low">
          {(["ALL", "ISSUED", "PARTIALLY_PAID", "PAID", "VOID"] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded font-label text-label-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                    : "text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                {st === "ALL" ? "All Invoices" : formatStatusLabel(st)}
              </button>
            ),
          )}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search invoice # or PO #..."
          aria-label="Search invoices"
          className="w-full md:w-64 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
        />
      </div>

      <AuthErrorAlert error={error} />

      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-x-auto">
        {loading ? (
          <div className="p-5 flex flex-col gap-3">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-10 rounded bg-light-surface-container animate-pulse"
              />
            ))}
          </div>
        ) : !data?.items?.length ? (
          <div className="p-8 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-light-on-surface">
              No invoices found
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
              Sales invoices issued to your customer account will appear here with downloadable PDF copies.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant">
                <th className="py-2.5 px-4">Invoice</th>
                <th className="py-2.5 px-4">Issued</th>
                <th className="py-2.5 px-4">Due</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Balance Due</th>
                <th className="py-2.5 px-4 text-right">Documents</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((inv) => {
                const busy = busyInvoiceId === inv.id;
                return (
                  <tr
                    key={inv.id}
                    className="border-b last:border-b-0 border-light-outline-variant hover:bg-light-surface-container-low"
                  >
                    <td className="py-2.5 px-4">
                      <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {inv.invoiceNumber}
                      </div>
                      {inv.order?.orderNumber ? (
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          Order {inv.order.orderNumber}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-4 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {formatShortDate(inv.issuedAt ?? inv.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {formatShortDate(inv.dueAt)}
                    </td>
                    <td className="py-2.5 px-4 font-label text-label-md text-light-on-surface">
                      {formatStatusLabel(inv.status)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {formatMoneyCents(inv.totalCents, inv.currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {formatMoneyCents(inv.balanceDueCents, inv.currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleViewHtml(inv.id, inv.invoiceNumber)
                          }
                          className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-50 cursor-pointer"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleDownloadPdf(inv.id, inv.invoiceNumber)
                          }
                          className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-50 cursor-pointer"
                        >
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {previewHtml ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Invoice ${previewHtml.invoiceNumber}`}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md max-w-[820px] w-full h-[80vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-light-outline-variant flex items-center justify-between gap-4">
              <span className="font-headline text-headline-sm text-light-on-surface font-mono tabular-nums">
                Invoice {previewHtml.invoiceNumber}
              </span>
              <button
                type="button"
                onClick={() => setPreviewHtml(null)}
                className="px-3 py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container cursor-pointer"
              >
                Close
              </button>
            </div>
            <iframe
              title={`Invoice ${previewHtml.invoiceNumber}`}
              sandbox=""
              srcDoc={previewHtml.html}
              className="flex-1 w-full bg-white border-0"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DeliveriesSection({ orgSlug }: { orgSlug: string }) {
  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const [data, setData] = useState<CustomerDeliveriesResponse | null>(null);
  const [selectedDelivery, setSelectedDelivery] =
    useState<CustomerDeliveryDetail | null>(null);

  const loadDeliveries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const res = await sdk.customerPortal.listDeliveries({
        ...(stageFilter !== "ALL"
          ? {
              deliveryStage: stageFilter as
                | "PENDING_DISPATCH"
                | "IN_TRANSIT"
                | "OUT_FOR_DELIVERY"
                | "DELIVERED",
            }
          : {}),
        limit: 25,
      });
      setData(res);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  }, [orgSlug, stageFilter]);

  useEffect(() => {
    void loadDeliveries();
  }, [loadDeliveries]);

  async function handleInspectDelivery(id: string) {
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const detail = await sdk.customerPortal.getDelivery(id);
      setSelectedDelivery(detail);
    } catch (err) {
      setError(formatAuthError(err));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-md border border-light-outline-variant bg-light-surface-container-low self-start">
        {(
          [
            "ALL",
            "PENDING_DISPATCH",
            "IN_TRANSIT",
            "OUT_FOR_DELIVERY",
            "DELIVERED",
          ] as const
        ).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(st)}
            className={`px-3 py-1.5 rounded font-label text-label-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              stageFilter === st
                ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
                : "text-light-on-surface-variant hover:text-light-on-surface"
            }`}
          >
            {st === "ALL" ? "All Shipments" : formatStatusLabel(st)}
          </button>
        ))}
      </div>

      <AuthErrorAlert error={error} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            selectedDelivery ? "lg:col-span-7" : "lg:col-span-12"
          } rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-x-auto`}
        >
          {loading ? (
            <div className="p-5 flex flex-col gap-3">
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="h-10 rounded bg-light-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : !data?.items?.length ? (
            <div className="p-8 text-center flex flex-col items-center gap-2">
              <p className="font-title text-title-md text-light-on-surface">
                No deliveries found
              </p>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                Active fulfillments, courier dispatches, and proof-of-delivery logs appear here once orders ship.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant">
                  <th className="py-2.5 px-4">Fulfillment</th>
                  <th className="py-2.5 px-4">Order</th>
                  <th className="py-2.5 px-4">Stage</th>
                  <th className="py-2.5 px-4">Tracking / Courier</th>
                  <th className="py-2.5 px-4">Updated</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => void handleInspectDelivery(item.id)}
                    className={`border-b last:border-b-0 border-light-outline-variant cursor-pointer transition-colors duration-100 ${
                      selectedDelivery?.id === item.id
                        ? "bg-light-surface-container"
                        : "hover:bg-light-surface-container-low"
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {item.fulfillmentNumber}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {item.order?.orderNumber ?? "—"}
                    </td>
                    <td className="py-2.5 px-4 font-label text-label-md text-light-on-surface">
                      {formatStatusLabel(item.deliveryStage || item.status)}
                    </td>
                    <td className="py-2.5 px-4 font-body text-body-sm text-light-on-surface-variant">
                      {item.trackingCode || item.courierName || "Standard"}
                    </td>
                    <td className="py-2.5 px-4 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {formatShortDate(item.deliveredAt ?? item.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {selectedDelivery ? (
          <aside className="lg:col-span-5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-light-outline-variant">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface font-mono tabular-nums">
                  {selectedDelivery.fulfillmentNumber}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant pt-0.5">
                  {formatStatusLabel(selectedDelivery.deliveryStage)} ·{" "}
                  {selectedDelivery.courierName || "Merchant Delivery"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDelivery(null)}
                aria-label="Close delivery details"
                className="p-1 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-2 font-body text-body-sm">
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Tracking Code</span>
                <span className="font-mono tabular-nums">
                  {selectedDelivery.trackingCode || "Not assigned"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Parcels</span>
                <span className="font-mono tabular-nums">
                  {selectedDelivery.parcelCount ?? 1}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Destination</span>
                <span className="text-right">
                  {[
                    selectedDelivery.deliveryAddressLine1,
                    selectedDelivery.deliveryCity,
                    selectedDelivery.deliveryCountry,
                  ]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </span>
              </div>
            </div>

            {selectedDelivery.deliveryAttempts?.length ? (
              <div className="pt-3 border-t border-light-outline-variant flex flex-col gap-2">
                <p className="font-label text-label-md text-light-on-surface">
                  Delivery Attempts
                </p>
                {selectedDelivery.deliveryAttempts.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between text-body-sm border-b last:border-b-0 border-light-outline-variant pb-1.5"
                  >
                    <span>
                      Attempt #{att.attemptNumber} ·{" "}
                      {formatStatusLabel(att.outcome)}
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      {formatDateTime(att.attemptedAt)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function AccountSection({
  orgSlug,
  session,
  onSignedOutAll,
}: {
  orgSlug: string;
  session: CustomerAuthSession;
  onSignedOutAll: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<CustomerPortalProfile | null>(null);
  const [sessions, setSessions] = useState<CustomerSessionsResponse["items"]>([]);
  const [error, setError] = useState<FormattedAuthError | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [name, setName] = useState(session.customer.name);
  const [companyName, setCompanyName] = useState(
    session.customer.companyName ?? "",
  );
  const [taxId, setTaxId] = useState("");
  const [shippingAddressLine1, setShippingAddressLine1] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingCountry, setShippingCountry] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const [contactChannel, setContactChannel] = useState<"EMAIL" | "PHONE">("EMAIL");
  const [contactIdentifier, setContactIdentifier] = useState(
    session.account.email ?? session.account.phone ?? "",
  );
  const [contactOtp, setContactOtp] = useState("");
  const [contactOtpSent, setContactOtpSent] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);

  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const loadAccountData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const [prof, sess] = await Promise.all([
        sdk.customerPortal.getProfile(),
        sdk.customerAuth.listSessions(),
      ]);
      setProfile(prof);
      setSessions(sess.items ?? []);
      setName(prof.customer.name);
      setCompanyName(prof.customer.companyName ?? "");
      setTaxId(prof.customer.taxId ?? "");
      setShippingAddressLine1(prof.customer.shippingAddressLine1 ?? "");
      setShippingCity(prof.customer.shippingCity ?? "");
      setShippingCountry(prof.customer.shippingCountry ?? "");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  }, [orgSlug]);

  useEffect(() => {
    void loadAccountData();
  }, [loadAccountData]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const updated = await sdk.customerPortal.updateProfile({
        name: name.trim(),
        companyName: companyName.trim() || null,
        taxId: taxId.trim() || null,
        shippingAddressLine1: shippingAddressLine1.trim() || null,
        shippingCity: shippingCity.trim() || null,
        shippingCountry: shippingCountry.trim() || null,
      });
      setProfile(updated);
      setStatusMessage("Customer profile and shipping details updated.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setChangingPassword(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      await sdk.customerPortal.changePassword({
        ...(profile?.account.hasPassword && currentPassword
          ? { currentPassword }
          : {}),
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setStatusMessage("Account password updated successfully.");
      await loadAccountData();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleRequestContactOtp() {
    setContactBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      await sdk.customerPortal.requestContactOtp({
        channel: contactChannel,
        identifier: contactIdentifier.trim(),
      });
      setContactOtpSent(true);
      setStatusMessage(
        `A 6-digit verification code was sent to ${contactIdentifier.trim()}.`,
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setContactBusy(false);
    }
  }

  async function handleVerifyContactOtp(e: FormEvent) {
    e.preventDefault();
    setContactBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      const updated = await sdk.customerPortal.verifyContactOtp({
        channel: contactChannel,
        identifier: contactIdentifier.trim(),
        code: contactOtp.trim(),
      });
      setProfile(updated);
      setContactOtp("");
      setContactOtpSent(false);
      setStatusMessage("Verified contact details updated on your account.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setContactBusy(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setRevokingId(sessionId);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      await sdk.customerAuth.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setStatusMessage("Browser session revoked.");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setRevokingId(null);
    }
  }

  async function handleLogoutAll() {
    setRevokingAll(true);
    setError(null);
    try {
      const sdk = getCustomerBrowserSdk(orgSlug);
      await sdk.customerAuth.logoutAll();
      clearInMemoryCustomerSession(orgSlug);
      onSignedOutAll();
    } catch (err) {
      setError(formatAuthError(err));
      setRevokingAll(false);
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-64 rounded-md border border-light-outline-variant bg-light-surface-container animate-pulse" />
        <div className="h-64 rounded-md border border-light-outline-variant bg-light-surface-container animate-pulse" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {statusMessage ? (
        <AuthStatusBanner tone="success" icon="check_circle" message={statusMessage} />
      ) : null}
      <AuthErrorAlert error={error} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-4"
        >
          <div className="pb-2 border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Customer Profile &amp; Shipping
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {profile?.customer.type === "BUSINESS"
                ? "Business account details"
                : "Personal customer details"}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-prof-name"
                className="font-label text-label-md text-light-on-surface"
              >
                Full Name
              </label>
              <input
                id="cust-prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-prof-company"
                className="font-label text-label-md text-light-on-surface"
              >
                Company Name
              </label>
              <input
                id="cust-prof-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Optional"
                className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-prof-tax"
                className="font-label text-label-md text-light-on-surface"
              >
                Tax / VAT ID
              </label>
              <input
                id="cust-prof-tax"
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="Optional"
                className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md font-mono focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-prof-ship1"
                className="font-label text-label-md text-light-on-surface"
              >
                Shipping Street
              </label>
              <input
                id="cust-prof-ship1"
                type="text"
                value={shippingAddressLine1}
                onChange={(e) => setShippingAddressLine1(e.target.value)}
                placeholder="Street address"
                className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-prof-city"
                className="font-label text-label-md text-light-on-surface"
              >
                City
              </label>
              <input
                id="cust-prof-city"
                type="text"
                value={shippingCity}
                onChange={(e) => setShippingCity(e.target.value)}
                className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cust-prof-country"
                className="font-label text-label-md text-light-on-surface"
              >
                Country
              </label>
              <input
                id="cust-prof-country"
                type="text"
                value={shippingCountry}
                onChange={(e) => setShippingCountry(e.target.value)}
                className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
            >
              {savingProfile ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>

        <div className="lg:col-span-6 flex flex-col gap-6">
          <form
            onSubmit={handleVerifyContactOtp}
            className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-3"
          >
            <div className="pb-2 border-b border-light-outline-variant">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Verified Contact Channels
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Email: {profile?.account.email || "Unset"} (
                {profile?.account.emailVerified ? "Verified" : "Unverified"}) ·
                Phone: {profile?.account.phone || "Unset"} (
                {profile?.account.phoneVerified ? "Verified" : "Unverified"})
              </p>
            </div>

            <div className="flex gap-2">
              {(["EMAIL", "PHONE"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setContactChannel(ch);
                    setContactOtpSent(false);
                    setContactIdentifier(
                      ch === "EMAIL"
                        ? (profile?.account.email ?? "")
                        : (profile?.account.phone ?? ""),
                    );
                  }}
                  className={`px-3 py-1.5 rounded border font-label text-label-sm cursor-pointer ${
                    contactChannel === ch
                      ? "border-light-primary bg-light-surface-container text-light-on-surface"
                      : "border-light-outline-variant text-light-on-surface-variant"
                  }`}
                >
                  {ch === "EMAIL" ? "Email" : "Phone"}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type={contactChannel === "EMAIL" ? "email" : "tel"}
                value={contactIdentifier}
                onChange={(e) => setContactIdentifier(e.target.value)}
                placeholder={
                  contactChannel === "EMAIL" ? "buyer@company.com" : "+254712345678"
                }
                className="flex-1 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-body-md focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
              />
              <button
                type="button"
                disabled={contactBusy || !contactIdentifier.trim()}
                onClick={() => void handleRequestContactOtp()}
                className="px-3 py-2 rounded border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                Send OTP
              </button>
            </div>

            {contactOtpSent ? (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={contactOtp}
                  onChange={(e) => setContactOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="6-digit code"
                  className="flex-1 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-body-md tabular-nums focus:border-light-primary focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={contactBusy || contactOtp.length < 4}
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md disabled:opacity-60 cursor-pointer"
                >
                  Verify
                </button>
              </div>
            ) : null}
          </form>

          <form
            onSubmit={handleChangePassword}
            className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface pb-2 border-b border-light-outline-variant">
              {profile?.account.hasPassword ? "Change Password" : "Set Password"}
            </h2>

            {profile?.account.hasPassword ? (
              <PasswordField
                id="cust-cur-pw"
                label="Current Password"
                value={currentPassword}
                onChange={setCurrentPassword}
                showPassword={showPasswords}
                onToggleShow={() => setShowPasswords((p) => !p)}
              />
            ) : null}

            <PasswordField
              id="cust-new-pw"
              label="New Password"
              value={newPassword}
              onChange={setNewPassword}
              minLength={8}
              hint="Minimum 8 characters"
              showPassword={showPasswords}
              onToggleShow={() => setShowPasswords((p) => !p)}
            />

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                disabled={changingPassword || newPassword.length < 8}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
              >
                {changingPassword ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="px-5 py-3.5 border-b border-light-outline-variant flex items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Active Sessions
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Devices currently authorized for your customer account
            </p>
          </div>
          <button
            type="button"
            disabled={revokingAll}
            onClick={() => void handleLogoutAll()}
            className="px-3 py-1.5 rounded border border-light-outline-variant text-light-error font-label text-label-md hover:bg-light-error-container disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {revokingAll ? "Revoking..." : "Sign Out All Devices"}
          </button>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant">
              <th className="py-2 px-4">Device / Client</th>
              <th className="py-2 px-4">IP Address</th>
              <th className="py-2 px-4">Last Active</th>
              <th className="py-2 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((sess) => (
              <tr
                key={sess.id}
                className="border-b last:border-b-0 border-light-outline-variant"
              >
                <td className="py-2.5 px-4 font-body text-body-sm text-light-on-surface">
                  {sess.userAgent || "Web Browser"}{" "}
                  {sess.isCurrent ? (
                    <span className="font-label text-label-sm text-light-primary">
                      · Current
                    </span>
                  ) : null}
                </td>
                <td className="py-2.5 px-4 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {sess.ipAddress || "—"}
                </td>
                <td className="py-2.5 px-4 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {formatDateTime(sess.lastUsedAt)}
                </td>
                <td className="py-2.5 px-4 text-right">
                  {!sess.isCurrent ? (
                    <button
                      type="button"
                      disabled={revokingId === sess.id}
                      onClick={() => void handleRevokeSession(sess.id)}
                      className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container cursor-pointer"
                    >
                      Revoke
                    </button>
                  ) : (
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Active
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
