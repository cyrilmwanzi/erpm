# Android App Authentication

> Connect the Scace Android application (android.scace.io) using native Passkeys, Email + Password, and 6-digit Email OTP APIs alongside Chrome Custom Tabs OAuth2 PKCE.

- Category: Security & Authentication
- Track: api
- HTML URL: https://docs.scace.io/docs/android-authentication
- Markdown URL: https://docs.scace.io/docs/android-authentication.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Architecture & Digital Asset Links

Scace serves Digital Asset Links from /.well-known/assetlinks.json on both api.scace.io and auth.scace.io for namespace android_app and package android.scace.io. Each configured SHA-256 signing fingerprint automatically unlocks Android App Links and Passkeys (android:apk-key-hash:*).

| Variable | Default / Example | Purpose |
| --- | --- | --- |
| ANDROID_APP_PACKAGE_NAME | android.scace.io | Android application package identifier included in assetlinks.json. |
| ANDROID_APP_SHA256_FINGERPRINTS | AA:BB:CC:... | Comma-separated SHA-256 certificate fingerprints (Play App Signing + release/debug keys). |
| PASSKEY_RP_ID | scace.io | WebAuthn Relying Party ID shared across auth.scace.io and android.scace.io. |
| PASSKEY_RP_NAME | Scace | Human-readable Relying Party display name in system Credential Manager prompts. |

**VERIFY ASSET LINKS & ANDROID CONFIG**

```bash
curl -fsSL https://auth.scace.io/.well-known/assetlinks.json
curl -fsSL https://api.scace.io/api/v1/auth/passkeys/android-config
```

**ANDROIDMANIFEST.XML**

```xml
<activity android:name=".auth.OAuthCallbackActivity" android:exported="true" android:launchMode="singleTask">
  <intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="scace" android:host="oauth" android:pathPrefix="/callback" />
  </intent-filter>
  <intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https" android:host="auth.scace.io" android:pathPrefix="/android/callback" />
  </intent-filter>
</activity>
```

## 2. Native Passkeys (Jetpack Credential Manager)

Native Android HTTP clients should use Scace's stateless challenge-token passkey endpoints under /api/v1/auth/passkeys/*. Challenges are single-use, stored in Redis for 5 minutes, and verified against both WebAuthn origins and android:apk-key-hash:* signing certificates.

| Endpoint | Auth | Role |
| --- | --- | --- |
| POST /api/v1/auth/passkeys/register/options | Bearer session | Generate challengeToken and PublicKeyCredentialCreationOptions JSON. |
| POST /api/v1/auth/passkeys/register/verify | Bearer session | Verify attestation response and store the credential for the authenticated user. |
| POST /api/v1/auth/passkeys/authenticate/options | Anonymous | Generate sign-in challengeToken and PublicKeyCredentialRequestOptions JSON. |
| POST /api/v1/auth/passkeys/authenticate/verify | Anonymous | Verify assertion and issue { token, expiresAt, user, activeOrganizationId, organizations }. |

**KOTLIN CREDENTIAL MANAGER SIGN-IN**

```kotlin
val start = apiClient.postPasskeyAuthenticateOptions(email = emailHint)
val credentialManager = CredentialManager.create(activity)
val request = GetCredentialRequest(
    listOf(GetPublicKeyCredentialOption(requestJson = start.optionsJson))
)
val result = credentialManager.getCredential(context = activity, request = request)
val passkey = result.credential as PublicKeyCredential
val session = apiClient.postPasskeyAuthenticateVerify(
    challengeToken = start.challengeToken,
    authenticationResponseJson = passkey.authenticationResponseJson,
)
```

## 3. Email + Password & 6-Digit Email OTP

Better Auth issues bearer session tokens on both /api/auth/sign-in/email and /api/auth/sign-in/email-otp. Request a 6-digit code via /api/auth/email-otp/send-verification-otp with type "sign-in" (passwordless login) or "email-verification".

**SEND & VERIFY 6-DIGIT EMAIL OTP**

```bash
curl -X POST https://api.scace.io/api/auth/email-otp/send-verification-otp \
  -H "Content-Type: application/json" \
  -d '{"email":"grace@acme-hardware.co.ke","type":"sign-in"}'

curl -X POST https://api.scace.io/api/auth/sign-in/email-otp \
  -H "Content-Type: application/json" \
  -d '{"email":"grace@acme-hardware.co.ke","otp":"482910"}'
```

## 4. Chrome Custom Tabs OAuth2 PKCE

Launch https://auth.scace.io/oauth/consent in Chrome Custom Tabs with code_challenge_method=S256 using the built-in first-party public client scace_android (or a per-organization PUBLIC_PKCE client registered with appCategory ANDROID_MOBILE via /api/v1/auth/oauth-clients). Scace Auth redirects back through https://auth.scace.io/android/callback or scace://oauth/callback, then exchanges the authorization code at /api/v1/oauth/token.

> **NOTE — Complete Markdown Reference**: The full end-to-end Android setup checklist, including Keystore token storage, Play App Signing fingerprint tips, and passkey registration snippets, is available in docs/android-auth.md.

**KOTLIN CUSTOM TABS PKCE LAUNCH**

```kotlin
val authUri = Uri.parse("https://auth.scace.io/oauth/consent").buildUpon()
    .appendQueryParameter("client_id", "scace_android")
    .appendQueryParameter("redirect_uri", "scace://oauth/callback")
    .appendQueryParameter("response_type", "code")
    .appendQueryParameter("scope", "openid profile email offline_access erpWorkspace:read organizationSettings:read staff:read location:read workShift:read workShift:clockIn workItem:read communication:read")
    .appendQueryParameter("state", state)
    .appendQueryParameter("code_challenge", codeChallengeS256)
    .appendQueryParameter("code_challenge_method", "S256")
    .build()

CustomTabsIntent.Builder().build().launchUrl(context, authUri)
```
