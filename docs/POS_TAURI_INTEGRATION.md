# Scace POS Integration Guide (Tauri v2 Desktop & Browser)

> **Internal Engineering Document** — This specification is strictly for internal POS client development and backend integration. It is **not** part of `apps/docs` and must not be exposed in customer-facing documentation.

This guide documents Scace's Point-of-Sale (POS) platform capabilities and provides end-to-end integration instructions for POS applications built on **Tauri v2** supporting two execution targets from a shared React/TypeScript frontend:

1. **Desktop (Tauri v2 Native Shell)** — All Scace API requests execute from the **Rust backend** (`reqwest`), hardware credentials (`scace_dev_*`) are persisted in the OS keychain (`keyring`), active staff check-in tokens (`scace_dchk_*`) live strictly in Rust memory, and the WebView interacts exclusively via typed `#[tauri::command]` IPC handlers.
2. **Browser (Web POS Target)** — The exact same UI runs in a standard browser using **`@scace/sdk`**, authenticating via the same two-layer hardware setup-token initialization and staff PIN/badge check-in flow.

---

## Table of Contents

- [1. POS Feature Capabilities](#1-pos-feature-capabilities)
- [2. Architecture & Security Model](#2-architecture--security-model)
  - [2.1 Dual-Runtime Transport Architecture](#21-dual-runtime-transport-architecture)
  - [2.2 Two-Layer Authentication & Header Contract](#22-two-layer-authentication--header-contract)
  - [2.3 Branch Pinning, Role Intersection & Session Expiry](#23-branch-pinning-role-intersection--session-expiry)
  - [2.4 Recommended `POS_TERMINAL` `allowedScopes` Preset](#24-recommended-pos_terminal-allowedscopes-preset)
  - [2.5 Environment, CORS & Browser Header Requirements](#25-environment-cors--browser-header-requirements)
- [3. End-to-End POS Lifecycle](#3-end-to-end-pos-lifecycle)
- [4. Desktop Implementation: Tauri v2 Rust Backend](#4-desktop-implementation-tauri-v2-rust-backend)
  - [4.1 Rust Dependencies (`Cargo.toml`)](#41-rust-dependencies-cargotoml)
  - [4.2 Tauri v2 Capabilities & IPC Permissions](#42-tauri-v2-capabilities--ipc-permissions)
  - [4.3 Shared State, Keychain Storage & Error Envelope](#43-shared-state-keychain-storage--error-envelope)
  - [4.4 Typed `#[tauri::command]` Handlers](#44-typed-tauri-command-handlers)
  - [4.5 Tauri Application Wiring (`lib.rs`)](#45-tauri-application-wiring-librs)
- [5. Browser Implementation: `@scace/sdk`](#5-browser-implementation-scacesdk)
  - [5.1 Client Initialization & Credential Binding](#51-client-initialization--credential-binding)
  - [5.2 End-to-End SDK Workflow Snippets](#52-end-to-end-sdk-workflow-snippets)
  - [5.3 Browser Persistence & Shared Kiosk Hygiene](#53-browser-persistence--shared-kiosk-hygiene)
- [6. Unified Frontend Bridge Pattern](#6-unified-frontend-bridge-pattern)
- [7. Complete POS API Route Reference](#7-complete-pos-api-route-reference)
  - [7.1 Device Provisioning & Setup Tokens (Admin Portal)](#71-device-provisioning--setup-tokens-admin-portal)
  - [7.2 Terminal Initialization, Context & Staff PIN Check-In/Out](#72-terminal-initialization-context--staff-pin-check-inout)
  - [7.3 Staff PIN & Badge Management](#73-staff-pin--badge-management)
  - [7.4 Branch, Catalog, Variants & Add-Ons](#74-branch-catalog-variants--add-ons)
  - [7.5 Inventory Stock Visibility](#75-inventory-stock-visibility)
  - [7.6 Pricing Engine & Live Cart Quotes](#76-pricing-engine--live-cart-quotes)
  - [7.7 Customers](#77-customers)
  - [7.8 POS Sales Checkout (`CASH` & `MPESA`) & Order Lifecycle](#78-pos-sales-checkout-cash--mpesa--order-lifecycle)
  - [7.9 M-Pesa STK Push Polling, Status Query & Simulator](#79-mpesa-stk-push-polling-status-query--simulator)
  - [7.10 Receipts, Payments & Invoices](#710-receipts-payments--invoices)
  - [7.11 Cashier Shift Attendance & POS Reports](#711-cashier-shift-attendance--pos-reports)
- [8. Error Codes, Edge Cases & Resilience Playbook](#8-error-codes-edge-cases--resilience-playbook)

---

## 1. POS Feature Capabilities

Scace's backend exposes a unified retail/counter POS domain built around branch-bound terminals:

| Capability | Description | Backing API Domain |
| --- | --- | --- |
| **Terminal Pairing** | One-time provisioning via 8-character `setupCode` or `setupToken` (`scace_dsetup_*`) exchanging for a long-lived terminal credential (`scace_dev_*`). | `/api/v1/devices/*` |
| **Fast Cashier Lock Screen** | 1-tap 4–12 digit org-unique PIN check-in (with optional `employeeCode`/`staffId` disambiguation) or `badgeCode` scan, yielding `scace_dchk_*`. | `/api/v1/devices/check-in` |
| **Operator Switch & Idle Timeout** | Instant operator switching (auto-marks prior session `SWITCHED`), configurable session TTL (`15–1440m`), and server-enforced idle auto-lock (`0–480m`). | `/api/v1/devices/current`, `/check-out` |
| **Branch Pinning** | Each terminal is locked to one active `Location` (`RETAIL_STORE` or `WAREHOUSE`); `POST /api/v1/orders/pos/checkout` rejects cross-branch attempts (`403`). | `OrganizationGuard`, `OrdersService` |
| **Sellable Catalog & Variants** | Search active items, filter out `TEMPLATE` parents or resolve concrete `VARIANT` SKUs by attribute selections, and inspect packs/pricing options. | `/api/v1/items`, `/api/v1/variants` |
| **Modifiers & Add-Ons** | Fetch effective item add-on groups (`required`, `minSelections`, `maxSelections`, extra charges, linked stock components) and include selections at quote/checkout. | `/api/v1/addons/items/:itemId` |
| **Real-Time Pricing Engine** | Non-mutating POS cart simulation evaluating price books, customer segments, packs, volume/graduated/package tiers, bundles, add-ons, and promo codes. | `/api/v1/pricing/quote`, `/simulate` |
| **Customer Attachment & Quick Add** | Search existing customers or register walk-in/named customers cleanly during checkout, automatically linking segment pricing and receipts. | `/api/v1/customers` |
| **Live Branch Stock Lookup** | Query `onHandQty`, `reservedQty`, available stock, and FEFO/FIFO lots at the terminal's bound branch before selling. | `/api/v1/inventory/balances`, `/lots` |
| **Atomic Cash Checkout** | Validates tendered cash (`>= totalCents`), creates `COMPLETED` POS order, deducts stock balances, records `CustomerPayment`, and generates a `PaymentReceipt` + change calculation. | `POST /api/v1/orders/pos/checkout` |
| **M-Pesa STK Push Checkout** | Reserves branch stock, creates `CONFIRMED` order (`paidAmountCents: 0`), dispatches Safaricom Daraja STK Push, and settles payment + receipt asynchronously via callback or status query. | `POST /api/v1/orders/pos/checkout`, `/api/v1/payments/mpesa/*` |
| **Receipts & Invoices** | Fetch structured receipt snapshots, sanitized printable HTML (`text/html`), and PDF binary streams (`application/pdf`), or issue/collect invoices from orders. | `/api/v1/receipts/*`, `/api/v1/invoices/*` |
| **Shift Attendance (Optional)** | Cashiers can clock into scheduled or unscheduled shifts, toggle breaks, and submit shift handover checklists tied to the check-in session. | `/api/v1/work-shifts/attendance/*` |

---

## 2. Architecture & Security Model

### 2.1 Dual-Runtime Transport Architecture

A single React/TypeScript POS interface talks to an abstract `PosBridge` client contract. At runtime, it selects either the native Tauri IPC bridge or the `@scace/sdk` browser adapter:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     Shared POS Frontend (React / TypeScript)                 │
│  [Pairing Screen] ─▶ [PIN Lock Screen] ─▶ [Cart & Pricing] ─▶ [Cash/M-Pesa]  │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │ PosBridge Interface
               ┌────────────────────────┴────────────────────────┐
               ▼ (Desktop: window.__TAURI_INTERNALS__)           ▼ (Browser)
┌─────────────────────────────────────┐   ┌────────────────────────────────────┐
│      Tauri v2 Rust Backend          │   │           @scace/sdk               │
│ • AppState                          │   │ • createScaceClient({              │
│   ├─ reqwest::Client (HTTPS)        │   │     baseUrl,                       │
│   ├─ RwLock<Option<String>>         │   │     auth: { type: "none" }         │
│   │  └─ holds scace_dchk_* in RAM   │   │   })                               │
│   └─ Keychain (keyring crate)       │   │ • setDeviceCredential(dev, chk?)   │
│      └─ holds scace_dev_* at rest   │   │ • setDeviceCheckInToken(chk)       │
│ • Typed #[tauri::command] handlers  │   │ • sdk.safe(...) result wrapper     │
└──────────────────┬──────────────────┘   └─────────────────┬──────────────────┘
                   │                                        │
                   └────────────────────┬───────────────────┘
                                        │ HTTPS JSON / Binary PDF
                                        │ Authorization: Bearer scace_dev_...
                                        │ X-Device-Checkin-Token: scace_dchk_...
                                        │ X-Location-Id: <bound branchId>
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                          Scace NestJS API (/api/v1)                          │
│  UnifiedAuthGuard ──▶ OrganizationGuard ──▶ POS Domain Controllers           │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Why Rust handles API calls on Desktop:**
- **Keychain Isolation**: The long-lived `scace_dev_*` hardware credential never enters JavaScript memory, `localStorage`, or IndexedDB. Even if a WebView dependency has an XSS bug, raw terminal credentials cannot be exfiltrated.
- **No Browser CORS Restrictions**: Native `reqwest` calls bypass WebView CORS preflight checks entirely and handle binary downloads (like receipt PDFs for silent thermal/OS spooler printing) directly on disk or in native print pipelines.

---

### 2.2 Two-Layer Authentication & Header Contract

Scace's `UnifiedAuthGuard` and `OrganizationGuard` enforce a two-layer credential model for devices:

| Layer | Credential Format | HTTP Header | Lifetime & Storage | What It Proves |
| --- | --- | --- | --- | --- |
| **1. Hardware Terminal** | `scace_dev_<prefix>_<secret>` | `Authorization: Bearer scace_dev_...` | Long-lived until rotated/revoked. Desktop: **OS Keychain** (`keyring`). Browser: client session/storage. | Identifies the physical/registered `POS_TERMINAL`, its `organizationId`, its pinned `locationId`, and `allowedScopes`. |
| **2. Staff Operator** | `scace_dchk_<prefix>_<secret>` | `X-Device-Checkin-Token: scace_dchk_...` | Short-lived (`checkInTtlMinutes`, 15–1440m; idle expiry `idleTimeoutMinutes`, 0–480m). Desktop: **Rust memory only**. Browser: memory/`sessionStorage`. | Attributes every sale, quote, receipt, and audit log entry to the real staff member's `userId`, `memberId`, `staffId`, and org role. |
| **3. Branch Guard (Optional)** | `<locationId>` | `X-Location-Id: <locationId>` *(or `X-Branch-Id`)* | Per-request header matching `device.locationId`. | Server rejects (`403`) if header value differs from the terminal's initialized branch. |

#### Guard Resolution Rules (`UnifiedAuthGuard` + `OrganizationGuard`)

1. If **`Authorization: Bearer scace_dev_...`** is valid and **`X-Device-Checkin-Token`** is omitted:
   - Request authenticates as a **Device Service Principal** (`isServicePrincipal: true`, `principalType: "DEVICE_TERMINAL"`).
   - Routes decorated with `@BypassDeviceCheckInRequirement()` **succeed**:
     - `GET /api/v1/devices/current`
     - `POST /api/v1/devices/check-in`
     - `POST /api/v1/devices/check-out`
   - All other organization routes fail with **`403 Forbidden`**:
     ```json
     {
       "statusCode": 403,
       "code": "DEVICE_CHECKIN_REQUIRED",
       "message": "An active staff user check-in is required on this device before performing actions. Check in via POST /api/v1/devices/check-in and include the X-Device-Checkin-Token header."
     }
     ```
     *(Unless `device.requireUserCheckIn` is explicitly set to `false` by an admin—not recommended for shared retail tills).*

2. If **both `Authorization: Bearer scace_dev_...` and `X-Device-Checkin-Token: scace_dchk_...`** are valid:
   - Request resolves as the **checked-in staff user** (`isServicePrincipal: false`, `userId`, `memberId`, `role`), while retaining terminal metadata (`deviceId`, `deviceLocationId`, `checkInSessionId`).
   - Every valid request touches `deviceCheckInSession.lastActivityAt` (throttled every 30s) and `registeredDevice.lastSeenAt` (throttled every 60s).
   - If the session expired, exceeded `idleTimeoutMinutes`, was `CHECKED_OUT`, `SWITCHED`, or `FORCE_REVOKED`, **`UnifiedAuthGuard` throws `401 Unauthorized`**.

---

### 2.3 Branch Pinning, Role Intersection & Session Expiry

- **Permission Intersection**: Effective permissions for a request on a terminal equal:
  ```text
  effectivePermissions = staffMemberRolePermissions ∩ device.allowedScopes
  ```
  - If `device.allowedScopes` is empty (`[]`), the checked-in operator retains their full organization role permissions.
  - **Best Practice**: Always populate `allowedScopes` on `POS_TERMINAL` devices so even if a manager or admin checks into a shop counter terminal, that terminal can never perform destructive org/admin operations (e.g., billing changes, deleting members, revoking devices).
- **Branch Staff Restriction**: If `device.restrictToBranchStaff === true` and a staff profile has a `locationId` assigned, check-in is blocked (`403`) unless `staff.locationId === device.locationId`.
- **PIN Lockout Protection**:
  - 5 consecutive wrong PIN attempts (`MAX_PIN_ATTEMPTS = 5`) lock that staff member's device credential for **15 minutes** (`PIN_LOCK_MINUTES = 15`).
  - More than 12 failed check-in attempts on the same terminal within 5 minutes triggers a temporary device-level throttle (`403`).

---

### 2.4 Recommended `POS_TERMINAL` `allowedScopes` Preset

When an admin creates a POS terminal (`POST /api/v1/devices`), configure `allowedScopes` using `resource:action` strings from `apps/api/src/auth/permissions.ts`:

```json
[
  "organizationSettings:read",
  "location:read",
  "item:read",
  "pricing:read",
  "pricing:quote",
  "customer:read",
  "customer:create",
  "customer:update",
  "inventory:read",
  "order:read",
  "order:posCheckout",
  "order:cancel",
  "invoice:read",
  "invoice:create",
  "invoice:issue",
  "payment:read",
  "payment:record",
  "payment:reconcile",
  "receipt:read",
  "device:read",
  "device:checkIn",
  "workShift:read",
  "workShift:clockIn",
  "report:read"
]
```

> **Note on Cashier Permissions**: Under Scace's RBAC (`member` role), standard staff already have `item:read`, `location:read`, `inventory:read`, `pricing:read`, `pricing:quote`, `customer:read/create/update`, `order:posCheckout`, `invoice:read/create/issue`, `payment:read/record`, `receipt:read`, `device:checkIn`, and `workShift:clockIn`. Only `owner`/`admin`/`manager` have `order:cancel` and `payment:reconcile` (`POST /payments/mpesa/transactions/:id/query-status`) by default. Grant supervisor override or switch to a manager PIN for cancellations/reconciliation!

---

### 2.5 Environment, CORS & Browser Header Requirements

#### 1. `CORS_ALLOWED_ORIGINS` (`apps/api/.env`)
Configure allowed origins to include both your hosted browser POS URL and Tauri v2 development/production origins:

```env
# Comma-separated origins accepted by Scace API
CORS_ALLOWED_ORIGINS=http://localhost:1420,tauri://localhost,http://tauri.localhost,https://tauri.localhost,https://pos.yourcompany.com
```

#### 2. CORS `allowedHeaders` for Browser POS Clients (`apps/api/src/main.ts`)

> [!IMPORTANT]
> **Critical Deployment Check for Browser POS**: Desktop Rust calls (`reqwest`) do not trigger browser CORS preflight, so `X-Device-Checkin-Token` and `X-Location-Id` work immediately from Tauri Desktop. However, if your **Browser POS** runs on a different origin than the API (for example `https://pos.scace.io` calling `https://api.scace.io`), verify that Fastify CORS `allowedHeaders` in `apps/api/src/main.ts` includes **`X-Device-Checkin-Token`**, **`X-Location-Id`**, and **`X-Branch-Id`** (currently `apps/api/src/main.ts` lists `Authorization`, `X-Organization-Id`, etc., without `X-Device-Checkin-Token`). Add them there (or proxy `/api/*` on the same origin) before deploying cross-origin browser POS mode.

---

## 3. End-to-End POS Lifecycle

```text
  ADMIN PORTAL (Browser/Admin Session)
    │
    ├─ 1. POST /api/v1/devices  { deviceType: "POS_TERMINAL", locationId, allowedScopes }
    │      └─▶ Receives one-time `setupToken` ("scace_dsetup_...") & 8-char `setupCode` ("ABCD-EFGH")
    │
    └─ 2. PUT /api/v1/devices/staff/:staffId/credential  { pin: "4829", badgeCode?: "..." }
           └─▶ Sets staff cashier PIN (4-12 digits, org-unique) and/or badge

  POS TERMINAL (Desktop Rust Backend OR Browser @scace/sdk)
    │
    ├─ 3. Startup Check
    │      ├─ Has stored `scace_dev_*`?
    │      │    ├─ NO  ──▶ Show Terminal Pairing Screen ──▶ POST /api/v1/devices/initialize
    │      │    │                                          Stores `scace_dev_*` + branch metadata
    │      │    └─ YES ──▶ GET /api/v1/devices/current
    │      │                 ├─ `isUserCheckedIn === true`  ──▶ Resume POS Register
    │      │                 └─ `isUserCheckedIn === false` ──▶ Show Staff PIN Lock Screen
    │
    ├─ 4. Staff Check-In (PIN / Badge)
    │      └─ POST /api/v1/devices/check-in  { pin: "4829" }
    │           └─▶ Stores `scace_dchk_*` (Rust RAM on Desktop / SDK instance in Browser)
    │               Unlocks Register UI with `operator.permissions` & `branch`
    │
    ├─ 5. Optional Shift Clock-In
    │      └─ POST /api/v1/work-shifts/attendance/clock-in  { verificationMethod: "KIOSK_PIN", deviceId, ... }
    │
    ├─ 6. Catalog, Modifiers, Stock & Live Cart Pricing
    │      ├─ GET  /api/v1/items?status=ACTIVE&includeTemplates=false
    │      ├─ POST /api/v1/variants/templates/:templateId/resolve   (if template product)
    │      ├─ GET  /api/v1/addons/items/:itemId                     (required/optional modifiers)
    │      ├─ GET  /api/v1/inventory/balances?locationId=<branchId> (live branch availability)
    │      ├─ GET  /api/v1/customers?search=...                     (optional customer attach)
    │      └─ POST /api/v1/pricing/quote { channel: "POS", lines, promoCodes }
    │
    ├─ 7. Checkout & Payment
    │      └─ POST /api/v1/orders/pos/checkout
    │           ├─ paymentMethod: "CASH"
    │           │    └─▶ Instant COMPLETED order + stock deduction + Payment + Receipt + changeGivenCents
    │           └─ paymentMethod: "MPESA"
    │                └─▶ PENDING_MPESA_CONFIRMATION + stock reserved + Daraja STK Push sent
    │                     ├─ Poll GET  /api/v1/payments/mpesa/transactions/:transactionId
    │                     ├─ Fallback POST /api/v1/payments/mpesa/transactions/:id/query-status
    │                     └─ If abandoned unpaid: POST /api/v1/orders/:orderId/cancel (releases stock)
    │
    ├─ 8. Receipt Output
    │      └─ GET /api/v1/receipts/:receiptId/html  OR  /pdf  (print / preview)
    │
    └─ 9. Switch Cashier or End Shift
           ├─ Switch: POST /api/v1/devices/check-in { pin: "<nextPin>" } (marks old session SWITCHED)
           └─ Lock:   POST /api/v1/devices/check-out { reason: "END_OF_SHIFT" } (clears scace_dchk_*)
```

---

## 4. Desktop Implementation: Tauri v2 Rust Backend

On Desktop, the React UI must **never** call `api.scace.io` directly for POS operations. All requests flow through Rust commands (`src-tauri/src/`).

### 4.1 Rust Dependencies (`Cargo.toml`)

```toml
[package]
name = "scace-pos"
version = "0.1.0"
edition = "2021"

[dependencies]
tauri = { version = "2", features = [] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["sync"] }
reqwest = { version = "0.12", default-features = false, features = ["json", "rustls-tls"] }
keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }
machine-uid = "0.5"
```

> **OS Keychain Notes**:
> - **macOS**: Uses Keychain Services (`apple-native`).
> - **Windows**: Uses Windows Credential Manager (`windows-native`).
> - **Linux**: Uses Secret Service D-Bus (`gnome-keyring` / `kwallet` via `sync-secret-service`). Ensure `libsecret-1-dev` / Secret Service daemon is present on Linux POS hosts.

---

### 4.2 Tauri v2 Capabilities & IPC Permissions

In Tauri v2 (`src-tauri/capabilities/default.json`), keep WebView permissions minimal (`core:default` only—no `shell:allow-open` or `http:default` needed since Rust owns `reqwest`):

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Default capability for Scace POS WebView (Rust-backed API)",
  "windows": ["main"],
  "permissions": [
    "core:default"
  ]
}
```

---

### 4.3 Shared State, Keychain Storage & Error Envelope

Create `src-tauri/src/pos_client.rs` to encapsulate OS keychain access (`scace_dev_*` + base URL), in-memory check-in token state (`scace_dchk_*`), branch pinning (`X-Location-Id`), and standardized Scace error forwarding:

```rust
use keyring::Entry;
use reqwest::{header, Client, Method, Response, StatusCode};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::RwLock;

const KEYRING_SERVICE: &str = "io.scace.pos.terminal";
const KEYRING_CREDENTIAL_KEY: &str = "device_credential";
const KEYRING_BASE_URL_KEY: &str = "api_base_url";
const KEYRING_LOCATION_KEY: &str = "bound_location_id";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScaceApiErrorPayload {
    pub status_code: u16,
    pub code: String,
    pub message: String,
    pub request_id: Option<String>,
    pub issues: Option<Value>,
}

pub struct PosState {
    pub http: Client,
    /// Configured Scace API origin, e.g. "https://api.scace.io"
    pub api_base_url: RwLock<String>,
    /// Long-lived terminal token ("scace_dev_..."), mirrored from OS keychain
    pub device_credential: RwLock<Option<String>>,
    /// Bound branch ID ("loc_..."), sent via X-Location-Id when present
    pub bound_location_id: RwLock<Option<String>>,
    /// Short-lived staff check-in token ("scace_dchk_..."), memory-only!
    pub checkin_token: RwLock<Option<String>>,
}

impl PosState {
    pub fn new(default_base_url: &str) -> Self {
        let saved_url = read_keyring(KEYRING_BASE_URL_KEY)
            .unwrap_or_else(|| default_base_url.trim_end_matches('/').to_string());
        let saved_cred = read_keyring(KEYRING_CREDENTIAL_KEY);
        let saved_loc = read_keyring(KEYRING_LOCATION_KEY);

        let http = Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .user_agent(concat!("ScacePOS-Tauri/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("failed to build reqwest client");

        Self {
            http,
            api_base_url: RwLock::new(saved_url),
            device_credential: RwLock::new(saved_cred),
            bound_location_id: RwLock::new(saved_loc),
            checkin_token: RwLock::new(None),
        }
    }

    pub async fn persist_pairing(
        &self,
        base_url: &str,
        credential: &str,
        location_id: Option<&str>,
    ) -> Result<(), ScaceApiErrorPayload> {
        let normalized_url = base_url.trim().trim_end_matches('/').to_string();
        write_keyring(KEYRING_BASE_URL_KEY, &normalized_url)?;
        write_keyring(KEYRING_CREDENTIAL_KEY, credential)?;

        if let Some(loc) = location_id {
            write_keyring(KEYRING_LOCATION_KEY, loc)?;
            *self.bound_location_id.write().await = Some(loc.to_string());
        }

        *self.api_base_url.write().await = normalized_url;
        *self.device_credential.write().await = Some(credential.to_string());
        *self.checkin_token.write().await = None;
        Ok(())
    }

    pub async fn clear_pairing(&self) -> Result<(), ScaceApiErrorPayload> {
        delete_keyring(KEYRING_CREDENTIAL_KEY);
        delete_keyring(KEYRING_LOCATION_KEY);
        *self.device_credential.write().await = None;
        *self.bound_location_id.write().await = None;
        *self.checkin_token.write().await = None;
        Ok(())
    }

    pub async fn request_json<B: Serialize, T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: Option<&B>,
        require_device_auth: bool,
    ) -> Result<T, ScaceApiErrorPayload> {
        let response = self.send_raw(method, path, body, require_device_auth).await?;
        let status = response.status();

        if status.is_success() {
            return response.json::<T>().await.map_err(|e| ScaceApiErrorPayload {
                status_code: status.as_u16(),
                code: "PARSE_ERROR".into(),
                message: format!("Failed to parse API response: {e}"),
                request_id: None,
                issues: None,
            });
        }

        Err(self.handle_error_response(response).await)
    }

    pub async fn request_bytes(
        &self,
        path: &str,
    ) -> Result<Vec<u8>, ScaceApiErrorPayload> {
        let response = self
            .send_raw::<Value>(Method::GET, path, None, true)
            .await?;
        let status = response.status();
        if status.is_success() {
            let bytes = response.bytes().await.map_err(|e| ScaceApiErrorPayload {
                status_code: status.as_u16(),
                code: "STREAM_ERROR".into(),
                message: format!("Failed to read binary response: {e}"),
                request_id: None,
                issues: None,
            })?;
            return Ok(bytes.to_vec());
        }
        Err(self.handle_error_response(response).await)
    }

    pub async fn request_text(
        &self,
        path: &str,
    ) -> Result<String, ScaceApiErrorPayload> {
        let response = self
            .send_raw::<Value>(Method::GET, path, None, true)
            .await?;
        let status = response.status();
        if status.is_success() {
            return response.text().await.map_err(|e| ScaceApiErrorPayload {
                status_code: status.as_u16(),
                code: "STREAM_ERROR".into(),
                message: format!("Failed to read text response: {e}"),
                request_id: None,
                issues: None,
            });
        }
        Err(self.handle_error_response(response).await)
    }

    async fn send_raw<B: Serialize>(
        &self,
        method: Method,
        path: &str,
        body: Option<&B>,
        require_device_auth: bool,
    ) -> Result<Response, ScaceApiErrorPayload> {
        let base_url = self.api_base_url.read().await.clone();
        let url = format!("{base_url}{path}");
        let mut req = self.http.request(method, &url);

        if require_device_auth {
            let cred = self
                .device_credential
                .read()
                .await
                .clone()
                .ok_or_else(|| ScaceApiErrorPayload {
                    status_code: 401,
                    code: "DEVICE_NOT_INITIALIZED".into(),
                    message: "Terminal is not paired. Initialize with a setup token first.".into(),
                    request_id: None,
                    issues: None,
                })?;

            req = req.header(header::AUTHORIZATION, format!("Bearer {cred}"));

            if let Some(chk) = self.checkin_token.read().await.as_deref() {
                req = req.header("X-Device-Checkin-Token", chk);
            }
            if let Some(loc_id) = self.bound_location_id.read().await.as_deref() {
                req = req.header("X-Location-Id", loc_id);
            }
        }

        if let Some(payload) = body {
            req = req.json(payload);
        }

        req.send().await.map_err(|e| ScaceApiErrorPayload {
            status_code: 0,
            code: "NETWORK_ERROR".into(),
            message: format!("Scace API request failed: {e}"),
            request_id: None,
            issues: None,
        })
    }

    async fn handle_error_response(&self, response: Response) -> ScaceApiErrorPayload {
        let status = response.status();
        let request_id = response
            .headers()
            .get("x-request-id")
            .and_then(|v| v.to_str().ok())
            .map(String::from);

        let raw_json: Value = response.json().await.unwrap_or_else(|_| Value::Null);
        let code = raw_json
            .get("code")
            .and_then(|v| v.as_str())
            .unwrap_or_else(|| default_code(status))
            .to_string();
        let message = raw_json
            .get("message")
            .and_then(|v| v.as_str())
            .unwrap_or("Unexpected API error.")
            .to_string();
        let issues = raw_json.get("issues").cloned();

        // Automatically drop stale operator token on 401 or check-in-required 403
        if status == StatusCode::UNAUTHORIZED
            || (status == StatusCode::FORBIDDEN && code == "DEVICE_CHECKIN_REQUIRED")
        {
            *self.checkin_token.write().await = None;
        }

        ScaceApiErrorPayload {
            status_code: status.as_u16(),
            code,
            message,
            request_id,
            issues,
        }
    }
}

fn default_code(status: StatusCode) -> &'static str {
    match status.as_u16() {
        400 => "BAD_REQUEST",
        401 => "UNAUTHORIZED",
        403 => "FORBIDDEN",
        404 => "NOT_FOUND",
        409 => "CONFLICT",
        422 => "VALIDATION_ERROR",
        429 => "RATE_LIMIT_EXCEEDED",
        _ => "HTTP_ERROR",
    }
}

fn read_keyring(key: &str) -> Option<String> {
    Entry::new(KEYRING_SERVICE, key).ok()?.get_password().ok()
}

fn write_keyring(key: &str, value: &str) -> Result<(), ScaceApiErrorPayload> {
    Entry::new(KEYRING_SERVICE, key)
        .and_then(|entry| entry.set_password(value))
        .map_err(|e| ScaceApiErrorPayload {
            status_code: 500,
            code: "KEYRING_WRITE_ERROR".into(),
            message: format!("Failed to persist terminal secret in OS keychain: {e}"),
            request_id: None,
            issues: None,
        })
}

fn delete_keyring(key: &str) {
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, key) {
        let _ = entry.delete_credential();
    }
}
```

---

### 4.4 Typed `#[tauri::command]` Handlers

Create `src-tauri/src/commands.rs`. Notice how raw `scace_dev_*` and `scace_dchk_*` tokens are stripped or never returned to the WebView—only sanitized terminal context, operator metadata, catalog data, quotes, orders, M-Pesa transaction state, and receipt bytes/HTML cross the IPC boundary:

```rust
use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::State;

use crate::pos_client::{PosState, ScaceApiErrorPayload};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitPosDeviceInput {
    pub api_base_url: Option<String>,
    pub setup_token: Option<String>,
    pub setup_code: Option<String>,
    pub terminal_name: Option<String>,
    pub app_version: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SanitizedInitResult {
    pub device: Value,
    pub branch: Value,
    pub work_center: Option<Value>,
    pub require_user_check_in: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OperatorCheckInInput {
    pub pin: Option<String>,
    pub badge_code: Option<String>,
    pub employee_code: Option<String>,
    pub staff_id: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SanitizedCheckInResult {
    pub check_in_session: Value,
    pub expires_at: String,
    pub device: Value,
    pub branch: Value,
    pub operator: Value,
}

#[tauri::command]
pub async fn pos_is_paired(state: State<'_, PosState>) -> Result<bool, ScaceApiErrorPayload> {
    Ok(state.device_credential.read().await.is_some())
}

#[tauri::command]
pub async fn pos_unpair_device(state: State<'_, PosState>) -> Result<(), ScaceApiErrorPayload> {
    state.clear_pairing().await
}

#[tauri::command]
pub async fn pos_initialize_device(
    state: State<'_, PosState>,
    input: InitPosDeviceInput,
) -> Result<SanitizedInitResult, ScaceApiErrorPayload> {
    let base_url = match input.api_base_url {
        Some(ref u) if !u.trim().is_empty() => u.trim().trim_end_matches('/').to_string(),
        _ => state.api_base_url.read().await.clone(),
    };
    *state.api_base_url.write().await = base_url.clone();

    let hw_id = machine_uid::get().unwrap_or_else(|_| "tauri-pos-host".to_string());
    let os_ver = format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH);

    let payload = json!({
        "setupToken": input.setup_token,
        "setupCode": input.setup_code,
        "deviceIdentifier": format!("tauri:{hw_id}"),
        "name": input.terminal_name,
        "osVersion": os_ver,
        "appVersion": input.app_version,
    });

    let res: Value = state
        .request_json(Method::POST, "/api/v1/devices/initialize", Some(&payload), false)
        .await?;

    let credential = res
        .get("credential")
        .and_then(|v| v.as_str())
        .ok_or_else(|| ScaceApiErrorPayload {
            status_code: 500,
            code: "MISSING_CREDENTIAL".into(),
            message: "Server did not return a device credential.".into(),
            request_id: None,
            issues: None,
        })?;

    let branch_id = res
        .pointer("/branch/id")
        .and_then(|v| v.as_str());

    // Store raw credential ONLY in OS keychain + Rust state
    state.persist_pairing(&base_url, credential, branch_id).await?;

    Ok(SanitizedInitResult {
        device: res.get("device").cloned().unwrap_or(Value::Null),
        branch: res.get("branch").cloned().unwrap_or(Value::Null),
        work_center: res.get("workCenter").cloned(),
        require_user_check_in: res
            .get("requireUserCheckIn")
            .and_then(|v| v.as_bool())
            .unwrap_or(true),
    })
}

#[tauri::command]
pub async fn pos_get_device_context(
    state: State<'_, PosState>,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json::<Value, Value>(Method::GET, "/api/v1/devices/current", None, true)
        .await
}

#[tauri::command]
pub async fn pos_operator_check_in(
    state: State<'_, PosState>,
    input: OperatorCheckInInput,
) -> Result<SanitizedCheckInResult, ScaceApiErrorPayload> {
    let payload = json!({
        "pin": input.pin,
        "badgeCode": input.badge_code,
        "employeeCode": input.employee_code,
        "staffId": input.staff_id,
    });

    let res: Value = state
        .request_json(Method::POST, "/api/v1/devices/check-in", Some(&payload), true)
        .await?;

    let token = res
        .get("checkInToken")
        .and_then(|v| v.as_str())
        .ok_or_else(|| ScaceApiErrorPayload {
            status_code: 500,
            code: "MISSING_CHECKIN_TOKEN".into(),
            message: "Server did not return a check-in token.".into(),
            request_id: None,
            issues: None,
        })?;

    // Hold scace_dchk_* strictly in Rust memory
    *state.checkin_token.write().await = Some(token.to_string());

    Ok(SanitizedCheckInResult {
        check_in_session: res.get("checkInSession").cloned().unwrap_or(Value::Null),
        expires_at: res
            .get("expiresAt")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string(),
        device: res.get("device").cloned().unwrap_or(Value::Null),
        branch: res.get("branch").cloned().unwrap_or(Value::Null),
        operator: res.get("operator").cloned().unwrap_or(Value::Null),
    })
}

#[tauri::command]
pub async fn pos_operator_check_out(
    state: State<'_, PosState>,
    reason: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let payload = json!({ "reason": reason.unwrap_or_else(|| "USER_CHECKOUT".into()) });
    let res: Value = state
        .request_json(Method::POST, "/api/v1/devices/check-out", Some(&payload), true)
        .await?;
    *state.checkin_token.write().await = None;
    Ok(res)
}

#[tauri::command]
pub async fn pos_list_items(
    state: State<'_, PosState>,
    search: Option<String>,
    cursor: Option<String>,
    limit: Option<u32>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut qs = format!(
        "/api/v1/items?status=ACTIVE&includeTemplates=false&limit={}",
        limit.unwrap_or(50)
    );
    if let Some(s) = search.filter(|s| !s.trim().is_empty()) {
        qs.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    if let Some(c) = cursor.filter(|c| !c.trim().is_empty()) {
        qs.push_str(&format!("&cursor={}", urlencoding::encode(c.trim())));
    }
    state.request_json::<Value, Value>(Method::GET, &qs, None, true).await
}

#[tauri::command]
pub async fn pos_get_item_addons(
    state: State<'_, PosState>,
    item_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/addons/items/{item_id}");
    state.request_json::<Value, Value>(Method::GET, &path, None, true).await
}

#[tauri::command]
pub async fn pos_resolve_variant(
    state: State<'_, PosState>,
    template_id: String,
    attributes: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/variants/templates/{template_id}/resolve");
    let body = json!({ "attributes": attributes });
    state.request_json(Method::POST, &path, Some(&body), true).await
}

#[tauri::command]
pub async fn pos_get_branch_balances(
    state: State<'_, PosState>,
    location_id: String,
    item_id: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = format!("/api/v1/inventory/balances?locationId={location_id}&limit=100");
    if let Some(id) = item_id {
        path.push_str(&format!("&itemId={id}"));
    }
    state.request_json::<Value, Value>(Method::GET, &path, None, true).await
}

#[tauri::command]
pub async fn pos_quote_cart(
    state: State<'_, PosState>,
    quote_request: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(Method::POST, "/api/v1/pricing/quote", Some(&quote_request), true)
        .await
}

#[tauri::command]
pub async fn pos_search_customers(
    state: State<'_, PosState>,
    search: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/customers?status=ACTIVE&limit=25".to_string();
    if let Some(s) = search.filter(|s| !s.trim().is_empty()) {
        path.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    state.request_json::<Value, Value>(Method::GET, &path, None, true).await
}

#[tauri::command]
pub async fn pos_create_customer(
    state: State<'_, PosState>,
    customer_input: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(Method::POST, "/api/v1/customers", Some(&customer_input), true)
        .await
}

#[tauri::command]
pub async fn pos_checkout(
    state: State<'_, PosState>,
    checkout_input: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::POST,
            "/api/v1/orders/pos/checkout",
            Some(&checkout_input),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_get_mpesa_transaction(
    state: State<'_, PosState>,
    transaction_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/payments/mpesa/transactions/{transaction_id}");
    state.request_json::<Value, Value>(Method::GET, &path, None, true).await
}

#[tauri::command]
pub async fn pos_query_mpesa_status(
    state: State<'_, PosState>,
    transaction_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/payments/mpesa/transactions/{transaction_id}/query-status");
    state
        .request_json::<Value, Value>(Method::POST, &path, Some(&json!({})), true)
        .await
}

#[tauri::command]
pub async fn pos_cancel_order(
    state: State<'_, PosState>,
    order_id: String,
    reason: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/orders/{order_id}/cancel");
    let body = json!({ "reason": reason });
    state.request_json(Method::POST, &path, Some(&body), true).await
}

#[tauri::command]
pub async fn pos_get_receipt_html(
    state: State<'_, PosState>,
    receipt_id: String,
) -> Result<String, ScaceApiErrorPayload> {
    let path = format!("/api/v1/receipts/{receipt_id}/html");
    state.request_text(&path).await
}

#[tauri::command]
pub async fn pos_get_receipt_pdf(
    state: State<'_, PosState>,
    receipt_id: String,
) -> Result<Vec<u8>, ScaceApiErrorPayload> {
    let path = format!("/api/v1/receipts/{receipt_id}/pdf");
    state.request_bytes(&path).await
}
```

*(Add `urlencoding = "2"` to `Cargo.toml` or percent-encode query parameters before building the URL).*

---

### 4.5 Tauri Application Wiring (`lib.rs`)

Register `PosState` and all POS commands inside `src-tauri/src/lib.rs`:

```rust
mod commands;
mod pos_client;

use pos_client::PosState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let default_api_url = option_env!("SCACE_API_URL").unwrap_or("https://api.scace.io");

    tauri::Builder::default()
        .manage(PosState::new(default_api_url))
        .invoke_handler(tauri::generate_handler![
            commands::pos_is_paired,
            commands::pos_unpair_device,
            commands::pos_initialize_device,
            commands::pos_get_device_context,
            commands::pos_operator_check_in,
            commands::pos_operator_check_out,
            commands::pos_list_items,
            commands::pos_get_item_addons,
            commands::pos_resolve_variant,
            commands::pos_get_branch_balances,
            commands::pos_quote_cart,
            commands::pos_search_customers,
            commands::pos_create_customer,
            commands::pos_checkout,
            commands::pos_get_mpesa_transaction,
            commands::pos_query_mpesa_status,
            commands::pos_cancel_order,
            commands::pos_get_receipt_html,
            commands::pos_get_receipt_pdf,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Scace POS Tauri application");
}
```

---

## 5. Browser Implementation: `@scace/sdk`

When running in a standard browser tab (outside Tauri), the UI calls Scace directly via `@scace/sdk`, using the exact same hardware setup token and PIN check-in sequence.

### 5.1 Client Initialization & Credential Binding

`@scace/sdk` has first-class device authentication helpers (`createScaceClient`, `setDeviceCredential`, `setDeviceCheckInToken`, and `sdk.safe`):

```ts
import { createScaceClient, isScaceApiError } from "@scace/sdk";

export const sdk = createScaceClient({
  baseUrl: import.meta.env.VITE_SCACE_API_URL ?? "https://api.scace.io",
  auth: { type: "none" },
  timeoutMs: 30_000,
  onError: (err) => {
    // Auto-clear expired/idle staff session token so UI returns to PIN screen
    if (
      err.statusCode === 401 ||
      (err.statusCode === 403 && err.code === "DEVICE_CHECKIN_REQUIRED")
    ) {
      sdk.setDeviceCheckInToken(undefined);
      sessionStorage.removeItem("scace_pos_checkin_token");
    }
  },
});

// Restore credentials on page reload
export function restoreBrowserDeviceAuth(): boolean {
  const credential = localStorage.getItem("scace_pos_device_credential");
  if (!credential) return false;

  const checkInToken = sessionStorage.getItem("scace_pos_checkin_token") ?? undefined;
  sdk.setDeviceCredential(credential, checkInToken);
  return true;
}
```

---

### 5.2 End-to-End SDK Workflow Snippets

#### 1. Pair Browser Terminal via Setup Code / Setup Token
```ts
export async function pairBrowserTerminal(params: {
  setupCode?: string;
  setupToken?: string;
  terminalName?: string;
}) {
  let hardwareId = localStorage.getItem("scace_pos_browser_hw_id");
  if (!hardwareId) {
    hardwareId = `browser:${crypto.randomUUID()}`;
    localStorage.setItem("scace_pos_browser_hw_id", hardwareId);
  }

  const res = await sdk.devices.initialize({
    setupCode: params.setupCode,
    setupToken: params.setupToken,
    deviceIdentifier: hardwareId,
    name: params.terminalName,
    osVersion: navigator.userAgent.slice(0, 80),
    appVersion: import.meta.env.VITE_APP_VERSION ?? "1.0.0",
  });

  // Store scace_dev_* and bind onto SDK
  localStorage.setItem("scace_pos_device_credential", res.credential);
  sdk.setDeviceCredential(res.credential);

  return res;
}
```

#### 2. Recover Context & Operator PIN Check-In / Check-Out
```ts
export async function getBrowserDeviceContext() {
  return sdk.devices.getCurrentContext();
}

export async function browserOperatorCheckIn(pinOrBadge: {
  pin?: string;
  badgeCode?: string;
  employeeCode?: string;
}) {
  const res = await sdk.devices.checkIn(pinOrBadge);
  sessionStorage.setItem("scace_pos_checkin_token", res.checkInToken);
  sdk.setDeviceCheckInToken(res.checkInToken);
  return res;
}

export async function browserOperatorCheckOut(reason = "END_OF_SHIFT") {
  const res = await sdk.devices.checkOut({ reason });
  sessionStorage.removeItem("scace_pos_checkin_token");
  sdk.setDeviceCheckInToken(undefined);
  return res;
}
```

#### 3. Catalog, Add-Ons, Stock, Quote & POS Checkout (`CASH` or `MPESA`)
```ts
// 1. Load sellable items (excludes template parents)
const catalog = await sdk.items.listItems({
  status: "ACTIVE",
  includeTemplates: false,
  search: query,
  limit: 50,
});

// 2. Fetch required/optional modifiers for a selected item
const addons = await sdk.addons.getItemAddons(itemId);

// 3. Verify stock at the terminal's bound branch
const stock = await sdk.inventory.listBalances({
  locationId: branchId,
  itemId,
});

// 4. Live non-mutating POS cart quote
const quote = await sdk.pricing.calculateQuote({
  direction: "SALES",
  channel: "POS",
  customerSegment: selectedCustomer?.customerSegment ?? null,
  promoCodes,
  lines: cartLines,
});

// 5a. Cash Checkout
const cashResult = await sdk.safe(
  sdk.orders.posCheckout({
    locationId: branchId,
    customerId: selectedCustomer?.id ?? null,
    paymentMethod: "CASH",
    cashTenderedCents: tenderedCents,
    promoCodes,
    lines: cartLines,
  }),
);

// 5b. M-Pesa STK Push Checkout + Poll
const mpesaCheckout = await sdk.orders.posCheckout({
  locationId: branchId,
  customerId: selectedCustomer?.id ?? null,
  paymentMethod: "MPESA",
  mpesaPhoneNumber: "254712345678",
  promoCodes,
  lines: cartLines,
});

if (mpesaCheckout.checkoutStatus === "PENDING_MPESA_CONFIRMATION") {
  const txId = mpesaCheckout.transaction.id;
  // Poll GET /api/v1/payments/mpesa/transactions/:txId every 2-3s
  const tx = await sdk.mpesa.getTransaction(txId);
  // If user confirmed PIN on phone but callback was delayed:
  // await sdk.mpesa.queryStatus(txId);
}

// 6. Fetch printable receipt HTML or PDF binary
const receiptHtml = await sdk.receipts.getReceiptHtml(receiptId);
const receiptPdf = await sdk.receipts.getReceiptPdf(receiptId); // SdkBinaryResponse
```

---

### 5.3 Browser Persistence & Shared Kiosk Hygiene

- **Device Credential (`scace_dev_*`)**: Persist in `localStorage` only on dedicated store browser kiosks (`scace_pos_device_credential`) paired with a stable generated `deviceIdentifier` (`browser:<uuid>`). Always call `sdk.setDeviceCredential(...)` on app mount.
- **Check-In Token (`scace_dchk_*`)**: Keep in memory or `sessionStorage` so closing the tab clears the operator session and forces the next cashier to enter their PIN.
- **CSP & XSS Hygiene**: Because browser POS holds credentials inside Web Storage / JS heap, enforce strict Content Security Policy headers and avoid `dangerouslySetInnerHTML` except inside sandboxed print iframes for receipt HTML (`GET /api/v1/receipts/:receiptId/html` already returns `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'`).

---

## 6. Unified Frontend Bridge Pattern

Keep all React components runtime-agnostic using a small detection wrapper:

```ts
import { invoke } from "@tauri-apps/api/core";
import { sdk } from "./browserSdk";

export const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const posBridge = {
  isPaired: async (): Promise<boolean> =>
    isTauriRuntime()
      ? invoke<boolean>("pos_is_paired")
      : Boolean(localStorage.getItem("scace_pos_device_credential")),

  initializeDevice: (input: {
    apiBaseUrl?: string;
    setupCode?: string;
    setupToken?: string;
    terminalName?: string;
  }) =>
    isTauriRuntime()
      ? invoke("pos_initialize_device", { input })
      : sdk.devices
          .initialize({
            setupCode: input.setupCode,
            setupToken: input.setupToken,
            deviceIdentifier: getOrCreateBrowserHwId(),
            name: input.terminalName,
          })
          .then((res) => {
            localStorage.setItem("scace_pos_device_credential", res.credential);
            sdk.setDeviceCredential(res.credential);
            return res;
          }),

  getDeviceContext: () =>
    isTauriRuntime()
      ? invoke("pos_get_device_context")
      : sdk.devices.getCurrentContext(),

  checkIn: (input: { pin?: string; badgeCode?: string; employeeCode?: string }) =>
    isTauriRuntime()
      ? invoke("pos_operator_check_in", { input })
      : sdk.devices.checkIn(input).then((res) => {
          sessionStorage.setItem("scace_pos_checkin_token", res.checkInToken);
          sdk.setDeviceCheckInToken(res.checkInToken);
          return res;
        }),

  checkOut: (reason?: string) =>
    isTauriRuntime()
      ? invoke("pos_operator_check_out", { reason })
      : sdk.devices.checkOut({ reason }).then((res) => {
          sessionStorage.removeItem("scace_pos_checkin_token");
          sdk.setDeviceCheckInToken(undefined);
          return res;
        }),

  quoteCart: (quoteRequest: unknown) =>
    isTauriRuntime()
      ? invoke("pos_quote_cart", { quoteRequest })
      : sdk.pricing.calculateQuote(quoteRequest as never),

  checkout: (checkoutInput: unknown) =>
    isTauriRuntime()
      ? invoke("pos_checkout", { checkoutInput })
      : sdk.orders.posCheckout(checkoutInput as never),
};
```

---

## 7. Complete POS API Route Reference

All organization routes require `Authorization: Bearer scace_dev_...` and (unless marked **Bypass Check-In**) `X-Device-Checkin-Token: scace_dchk_...`. Optional `X-Location-Id: <branchId>` must match the device's bound `locationId`.

### 7.1 Device Provisioning & Setup Tokens (Admin Portal)

These routes are called by an admin/manager (user session or PAT) from the admin dashboard to register terminals and issue setup credentials.

| Method | Path | Permission | `@scace/sdk` Method | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/devices` | `device:create` | `sdk.devices.createDevice(body)` | Register terminal + mint initial `setupToken` & `setupCode` |
| `GET` | `/api/v1/devices` | `device:read` | `sdk.devices.listDevices(query)` | List registered devices (`deviceType`, `status`, `locationId`, `search`) |
| `GET` | `/api/v1/devices/:deviceId` | `device:read` | `sdk.devices.getDevice(deviceId)` | Fetch terminal details & active check-in session |
| `PATCH` | `/api/v1/devices/:deviceId` | `device:update` | `sdk.devices.updateDevice(deviceId, body)` | Update branch, `allowedScopes`, timeouts, or `ACTIVE`/`SUSPENDED` status |
| `POST` | `/api/v1/devices/:deviceId/setup-token` | `device:create` | `sdk.devices.issueSetupToken(deviceId, body)` | Revoke prior unused setup tokens and mint fresh `setupToken` + `setupCode` |
| `POST` | `/api/v1/devices/:deviceId/force-checkout` | `device:manageCheckIns` | `sdk.devices.forceCheckOut(deviceId, body)` | Force-terminate active operator check-in on terminal |
| `GET` | `/api/v1/devices/:deviceId/activity` | `device:read` | `sdk.devices.listActivity(deviceId, query)` | View recent check-in sessions and audit events |
| `POST` | `/api/v1/devices/:deviceId/revoke` | `device:revoke` | `sdk.devices.revokeDevicePost(deviceId, body)` | Permanently revoke terminal credential & active sessions |
| `DELETE` | `/api/v1/devices/:deviceId` | `device:revoke` | `sdk.devices.revokeDeviceDelete(deviceId)` | Permanently revoke terminal credential |

**`POST /api/v1/devices` Request Schema:**
```json
{
  "name": "Front Counter Till #1",
  "deviceCode": "POS-01",
  "deviceType": "POS_TERMINAL",
  "locationId": "loc_branch_01",
  "workCenterId": null,
  "allowedScopes": ["order:posCheckout", "pricing:quote", "item:read", "..."],
  "requireUserCheckIn": true,
  "restrictToBranchStaff": false,
  "checkInTtlMinutes": 720,
  "idleTimeoutMinutes": 30,
  "setupExpiresInMinutes": 60,
  "ipAllowlist": []
}
```
- `deviceType`: `"ANDROID" | "POS_TERMINAL" | "PRODUCTION_KIOSK" | "SCANNER" | "SYSTEM_AGENT"`
- `checkInTtlMinutes`: `15..1440` (default `720`)
- `idleTimeoutMinutes`: `0..480` (default `30`; `0` disables idle timeout)
- `setupExpiresInMinutes`: `5..1440` (default `15`)

**`POST /api/v1/devices` Response:**
```json
{
  "device": { "id": "dev_...", "deviceCode": "POS-01", "status": "PENDING_INITIALIZATION", "locationId": "loc_branch_01" },
  "setupCode": "ABCD-EFGH",
  "setupToken": "scace_dsetup_...",
  "setupExpiresAt": "2026-12-10T10:00:00.000Z",
  "warning": "Provide this setup code or setup token to the branch device once..."
}
```

---

### 7.2 Terminal Initialization, Context & Staff PIN Check-In/Out

| Method | Path | Auth & Guard | `@scace/sdk` Method | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/devices/initialize` | **Public (`@AllowAnonymous`)** | `sdk.devices.initialize(body)` | Exchange one-time `setupToken` or `setupCode` for permanent `scace_dev_*` |
| `GET` | `/api/v1/devices/current` | Device Auth (**Bypass Check-In**) | `sdk.devices.getCurrentContext()` | Recover bound branch, device settings & active operator session |
| `POST` | `/api/v1/devices/check-in` | Device Auth (**Bypass Check-In**) | `sdk.devices.checkIn(body)` | Authenticate cashier via PIN or badge -> returns `scace_dchk_*` |
| `POST` | `/api/v1/devices/check-out` | Device Auth (**Bypass Check-In**) | `sdk.devices.checkOut(body)` | End active cashier session (`CHECKED_OUT`) |

#### `POST /api/v1/devices/initialize`
- **Request**: Provide either `setupToken` (`scace_dsetup_...`) or `setupCode` (case/hyphen insensitive, 4–32 chars), plus `deviceIdentifier` (2–160 chars, unique per org + `deviceType`). Optional `name`, `osVersion`, `appVersion`, `metadata`.
- **Response (`201`)**:
  ```json
  {
    "device": { "id": "dev_...", "deviceCode": "POS-01", "deviceType": "POS_TERMINAL", "status": "ACTIVE", "allowedScopes": ["..."] },
    "credential": "scace_dev_xxxxxxxxxx_yyyyyyyyyyyyyyyy",
    "credentialPrefix": "scace_dev_xxxxxxxxxx",
    "branch": { "id": "loc_...", "code": "MAIN", "name": "Nairobi Flagship", "type": "RETAIL_STORE" },
    "workCenter": null,
    "requireUserCheckIn": true,
    "warning": "Store this device credential securely on the branch terminal; it will not be shown again."
  }
  ```

#### `POST /api/v1/devices/check-in`
- **Request**: `{ "pin": "4829" }` or `{ "badgeCode": "BADGE-9901" }` (optional `employeeCode` or `staffId` if disambiguating, or `deviceId` when initiated remotely by a manager).
- **Behavior**:
  - Automatically marks any prior `ACTIVE` session on that device as `SWITCHED` (`checkOutReason: "OPERATOR_SWITCH"`).
  - Resets `failedAttempts` and `lockedUntil` upon success.
- **Response (`201`)**:
  ```json
  {
    "checkInSession": {
      "id": "dchk_...",
      "deviceId": "dev_...",
      "staffId": "stf_...",
      "memberId": "mem_...",
      "userId": "usr_...",
      "locationId": "loc_...",
      "checkInMethod": "PIN",
      "status": "ACTIVE",
      "checkedInAt": "2026-12-10T08:30:00.000Z",
      "expiresAt": "2026-12-10T20:30:00.000Z"
    },
    "checkInToken": "scace_dchk_xxxxxxxxxx_yyyyyyyyyyyyyyyy",
    "expiresAt": "2026-12-10T20:30:00.000Z",
    "device": { "id": "dev_...", "deviceCode": "POS-01" },
    "branch": { "id": "loc_...", "code": "MAIN", "name": "Nairobi Flagship" },
    "workCenter": null,
    "operator": {
      "userId": "usr_...",
      "email": "jane@company.com",
      "name": "Jane Doe",
      "memberId": "mem_...",
      "role": "member",
      "staffId": "stf_...",
      "employeeCode": "EMP-014",
      "displayName": "Jane Doe",
      "jobTitle": "Cashier",
      "permissions": {
        "order": ["read", "posCheckout"],
        "pricing": ["read", "quote"],
        "receipt": ["read"]
      }
    }
  }
  ```

---

### 7.3 Staff PIN & Badge Management

| Method | Path | Permission / Guard | `@scace/sdk` Method | Purpose |
| --- | --- | --- | --- | --- |
| `PUT` | `/api/v1/devices/staff/:staffId/credential` | Self or `owner`/`admin`/`manager` | `sdk.devices.setStaffCredential(staffId, body)` | Set/update staff 4–12 digit `pin`, `badgeCode`, `clearBadge`, `isActive` |
| `DELETE` | `/api/v1/devices/staff/:staffId/credential` | `device:manageCheckIns` | `sdk.devices.revokeStaffCredential(staffId)` | Revoke PIN/badge and force-close active check-ins for staff |

---

### 7.4 Branch, Catalog, Variants & Add-Ons

| Method | Path | Permission | `@scace/sdk` Method | Key Query / Body Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/locations/:locationId` | `location:read` | `sdk.locations.getLocation(locationId)` | Fetch branch address, phone, timezone for receipt header/display |
| `GET` | `/api/v1/items` | `item:read` | `sdk.items.listItems(query)` | Filter `status=ACTIVE`, `includeTemplates=false`, `type`, `parentItemId`, `tag`, `search`, `limit`, `cursor` |
| `GET` | `/api/v1/items/:itemId` | `item:read` | `sdk.items.getItem(itemId)` | Full item detail (`variantKind`: `STANDARD` \| `TEMPLATE` \| `VARIANT`) |
| `GET` | `/api/v1/variants/options` | `item:read` | `sdk.variants.listOptions(query)` | Org-level variant attributes (e.g. Size, Color) |
| `GET` | `/api/v1/variants/templates` | `item:read` | `sdk.variants.listTemplates(query)` | List product templates for guided variant pickers |
| `GET` | `/api/v1/variants/templates/:templateId` | `item:read` | `sdk.variants.getTemplate(templateId)` | Template options & concrete variant list |
| `POST` | `/api/v1/variants/templates/:templateId/resolve` | `item:read` | `sdk.variants.resolveByAttributes(templateId, body)` | Resolve `{ attributes: [{ optionCode, valueCode }] }` -> concrete variant `itemId` |
| `GET` | `/api/v1/variants/:variantId` | `item:read` | `sdk.variants.getVariant(variantId)` | Concrete variant SKU + pricing override details |
| `GET` | `/api/v1/addons/groups` | `item:read` | `sdk.addons.listGroups(query)` | List reusable add-on modifier groups |
| `GET` | `/api/v1/addons/items/:itemId` | `item:read` | `sdk.addons.getItemAddons(itemId, query)` | Effective modifier groups/options attached to an item (or inherited by variant) |

> **Important Rule**: `POST /api/v1/orders/pos/checkout` rejects any cart line whose `itemId` has `variantKind === "TEMPLATE"` with `400 Bad Request`. Always resolve templates to a concrete `VARIANT` `itemId` before checkout.

---

### 7.5 Inventory Stock Visibility

| Method | Path | Permission | `@scace/sdk` Method | Key Query Parameters |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/inventory/balances` | `inventory:read` | `sdk.inventory.listBalances(query)` | `locationId`, `itemId`, `belowReorderPoint`, `search`, `limit`, `cursor` |
| `GET` | `/api/v1/inventory/lots` | `inventory:read` | `sdk.inventory.listLots(query)` | `locationId`, `itemId`, `status`, `lotNumber`, `limit`, `cursor` |
| `POST` | `/api/v1/inventory/lots/suggest` | `inventory:read` | `sdk.inventory.suggestLots(body)` | Suggest FEFO/FIFO lots for a branch & quantity |

---

### 7.6 Pricing Engine & Live Cart Quotes

| Method | Path | Permission | `@scace/sdk` Method | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/pricing/quote` | `pricing:quote` | `sdk.pricing.calculateQuote(body)` | Authoritative live POS cart calculation (non-mutating) |
| `POST` | `/api/v1/pricing/simulate` | `pricing:quote` | `sdk.pricing.simulateQuote(body)` | Alias of `quote` for interactive promo/tier previews |
| `GET` | `/api/v1/pricing/items/:itemId/options` | `pricing:read` | `sdk.pricing.getItemPricingOptions(itemId)` | Fetch available packs, bundles, and service plans for an item |
| `GET` | `/api/v1/pricing/price-books` | `pricing:read` | `sdk.pricing.listPriceBooks(query)` | List sales price books (`direction=SALES`, `isActive=true`) |
| `GET` | `/api/v1/pricing/discounts` | `pricing:read` | `sdk.pricing.listDiscountRules(query)` | List active discount / promo rules (`isActive=true`, `promoCode`) |

**`POST /api/v1/pricing/quote` Request Payload:**
```json
{
  "direction": "SALES",
  "channel": "POS",
  "currency": "KES",
  "priceBookId": null,
  "customerSegment": "RETAIL",
  "promoCodes": ["WELCOME10"],
  "lines": [
    {
      "itemId": "itm_latte_med",
      "quantity": 2,
      "packId": null,
      "overrideUnitPriceCents": null,
      "addonSelections": [
        { "addonGroupId": "grp_milk", "addonOptionId": "opt_oat", "quantity": 1 }
      ]
    }
  ]
}
```

---

### 7.7 Customers

| Method | Path | Permission | `@scace/sdk` Method | Key Query / Body Fields |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/customers` | `customer:read` | `sdk.customers.listCustomers(query)` | `search` (name/phone/email/code), `status=ACTIVE`, `type`, `customerSegment`, `limit`, `cursor` |
| `GET` | `/api/v1/customers/:customerId` | `customer:read` | `sdk.customers.getCustomer(customerId)` | Fetch customer details & phone number for M-Pesa STK fallback |
| `POST` | `/api/v1/customers` | `customer:create` | `sdk.customers.createCustomer(body)` | `{ name, type?, phone?, email?, taxId?, customerSegment?, code? }` |
| `PATCH` | `/api/v1/customers/:customerId` | `customer:update` | `sdk.customers.updateCustomer(customerId, body)` | Update phone/email/segment details |

---

### 7.8 POS Sales Checkout (`CASH` & `MPESA`) & Order Lifecycle

| Method | Path | Permission | `@scace/sdk` Method | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/orders/pos/checkout` | `order:posCheckout` | `sdk.orders.posCheckout(body)` | Execute POS checkout (`CASH` instant complete, or `MPESA` STK Push) |
| `GET` | `/api/v1/orders` | `order:read` | `sdk.orders.listOrders(query)` | List branch orders (`channel=POS`, `status`, `locationId`, `customerId`, `search`, `limit`, `cursor`) |
| `GET` | `/api/v1/orders/:orderId` | `order:read` | `sdk.orders.getOrder(orderId)` | Poll order status/payments/lines/receipts |
| `POST` | `/api/v1/orders/:orderId/payments/mpesa/stk-push` | `payment:record` | `sdk.orders.initiateOrderMpesaStkPush(orderId, body)` | Re-send or split M-Pesa STK push for an unpaid `CONFIRMED` order |
| `POST` | `/api/v1/orders/:orderId/cancel` | `order:cancel` | `sdk.orders.cancelB2bOrder(orderId, body)` | Cancel an unpaid `DRAFT` or `CONFIRMED` order (`paidAmountCents === 0`) and release reserved stock |
| `POST` | `/api/v1/orders/:orderId/invoices` | `invoice:create` | `sdk.orders.createInvoiceFromOrder(orderId, body)` | Generate a formal `SalesInvoice` linked to an order |

#### `POST /api/v1/orders/pos/checkout` Request Schema

```json
{
  "orderNumber": "POS-20261210-001",
  "locationId": "loc_branch_01",
  "customerId": "cus_123",
  "priceBookId": null,
  "promoCodes": ["WELCOME10"],
  "currency": "KES",
  "taxCents": 0,
  "paymentMethod": "CASH",
  "cashTenderedCents": 200000,
  "mpesaPhoneNumber": null,
  "mpesaAccountReference": null,
  "mpesaTransactionDesc": null,
  "reference": "DRAWER-1",
  "notes": "No sugar",
  "lines": [
    {
      "itemId": "itm_123",
      "quantity": 2,
      "packId": null,
      "servicePlanId": null,
      "overrideUnitPriceCents": null,
      "description": "Custom line label",
      "addonSelections": [
        { "addonGroupId": "grp_1", "addonOptionId": "opt_1", "quantity": 1 }
      ]
    }
  ]
}
```

- **Branch Lock Validation**: If the request uses a device credential bound to `deviceLocationId`, `input.locationId` **must equal** `deviceLocationId`; mismatches fail with `403 Forbidden`.
- **`CASH` Checkout (`201`)**:
  - `paymentMethod` defaults to `"CASH"` if omitted; `cashTenderedCents` defaults to `totalCents` if omitted, or fails (`400`) if `< totalCents`.
  - Returns `{ order, payment, receipt }` where `order.status === "COMPLETED"`, `payment.changeGivenCents === cashTenderedCents - totalCents`, and `receipt.id` is immediately ready for printing.
- **`MPESA` Checkout (`201`)**:
  - Requires `mpesaPhoneNumber` (or `customer.phone` on the attached `customerId`), normalized to Kenyan `2547XXXXXXXX` / `2541XXXXXXXX` format.
  - Reserves stock, creates `order` in `CONFIRMED` (`paidAmountCents: 0`), dispatches Daraja STK Push, and returns:
    ```json
    {
      "checkoutStatus": "PENDING_MPESA_CONFIRMATION",
      "order": { "id": "ord_...", "orderNumber": "POS-...", "status": "CONFIRMED", "totalCents": 150000 },
      "transaction": {
        "id": "ptx_...",
        "transactionNumber": "TXN-...",
        "status": "PENDING",
        "checkoutRequestId": "ws_CO_...",
        "amountCents": 150000,
        "phoneNumber": "254712345678",
        "expiresAt": "..."
      },
      "stkResponse": { "merchantRequestId": "...", "checkoutRequestId": "...", "responseCode": "0", "customerMessage": "Success. Request accepted for processing", "simulated": false }
    }
    ```
  - If Daraja rejects STK initiation synchronously, Scace automatically releases the stock reservation and marks the order `CANCELLED`.

---

### 7.9 M-Pesa STK Push Polling, Status Query & Simulator

| Method | Path | Permission | `@scace/sdk` Method | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/payments/mpesa/transactions/:transactionId` | `payment:read` | `sdk.mpesa.getTransaction(transactionId)` | Poll transaction (`status`: `PENDING` \| `SUCCEEDED` \| `FAILED` \| `CANCELLED` \| `EXPIRED`); includes `customerPayment.receipt` once settled |
| `GET` | `/api/v1/payments/mpesa/transactions` | `payment:read` | `sdk.mpesa.listTransactions(query)` | List branch/order M-Pesa transactions (`orderId`, `status`, `flow`, `search`) |
| `POST` | `/api/v1/payments/mpesa/transactions/:transactionId/query-status` | `payment:reconcile` | `sdk.mpesa.queryStatus(transactionId)` | Actively query Safaricom Daraja STK Status API and reconcile if webhook was delayed |
| `POST` | `/api/v1/payments/mpesa/transactions/:transactionId/reconcile` | `payment:reconcile` | `sdk.mpesa.reconcileUnmatchedC2b(transactionId, body)` | Match an unmatched Paybill/Till C2B payment to `{ targetType: "ORDER" \| "SALES_INVOICE", targetId }` |
| `POST` | `/api/v1/payments/mpesa/simulator/stk-callback` | `payment:record` | `sdk.mpesa.simulateStkCallback(body)` | **Dev/Sandbox Simulator** (`LOCAL_SIMULATOR` mode): trigger `{ transactionId, outcome: "SUCCESS" \| "CANCELLED" \| "FAILED" \| "TIMEOUT" }` |

**Recommended M-Pesa Polling Loop in POS UI:**
1. After `posCheckout` returns `PENDING_MPESA_CONFIRMATION`, display `"Check customer phone for M-Pesa PIN prompt"` with **Resend STK**, **Verify Status Now**, and **Cancel & Switch to Cash** buttons.
2. Poll `GET /api/v1/payments/mpesa/transactions/:transactionId` every **2.5 seconds** (up to ~90–120s).
3. Stop immediately when `status === "SUCCEEDED"` (read `customerPayment.receipt.id` to print receipt) or terminal failure (`FAILED` / `CANCELLED` / `EXPIRED`).
4. If the customer shows an M-Pesa SMS confirmation but status remains `PENDING`, let a supervisor trigger `POST /query-status` (`payment:reconcile`). If switching back to Cash, call `POST /api/v1/orders/:orderId/cancel` first (while `paidAmountCents === 0`) to release reserved stock before submitting a new `CASH` checkout.

---

### 7.10 Receipts, Payments & Invoices

| Method | Path | Permission | `@scace/sdk` Method | Response Type & Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/receipts` | `receipt:read` | `sdk.receipts.listReceipts(query)` | Filter `orderId`, `salesInvoiceId`, `customerId`, `search`, `limit`, `cursor` |
| `GET` | `/api/v1/receipts/:receiptId` | `receipt:read` | `sdk.receipts.getReceipt(receiptId)` | Structured JSON receipt + snapshot lines, cash tendered, change |
| `GET` | `/api/v1/receipts/:receiptId/html` | `receipt:read` | `sdk.receipts.getReceiptHtml(receiptId)` | Printable `text/html` document |
| `GET` | `/api/v1/receipts/:receiptId/pdf` | `receipt:read` | `sdk.receipts.getReceiptPdf(receiptId)` | Binary `application/pdf` stream (`attachment; filename="receipt-*.pdf"`) |
| `GET` | `/api/v1/payments` | `payment:read` | `sdk.payments.listPayments(query)` | List `CustomerPayment` records (`orderId`, `salesInvoiceId`, `customerId`, `status`) |
| `GET` | `/api/v1/payments/:paymentId` | `payment:read` | `sdk.payments.getPayment(paymentId)` | Single payment record |
| `POST` | `/api/v1/invoices` | `invoice:create` | `sdk.invoices.createStandaloneInvoice(body)` | Create standalone invoice (`DRAFT` or `ISSUED`) |
| `GET` | `/api/v1/invoices` | `invoice:read` | `sdk.invoices.listInvoices(query)` | List invoices (`status`, `orderId`, `customerId`, `search`) |
| `GET` | `/api/v1/invoices/:invoiceId` | `invoice:read` | `sdk.invoices.getInvoice(invoiceId)` | Invoice details & balance remaining |
| `GET` | `/api/v1/invoices/:invoiceId/html` | `invoice:read` | `sdk.invoices.getInvoiceHtml(invoiceId)` | Printable HTML invoice |
| `GET` | `/api/v1/invoices/:invoiceId/pdf` | `invoice:read` | `sdk.invoices.getInvoicePdf(invoiceId)` | Binary PDF invoice |
| `POST` | `/api/v1/invoices/:invoiceId/issue` | `invoice:issue` | `sdk.invoices.issueInvoice(invoiceId, body)` | Transition `DRAFT` invoice -> `ISSUED` |
| `POST` | `/api/v1/invoices/:invoiceId/payments` | `payment:record` | `sdk.invoices.recordCashPayment(invoiceId, body)` | Record cash payment against an issued invoice & generate receipt |
| `POST` | `/api/v1/invoices/:invoiceId/payments/mpesa/stk-push` | `payment:record` | `sdk.invoices.initiateInvoiceMpesaStkPush(invoiceId, body)` | Trigger M-Pesa STK Push for an issued invoice |
| `POST` | `/api/v1/invoices/:invoiceId/void` | `invoice:void` | `sdk.invoices.voidInvoice(invoiceId, body)` | Void unpaid invoice |

---

### 7.11 Cashier Shift Attendance & POS Reports

| Method | Path | Permission | `@scace/sdk` Method | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/work-shifts/my-workspace` | `workShift:clockIn` | `sdk.workShifts.getMyShiftWorkspace(query)` | Fetch active shift, open attendance log & branch policy for checked-in cashier |
| `POST` | `/api/v1/work-shifts/attendance/clock-in` | `workShift:clockIn` | `sdk.workShifts.clockIn(body)` | Clock in passing `deviceId`, `deviceCheckInSessionId`, `locationId`, `verificationMethod: "KIOSK_PIN"` |
| `POST` | `/api/v1/work-shifts/attendance/:attendanceId/break` | `workShift:clockIn` | `sdk.workShifts.toggleBreak(attendanceId, body)` | `{ action: "START" \| "END", notes? }` |
| `POST` | `/api/v1/work-shifts/attendance/:attendanceId/clock-out` | `workShift:clockIn` | `sdk.workShifts.clockOut(attendanceId, body)` | Clock out with optional `handoverNotes` & `handoverChecklist` |
| `GET` | `/api/v1/reports/sales-mpesa` | `report:read` | `sdk.reports.getSalesMpesaReport(query)` | Sales & M-Pesa summary filtered by `from`, `to`, `locationId`, `channel=POS` *(requires `reports` billing feature)* |

---

## 8. Error Codes, Edge Cases & Resilience Playbook

| HTTP Status | Error `code` / Message | Cause | Required Client Action |
| --- | --- | --- | --- |
| `401` | `UNAUTHORIZED` | Missing/revoked `scace_dev_*` **or** expired/idle-timed-out/checked-out `scace_dchk_*`. | Clear `scace_dchk_*` and call `GET /api/v1/devices/current`. If `200`, drop to PIN Lock Screen. If `401` again, device credential was revoked -> show Terminal Re-Pairing Screen. |
| `403` | `DEVICE_CHECKIN_REQUIRED` | Valid `scace_dev_*` sent without `X-Device-Checkin-Token` to a route requiring staff check-in. | Clear any stale token and present Staff PIN / Badge Lock Screen (`POST /api/v1/devices/check-in`). |
| `403` | `"Operator credential is temporarily locked until ..."` | 5 wrong PIN attempts (`15 min` lock) or >12 device-level failures in 5 minutes. | Display countdown timer or advise manager unlock via `PUT /api/v1/devices/staff/:staffId/credential`. |
| `403` | `"This device is initialized to a different branch location."` | Request `X-Location-Id` or checkout `locationId` differs from terminal's bound `locationId`. | Always read `locationId` from `GET /api/v1/devices/current` (`branch.id`), never hardcode or allow arbitrary branch switching. |
| `400` | `"Item \"...\" is a product template..."` | `itemId` sent to `/pricing/quote` or `/pos/checkout` has `variantKind: "TEMPLATE"`. | Open variant selector and resolve concrete SKU via `POST /api/v1/variants/templates/:templateId/resolve`. |
| `400` | `"Insufficient cash tendered..."` | `cashTenderedCents < totalCents` on `CASH` checkout. | Validate tendered amount against live `/api/v1/pricing/quote` total client-side before submit. |
| `409` | `"Multiple staff share this PIN..."` | Legacy duplicate PIN collision; requires `employeeCode` or `badgeCode`. | Prompt operator for `employeeCode` or badge scan alongside PIN. |
| `409` | `"Order number \"...\" already exists..."` | Retry reused an explicit `orderNumber` after a timeout where the server actually committed. | Generate a deterministic `orderNumber` per checkout attempt before retrying, and on `409` query `GET /api/v1/orders?search=<orderNumber>` to recover the committed receipt instead of double-charging. |
| `0` | `NETWORK_ERROR` | Offline / LAN drop / API unreachable. | Preserve in-memory/local draft carts in UI state, retry idempotently with deterministic `orderNumber`, and block new checkouts with clear offline status banner until `GET /api/v1/health` succeeds. |
