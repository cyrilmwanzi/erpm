# Scace REST API Reference

> Auto-generated from 71 NestJS controllers covering 840 endpoints across 76 @scace/sdk namespaces.

- Production API Base URL: https://api.scace.io
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full JSON Catalog: https://docs.scace.io/api-catalog.json
- MCP Server (Streamable HTTP): https://api.scace.io/mcp
- Agent Instructions: https://docs.scace.io/AGENTS.md
- LLMs Index: https://docs.scace.io/llms.txt

## Quick Start (@scace/sdk)

```ts
import { createScaceClient } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: "https://api.scace.io",
  auth: { type: "pat", token: process.env.SCACE_PAT! },
  organizationId: "org_01J9XYZ",
});
```

## API Reference

- [Addons](https://docs.scace.io/api/addons.md) (`sdk.addons`, 12 endpoints)
- [B2 BSchedules](https://docs.scace.io/api/b2BSchedules.md) (`sdk.b2BSchedules`, 9 endpoints)
- [Customer Po](https://docs.scace.io/api/customerPo.md) (`sdk.customerPo`, 7 endpoints)
- [Erp Auth](https://docs.scace.io/api/erpAuth.md) (`sdk.erpAuth`, 3 endpoints)
- [Kra](https://docs.scace.io/api/kra.md) (`sdk.kra`, 11 endpoints)
- [Mpesa](https://docs.scace.io/api/mpesa.md) (`sdk.mpesa`, 11 endpoints)
- [Mpesa Webhook](https://docs.scace.io/api/mpesaWebhook.md) (`sdk.mpesaWebhook`, 3 endpoints)
- [Notifications](https://docs.scace.io/api/notifications.md) (`sdk.notifications`, 9 endpoints)
- [Passkeys](https://docs.scace.io/api/passkeys.md) (`sdk.passkeys`, 8 endpoints)
- [Platform Mpesa Webhook](https://docs.scace.io/api/platformMpesaWebhook.md) (`sdk.platformMpesaWebhook`, 1 endpoints)
- [Production Tasks](https://docs.scace.io/api/productionTasks.md) (`sdk.productionTasks`, 14 endpoints)
- [Public Storage Assets](https://docs.scace.io/api/publicStorageAssets.md) (`sdk.publicStorageAssets`, 1 endpoints)
- [Repack Orders](https://docs.scace.io/api/repackOrders.md) (`sdk.repackOrders`, 2 endpoints)
- [Replenishment](https://docs.scace.io/api/replenishment.md) (`sdk.replenishment`, 21 endpoints)
- [System Crm](https://docs.scace.io/api/systemCrm.md) (`sdk.systemCrm`, 6 endpoints)
- [System Kra](https://docs.scace.io/api/systemKra.md) (`sdk.systemKra`, 6 endpoints)
- [Units](https://docs.scace.io/api/units.md) (`sdk.units`, 13 endpoints)
- [Workflows](https://docs.scace.io/api/workflows.md) (`sdk.workflows`, 22 endpoints)

## Identity & Access

- [Authentication & Sessions](https://docs.scace.io/api/auth.md) (`sdk.auth`, 1 endpoints)
- [Branch Devices & Check-In](https://docs.scace.io/api/devices.md) (`sdk.devices`, 15 endpoints)
- [Device Terminals](https://docs.scace.io/api/auth-devices.md) (`sdk.auth.devices`, 4 endpoints)
- [Enterprise SSO](https://docs.scace.io/api/auth-sso.md) (`sdk.auth.sso`, 7 endpoints)
- [OAuth2 & OIDC Provider](https://docs.scace.io/api/auth-oauth.md) (`sdk.auth.oauth`, 14 endpoints)
- [OAuth2 Clients](https://docs.scace.io/api/auth-oauthClients.md) (`sdk.auth.oauthClients`, 8 endpoints)
- [Personal Access Tokens](https://docs.scace.io/api/auth-pats.md) (`sdk.auth.pats`, 5 endpoints)

## Billing & Payments

- [Organization Billing](https://docs.scace.io/api/billing.md) (`sdk.billing`, 8 endpoints)
- [Payments & M-Pesa](https://docs.scace.io/api/payments.md) (`sdk.payments`, 2 endpoints)
- [System Billing Admin](https://docs.scace.io/api/systemBilling.md) (`sdk.systemBilling`, 23 endpoints)

## Reporting & Communications

- [Communications Outbox](https://docs.scace.io/api/communications.md) (`sdk.communications`, 16 endpoints)
- [Reporting & Exports](https://docs.scace.io/api/reports.md) (`sdk.reports`, 14 endpoints)

## Sales & Commerce

- [CRM Connections](https://docs.scace.io/api/crm.md) (`sdk.crm`, 36 endpoints)
- [Custom Orders, Preorders & Capacity Planning](https://docs.scace.io/api/orderPlanning.md) (`sdk.orderPlanning`, 15 endpoints)
- [Customers](https://docs.scace.io/api/customers.md) (`sdk.customers`, 12 endpoints)
- [Order Fulfillment](https://docs.scace.io/api/fulfillments.md) (`sdk.fulfillments`, 27 endpoints)
- [Orders & POS Checkout](https://docs.scace.io/api/orders.md) (`sdk.orders`, 13 endpoints)
- [Pricing Engine](https://docs.scace.io/api/pricing.md) (`sdk.pricing`, 20 endpoints)
- [Receipts](https://docs.scace.io/api/receipts.md) (`sdk.receipts`, 7 endpoints)
- [Sales Invoices](https://docs.scace.io/api/invoices.md) (`sdk.invoices`, 9 endpoints)

## Customer Portal

- [Customer Authentication](https://docs.scace.io/api/customerAuth.md) (`sdk.customerAuth`, 15 endpoints)
- [Customer Self-Service Portal](https://docs.scace.io/api/customerPortal.md) (`sdk.customerPortal`, 29 endpoints)

## Catalog & Inventory

- [Catalog Items](https://docs.scace.io/api/items.md) (`sdk.items`, 7 endpoints)
- [Locations & Warehouses](https://docs.scace.io/api/locations.md) (`sdk.locations`, 6 endpoints)
- [Product Variants](https://docs.scace.io/api/variants.md) (`sdk.variants`, 20 endpoints)
- [Stock Balances & Transfers](https://docs.scace.io/api/inventory.md) (`sdk.inventory`, 25 endpoints)
- [Stock Expiry & FEFO](https://docs.scace.io/api/expiry.md) (`sdk.expiry`, 13 endpoints)

## Delivery & Logistics

- [Carrier Webhooks](https://docs.scace.io/api/carrierWebhooks.md) (`sdk.carrierWebhooks`, 1 endpoints)
- [Delivery Fleet & Riders](https://docs.scace.io/api/deliveryFleet.md) (`sdk.deliveryFleet`, 7 endpoints)
- [Dispatch Runs & COD](https://docs.scace.io/api/deliveryRuns.md) (`sdk.deliveryRuns`, 12 endpoints)
- [Public Order Tracking](https://docs.scace.io/api/tracking.md) (`sdk.tracking`, 1 endpoints)
- [Third-Party Carriers](https://docs.scace.io/api/deliveryCarriers.md) (`sdk.deliveryCarriers`, 10 endpoints)

## Workforce & Operations

- [Availability & Calendar](https://docs.scace.io/api/calendar.md) (`sdk.calendar`, 11 endpoints)
- [Departments](https://docs.scace.io/api/departments.md) (`sdk.departments`, 6 endpoints)
- [Holidays](https://docs.scace.io/api/holidays.md) (`sdk.holidays`, 3 endpoints)
- [Manager Approvals & Inbox](https://docs.scace.io/api/managerApprovals.md) (`sdk.managerApprovals`, 3 endpoints)
- [Performance Valuations](https://docs.scace.io/api/performance.md) (`sdk.performance`, 19 endpoints)
- [Staff Directory](https://docs.scace.io/api/staff.md) (`sdk.staff`, 10 endpoints)
- [Staff Jobs](https://docs.scace.io/api/staffJobs.md) (`sdk.staffJobs`, 5 endpoints)
- [Teams](https://docs.scace.io/api/teams.md) (`sdk.teams`, 7 endpoints)
- [Time Off Requests](https://docs.scace.io/api/timeOff.md) (`sdk.timeOff`, 6 endpoints)
- [Work Items & Tasks](https://docs.scace.io/api/workItems.md) (`sdk.workItems`, 17 endpoints)
- [Work Schedules](https://docs.scace.io/api/schedules.md) (`sdk.schedules`, 3 endpoints)
- [Work Shifts & Attendance](https://docs.scace.io/api/workShifts.md) (`sdk.workShifts`, 36 endpoints)

## Platform & Observability

- [Health Probes](https://docs.scace.io/api/health.md) (`sdk.health`, 3 endpoints)
- [Object Storage](https://docs.scace.io/api/storage.md) (`sdk.storage`, 11 endpoints)
- [Observability](https://docs.scace.io/api/observability.md) (`sdk.observability`, 3 endpoints)
- [Service Discovery](https://docs.scace.io/api/system.md) (`sdk.system`, 5 endpoints)

## Organization & Governance

- [MCP Security, Drafts & Undo](https://docs.scace.io/api/mcp.md) (`sdk.mcp`, 12 endpoints)
- [MCP Streamable HTTP (JSON-RPC 2.0)](https://docs.scace.io/api/mcpProtocol.md) (`sdk.mcpProtocol`, 3 endpoints)
- [Organization Invitations](https://docs.scace.io/api/invitations.md) (`sdk.invitations`, 4 endpoints)
- [Organizations & RBAC](https://docs.scace.io/api/organizations.md) (`sdk.organizations`, 10 endpoints)

## Supply Chain & Production

- [BOM & Work Centers](https://docs.scace.io/api/engineering.md) (`sdk.engineering`, 25 endpoints)
- [Goods Receiving](https://docs.scace.io/api/deliveries.md) (`sdk.deliveries`, 13 endpoints)
- [Production Batches](https://docs.scace.io/api/production.md) (`sdk.production`, 38 endpoints)
- [Purchase Orders](https://docs.scace.io/api/purchaseOrders.md) (`sdk.purchaseOrders`, 10 endpoints)
- [Suppliers](https://docs.scace.io/api/suppliers.md) (`sdk.suppliers`, 9 endpoints)
- [Vendor Bills](https://docs.scace.io/api/vendorBills.md) (`sdk.vendorBills`, 7 endpoints)
