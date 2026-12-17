# Android Signing Keys & SHA Fingerprints Guide

This guide explains how to generate, extract, and register **SHA-1** and **SHA-256** signing certificate fingerprints for the Scace Android app (`android.scace.io`) so that:

1. **Scace Auth App Links & OAuth2 PKCE** (`https://auth.scace.io/android/callback`) verify and hand back sessions cleanly.
2. **Android Passkeys** (Credential Manager + WebAuthn on `auth.scace.io`) pass Digital Asset Links and `android:apk-key-hash` origin checks.
3. **Social Logins** (Google, Microsoft, GitHub, Enterprise OIDC via Scace Auth, plus native Google Sign-In / `google-services.json`) work across local debug, CI, upload, and Google Play App Signing builds.

---

## 1. Quick Reference: App & Backend Configuration

| Component | Value / Env Variable | Source Location |
| :--- | :--- | :--- |
| Android Package (`applicationId`) | `android.scace.io` | `apps/android/app/build.gradle.kts` |
| Passkey Relying Party ID | `auth.scace.io` (or `PASSKEY_RP_ID`) | `PasskeyManager.kt`, `apps/api/src/auth/android-assetlinks.utils.ts` |
| Digital Asset Links URLs | `https://auth.scace.io/.well-known/assetlinks.json`<br>`https://api.scace.io/.well-known/assetlinks.json` | `apps/android/app/src/main/res/values/strings.xml`, `apps/auth/server.mjs`, `apps/api/src/health/root.controller.ts` |
| OAuth2 PKCE Client ID | `scace_android` (override via `SCACE_OAUTH_CLIENT_ID`) | `OAuthPkceHelper.kt`, `apps/api/src/auth/oauth-provider.service.ts` |
| OAuth2 Callback Redirects | `scace://oauth/callback`<br>`https://auth.scace.io/android/callback` | `AndroidManifest.xml`, `apps/auth/src/routes/android.callback.tsx` |
| API Env (Package & SHA-256s) | `ANDROID_APP_PACKAGE_NAME=android.scace.io`<br>`ANDROID_APP_SHA256_FINGERPRINTS=...`<br>`ANDROID_ADDITIONAL_ASSET_LINKS=...` | Root `.env` / `.env.example`, `apps/api/src/config/env.ts` |

---

## 2. Extract Your SHA-1 and SHA-256 Fingerprints

Every signing certificate used to distribute or test the app has its own SHA-1 and SHA-256 fingerprints. Register **all** active certificates (local debug, shared CI debug, release upload key, and Google Play App Signing key).

### A. From the Debug Keystore (`debugConfig`)

`apps/android/app/build.gradle.kts` uses `apps/android/debug.keystore` with alias `androiddebugkey` and password `android`:

```bash
keytool -list -v \
  -keystore apps/android/debug.keystore \
  -alias androiddebugkey \
  -storepass android \
  -keypass android
```

If `apps/android/debug.keystore` does not exist yet locally, create a deterministic one (or export Android Studio's `~/.android/debug.keystore`):

```bash
keytool -genkeypair -v \
  -keystore apps/android/debug.keystore \
  -storepass android \
  -alias androiddebugkey \
  -keypass android \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=Android Debug,O=Android,C=US"
```

> **Note on CI Debug Builds:** `.github/workflows/ci.yml` and `.github/workflows/release.yml` restore `apps/android/debug.keystore` from the `DEBUG_KEYSTORE_BASE64` GitHub Actions secret. If `DEBUG_KEYSTORE_BASE64` is unset, CI generates an ephemeral keystore per run—whose SHA-256 will **not** match `assetlinks.json`. Always encode your shared `debug.keystore` into `DEBUG_KEYSTORE_BASE64` (`base64 -w 0 apps/android/debug.keystore`) so CI APKs can use passkeys, App Links, and Google Sign-In.

### B. From the Release Upload Keystore (`release`)

`apps/android/app/build.gradle.kts` configures the `release` signing config with `KEYSTORE_PATH` (defaults to `apps/android/my-upload-key.jks`), `STORE_PASSWORD`, `KEY_PASSWORD`, and alias `upload`:

```bash
keytool -list -v \
  -keystore "${KEYSTORE_PATH:-apps/android/my-upload-key.jks}" \
  -alias upload
```

### C. Via Gradle `signingReport`

From `apps/android/`:

```bash
./gradlew :app:signingReport
```

Copy the `SHA1` and `SHA-256` lines under `Variant: debug` and `Variant: release`.

### D. From Google Play App Signing (Production Play Store Builds)

If Play App Signing is enabled, Google re-signs your AAB with Google's app signing key before users install it:

1. Open **Google Play Console** → select your app → **Test and release** (or **Setup**) → **App integrity** → **App signing**.
2. Copy both the **SHA-1 certificate fingerprint** and **SHA-256 certificate fingerprint** under **App signing key certificate** (as well as the **Upload key certificate** if testing locally signed builds).

---

## 3. Configure the Scace API & Auth Portal (Passkeys + App Links)

### How Verification Works

- **App Links (`https://auth.scace.io/android/callback`)**: `AndroidManifest.xml` enables `android:autoVerify="true"` on `OAuthCallbackActivity`. When installed, Android fetches `https://auth.scace.io/.well-known/assetlinks.json` and checks for `"delegate_permission/common.handle_all_urls"` matching `android.scace.io` and the APK's SHA-256 fingerprint.
- **Passkeys (`auth.scace.io`)**: `AndroidManifest.xml` links `@string/asset_statements` to both `https://auth.scace.io/.well-known/assetlinks.json` and `https://api.scace.io/.well-known/assetlinks.json`. `apps/auth/server.mjs` proxies `/.well-known/*` to `@scace/api`, which dynamically generates the JSON response from `buildDigitalAssetLinksStatements()` (`apps/api/src/auth/android-assetlinks.utils.ts`) and automatically computes WebAuthn `android:apk-key-hash:<base64url>` origins for every SHA-256 fingerprint.

### Step-by-Step Backend Setup

1. In your root deployment `.env` (used by `@scace/api`), add all active **SHA-256** fingerprints as a comma-separated list:

   ```dotenv
   ANDROID_APP_PACKAGE_NAME=android.scace.io
   ANDROID_APP_SHA256_FINGERPRINTS=22:CD:42:D0:84:75:CC:E9:7A:36:0E:18:BF:02:17:96:61:23:4D:C9:2D:A9:1C:87:3B:FB:C7:E0:19:0D:20:3B,<RELEASE_OR_PLAY_SHA256>
   ```

   > The API normalizes colons/casing automatically (`normalizeSha256Fingerprint`) and registers both `delegate_permission/common.handle_all_urls` and `delegate_permission/common.get_login_creds`, plus derives `android:apk-key-hash:<base64url>` origins for `SimpleWebAuthn` and Better Auth trusted origins.

2. Verify passkey relying-party variables in `.env`:

   ```dotenv
   PASSKEY_RP_ID=auth.scace.io
   PASSKEY_RP_NAME=Scace Workforce
   # Optional extra origins (comma-separated); android:apk-key-hash origins are added automatically
   PASSKEY_ALLOWED_ORIGINS=https://auth.scace.io,https://app.scace.io
   ```

   > Note: `ScacePasskeyManager.RP_ID` defaults to `"auth.scace.io"`, and the app also queries `GET /api/v1/auth/passkeys/android-config` and uses the server-returned `rpId` from `/register/options` and `/authenticate/options`. Keep `PASSKEY_RP_ID` aligned with a valid domain (`auth.scace.io` or `scace.io`).

3. **(Optional) Multiple package IDs / flavors:** Use `ANDROID_ADDITIONAL_ASSET_LINKS` in `.env` if you distribute additional application IDs (such as staging/enterprise flavors):

   ```dotenv
   ANDROID_ADDITIONAL_ASSET_LINKS=[{"packageName":"android.scace.io.staging","sha256CertFingerprints":["AA:BB:..."]}]
   ```

4. **(Optional) Static fallback reference:** Keep `apps/android/docs/assetlinks.json` (and `ScacePasskeyManager.DEBUG_SHA256_FINGERPRINT` if using local fallback) updated when rotating the shared debug keystore.

5. Restart `@scace/api` (and `@scace/auth` if running standalone) so the updated `.env` values are loaded.

---

## 4. Configure Social Logins & `google-services.json`

Scace supports two social/federated authentication paths on Android. Ensure the SHA keys and OAuth client settings match whichever path(s) you enable.

### Path A: Scace Auth Portal Social Logins (Google, Microsoft, GitHub, Enterprise OIDC)

When a user taps **Continue with Scace SSO** in the Android app, `OAuthPkceHelper` launches Chrome Custom Tabs to `https://auth.scace.io/oauth/consent` using `client_id=scace_android` (or `SCACE_OAUTH_CLIENT_ID`). Users can sign in with Better Auth social providers configured on `@scace/api`, and Scace Auth redirects back to `https://auth.scace.io/android/callback` (which hands off to `scace://oauth/callback`).

1. **Backend social provider credentials** in root `.env` (`apps/api/src/auth/auth.config.ts`):
   - **Google:** `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` (Web OAuth client in Google Cloud with authorized redirect URI `https://auth.scace.io/api/auth/callback/google` or `${BETTER_AUTH_URL}/api/auth/callback/google`)
   - **Microsoft:** `MICROSOFT_OAUTH_CLIENT_ID`, `MICROSOFT_OAUTH_CLIENT_SECRET`, `MICROSOFT_OAUTH_TENANT_ID` (redirect URI `${BETTER_AUTH_URL}/api/auth/callback/microsoft`)
   - **GitHub:** `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET` (redirect URI `${BETTER_AUTH_URL}/api/auth/callback/github`)
   - **Enterprise OIDC:** `OIDC_SSO_CLIENT_ID`, `OIDC_SSO_CLIENT_SECRET`, `OIDC_SSO_ISSUER_URL`
2. **Verified Android App Link return:** Ensure `ANDROID_APP_SHA256_FINGERPRINTS` contains your APK's SHA-256 so `https://auth.scace.io/android/callback` automatically returns to the app without an insecure-link chooser or fallback friction.
3. **Android OAuth Client ID:** `SCACE_OAUTH_CLIENT_ID` defaults to the first-party client `scace_android`. If overriding in `.env` or GitHub Actions secrets, ensure the client is registered with `scace://oauth/callback` and `https://auth.scace.io/android/callback`.

### Path B: Native Google Sign-In / Credential Manager (`googleid`) & Firebase (`google-services.json`)

`apps/android/app/build.gradle.kts` already wires up the `com.google.gms.google-services` plugin (`MissingGoogleServicesStrategy.WARN`) and declares the `googleid` / `firebase-auth` dependencies (currently commented out until enabled). Native Google Sign-In and Firebase Android SDKs validate your app's **package name + SHA-1 / SHA-256** directly against Google Play Services.

1. **Google Cloud Console (Android OAuth 2.0 Client):**
   - Go to **Google Cloud Console → APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Select **Android**.
   - Set **Package name** to `android.scace.io`.
   - Paste your **SHA-1** fingerprint. Repeat to create separate Android OAuth clients for each keystore (debug, CI debug, upload, Play App Signing).
   - Ensure the **Web application** OAuth client ID (`GOOGLE_OAUTH_CLIENT_ID`) lives in the **same Google Cloud project** so Android ID tokens match your backend Google client ID.
2. **Firebase Console (for `google-services.json`):**
   - Go to **Firebase Console → Project Settings → Your apps → Android app (`android.scace.io`)**.
   - Under **SHA certificate fingerprints**, click **Add fingerprint** and add **both SHA-1 and SHA-256** for every keystore (local debug, CI debug, upload, Play App Signing).
   - Download the refreshed `google-services.json`.
   - For local builds, save it to `apps/android/app/google-services.json` (gitignored).
   - For GitHub Actions (`ci.yml` and `release.yml`), save the raw file or base64 output in **Repository Settings → Secrets and variables → Actions** as `GOOGLE_SERVICES_JSON` or `GOOGLE_SERVICES_JSON_BASE64`.

---

## 5. Secrets & Environment Checklist

| Target | Key / Secret Name | Purpose |
| :--- | :--- | :--- |
| Server `.env` (`@scace/api`) | `ANDROID_APP_PACKAGE_NAME` | Target package (`android.scace.io`) in `assetlinks.json` |
| Server `.env` (`@scace/api`) | `ANDROID_APP_SHA256_FINGERPRINTS` | Comma-separated SHA-256 fingerprints for App Links & passkeys |
| Server `.env` (`@scace/api`) | `PASSKEY_RP_ID`, `PASSKEY_RP_NAME` | Relying party domain (`auth.scace.io`) and display name |
| Server `.env` (`@scace/api`) | `GOOGLE_OAUTH_CLIENT_ID` / `SECRET`, `MICROSOFT_*`, `GITHUB_*` | Social OAuth providers shown in `auth.scace.io` |
| GitHub Actions Secrets | `DEBUG_KEYSTORE_BASE64` | Keeps CI debug APK SHA-1/SHA-256 consistent |
| GitHub Actions Secrets | `GOOGLE_SERVICES_JSON` or `GOOGLE_SERVICES_JSON_BASE64` | Injects `app/google-services.json` during CI/Release builds |
| GitHub Actions Secrets | `SCACE_OAUTH_CLIENT_ID` | Optional override for first-party OAuth client (`scace_android`) |

---

## 6. Verification & Troubleshooting

### 1. Check Live Digital Asset Links & Android Config

```bash
curl -fsSL https://auth.scace.io/.well-known/assetlinks.json
curl -fsSL https://api.scace.io/.well-known/assetlinks.json
curl -fsSL https://api.scace.io/api/v1/auth/passkeys/android-config
```

Confirm:
- `package_name` is `"android.scace.io"`.
- Both `"delegate_permission/common.handle_all_urls"` and `"delegate_permission/common.get_login_creds"` are present.
- `sha256_cert_fingerprints` includes the exact SHA-256 of the APK installed on your test device.
- `/api/v1/auth/passkeys/android-config` returns `"assetLinksConfigured": true` and `androidOriginsCount >= 1`.

### 2. Verify App Links on a Connected Android Device (ADB)

```bash
# Inspect current verification status (look for "auth.scace.io: verified")
adb shell pm get-app-links --user cur android.scace.io

# Force Android to re-fetch assetlinks.json after updating server config
adb shell pm set-app-links --package android.scace.io 0 all
adb shell pm verify-app-links --re-verify android.scace.io
```

### 3. Common Errors

- **`Relying party validation failed for auth.scace.io`:** The installed APK's SHA-256 fingerprint is missing from `ANDROID_APP_SHA256_FINGERPRINTS`, or `https://auth.scace.io/.well-known/assetlinks.json` is unreachable over HTTPS without redirects.
- **Passkey verified by Android, rejected by API:** Check that `@scace/api` was restarted after updating `ANDROID_APP_SHA256_FINGERPRINTS` so `resolvePasskeyOrigins()` includes `android:apk-key-hash:<base64url>` for that fingerprint.
- **Browser chooser / unverified link after Auth portal SSO login:** `android:autoVerify="true"` failed for `auth.scace.io`. Verify `assetlinks.json` contains your APK's SHA-256 and re-run `adb shell pm verify-app-links --re-verify android.scace.io`.
- **Google Sign-In `ApiException: 10` (DEVELOPER_ERROR) or Firebase auth failure:** The APK's **SHA-1** (and/or **SHA-256**) is missing from Google Cloud Console / Firebase Console, or `app/google-services.json` is outdated or absent in CI (`GOOGLE_SERVICES_JSON_BASE64`).
