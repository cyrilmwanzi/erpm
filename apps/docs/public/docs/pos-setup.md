# Connect & Configure the POS App

> Follow this setup checklist to connect a new store register or replace an existing terminal against https://api.scace.io and https://auth.scace.io.

- Category: Point of Sale (POS)
- Track: pos
- HTML URL: https://docs.scace.io/docs/pos-setup
- Markdown URL: https://docs.scace.io/docs/pos-setup.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Register the Terminal in Scace ERP

An administrator or branch manager must first create the terminal record in Scace ERP (https://app.scace.io under Branches & Devices) or via POST https://api.scace.io/api/v1/devices. Each terminal is assigned a branch locationId, a deviceCode (such as POS-MAIN-01), idle lock duration, and allowedScopes.

- Creating or rotating pairing credentials generates an 8-character alphanumeric Setup Code (e.g. K7M9-P2XQ) plus a Scace setup token (scace_dsetup_*) valid for 15 minutes.
- Staff cashiers who will check into the register must have a 4–12 digit PIN or badgeCode configured on their staff profile in your organization.

**RECOMMENDED POS_TERMINAL REGISTRATION PAYLOAD**

```json
{
  "locationId": "loc_nairobi_cbd",
  "deviceType": "POS_TERMINAL",
  "deviceCode": "POS-CBD-01",
  "name": "Front Counter Register 1",
  "idleTimeoutMinutes": 15,
  "allowedScopes": [
    "item:read",
    "inventory:read",
    "customer:read",
    "customer:create",
    "order:read",
    "order:create",
    "order:update",
    "payment:create",
    "mpesa:initiate",
    "mpesa:read",
    "device:checkin",
    "workShift:read",
    "workShift:clockIn"
  ]
}
```

## 2. Configure API Host & Pair the POS App

Launch the Scace POS application on the counter computer (or open the Web POS URL in Chrome/Edge) and verify the cloud connection points to https://api.scace.io.

- In Desktop POS, click Pair Terminal, enter the 8-character Pairing Code (or paste the scace_dsetup_* token), and confirm. The terminal exchanges the code once at POST https://api.scace.io/api/v1/devices/pair and stores the long-lived scace_dev_* credential inside the OS keychain.
- Need user-level sign-in without a pre-issued pairing code? Desktop POS also supports Sign in with Browser (OAuth 2.0 Device Authorization Grant using client scace_pos via https://auth.scace.io/oauth/device) so an admin can authorize the terminal directly.
- In Web POS, click Sign in with Scace, authenticate on https://auth.scace.io, and choose the active Organization Workspace and Branch Location inside Settings -> Register & Branch.

| Setting Field | Value to Enter | Where to Verify |
| --- | --- | --- |
| Scace API Host | https://api.scace.io | Settings -> Scace Cloud Connection -> Test Health |
| Auth Portal URL | https://auth.scace.io | Used for OAuth2 PKCE / Device Code sign-in |
| Pairing Code | 8-character setupCode (e.g. K7M9P2XQ) | Shown once on device creation or Rotate Setup Code |
| Register Number | e.g. REG-01 | Appears on printed customer receipts and Z-reports |
| Price List & Tax Rate | e.g. Standard Retail · 16% | Settings -> Register & Branch |

## 3. Configure Idle Auto-Lock & Lockout Protection

Protect registers on busy retail floors using automatic screen locking and brute-force PIN throttling enforced by Scace API.

| Security Control | Behavior & Allowed Range |
| --- | --- |
| Cashier Check-In TTL | 15 to 1,440 minutes (default 480 minutes / 8-hour shift). |
| Idle Auto-Lock | 0 (disabled) to 480 minutes. Locks the screen and closes the cashier check-in session without unpairing the terminal. |
| Failed PIN Protection | 5 wrong PIN entries lock that staff member on the device for 15 minutes; 12 cumulative failures throttle the terminal for 5 minutes. |
| Lost or Retired Hardware | Click Revoke / Unpair Terminal in Settings or revoke the device in https://app.scace.io to invalidate scace_dev_* immediately. |
