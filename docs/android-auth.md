# Android App Authentication Guide (`android.scace.io`)

This guide explains how to connect the native Scace Android application (`android.scace.io`) to **Scace Auth** (`https://auth.scace.io`) and **Scace API** (`https://api.scace.io`) for **organization users** (owners, admins, managers, and staff).

Scace supports two complementary integration models for Android:

1. **Native API Authentication** — First-party Kotlin screens using **Jetpack Credential Manager (Passkeys / FIDO2)**, **Email + Password**, and **6-digit Email OTP**.
2. **OAuth2 PKCE via Chrome Custom Tabs** — Standards-compliant `authorization_code` + `PKCE (S256)` + `refresh_token` flow via `https://auth.scace.io/oauth/consent` (where users can sign in with Passkey, Email + Password, 6-digit Email OTP, or Enterprise SSO).

---

## 1. Environment Configuration & Digital Asset Links

Android Passkeys (Credential Manager) and Android App Links both require a verified bidirectional trust link between your Android APK signing certificate and Scace domains via `/.well-known/assetlinks.json`.

### Server Environment Variables

Set these variables on `apps/api`:

| Variable | Default / Example | Purpose |
| --- | --- | --- |
| `ANDROID_APP_PACKAGE_NAME` | `android.scace.io` | Primary Android application package name (`target.package_name`). |
| `ANDROID_APP_SHA256_FINGERPRINTS` | `AA:BB:CC:...` | Comma-separated SHA-256 certificate fingerprints for debug, release, and Play App Signing certificates. |
| `ANDROID_ADDITIONAL_ASSET_LINKS` | `[{"packageName":"android.scace.io.staging","sha256CertFingerprints":["..."]}]` | Optional JSON array of additional package builds or flavors. |
| `PASSKEY_RP_ID` | `scace.io` (`localhost` in local dev) | WebAuthn Relying Party ID matching `scace.io` and `auth.scace.io`. |
| `PASSKEY_RP_NAME` | `Scace` | Human-readable Relying Party display name shown in system prompts. |
| `PASSKEY_ALLOWED_ORIGINS` | `https://auth.scace.io` | Optional extra origins allowed during WebAuthn verification. |

> **Important:** Scace automatically converts each SHA-256 fingerprint in `ANDROID_APP_SHA256_FINGERPRINTS` into its WebAuthn Android origin (`android:apk-key-hash:<base64url>`) and adds it to both Better Auth `trustedOrigins` and the native passkey verifier allowlist.

### Extracting Signing Certificate SHA-256 Fingerprints

```bash
# Local debug keystore
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android | grep SHA256

# Or via Gradle signingReport inside the Android repository
./gradlew signingReport
```

If you use **Google Play App Signing**, copy the **App signing key certificate SHA-256** from Google Play Console (**Setup → App signing**) and include it in `ANDROID_APP_SHA256_FINGERPRINTS` alongside any internal release/debug fingerprints.

### Verifying `/.well-known/assetlinks.json`

Verify both endpoints after deployment (`apps/auth` proxies `/.well-known/*` directly to `apps/api`):

```bash
curl -fsSL https://auth.scace.io/.well-known/assetlinks.json
curl -fsSL https://api.scace.io/.well-known/assetlinks.json
curl -fsSL https://api.scace.io/api/v1/auth/passkeys/android-config
```

Expected `assetlinks.json` response:

```json
[
  {
    "relation": [
      "delegate_permission/common.handle_all_urls",
      "delegate_permission/common.get_login_creds"
    ],
    "target": {
      "namespace": "android_app",
      "package_name": "android.scace.io",
      "sha256_cert_fingerprints": [
        "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99"
      ]
    }
  }
]
```

### Android Manifest & Dependencies

Add Jetpack Credential Manager and Chrome Custom Tabs in `app/build.gradle.kts`:

```kotlin
dependencies {
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("androidx.browser:browser:1.8.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
}
```

Declare App Links and your PKCE OAuth2 callback scheme in `AndroidManifest.xml`:

```xml
<activity
    android:name=".auth.OAuthCallbackActivity"
    android:exported="true"
    android:launchMode="singleTask">

    <!-- Custom Tabs OAuth2 PKCE redirect -->
    <intent-filter>
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data
            android:scheme="scace"
            android:host="oauth"
            android:pathPrefix="/callback" />
    </intent-filter>

    <!-- Optional verified App Link callback -->
    <intent-filter android:autoVerify="true">
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data
            android:scheme="https"
            android:host="auth.scace.io"
            android:pathPrefix="/android/callback" />
    </intent-filter>
</activity>
```

---

## 2. Native Passkey Authentication (Jetpack Credential Manager)

Native mobile HTTP clients (OkHttp / Ktor) do not share browser cookie jars cleanly across ceremonies. Use Scace's stateless challenge-token endpoints under `/api/v1/auth/passkeys/*`:

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `POST /api/v1/auth/passkeys/register/options` | Bearer user session | Returns `{ challengeToken, expiresInSeconds, rpId, options }` for `CreatePublicKeyCredentialRequest`. |
| `POST /api/v1/auth/passkeys/register/verify` | Bearer user session | Consumes single-use `challengeToken`, verifies attestation & `android:apk-key-hash:` origin, stores passkey. |
| `POST /api/v1/auth/passkeys/authenticate/options` | Anonymous | Returns `{ challengeToken, expiresInSeconds, rpId, options }` for `GetPublicKeyCredentialOption`. Optional `{ "email": "..." }`. |
| `POST /api/v1/auth/passkeys/authenticate/verify` | Anonymous | Consumes single-use `challengeToken`, verifies WebAuthn assertion, issues `{ token, expiresAt, user, activeOrganizationId, organizations }`. |
| `GET /api/v1/auth/passkeys` | Bearer user session | Lists registered passkeys for the signed-in user. |
| `PATCH /api/v1/auth/passkeys/:passkeyId` | Bearer user session | Renames a passkey owned by the signed-in user. |
| `DELETE /api/v1/auth/passkeys/:passkeyId` | Bearer user session | Deletes a passkey owned by the signed-in user. |

### Registering a Passkey from Kotlin (Signed-In User)

Requires an active human user `Bearer` token (obtained via Email/Password, Email OTP, or OAuth2 PKCE):

```kotlin
suspend fun registerAndroidPasskey(
    activity: ComponentActivity,
    apiClient: ScaceAuthApi,
    bearerToken: String,
    passkeyLabel: String = "Pixel 9 Work Passkey",
) {
    val startResponse = apiClient.postPasskeyRegisterOptions(
        bearerToken = bearerToken,
        body = """{"authenticatorAttachment":"platform","name":"$passkeyLabel"}""",
    )

    val credentialManager = CredentialManager.create(activity)
    val request = CreatePublicKeyCredentialRequest(
        requestJson = startResponse.optionsJson,
    )

    val result = credentialManager.createCredential(
        context = activity,
        request = request,
    ) as CreatePublicKeyCredentialResponse

    apiClient.postPasskeyRegisterVerify(
        bearerToken = bearerToken,
        challengeToken = startResponse.challengeToken,
        registrationResponseJson = result.registrationResponseJson,
        name = passkeyLabel,
    )
}
```

### Signing In with a Passkey from Kotlin

```kotlin
suspend fun signInWithAndroidPasskey(
    activity: ComponentActivity,
    apiClient: ScaceAuthApi,
    emailHint: String? = null,
): PasskeySessionResult {
    val startResponse = apiClient.postPasskeyAuthenticateOptions(email = emailHint)

    val credentialManager = CredentialManager.create(activity)
    val getOption = GetPublicKeyCredentialOption(
        requestJson = startResponse.optionsJson,
    )
    val request = GetCredentialRequest(listOf(getOption))

    val credentialResult = credentialManager.getCredential(
        context = activity,
        request = request,
    )
    val passkeyCredential = credentialResult.credential as PublicKeyCredential

    return apiClient.postPasskeyAuthenticateVerify(
        challengeToken = startResponse.challengeToken,
        authenticationResponseJson = passkeyCredential.authenticationResponseJson,
    )
}
```

Pass the returned `token` in `Authorization: Bearer <token>` on subsequent Scace API calls.

---

## 3. Native Email + Password & 6-Digit Email OTP Flows

Better Auth exposes native JSON APIs with `bearer()` enabled (`apps/api/src/auth/auth.config.ts`). Every successful sign-in returns a bearer session token alongside the user object.

### Email & Password Sign-In

```http
POST /api/auth/sign-in/email HTTP/1.1
Host: api.scace.io
Content-Type: application/json

{
  "email": "grace@acme-hardware.co.ke",
  "password": "your-strong-password",
  "rememberMe": true
}
```

Response:

```json
{
  "redirect": false,
  "token": "bA9s...",
  "user": {
    "id": "usr_01J...",
    "email": "grace@acme-hardware.co.ke",
    "name": "Grace Wanjiku",
    "emailVerified": true
  }
}
```

If email verification is pending (`HTTP 403`), send a 6-digit verification OTP with `"type": "email-verification"` and verify via `POST /api/auth/email-otp/verify-email`.

### Passwordless 6-Digit Email OTP Sign-In

1. **Send 6-digit OTP** (`POST /api/auth/email-otp/send-verification-otp`):

```json
{
  "email": "grace@acme-hardware.co.ke",
  "type": "sign-in"
}
```

Supported `type` values: `"sign-in"`, `"email-verification"`, `"forget-password"`, `"change-email"`. Codes expire in **10 minutes** (`allowedAttempts: 5`).

2. **Exchange Email + 6-digit OTP for a Session Token** (`POST /api/auth/sign-in/email-otp`):

```json
{
  "email": "grace@acme-hardware.co.ke",
  "otp": "482910"
}
```

```kotlin
suspend fun signInWithEmailOtp(
    http: OkHttpClient,
    email: String,
    otp: String,
): String {
    val payload = """{"email":"$email","otp":"$otp"}"""
        .toRequestBody("application/json".toMediaType())
    val req = Request.Builder()
        .url("https://api.scace.io/api/auth/sign-in/email-otp")
        .post(payload)
        .build()

    val body = http.newCall(req).execute().use { res ->
        check(res.isSuccessful) { "OTP sign-in failed: HTTP ${res.code}" }
        res.body!!.string()
    }
    return Json.parseToJsonElement(body)
        .jsonObject["token"]!!.jsonPrimitive.content
}
```

---

## 4. Chrome Custom Tabs OAuth2 PKCE Flow

Use **OAuth2 Authorization Code + PKCE (`S256`)** when you want Scace Auth's hosted UI (`https://auth.scace.io`) to handle Sign-In (**Passkeys**, **Email + Password**, **6-digit Email OTP**, **Enterprise SSO**), consent, and organization selection automatically, returning scoped `access_token` + rotating `refresh_token` credentials.

### Step 1: Use the Built-in First-Party Client (`scace_android`) or Register a Per-Organization Client

For the first-party Scace Workforce Android app, set `client_id` to `scace_android` directly—Scace API automatically provisions a first-party `PUBLIC_PKCE` client (`scace_android_<organizationId>`) for the active workspace and enables `ANDROID_MOBILE` device registration, `scace://oauth/callback`, and `/android/callback`.

If you want to register a custom per-organization Android OAuth client instead, create one via `POST /api/v1/auth/oauth-clients`:

```json
{
  "name": "Scace Android Operations App",
  "clientType": "PUBLIC_PKCE",
  "appCategory": "ANDROID_MOBILE",
  "authMethods": ["none"],
  "allowedGrantTypes": ["authorization_code", "refresh_token"],
  "redirectUris": [
    "scace://oauth/callback",
    "https://auth.scace.io/android/callback"
  ],
  "allowedScopes": [
    "openid",
    "profile",
    "email",
    "offline_access",
    "erpWorkspace:read",
    "organizationSettings:read",
    "staff:read",
    "staff:selfUpdate",
    "location:read",
    "device:read",
    "device:checkIn",
    "workShift:read",
    "workShift:clockIn",
    "workItem:read",
    "workItem:create",
    "workItem:update",
    "workItem:logTime",
    "workItem:submitReview",
    "workItem:approve",
    "workItem:complete",
    "timeOff:read",
    "timeOff:request",
    "timeOff:approve",
    "storage:read",
    "storage:upload",
    "order:read",
    "invoice:read",
    "receipt:read",
    "communication:read"
  ],
  "isFirstParty": true,
  "requireConsent": false
}
```

### Step 2: Generate PKCE (`S256`) & Launch Chrome Custom Tabs

`https://auth.scace.io/android/callback` in Scace Auth forwards validated authorization parameters (`code`, `state`, `iss`, `error`, `error_description`) directly back to `scace://oauth/callback`.

```kotlin
fun generateCodeVerifier(): String {
    val bytes = ByteArray(48)
    SecureRandom().nextBytes(bytes)
    return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
}

fun generateCodeChallengeS256(verifier: String): String {
    val digest = MessageDigest.getInstance("SHA-256")
        .digest(verifier.toByteArray(Charsets.US_ASCII))
    return Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
}

fun launchScaceCustomTabsLogin(
    context: Context,
    clientId: String = "scace_android",
    redirectUri: String = "scace://oauth/callback",
    codeChallenge: String,
    state: String,
    scope: String = "openid profile email offline_access erpWorkspace:read organizationSettings:read staff:read location:read workShift:read workShift:clockIn workItem:read communication:read",
) {
    val authUri = Uri.parse("https://auth.scace.io/oauth/consent").buildUpon()
        .appendQueryParameter("client_id", clientId)
        .appendQueryParameter("redirect_uri", redirectUri)
        .appendQueryParameter("response_type", "code")
        .appendQueryParameter("scope", scope)
        .appendQueryParameter("state", state)
        .appendQueryParameter("code_challenge", codeChallenge)
        .appendQueryParameter("code_challenge_method", "S256")
        .appendQueryParameter("device_identifier", "android-device-uuid")
        .appendQueryParameter("device_name", Build.MODEL)
        .appendQueryParameter("device_os_version", "Android ${Build.VERSION.RELEASE}")
        .appendQueryParameter("device_app_version", BuildConfig.VERSION_NAME)
        .build()

    CustomTabsIntent.Builder().build().launchUrl(context, authUri)
}
```

### Step 3: Exchange Authorization Code for Tokens (`POST /api/v1/oauth/token`)

Inside `MainActivity` / callback handler, verify the returned `state` equals the saved `state`, then exchange `code` + `code_verifier`:

```http
POST /api/v1/oauth/token HTTP/1.1
Host: api.scace.io
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&client_id=scace_android&code=scace_ac_...&redirect_uri=scace%3A%2F%2Foauth%2Fcallback&code_verifier=...
```

Refresh tokens use rotation with reuse detection (`POST /api/v1/oauth/token` with `grant_type=refresh_token`). Sign-out revokes tokens via `POST /api/v1/oauth/revoke`.

---

## 5. Multi-Organization Context & API Requests

An organization user can belong to multiple Scace workspaces. After signing in natively (Passkey, Email/Password, or Email OTP):

1. Fetch the user's memberships and active workspace via `GET /api/v1/me`:

```http
GET /api/v1/me HTTP/1.1
Host: api.scace.io
Authorization: Bearer <token>
```

2. Pass `X-Organization-Id: <organizationId>` on workspace-scoped API calls (or update the session default via `POST /api/auth/organization/set-active` with `{ "organizationId": "..." }`).

---

## 6. Mobile Security Checklist

- **Verify `/.well-known/assetlinks.json` before release:** Confirm both debug/internal and Play App Signing SHA-256 fingerprints are present in `ANDROID_APP_SHA256_FINGERPRINTS`.
- **Encrypt tokens at rest:** Store bearer session tokens, OAuth2 `access_token`s, and `refresh_token`s with Android Keystore-backed `EncryptedSharedPreferences` or encrypted DataStore — never plaintext `SharedPreferences`.
- **Enforce `S256` PKCE & `state`:** Never use `plain` code challenges or embed static client secrets in Android APKs; keep `PUBLIC_PKCE` with `authMethods: ["none"]`.
- **Bind single-use passkey challenges:** Native passkey `challengeToken`s expire in 5 minutes and are atomically consumed on first verification attempt.
- **Avoid embedded WebViews for OAuth2:** Always use Chrome Custom Tabs so users benefit from browser autofill, saved passkeys, and Android system security.
