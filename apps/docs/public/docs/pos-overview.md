# POS Architecture & Editions

> The Scace Point of Sale (POS) runs both as a native desktop register application (with direct USB/Serial hardware access and OS keychain credential storage) and as an instant web POS in Chrome or Edge. Both editions share live branch inventory, FEFO lot allocation, and instant M-Pesa STK Push settlement.

- Category: Point of Sale (POS)
- Track: pos
- HTML URL: https://docs.scace.io/docs/pos-overview
- Markdown URL: https://docs.scace.io/docs/pos-overview.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Desktop POS vs. Web Browser POS

| Capability | Scace Desktop POS | Scace Web POS |
| --- | --- | --- |
| Cloud Endpoint | https://api.scace.io (configured per register) | https://api.scace.io via @scace/sdk |
| Authentication Model | Hardware Device Pairing (scace_dev_*) + Cashier PIN (scace_dchk_*) or OAuth2 Device Flow | Scace Web OAuth2 PKCE Sign-In + Organization & Branch Selector |
| Credential Storage | Encrypted OS Keychain (macOS Keychain, Windows Credential Manager, Linux Secret Service) | In-memory / browser session storage |
| Thermal Receipt Printers | Native USB, OS Serial COM/tty ports, and LAN ESC/POS printers | Web Serial API ESC/POS (Chrome / Edge desktop) + browser print fallback |
| Cash Drawer & Scanners | Automatic RJ12 cash drawer kick + USB HID / Serial barcode scanners | RJ12 kick over Web Serial + USB HID keyboard-wedge & camera barcode scan |

## 2. Two-Layer Terminal & Cashier Authentication

Shared store counters cannot rely on a single browser login left unlocked all day. Scace Desktop POS separates machine identity from cashier identity so the counter hardware stays paired to its branch while cashiers lock and switch registers in seconds using a personal PIN or badge.

**DUAL-LAYER POS SECURITY MODEL**

```text
┌─────────────────────────────────────────────────────────────────────┐
│ Layer 1 — Register Hardware Credential (Authorization: Bearer ...)  │
│   Issued once via 8-char Pairing Code -> scace_dev_* token           │
│   Pinned to: Organization + Single Branch Location + allowedScopes   │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ combines on every checkout / scan
┌──────────────────────────────────▼──────────────────────────────────┐
│ Layer 2 — Cashier Shift Session (X-Device-Checkin-Token: ...)       │
│   Opened via 4-12 digit Staff PIN or Badge -> scace_dchk_* token     │
│   TTL: 15-1440 min · Idle Auto-Lock: 0-480 min                       │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ server intersects scopes
                                   ▼
   Effective Permissions = Staff Role Permissions  ∩  Device allowedScopes
```

> **NOTE — Strict Branch Isolation & Least Privilege**: Because effective permissions are the intersection of the cashier's role and the terminal's allowedScopes, even an admin signing into a front-counter POS terminal cannot accidentally edit company billing or API keys from the till.
