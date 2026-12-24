# Internal Publishing Runbook: Google Play (Android) & Microsoft Store (POS / Production)

> **INTERNAL ONLY — DO NOT PUBLISH TO `apps/docs`**
>
> This document lives in the root `/docs/` directory, which is excluded from the public documentation portal (`apps/docs/`). Do not copy secrets, internal track/flight IDs, service account details, or release runbook steps into `apps/docs/`.

## Store Distribution Policy

| App | Directory | App / Bundle ID | Store Channel | GitHub Releases |
| --- | --- | --- | --- | --- |
| **Scace Workforce (Android)** | `apps/android` | `android.scace.io` | **Google Play Store** (`.aab`) | Signed `.apk` + `.aab` + `.sha256` |
| **Scace POS** | `apps/pos` | `com.scace.pos` | **Microsoft Store** (never Google Play) | `.dmg`, `.msi`, `.exe`, `.AppImage`, `.deb`, `.rpm`, web tarball |
| **Scace Production** | `apps/production` | `io.scace.production` | **Microsoft Store** (never Google Play) | `.dmg`, `.msi`, `.exe`, `.AppImage`, `.deb`, `.rpm`, web tarball |

---

## 1. How Automated Publishing Works

All store publishing and code signing steps are **credential-gated** and **fail-safe**:

- If required secrets or repository variables are **missing**, CI **skips publishing** cleanly and records the exact missing credential(s) in the GitHub Actions Step Summary.
- Existing GitHub Release builds (Android APK, desktop installers, GHCR Docker images, `@scace/sdk`) continue to publish normally.
- Workflows involved:
  1. `.github/workflows/release.yml` — Unified monorepo release (triggered on `main` when changesets are consumed, or manually via `workflow_dispatch`).
     - `android-release`: Builds signed `.apk` **and** `.aab` when upload keystore secrets exist; uploads `.aab` to **Google Play** when Play Store service account credentials are set.
     - `pos-desktop-release` & `production-desktop-release`: Build cross-platform desktop installers; apply optional Tauri updater and macOS code signing/notarization when those secrets are set.
     - `pos-microsoft-store-release` & `production-microsoft-store-release`: Reuse the Windows installer artifacts just built and publish to **Microsoft Store** via `microsoft/microsoft-store-apppublisher@v1.4` when enabled and Partner Center credentials are configured.
  2. `.github/workflows/reusable-play-store.yml` — Reusable **Android-only** Google Play publishing workflow.
  3. `.github/workflows/play-store-publish.yml` — Manual **Android-only** `workflow_dispatch` workflow to build and publish `apps/android` to any Google Play track.
  4. `.github/workflows/reusable-microsoft-store.yml` — Reusable **POS & Production** Microsoft Store publishing workflow (rejects `android`).
  5. `.github/workflows/microsoft-store-publish.yml` — Manual `workflow_dispatch` workflow to publish `pos`, `production`, or `both` to Microsoft Store without running a full monorepo release.
  6. `apps/android/.github/workflows/release.yml` — Standalone Android release workflow kept aligned with `.aab` builds and optional Google Play uploads.

---

## 2. Google Play Store Setup (Scace Workforce Android Only)

### A. Create the App in Google Play Console

1. Open [Google Play Console](https://play.google.com/console).
2. Create an app entry for **Scace Workforce** (`android.scace.io`).
3. Complete the mandatory store questionnaires (Privacy Policy, App Access, Ads, Content Rating, Target Audience, Data Safety) before promoting past Internal Testing.
4. Keep **Play App Signing** enabled. CI signs with your **Upload Key**, and Google re-signs with the **App Signing Key**.
5. **First manual upload required:** Upload the very first `.aab` manually to the **Internal testing** track in Play Console. After that, the Google Play Developer API accepts automated CI uploads.

### B. Create a Google Play Service Account

1. In the linked **Google Cloud Console** project, enable the **Google Play Android Developer API** (`androidpublisher.googleapis.com`).
2. Under **IAM & Admin → Service Accounts**, create a service account (e.g., `scace-play-publisher@<project>.iam.gserviceaccount.com`) and generate a **JSON key**.
3. In **Google Play Console → Users and permissions → Invite new users**:
   - Invite the service account email.
   - Grant access to `android.scace.io` with:
     - **View app information and download bulk reports (read-only)**
     - **Release to testing tracks** (`internal`, `alpha`, `beta`)
     - **Manage production releases** (only if CI publishes directly to `production`)
     - **Manage draft apps** (recommended if using `draft` status)
4. Base64-encode the JSON key:

   ```bash
   # Linux
   base64 -w 0 play-service-account.json

   # macOS
   base64 -i play-service-account.json | tr -d '\n'
   ```

   Save it as `PLAY_STORE_SERVICE_ACCOUNT_JSON_BASE64` (or store the raw JSON text as `PLAY_STORE_SERVICE_ACCOUNT_JSON`).

### C. Android Upload Keystore

Generate an upload keystore (if you do not already have one):

```bash
keytool -genkeypair -v \
  -keystore my-upload-key.jks \
  -storetype PKCS12 \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -alias upload
```

Encode it with `base64 -w 0 my-upload-key.jks` and store as `ANDROID_KEYSTORE_BASE64`, alongside `STORE_PASSWORD` and `KEY_PASSWORD`.

> **Important:** Register both your **Upload Key** SHA-256 and **Google Play App Signing Key** SHA-256 in `ANDROID_APP_SHA256_FINGERPRINTS` on `@scace/api` so App Links, OAuth2 PKCE, and Android Passkeys work on Play Store installs. See `apps/android/docs/SIGNING_AND_AUTH_SHA_KEYS.md`.

---

## 3. Microsoft Store Setup (Scace POS & Scace Production Only)

### A. Reserve Both Apps in Microsoft Partner Center

1. Sign in to [Microsoft Partner Center](https://partner.microsoft.com/dashboard) under your Microsoft Store developer account.
2. Create / reserve two separate apps:
   - **Scace POS** (`com.scace.pos`)
   - **Scace Production** (`io.scace.production`)
3. For each app, note its **Store Product ID** (e.g., `9NXXXXXXXXXX`) under **Product management → Product identity**.
4. Complete the initial store listing, age ratings, privacy policy, and pricing/availability manually in Partner Center before enabling automated submissions.

### B. Create Microsoft Entra ID (Azure AD) API Credentials

1. In Partner Center, go to **Account settings → User management → Azure AD applications**.
2. Create or associate a Microsoft Entra ID application with the **Manager** role (or **Developer** role scoped to the two apps).
3. Copy these four values into GitHub Repository Secrets:
   - `MSSTORE_TENANT_ID` — Directory (tenant) ID
   - `MSSTORE_SELLER_ID` — Partner Center Seller ID (from **Account settings → Organization profile → Legal info**)
   - `MSSTORE_CLIENT_ID` — Application (client) ID
   - `MSSTORE_CLIENT_SECRET` — Client secret value (remember to rotate before expiry)

### C. Packaging & Code Signing Notes

- The workflow uses the official **`microsoft/microsoft-store-apppublisher@v1.4`** GitHub Action (`msstore` CLI).
- It automatically prefers packaged bundles (`.msixupload`, `.msix`) if attached, and otherwise selects the Windows `.msi` or `.exe` installer built by Tauri.
- If you supply `WINDOWS_CERTIFICATE_BASE64` and `WINDOWS_CERTIFICATE_PASSWORD` (Authenticode `.pfx`), the workflow signs the Windows package with `signtool.exe` (SHA-256 + DigiCert timestamp) before submission.
- Use `MSSTORE_NO_COMMIT=true` (or check `no_commit` on manual dispatch) while testing so submissions stay as drafts in Partner Center for manual review before going live.
- You can optionally target a Partner Center beta flight using `POS_MSSTORE_FLIGHT_ID` / `PRODUCTION_MSSTORE_FLIGHT_ID`.

---

## 4. GitHub Secrets & Repository Variables Reference

Configure these under **GitHub Repository Settings → Secrets and variables → Actions**.

### Google Play Secrets (Android Only)

| Secret Name | Required | Description |
| --- | --- | --- |
| `PLAY_STORE_SERVICE_ACCOUNT_JSON_BASE64` | Yes (or raw below) | Base64-encoded Google Play Developer API service account JSON key. |
| `PLAY_STORE_SERVICE_ACCOUNT_JSON` | Alternative | Raw JSON text of the service account key. |
| `ANDROID_KEYSTORE_BASE64` | Yes (for release APK/AAB) | Base64-encoded `my-upload-key.jks` (alias `upload`). |
| `STORE_PASSWORD` | Yes | Upload keystore password. |
| `KEY_PASSWORD` | Yes | Upload key password. |
| `GOOGLE_SERVICES_JSON_BASE64` (or `GOOGLE_SERVICES_JSON`) | Optional | Firebase configuration for FCM push notifications. |
| `DEBUG_KEYSTORE_BASE64` | Optional | Shared debug keystore for consistent debug APK SHA-256 fingerprints. |
| `SENTRY_DSN`, `POSTHOG_API_KEY`, `POSTHOG_HOST` | Optional | Telemetry configuration injected into Android builds. |
| `SCACE_OAUTH_CLIENT_ID`, `SCACE_API_BASE_URL`, `SCACE_AUTH_BASE_URL` | Optional | Override default Scace Auth/API endpoints. |

### Microsoft Store Secrets (POS & Production Only)

| Secret Name | Required | Description |
| --- | --- | --- |
| `MSSTORE_TENANT_ID` | Yes | Microsoft Entra ID (Azure AD) Tenant ID linked to Partner Center. |
| `MSSTORE_SELLER_ID` | Yes | Partner Center Seller ID. |
| `MSSTORE_CLIENT_ID` | Yes | Entra ID application Client ID. |
| `MSSTORE_CLIENT_SECRET` | Yes | Entra ID application Client Secret. |
| `POS_MSSTORE_APP_ID` | Optional (or repo var) | Microsoft Store Product ID for Scace POS (e.g., `9N...`). |
| `PRODUCTION_MSSTORE_APP_ID` | Optional (or repo var) | Microsoft Store Product ID for Scace Production (e.g., `9N...`). |
| `WINDOWS_CERTIFICATE_BASE64` | Optional | Base64-encoded Authenticode `.pfx` certificate for signing Windows installers. |
| `WINDOWS_CERTIFICATE_PASSWORD` | Optional | Password for the `.pfx` certificate. |

### Optional Desktop Code Signing & Notarization Secrets

All desktop signing secrets are optional; when unset, CI builds unsigned installers as before.

| Secret Name | Platform | Description |
| --- | --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | All | Tauri updater private key (generates `.sig` signatures for auto-updates). |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | All | Password for the Tauri updater private key. |
| `APPLE_CERTIFICATE` | macOS | Base64-encoded `.p12` Developer ID Application certificate. |
| `APPLE_CERTIFICATE_PASSWORD` | macOS | Password for the `.p12` certificate. |
| `APPLE_SIGNING_IDENTITY` | macOS | Certificate common name (e.g., `Developer ID Application: Scace Inc. (TEAMID)`). |
| `APPLE_ID` | macOS | Apple ID email used for notarization. |
| `APPLE_PASSWORD` | macOS | App-specific password for notarization. |
| `APPLE_TEAM_ID` | macOS | 10-character Apple Developer Team ID. |

### Repository Variables (`Settings → Secrets and variables → Actions → Variables`)

| Variable Name | Default | Description |
| --- | --- | --- |
| `PLAY_STORE_PUBLISH_ENABLED` | `true` (when creds exist) | Set to `false` to pause automated Android Google Play uploads. |
| `PLAY_STORE_TRACK` | `internal` | Default Android Play Store track (`internal`, `alpha`, `beta`, `production`). |
| `PLAY_STORE_RELEASE_STATUS` | `completed` | Android release status (`completed`, `draft`, `inProgress`). Use `draft` until first review completes. |
| `ANDROID_PLAY_PACKAGE_NAME` | `android.scace.io` | Override package name for Scace Workforce Android. |
| `MSSTORE_PUBLISH_ENABLED` | `true` (when enabled per app) | Set to `false` to globally pause automated Microsoft Store uploads. |
| `MSSTORE_NO_COMMIT` | `false` | Set to `true` to stage submissions as Partner Center drafts instead of committing live. |
| `POS_MSSTORE_ENABLED` | `false` | Set to `true` once POS Partner Center setup and credentials are ready. |
| `POS_MSSTORE_APP_ID` | — | Store Product ID for Scace POS (can be set here or as a secret). |
| `POS_MSSTORE_FLIGHT_ID` | — | Optional default Microsoft Store flight ID for Scace POS. |
| `PRODUCTION_MSSTORE_ENABLED` | `false` | Set to `true` once Production Partner Center setup and credentials are ready. |
| `PRODUCTION_MSSTORE_APP_ID` | — | Store Product ID for Scace Production (can be set here or as a secret). |
| `PRODUCTION_MSSTORE_FLIGHT_ID` | — | Optional default Microsoft Store flight ID for Scace Production. |

---

## 5. How to Trigger a Release / Publish

### Automatic (Unified Release)

1. Merge a Changesets **Version Packages** PR to `main` (or run **Actions → Release → Run workflow** with `force_sdk_publish: true`).
2. `release.yml` automatically:
   - Builds and attaches Android `.apk` + `.aab` (if signed) and uploads `.aab` to **Google Play** when Play Store credentials exist.
   - Builds and attaches POS & Production desktop installers (signed if Tauri/Apple secrets exist).
   - Publishes POS & Production Windows installers to **Microsoft Store** when `POS_MSSTORE_ENABLED` / `PRODUCTION_MSSTORE_ENABLED` is `true` and Partner Center credentials are configured.

### Manual — Android to Google Play Only

1. Go to **GitHub → Actions → Publish Android to Google Play Store → Run workflow**.
2. Choose `track` (`internal`, `alpha`, `beta`, `production`), `release_status` (`completed`, `draft`, `inProgress`), optional `rollout_fraction`, and optional `version_code_override`.

### Manual — POS & Production to Microsoft Store Only

1. Go to **GitHub → Actions → Publish Desktop Apps to Microsoft Store → Run workflow**.
2. Choose `target` (`pos`, `production`, or `both`), optional `version` override, optional `flight_id`, and `no_commit` (`true` for draft review).

---

## 6. Version Codes & Troubleshooting

### Android `versionCode` Calculation

`scripts/release.mjs` computes a monotonic integer `versionCode` from the semantic version:

```
versionCode = MAJOR * 10000 + MINOR * 100 + PATCH
```

For example, `1.2.15` → `10215`. Every new Play Store upload must have a strictly higher `versionCode`.

### Common Issues

| Platform | Error | Cause & Fix |
| --- | --- | --- |
| Google Play | `Version code X has already been used` | Bump version via changeset or pass a higher `version_code_override` in the manual Android Play workflow. |
| Google Play | `Releases with status completed are not allowed for draft apps` | Set `PLAY_STORE_RELEASE_STATUS=draft` until the first Play Console review passes. |
| Google Play | `Package not found` | Upload the first `.aab` manually to Internal Testing once in Play Console. |
| Google Play | `The caller does not have permission` | Verify service account permissions in Play Console and confirm `androidpublisher.googleapis.com` is enabled. |
| Microsoft Store | `Microsoft Store publish skipped` | Check the exact missing secret/variable listed in the job's Step Summary (`MSSTORE_*`, `*_MSSTORE_APP_ID`, `*_MSSTORE_ENABLED`). |
| Microsoft Store | `msstore reconfigure` / auth failure | Verify `MSSTORE_TENANT_ID`, `MSSTORE_SELLER_ID`, `MSSTORE_CLIENT_ID`, and that `MSSTORE_CLIENT_SECRET` has not expired. |
| Microsoft Store | Unpackaged installer rejected | Confirm the Windows `.msi`/`.exe` is Authenticode-signed (`WINDOWS_CERTIFICATE_BASE64`) or supply an `.msix`/`.msixupload` package matching Partner Center identity. |
| Microsoft Store | Submission blocked by active draft | Complete or discard the pending draft submission in Partner Center, or re-run with `no_commit: true` to inspect it. |
