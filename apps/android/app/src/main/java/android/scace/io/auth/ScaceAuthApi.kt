package android.scace.io.auth

import android.scace.io.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.FormBody
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class ScaceAuthApi(
    val apiBaseUrl: String = BuildConfig.SCACE_API_BASE_URL.trim().ifBlank { DEFAULT_API_BASE_URL },
    val authBaseUrl: String = BuildConfig.SCACE_AUTH_BASE_URL.trim().ifBlank { DEFAULT_AUTH_BASE_URL },
    private val httpClient: OkHttpClient = defaultHttpClient()
) {
    companion object {
        const val DEFAULT_API_BASE_URL = "https://api.scace.io"
        const val DEFAULT_AUTH_BASE_URL = "https://auth.scace.io"
        private val JSON_MEDIA = "application/json; charset=utf-8".toMediaType()

        fun defaultHttpClient(): OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .build()
    }

    private fun apiUrl(path: String): String {
        val cleanBase = apiBaseUrl.trimEnd('/')
        val cleanPath = if (path.startsWith("/")) path else "/$path"
        return "$cleanBase$cleanPath"
    }

    private fun enc(value: String): String = URLEncoder.encode(value, Charsets.UTF_8.name())

    private fun Request.Builder.withAuthHeaders(
        bearerToken: String,
        organizationId: String? = null,
        deviceCheckInToken: String? = null
    ): Request.Builder {
        header("Authorization", "Bearer $bearerToken")
        if (!organizationId.isNullOrBlank()) {
            header("X-Organization-Id", organizationId)
        }
        if (!deviceCheckInToken.isNullOrBlank()) {
            header("X-Device-Checkin-Token", deviceCheckInToken)
        }
        return this
    }

    private suspend fun executeRaw(request: Request): Pair<Int, String> = withContext(Dispatchers.IO) {
        httpClient.newCall(request).execute().use { response ->
            response.code to (response.body?.string().orEmpty())
        }
    }

    private fun extractErrorMessage(body: String, fallback: String): String {
        if (body.isBlank()) return fallback
        return runCatching {
            val obj = JSONObject(body)
            obj.optString("error_description").takeIf { it.isNotBlank() }
                ?: obj.optString("message").takeIf { it.isNotBlank() }
                ?: obj.optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() }
                ?: obj.optString("error").takeIf { it.isNotBlank() && !it.startsWith("{") }
                ?: fallback
        }.getOrDefault(fallback)
    }

    private fun extractErrorResult(code: Int, body: String, fallback: String): ApiCallResult<Nothing> {
        if (code == 401) {
            return ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
        }
        val errorCode = runCatching {
            val obj = JSONObject(body)
            obj.optString("code").takeIf { it.isNotBlank() && it != "null" }
                ?: obj.optJSONObject("error")?.optString("code")?.takeIf { it.isNotBlank() && it != "null" }
        }.getOrNull()
        val detailIds = runCatching {
            val obj = JSONObject(body)
            val arr = obj.optJSONArray("runningTimerIds")
                ?: obj.optJSONArray("incompleteWorkItemIds")
                ?: JSONArray()
            buildList {
                for (i in 0 until arr.length()) {
                    arr.optString(i).takeIf { it.isNotBlank() }?.let(::add)
                }
            }
        }.getOrDefault(emptyList())
        return ApiCallResult.Error(
            message = extractErrorMessage(body, fallback),
            statusCode = code,
            errorCode = errorCode,
            detailIds = detailIds
        )
    }

    private fun optStringOrNull(obj: JSONObject?, key: String): String? {
        val v = obj?.optString(key).orEmpty()
        return if (v.isBlank() || v == "null") null else v
    }

    private fun extractArray(body: String, vararg keys: String): JSONArray {
        val trimmed = body.trim()
        if (trimmed.isBlank()) return JSONArray()
        if (trimmed.startsWith("[")) return JSONArray(trimmed)
        val root = JSONObject(trimmed)
        for (k in keys) {
            root.optJSONArray(k)?.let { return it }
        }
        return root.optJSONArray("items")
            ?: root.optJSONArray("data")
            ?: JSONArray()
    }

    private fun parseUser(userObj: JSONObject?): ScaceUserSummary {
        return ScaceUserSummary(
            id = userObj?.optString("id").orEmpty(),
            email = userObj?.optString("email").orEmpty(),
            name = userObj?.optString("name").orEmpty().ifBlank {
                userObj?.optString("email")?.substringBefore('@').orEmpty()
            },
            emailVerified = userObj?.optBoolean("emailVerified", true) ?: true
        )
    }

    private fun parseOrganizations(root: JSONObject): List<OrganizationMembership> {
        val array = root.optJSONArray("organizations")
            ?: root.optJSONObject("data")?.optJSONArray("organizations")
            ?: JSONArray()
        return buildList {
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                val orgObj = item.optJSONObject("organization") ?: item
                val id = orgObj.optString("id").ifBlank { item.optString("organizationId") }
                val name = orgObj.optString("name").ifBlank { id }
                val slug = orgObj.optString("slug")
                val role = item.optString("role").ifBlank {
                    orgObj.optString("role").ifBlank { "staff" }
                }
                if (id.isNotBlank()) {
                    add(OrganizationMembership(id = id, name = name, slug = slug, role = role))
                }
            }
        }
    }

    // ==========================================
    // Auth, OAuth, Passkeys & Session
    // ==========================================

    suspend fun signInWithEmail(
        email: String,
        password: String,
        rememberMe: Boolean = true
    ): EmailSignInResult = runCatching {
        val payload = JSONObject().apply {
            put("email", email.trim())
            put("password", password)
            put("rememberMe", rememberMe)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/sign-in/email"))
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> {
                val root = JSONObject(body)
                val token = root.optString("token")
                if (token.isBlank()) {
                    EmailSignInResult.Error("Sign-in succeeded without a session token.", code)
                } else {
                    EmailSignInResult.Success(
                        token = token,
                        user = parseUser(root.optJSONObject("user"))
                    )
                }
            }
            403 -> EmailSignInResult.EmailVerificationRequired(
                extractErrorMessage(body, "Email verification is required before signing in.")
            )
            else -> EmailSignInResult.Error(
                extractErrorMessage(body, "Sign-in failed (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        EmailSignInResult.Error(error.message ?: "Network error during sign-in.")
    }

    suspend fun sendVerificationOtp(
        email: String,
        purpose: EmailOtpPurpose
    ): OtpActionResult = runCatching {
        val payload = JSONObject().apply {
            put("email", email.trim())
            put("type", purpose.wireValue)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/email-otp/send-verification-otp"))
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            OtpActionResult.Success("6-digit verification code sent to ${email.trim()}.")
        } else {
            OtpActionResult.Error(
                extractErrorMessage(body, "Unable to send OTP (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        OtpActionResult.Error(error.message ?: "Network error while sending OTP.")
    }

    suspend fun verifyEmailOtp(
        email: String,
        otp: String
    ): ApiCallResult<ScaceUserSummary> = runCatching {
        val payload = JSONObject().apply {
            put("email", email.trim())
            put("otp", otp.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/email-otp/verify-email"))
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = if (body.isNotBlank()) JSONObject(body) else JSONObject()
            ApiCallResult.Success(parseUser(root.optJSONObject("user")))
        } else {
            ApiCallResult.Error(
                extractErrorMessage(body, "Email verification failed (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error verifying email OTP.")
    }

    suspend fun signInWithEmailOtp(
        email: String,
        otp: String
    ): EmailSignInResult = runCatching {
        val payload = JSONObject().apply {
            put("email", email.trim())
            put("otp", otp.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/sign-in/email-otp"))
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val token = root.optString("token")
            if (token.isBlank()) {
                EmailSignInResult.Error("OTP sign-in response did not include a token.", code)
            } else {
                EmailSignInResult.Success(
                    token = token,
                    user = parseUser(root.optJSONObject("user"))
                )
            }
        } else {
            EmailSignInResult.Error(
                extractErrorMessage(body, "OTP sign-in failed (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        EmailSignInResult.Error(error.message ?: "Network error during OTP sign-in.")
    }

    suspend fun resetPasswordWithOtp(
        email: String,
        otp: String,
        newPassword: String
    ): OtpActionResult = runCatching {
        val payload = JSONObject().apply {
            put("email", email.trim())
            put("otp", otp.trim())
            put("password", newPassword)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/email-otp/reset-password"))
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            OtpActionResult.Success("Password updated. You can now sign in with your new password.")
        } else {
            OtpActionResult.Error(
                extractErrorMessage(body, "Password reset failed (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        OtpActionResult.Error(error.message ?: "Network error resetting password.")
    }

    suspend fun postPasskeyRegisterOptions(
        bearerToken: String,
        organizationId: String? = null,
        authenticatorAttachment: String = "platform",
        name: String
    ): ApiCallResult<PasskeyOptionsResult> = runCatching {
        val payload = JSONObject().apply {
            put("authenticatorAttachment", authenticatorAttachment)
            put("name", name)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys/register/options"))
            .withAuthHeaders(bearerToken, organizationId)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        parsePasskeyOptionsResponse(code, body)
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error fetching passkey registration options.")
    }

    suspend fun postPasskeyRegisterVerify(
        bearerToken: String,
        organizationId: String? = null,
        challengeToken: String,
        registrationResponseJson: String,
        name: String
    ): ApiCallResult<ServerPasskeyRecord> = runCatching {
        val responseElement = runCatching { JSONObject(registrationResponseJson) }.getOrNull()
        val payload = JSONObject().apply {
            put("challengeToken", challengeToken)
            put("name", name)
            if (responseElement != null) {
                put("response", responseElement)
            } else {
                put("response", registrationResponseJson)
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys/register/verify"))
            .withAuthHeaders(bearerToken, organizationId)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> {
                val root = if (body.isNotBlank()) JSONObject(body) else JSONObject()
                val passkeyObj = root.optJSONObject("passkey") ?: root
                ApiCallResult.Success(parseServerPasskeyRecord(passkeyObj, fallbackName = name))
            }
            else -> extractErrorResult(code, body, "Passkey registration verification failed (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error verifying passkey registration.")
    }

    suspend fun postPasskeyAuthenticateOptions(
        emailHint: String? = null
    ): ApiCallResult<PasskeyOptionsResult> = runCatching {
        val payload = JSONObject().apply {
            if (!emailHint.isNullOrBlank()) {
                put("email", emailHint.trim())
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys/authenticate/options"))
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        parsePasskeyOptionsResponse(code, body)
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error starting passkey authentication.")
    }

    suspend fun postPasskeyAuthenticateVerify(
        challengeToken: String,
        authenticationResponseJson: String
    ): ApiCallResult<PasskeyAuthVerifyResult> = runCatching {
        val responseElement = runCatching { JSONObject(authenticationResponseJson) }.getOrNull()
        val payload = JSONObject().apply {
            put("challengeToken", challengeToken)
            if (responseElement != null) {
                put("response", responseElement)
            } else {
                put("response", authenticationResponseJson)
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys/authenticate/verify"))
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val token = root.optString("token")
            if (token.isBlank()) {
                ApiCallResult.Error("Passkey verification did not return a session token.", code)
            } else {
                ApiCallResult.Success(
                    PasskeyAuthVerifyResult(
                        token = token,
                        expiresAt = root.optString("expiresAt").takeIf { it.isNotBlank() },
                        user = parseUser(root.optJSONObject("user")),
                        activeOrganizationId = root.optString("activeOrganizationId").takeIf { it.isNotBlank() },
                        organizations = parseOrganizations(root)
                    )
                )
            }
        } else {
            ApiCallResult.Error(
                extractErrorMessage(body, "Passkey authentication failed (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error verifying passkey assertion.")
    }

    suspend fun listPasskeys(
        bearerToken: String,
        organizationId: String? = null
    ): ApiCallResult<List<ServerPasskeyRecord>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys"))
            .withAuthHeaders(bearerToken, organizationId)
            .get()
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> {
                val array = extractArray(body, "passkeys", "data")
                val records = buildList {
                    for (i in 0 until array.length()) {
                        val obj = array.optJSONObject(i) ?: continue
                        add(parseServerPasskeyRecord(obj))
                    }
                }
                ApiCallResult.Success(records)
            }
            else -> extractErrorResult(code, body, "Failed to load passkeys (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error loading passkeys.")
    }

    suspend fun renamePasskey(
        bearerToken: String,
        organizationId: String? = null,
        passkeyId: String,
        name: String
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("name", name.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys/${enc(passkeyId)}"))
            .withAuthHeaders(bearerToken, organizationId)
            .patch(payload)
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> ApiCallResult.Success(Unit)
            else -> extractErrorResult(code, body, "Failed to rename passkey (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error renaming passkey.")
    }

    suspend fun deletePasskey(
        bearerToken: String,
        organizationId: String? = null,
        passkeyId: String
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys/${enc(passkeyId)}"))
            .withAuthHeaders(bearerToken, organizationId)
            .delete()
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> ApiCallResult.Success(Unit)
            else -> extractErrorResult(code, body, "Failed to delete passkey (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error deleting passkey.")
    }

    suspend fun getAndroidPasskeyConfig(): ApiCallResult<AndroidPasskeyServerConfig> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/auth/passkeys/android-config"))
            .get()
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val fingerprints = buildList {
                val arr = root.optJSONArray("sha256CertFingerprints")
                    ?: root.optJSONArray("sha256_cert_fingerprints")
                    ?: JSONArray()
                for (i in 0 until arr.length()) {
                    val fp = arr.optString(i)
                    if (fp.isNotBlank()) add(fp)
                }
            }
            ApiCallResult.Success(
                AndroidPasskeyServerConfig(
                    packageName = root.optString("packageName").ifBlank { "android.scace.io" },
                    rpId = root.optString("rpId").ifBlank { "scace.io" },
                    rpName = root.optString("rpName").ifBlank { "Scace" },
                    sha256Fingerprints = fingerprints,
                    assetLinksUrl = root.optString("assetLinksUrl").ifBlank { "$authBaseUrl/.well-known/assetlinks.json" }
                )
            )
        } else {
            ApiCallResult.Error(
                extractErrorMessage(body, "Failed to fetch Android passkey config (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error fetching Android passkey config.")
    }

    suspend fun exchangeOAuthCode(
        clientId: String,
        code: String,
        redirectUri: String,
        codeVerifier: String
    ): ApiCallResult<OAuthTokenResult> = runCatching {
        val form = FormBody.Builder()
            .add("grant_type", "authorization_code")
            .add("client_id", clientId)
            .add("code", code)
            .add("redirect_uri", redirectUri)
            .add("code_verifier", codeVerifier)
            .build()

        val req = Request.Builder()
            .url(apiUrl("/api/v1/oauth/token"))
            .post(form)
            .build()

        val (statusCode, body) = executeRaw(req)
        parseOAuthTokenResponse(statusCode, body)
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error exchanging authorization code.")
    }

    suspend fun refreshOAuthToken(
        clientId: String,
        refreshToken: String
    ): ApiCallResult<OAuthTokenResult> = runCatching {
        val form = FormBody.Builder()
            .add("grant_type", "refresh_token")
            .add("client_id", clientId)
            .add("refresh_token", refreshToken)
            .build()

        val req = Request.Builder()
            .url(apiUrl("/api/v1/oauth/token"))
            .post(form)
            .build()

        val (statusCode, body) = executeRaw(req)
        parseOAuthTokenResponse(statusCode, body)
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error refreshing OAuth token.")
    }

    suspend fun revokeOAuthToken(
        clientId: String,
        token: String
    ): ApiCallResult<Unit> = runCatching {
        val form = FormBody.Builder()
            .add("token", token)
            .add("client_id", clientId)
            .build()

        val req = Request.Builder()
            .url(apiUrl("/api/v1/oauth/revoke"))
            .post(form)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(Unit)
        } else {
            ApiCallResult.Error(extractErrorMessage(body, "Token revocation failed (HTTP $code)."), code)
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error revoking token.")
    }

    suspend fun fetchMe(
        bearerToken: String,
        organizationId: String? = null
    ): ApiCallResult<MeProfileResult> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/me"))
            .withAuthHeaders(bearerToken, organizationId)
            .get()
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> {
                val root = JSONObject(body)
                val userObj = root.optJSONObject("user") ?: root
                val activeOrg = root.optString("activeOrganizationId").takeIf { it.isNotBlank() }
                    ?: root.optJSONObject("session")?.optString("activeOrganizationId")?.takeIf { it.isNotBlank() }
                val orgs = parseOrganizations(root)
                ApiCallResult.Success(
                    MeProfileResult(
                        user = parseUser(userObj),
                        activeOrganizationId = activeOrg ?: orgs.firstOrNull()?.id,
                        organizations = orgs
                    )
                )
            }
            else -> extractErrorResult(code, body, "Failed to load profile from /api/v1/me (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error loading profile.")
    }

    suspend fun setActiveOrganization(
        bearerToken: String,
        organizationId: String
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("organizationId", organizationId)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/organization/set-active"))
            .withAuthHeaders(bearerToken, organizationId)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> ApiCallResult.Success(Unit)
            else -> extractErrorResult(code, body, "Failed to switch organization (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error switching organization.")
    }

    suspend fun updateAuthUser(
        bearerToken: String,
        name: String
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("name", name.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/update-user"))
            .withAuthHeaders(bearerToken)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to update account name (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating account name.") }

    suspend fun changePassword(
        bearerToken: String,
        currentPassword: String,
        newPassword: String,
        revokeOtherSessions: Boolean = false
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("currentPassword", currentPassword)
            put("newPassword", newPassword)
            put("revokeOtherSessions", revokeOtherSessions)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/change-password"))
            .withAuthHeaders(bearerToken)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to change password (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error changing password.") }

    suspend fun listAuthSessions(
        bearerToken: String
    ): ApiCallResult<List<AuthSessionDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/auth/list-sessions"))
            .withAuthHeaders(bearerToken)
            .get()
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "sessions", "items", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseAuthSession(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load active sessions (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading active sessions.") }

    suspend fun revokeAuthSession(
        bearerToken: String,
        sessionToken: String
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("token", sessionToken)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/auth/revoke-session"))
            .withAuthHeaders(bearerToken)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to revoke session (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error revoking session.") }

    suspend fun revokeAllAuthSessions(
        bearerToken: String
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/auth/revoke-sessions"))
            .withAuthHeaders(bearerToken)
            .post("{}".toRequestBody(JSON_MEDIA))
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to revoke all sessions (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error revoking all sessions.") }

    suspend fun getCurrentOrganization(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<OrganizationOverviewDto> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/organizations/current"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseOrganizationOverview(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to load organization overview (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading organization overview.") }

    suspend fun listMyInvitations(
        bearerToken: String
    ): ApiCallResult<List<OrganizationInvitationDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/organizations/invitations/mine"))
            .withAuthHeaders(bearerToken)
            .get()
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "invitations", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseOrganizationInvitation(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load invitations (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading invitations.") }

    suspend fun respondToInvitation(
        bearerToken: String,
        invitationId: String,
        accept: Boolean
    ): ApiCallResult<Unit> = runCatching {
        val action = if (accept) "accept" else "reject"
        val req = Request.Builder()
            .url(apiUrl("/api/v1/organizations/invitations/${enc(invitationId)}/$action"))
            .withAuthHeaders(bearerToken)
            .post("{}".toRequestBody(JSON_MEDIA))
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to $action invitation (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error responding to invitation.") }

    suspend fun listCommunicationOutbox(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 25,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<CommunicationOutboxEventDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/communications/outbox?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "events", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseOutboxEvent(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load notifications outbox (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading notifications outbox.") }

    suspend fun acknowledgeCommunicationOutbox(
        bearerToken: String,
        organizationId: String?,
        eventId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("status", "ACKNOWLEDGED")
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/communications/outbox/${enc(eventId)}/acknowledge"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to acknowledge notification (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error acknowledging notification.") }

    // ==========================================
    // Staff Profiles & Directory
    // ==========================================

    suspend fun fetchStaffMe(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<StaffProfileDto> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/staff/me"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val obj = root.optJSONObject("staff") ?: root.optJSONObject("data") ?: root
            ApiCallResult.Success(parseStaffProfile(obj))
        } else {
            extractErrorResult(code, body, "Failed to load staff profile (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading staff profile.") }

    suspend fun updateStaffMe(
        bearerToken: String,
        organizationId: String?,
        displayName: String? = null,
        phone: String? = null,
        timezone: String? = null,
        emergencyContact: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<StaffProfileDto> = runCatching {
        val payload = JSONObject().apply {
            if (!displayName.isNullOrBlank()) put("displayName", displayName.trim())
            if (phone != null) put("phone", phone.trim().ifBlank { JSONObject.NULL })
            if (!timezone.isNullOrBlank()) put("timezone", timezone.trim())
            if (emergencyContact != null) {
                put("metadata", JSONObject().apply {
                    put("emergencyContact", emergencyContact.trim())
                })
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/staff/me"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .patch(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseStaffProfile(root.optJSONObject("staff") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to update staff profile (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating staff profile.") }

    suspend fun listStaff(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 100,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<StaffProfileDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/staff?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "staff", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseStaffProfile(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load staff directory (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading staff directory.") }

    // ==========================================
    // Registered Devices & Staff PIN/Badge Check-In
    // ==========================================

    suspend fun listDevices(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<DeviceSummaryDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/devices?limit=50"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "devices", "data")
            val devices = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseDeviceSummary(it)) }
                }
            }
            ApiCallResult.Success(devices)
        } else {
            extractErrorResult(code, body, "Failed to load devices (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading devices.") }

    suspend fun checkInDevice(
        bearerToken: String,
        organizationId: String?,
        pin: String? = null,
        badgeCode: String? = null,
        deviceId: String? = null,
        staffId: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<DeviceCheckInState> = runCatching {
        val payload = JSONObject().apply {
            if (!pin.isNullOrBlank()) put("pin", pin.trim())
            if (!badgeCode.isNullOrBlank()) put("badgeCode", badgeCode.trim())
            if (!deviceId.isNullOrBlank()) put("deviceId", deviceId)
            if (!staffId.isNullOrBlank()) put("staffId", staffId)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/devices/check-in"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val session = root.optJSONObject("checkInSession") ?: JSONObject()
            val device = root.optJSONObject("device")
            val branch = root.optJSONObject("branch")
            val operator = root.optJSONObject("operator")
            ApiCallResult.Success(
                DeviceCheckInState(
                    checkInSessionId = session.optString("id").ifBlank { root.optString("checkInSessionId") },
                    checkInToken = root.optString("checkInToken"),
                    deviceId = session.optString("deviceId").ifBlank { device?.optString("id").orEmpty() },
                    deviceName = device?.optString("name").orEmpty(),
                    deviceCode = device?.optString("deviceCode").orEmpty(),
                    locationId = optStringOrNull(session, "locationId") ?: optStringOrNull(branch, "id"),
                    locationName = optStringOrNull(branch, "name"),
                    staffId = session.optString("staffId").ifBlank { operator?.optString("staffId").orEmpty() },
                    staffDisplayName = operator?.optString("displayName").orEmpty(),
                    employeeCode = operator?.optString("employeeCode").orEmpty(),
                    expiresAt = root.optString("expiresAt").ifBlank { session.optString("expiresAt") }
                )
            )
        } else {
            extractErrorResult(code, body, "Device check-in failed (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error during device check-in.") }

    suspend fun checkOutDevice(
        bearerToken: String,
        organizationId: String?,
        reason: String? = "USER_CHECKOUT",
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            if (!reason.isNullOrBlank()) put("reason", reason)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/devices/check-out"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Device check-out failed (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error during device check-out.") }

    suspend fun updateStaffDeviceCredential(
        bearerToken: String,
        organizationId: String?,
        staffId: String,
        pin: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("pin", pin.trim())
            put("isActive", true)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/devices/staff/${enc(staffId)}/credential"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .put(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to update device PIN credential (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating PIN credential.") }

    // ==========================================
    // Work Shifts, Workspace, Attendance, Handovers & Swaps
    // ==========================================

    suspend fun fetchShiftWorkspace(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<ShiftWorkspaceDto> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/my-workspace"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseShiftWorkspace(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to load shift workspace (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading shift workspace.") }

    suspend fun getShiftAttendancePolicy(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<ShiftAttendancePolicyDto> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/policy"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseShiftPolicy(root.optJSONObject("policy") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to load shift attendance policy (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading attendance policy.") }

    suspend fun updateShiftAttendancePolicy(
        bearerToken: String,
        organizationId: String?,
        geofenceEnforcementMode: String? = null,
        defaultGeofenceRadiusMeters: Int? = null,
        requireManagerApprovalForExceptions: Boolean? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<ShiftAttendancePolicyDto> = runCatching {
        val payload = JSONObject().apply {
            if (!geofenceEnforcementMode.isNullOrBlank()) put("geofenceEnforcementMode", geofenceEnforcementMode)
            if (defaultGeofenceRadiusMeters != null) put("defaultGeofenceRadiusMeters", defaultGeofenceRadiusMeters)
            if (requireManagerApprovalForExceptions != null) put("requireManagerApprovalForExceptions", requireManagerApprovalForExceptions)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/policy"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .put(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseShiftPolicy(root.optJSONObject("policy") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to update attendance policy (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating attendance policy.") }

    suspend fun reviewAttendance(
        bearerToken: String,
        organizationId: String?,
        attendanceId: String,
        approve: Boolean,
        note: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<AttendanceLogDto> = runCatching {
        val payload = JSONObject().apply {
            put("approve", approve)
            if (!note.isNullOrBlank()) put("note", note.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/attendance/${enc(attendanceId)}/review"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseAttendanceLog(root.optJSONObject("attendance") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to review attendance log (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error reviewing attendance.") }

    suspend fun listWorkShifts(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 100,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<WorkShiftDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "shifts", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseWorkShift(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load shifts (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading shifts.") }

    suspend fun claimWorkShift(
        bearerToken: String,
        organizationId: String?,
        shiftId: String,
        staffId: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkShiftDto> = runCatching {
        val payload = JSONObject().apply {
            if (!staffId.isNullOrBlank()) put("staffId", staffId)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/${enc(shiftId)}/claim"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseWorkShift(root.optJSONObject("shift") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to claim shift (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error claiming shift.") }

    suspend fun createShiftSwap(
        bearerToken: String,
        organizationId: String?,
        shiftId: String,
        requestType: String,
        targetStaffId: String? = null,
        reason: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<ShiftSwapDto> = runCatching {
        val payload = JSONObject().apply {
            put("requestType", requestType)
            if (!targetStaffId.isNullOrBlank()) put("targetStaffId", targetStaffId)
            if (!reason.isNullOrBlank()) put("reason", reason.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/${enc(shiftId)}/swap-requests"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseShiftSwap(root.optJSONObject("swapRequest") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to create shift swap request (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error creating shift swap request.") }

    suspend fun listShiftSwaps(
        bearerToken: String,
        organizationId: String?,
        status: String? = null,
        limit: Int = 50,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<ShiftSwapDto>> = runCatching {
        val query = buildString {
            append("?limit=$limit")
            if (!status.isNullOrBlank()) append("&status=${enc(status)}")
        }
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/swaps$query"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "swaps", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseShiftSwap(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load shift swaps (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading shift swaps.") }

    suspend fun respondToShiftSwap(
        bearerToken: String,
        organizationId: String?,
        swapId: String,
        accept: Boolean,
        note: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<ShiftSwapDto> = runCatching {
        val payload = JSONObject().apply {
            put("accept", accept)
            if (!note.isNullOrBlank()) put("note", note.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/swaps/${enc(swapId)}/respond"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseShiftSwap(root.optJSONObject("swapRequest") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to respond to shift swap (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error responding to shift swap.") }

    suspend fun listShiftHandovers(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 50,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<ShiftHandoverDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/handovers?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "handovers", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseShiftHandover(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load shift handovers (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading shift handovers.") }

    suspend fun listAttendanceLogs(
        bearerToken: String,
        organizationId: String?,
        status: String? = null,
        limit: Int = 50,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<AttendanceLogDto>> = runCatching {
        val query = buildString {
            append("?limit=$limit")
            if (!status.isNullOrBlank()) append("&status=${enc(status)}")
        }
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/attendance$query"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "attendance", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseAttendanceLog(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load attendance logs (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading attendance logs.") }

    suspend fun clockInAttendance(
        bearerToken: String,
        organizationId: String?,
        shiftId: String? = null,
        locationId: String? = null,
        latitude: Double? = null,
        longitude: Double? = null,
        deviceId: String? = null,
        deviceCheckInSessionId: String? = null,
        verificationMethod: String = "GEO",
        deviceCheckInToken: String? = null
    ): ApiCallResult<AttendanceLogDto> = runCatching {
        val payload = JSONObject().apply {
            if (!shiftId.isNullOrBlank()) put("shiftId", shiftId)
            if (!locationId.isNullOrBlank()) put("locationId", locationId)
            if (latitude != null) put("latitude", latitude)
            if (longitude != null) put("longitude", longitude)
            if (!deviceId.isNullOrBlank()) put("deviceId", deviceId)
            if (!deviceCheckInSessionId.isNullOrBlank()) put("deviceCheckInSessionId", deviceCheckInSessionId)
            put("verificationMethod", verificationMethod)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/attendance/clock-in"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseAttendanceLog(root.optJSONObject("attendance") ?: root))
        } else {
            extractErrorResult(code, body, "Clock-in failed (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error clocking in.") }

    suspend fun toggleAttendanceBreak(
        bearerToken: String,
        organizationId: String?,
        attendanceId: String,
        action: String, // "START" or "END"
        deviceCheckInToken: String? = null
    ): ApiCallResult<AttendanceLogDto> = runCatching {
        val payload = JSONObject().apply {
            put("action", action)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/attendance/${enc(attendanceId)}/break"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseAttendanceLog(root.optJSONObject("attendance") ?: root))
        } else {
            extractErrorResult(code, body, "Break update failed (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating break.") }

    suspend fun clockOutAttendance(
        bearerToken: String,
        organizationId: String?,
        attendanceId: String,
        latitude: Double? = null,
        longitude: Double? = null,
        handoverNotes: String? = null,
        handoverChecklist: List<HandoverChecklistItemDto> = emptyList(),
        carryOverWorkItemIds: List<String> = emptyList(),
        targetNextShiftId: String? = null,
        reassignCarryOverToNextShift: Boolean = false,
        deviceCheckInToken: String? = null
    ): ApiCallResult<AttendanceLogDto> = runCatching {
        val payload = JSONObject().apply {
            if (latitude != null) put("latitude", latitude)
            if (longitude != null) put("longitude", longitude)
            if (!handoverNotes.isNullOrBlank()) put("handoverNotes", handoverNotes.trim())
            if (handoverChecklist.isNotEmpty()) {
                put("handoverChecklist", JSONArray().apply {
                    handoverChecklist.forEach { item ->
                        put(JSONObject().apply {
                            put("id", item.id)
                            put("label", item.label)
                            put("done", item.done)
                        })
                    }
                })
            }
            if (carryOverWorkItemIds.isNotEmpty()) {
                put("carryOverWorkItemIds", JSONArray(carryOverWorkItemIds))
            }
            if (!targetNextShiftId.isNullOrBlank()) {
                put("targetNextShiftId", targetNextShiftId)
            }
            if (reassignCarryOverToNextShift) {
                put("reassignCarryOverToNextShift", true)
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/attendance/${enc(attendanceId)}/clock-out"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseAttendanceLog(root.optJSONObject("attendance") ?: root))
        } else {
            extractErrorResult(code, body, "Clock-out failed (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error clocking out.") }

    suspend fun acknowledgeHandover(
        bearerToken: String,
        organizationId: String?,
        handoverId: String,
        status: String = "ACKNOWLEDGED",
        note: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<ShiftHandoverDto> = runCatching {
        val payload = JSONObject().apply {
            put("status", status)
            if (!note.isNullOrBlank()) put("note", note.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/handovers/${enc(handoverId)}/acknowledge"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseShiftHandover(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Handover acknowledgment failed (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error acknowledging handover.") }

    // ==========================================
    // Work Items & Timers & Storage Proof Upload
    // ==========================================

    suspend fun listWorkItems(
        bearerToken: String,
        organizationId: String?,
        myQueueOnly: Boolean = false,
        limit: Int = 100,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<WorkItemDto>> = runCatching {
        val path = if (myQueueOnly) "/api/v1/work-items/my-queue?limit=$limit" else "/api/v1/work-items?limit=$limit"
        val req = Request.Builder()
            .url(apiUrl(path))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "workItems", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseWorkItem(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load work items (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading work items.") }

    suspend fun createWorkItem(
        bearerToken: String,
        organizationId: String?,
        title: String,
        description: String?,
        priority: String,
        assignedStaffId: String?,
        staffShiftId: String?,
        locationId: String?,
        dueAtIso: String?,
        checklist: List<WorkItemChecklistDto>,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemDto> = runCatching {
        val payload = JSONObject().apply {
            put("title", title.trim())
            if (!description.isNullOrBlank()) put("description", description.trim())
            put("priority", priority)
            if (!assignedStaffId.isNullOrBlank()) put("assignedStaffId", assignedStaffId)
            if (!staffShiftId.isNullOrBlank()) put("staffShiftId", staffShiftId)
            if (!locationId.isNullOrBlank()) put("locationId", locationId)
            if (!dueAtIso.isNullOrBlank()) put("dueAt", dueAtIso)
            if (checklist.isNotEmpty()) {
                put("checklist", JSONArray().apply {
                    checklist.forEach { c ->
                        put(JSONObject().apply {
                            put("id", c.id)
                            put("label", c.label)
                            put("done", c.done)
                        })
                    }
                })
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseWorkItem(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to create work item (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error creating work item.") }

    suspend fun updateWorkItemChecklist(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        checklist: List<WorkItemChecklistDto>,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemDto> = runCatching {
        val payload = JSONObject().apply {
            put("checklist", JSONArray().apply {
                checklist.forEach { c ->
                    put(JSONObject().apply {
                        put("id", c.id)
                        put("label", c.label)
                        put("done", c.done)
                    })
                }
            })
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .patch(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(parseWorkItem(JSONObject(body)))
        else extractErrorResult(code, body, "Failed to update checklist (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating checklist.") }

    suspend fun updateWorkItemPhotoProof(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        photoProofUrl: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemDto> = runCatching {
        val payload = JSONObject().apply {
            put("metadata", JSONObject().apply {
                put("photoProofUrl", photoProofUrl)
            })
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .patch(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(parseWorkItem(JSONObject(body)))
        else extractErrorResult(code, body, "Failed to attach photo proof to work item (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating photo proof.") }

    suspend fun updateWorkItemStatus(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        status: String,
        completionNotes: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemDto> = runCatching {
        val payload = JSONObject().apply {
            put("status", status)
            if (!completionNotes.isNullOrBlank()) put("completionNotes", completionNotes.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/status"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .patch(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(parseWorkItem(JSONObject(body)))
        else extractErrorResult(code, body, "Failed to update work item status (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating work item status.") }

    suspend fun submitWorkItemForReview(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        completionNotes: String? = null,
        waiveChecklist: Boolean = false,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemDto> = runCatching {
        val payload = JSONObject().apply {
            if (!completionNotes.isNullOrBlank()) put("completionNotes", completionNotes.trim())
            if (waiveChecklist) put("waiveChecklist", true)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/submit-review"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(parseWorkItem(JSONObject(body)))
        else extractErrorResult(code, body, "Failed to submit work item for review (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error submitting review.") }

    suspend fun reviewWorkItem(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        decision: String, // "APPROVE" | "REJECT"
        note: String? = null,
        targetStatus: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemDto> = runCatching {
        val payload = JSONObject().apply {
            put("decision", decision)
            if (!note.isNullOrBlank()) put("note", note.trim())
            if (!targetStatus.isNullOrBlank()) put("targetStatus", targetStatus)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/review"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(parseWorkItem(JSONObject(body)))
        else extractErrorResult(code, body, "Failed to submit work item review (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error reviewing work item.") }

    suspend fun startWorkItemTimer(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        notes: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemTimerDto> = runCatching {
        val payload = JSONObject().apply {
            if (!notes.isNullOrBlank()) put("notes", notes.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/time-entries/start"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseWorkItemTimer(root.optJSONObject("timeEntry") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to start timer (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error starting timer.") }

    suspend fun stopWorkItemTimer(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        entryId: String,
        notes: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkItemTimerDto> = runCatching {
        val payload = JSONObject().apply {
            if (!notes.isNullOrBlank()) put("notes", notes.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/time-entries/${enc(entryId)}/stop"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseWorkItemTimer(root.optJSONObject("timeEntry") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to stop timer (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error stopping timer.") }

    suspend fun uploadStorageObject(
        bearerToken: String,
        organizationId: String?,
        filename: String,
        mimeType: String,
        bytes: ByteArray,
        entityType: String = "DELIVERY_PROOF",
        entityId: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<UploadedStorageObjectDto> = runCatching {
        val mediaType = mimeType.toMediaType()
        val multipart = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("entityType", entityType)
            .apply {
                if (!entityId.isNullOrBlank()) addFormDataPart("entityId", entityId)
            }
            .addFormDataPart("file", filename, bytes.toRequestBody(mediaType))
            .build()

        val req = Request.Builder()
            .url(apiUrl("/api/v1/storage/objects"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(multipart)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val obj = root.optJSONObject("object") ?: root
            val id = obj.optString("id")
            ApiCallResult.Success(
                UploadedStorageObjectDto(
                    id = id,
                    filename = obj.optString("filename").ifBlank { filename },
                    mimeType = obj.optString("mimeType").ifBlank { mimeType },
                    sizeBytes = obj.optLong("sizeBytes", bytes.size.toLong()),
                    entityType = obj.optString("entityType").ifBlank { entityType },
                    entityId = optStringOrNull(obj, "entityId") ?: entityId,
                    contentUrl = apiUrl("/api/v1/storage/objects/${enc(id)}/content")
                )
            )
        } else {
            extractErrorResult(code, body, "Failed to upload photo proof (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error uploading photo proof.") }

    // ==========================================
    // Unified Manager Approvals + Time-Off Leave
    // ==========================================

    suspend fun fetchManagerApprovals(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 100,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<RemoteApprovalDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/manager-approvals?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "approvals", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { obj ->
                        parseManagerInboxItem(obj, organizationId)?.let(::add)
                    }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to fetch manager approvals (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error fetching manager approvals.") }

    suspend fun batchDecideManagerApprovals(
        bearerToken: String,
        organizationId: String?,
        decisions: List<BatchApprovalDecisionInput>,
        continueOnError: Boolean = true,
        deviceCheckInToken: String? = null
    ): ApiCallResult<BatchApprovalDecisionResult> = runCatching {
        val payload = JSONObject().apply {
            put("continueOnError", continueOnError)
            put("decisions", JSONArray().apply {
                decisions.forEach { d ->
                    put(JSONObject().apply {
                        put("entityType", d.entityType)
                        put("entityId", d.entityId)
                        put("decision", d.decision)
                        if (!d.note.isNullOrBlank()) put("note", d.note.trim())
                        if (d.approvedOvertimeMinutes != null) put("approvedOvertimeMinutes", d.approvedOvertimeMinutes)
                        if (!d.targetStatus.isNullOrBlank()) put("targetStatus", d.targetStatus)
                    })
                }
            })
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/manager-approvals/batch-decide"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = if (body.isNotBlank()) JSONObject(body) else JSONObject()
            val resultsArr = root.optJSONArray("results") ?: JSONArray()
            val succeededIds = mutableListOf<String>()
            val failedMsgs = mutableListOf<String>()
            for (i in 0 until resultsArr.length()) {
                val r = resultsArr.optJSONObject(i) ?: continue
                val entityId = r.optString("entityId")
                if (r.optBoolean("ok", true)) {
                    if (entityId.isNotBlank()) succeededIds.add(entityId)
                } else {
                    optStringOrNull(r, "error")?.let(failedMsgs::add)
                }
            }
            if (succeededIds.isEmpty() && resultsArr.length() == 0) {
                succeededIds.addAll(decisions.map { it.entityId })
            }
            ApiCallResult.Success(
                BatchApprovalDecisionResult(
                    totalRequested = root.optInt("totalRequested", decisions.size),
                    succeeded = root.optInt("succeeded", succeededIds.size),
                    failed = root.optInt("failed", failedMsgs.size),
                    succeededIds = succeededIds,
                    failedMessages = failedMsgs
                )
            )
        } else {
            extractErrorResult(code, body, "Batch decision failed (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error submitting batch decisions.") }

    suspend fun listTimeOff(
        bearerToken: String,
        organizationId: String?,
        mineOnly: Boolean = false,
        status: String? = null,
        limit: Int = 50,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<TimeOffDto>> = runCatching {
        val basePath = if (mineOnly) "/api/v1/time-off/mine" else "/api/v1/time-off"
        val query = buildString {
            append("?limit=$limit")
            if (!status.isNullOrBlank()) append("&status=${enc(status)}")
        }
        val req = Request.Builder()
            .url(apiUrl("$basePath$query"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "requests", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseTimeOff(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load time-off requests (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading time-off requests.") }

    suspend fun createTimeOff(
        bearerToken: String,
        organizationId: String?,
        leaveType: String,
        startDate: String,
        endDate: String,
        reason: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<TimeOffDto> = runCatching {
        val payload = JSONObject().apply {
            put("leaveType", leaveType)
            put("startDate", startDate)
            put("endDate", endDate)
            if (!reason.isNullOrBlank()) put("reason", reason.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/time-off"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseTimeOff(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to submit time-off request (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error submitting time-off.") }

    suspend fun decideTimeOff(
        bearerToken: String,
        organizationId: String?,
        requestId: String,
        approve: Boolean,
        reviewNote: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<TimeOffDto> = runCatching {
        val payload = JSONObject().apply {
            if (!reviewNote.isNullOrBlank()) put("reviewNote", reviewNote.trim())
        }.toString().toRequestBody(JSON_MEDIA)

        val action = if (approve) "approve" else "reject"
        val req = Request.Builder()
            .url(apiUrl("/api/v1/time-off/${enc(requestId)}/$action"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseTimeOff(if (body.isNotBlank()) JSONObject(body) else JSONObject().apply { put("id", requestId) }))
        } else {
            extractErrorResult(code, body, "Failed to decide time-off request (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error deciding time-off request.") }

    // ==========================================
    // Locations (Branches) & Orders / Receipts / Invoices
    // ==========================================

    suspend fun listLocations(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 100,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<LocationDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/locations?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "locations", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseLocation(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load branches (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading branches.") }

    suspend fun updateLocationStatus(
        bearerToken: String,
        organizationId: String?,
        locationId: String,
        status: String, // "ACTIVE" | "INACTIVE"
        deviceCheckInToken: String? = null
    ): ApiCallResult<LocationDto> = runCatching {
        val payload = JSONObject().apply {
            put("status", status)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/locations/${enc(locationId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .patch(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseLocation(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to update branch status (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating branch status.") }

    suspend fun updateLocationGeofence(
        bearerToken: String,
        organizationId: String?,
        locationId: String,
        latitude: Double?,
        longitude: Double?,
        geofenceRadiusMeters: Int,
        deviceCheckInToken: String? = null
    ): ApiCallResult<LocationDto> = runCatching {
        val payload = JSONObject().apply {
            if (latitude != null) put("latitude", latitude) else put("latitude", JSONObject.NULL)
            if (longitude != null) put("longitude", longitude) else put("longitude", JSONObject.NULL)
            put("geofenceRadiusMeters", geofenceRadiusMeters.coerceIn(10, 50000))
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/locations/${enc(locationId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .patch(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(parseLocation(root.optJSONObject("location") ?: root))
        } else {
            extractErrorResult(code, body, "Failed to update branch GPS & geofence (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating branch geofence.") }

    suspend fun fetchSalesSummary(
        bearerToken: String,
        organizationId: String?,
        period: String = "today",
        locationId: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<SalesSummaryResponseDto> = runCatching {
        val query = buildString {
            append("?period=${enc(period)}")
            if (!locationId.isNullOrBlank()) append("&locationId=${enc(locationId)}")
        }
        val req = Request.Builder()
            .url(apiUrl("/api/v1/orders/sales-summary$query"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseSalesSummary(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to load sales summary (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading sales summary.") }

    suspend fun listOrders(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 50,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<OrderDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/orders?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "orders", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseOrder(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load orders (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading orders.") }

    suspend fun getOrder(
        bearerToken: String,
        organizationId: String?,
        orderId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<OrderDto> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/orders/${enc(orderId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseOrder(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to load order details (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading order details.") }

    suspend fun cancelOrder(
        bearerToken: String,
        organizationId: String?,
        orderId: String,
        reason: String? = "Cancelled from Scace Mobile",
        deviceCheckInToken: String? = null
    ): ApiCallResult<OrderDto> = runCatching {
        val payload = JSONObject().apply {
            if (!reason.isNullOrBlank()) put("reason", reason)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/orders/${enc(orderId)}/cancel"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseOrder(if (body.isNotBlank()) JSONObject(body) else JSONObject().apply { put("id", orderId); put("status", "CANCELLED") }))
        } else {
            extractErrorResult(code, body, "Failed to cancel order (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error cancelling order.") }

    suspend fun listReceipts(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 50,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<ReceiptDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/receipts?limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "receipts", "data")
            val list = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { add(parseReceipt(it)) }
                }
            }
            ApiCallResult.Success(list)
        } else {
            extractErrorResult(code, body, "Failed to load receipts (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading receipts.") }

    suspend fun voidInvoice(
        bearerToken: String,
        organizationId: String?,
        invoiceId: String,
        reason: String? = "Voided from Scace Mobile",
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            if (!reason.isNullOrBlank()) put("reason", reason)
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/invoices/${enc(invoiceId)}/void"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to void invoice (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error voiding invoice.") }

    // ==========================================
    // Legacy Approvals Compatibility Helpers
    // ==========================================

    suspend fun fetchApprovals(
        bearerToken: String,
        organizationId: String? = null
    ): ApiCallResult<List<RemoteApprovalDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/approvals"))
            .withAuthHeaders(bearerToken, organizationId)
            .get()
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> {
                val array = extractArray(body, "approvals", "data", "items")
                val items = buildList {
                    for (i in 0 until array.length()) {
                        val obj = array.optJSONObject(i) ?: continue
                        parseRemoteApprovalDto(obj, organizationId)?.let(::add)
                    }
                }
                ApiCallResult.Success(items)
            }
            else -> extractErrorResult(code, body, "Failed to fetch approvals (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error fetching approvals.")
    }

    suspend fun submitApprovalDecision(
        bearerToken: String,
        organizationId: String? = null,
        approvalId: String,
        decision: String,
        note: String? = null,
        reviewedBy: String
    ): ApiCallResult<RemoteApprovalDto?> = runCatching {
        val encodedId = enc(approvalId)
        val payload = JSONObject().apply {
            put("decision", decision)
            put("status", decision)
            put("reviewedBy", reviewedBy)
            if (!note.isNullOrBlank()) {
                put("note", note.trim())
                put("decisionNote", note.trim())
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/approvals/$encodedId/decision"))
            .withAuthHeaders(bearerToken, organizationId)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> {
                val dto = if (body.isNotBlank() && body.trim().startsWith("{")) {
                    val root = JSONObject(body)
                    val itemObj = root.optJSONObject("approval") ?: root.optJSONObject("data") ?: root
                    parseRemoteApprovalDto(itemObj, organizationId)
                } else {
                    null
                }
                ApiCallResult.Success(dto)
            }
            else -> extractErrorResult(code, body, "Failed to submit approval decision (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error submitting approval decision.")
    }

    suspend fun submitBulkApprovalDecisions(
        bearerToken: String,
        organizationId: String? = null,
        approvalIds: List<String>,
        decision: String,
        note: String? = null,
        reviewedBy: String
    ): ApiCallResult<List<RemoteApprovalDto>> = runCatching {
        val payload = JSONObject().apply {
            put("approvalIds", JSONArray(approvalIds))
            put("decision", decision)
            put("status", decision)
            put("reviewedBy", reviewedBy)
            if (!note.isNullOrBlank()) {
                put("note", note.trim())
                put("decisionNote", note.trim())
            }
        }.toString().toRequestBody(JSON_MEDIA)

        val req = Request.Builder()
            .url(apiUrl("/api/v1/approvals/bulk-decision"))
            .withAuthHeaders(bearerToken, organizationId)
            .post(payload)
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> {
                val arr = extractArray(body, "approvals", "data", "items")
                val items = buildList {
                    for (i in 0 until arr.length()) {
                        arr.optJSONObject(i)?.let { parseRemoteApprovalDto(it, organizationId)?.let(::add) }
                    }
                }
                ApiCallResult.Success(items)
            }
            else -> extractErrorResult(code, body, "Failed to submit bulk approval decisions (HTTP $code).")
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error submitting bulk approval decisions.")
    }

    // ==========================================
    // JSON Parsers
    // ==========================================

    private fun parseStaffProfile(obj: JSONObject): StaffProfileDto {
        val skillsArr = obj.optJSONArray("skills") ?: JSONArray()
        val skills = buildList {
            for (i in 0 until skillsArr.length()) {
                skillsArr.optString(i).takeIf { it.isNotBlank() }?.let(::add)
            }
        }
        val first = obj.optString("firstName")
        val last = obj.optString("lastName")
        val fallbackName = listOf(first, last).filter { it.isNotBlank() }.joinToString(" ")
        return StaffProfileDto(
            id = obj.optString("id"),
            employeeCode = obj.optString("employeeCode"),
            displayName = obj.optString("displayName").ifBlank { fallbackName.ifBlank { obj.optString("workEmail") } },
            firstName = first,
            lastName = last,
            workEmail = obj.optString("workEmail"),
            phone = obj.optString("phone"),
            jobTitle = obj.optString("jobTitle"),
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(obj.optJSONObject("location"), "id"),
            locationName = optStringOrNull(obj.optJSONObject("location"), "name"),
            departmentId = optStringOrNull(obj, "departmentId"),
            status = obj.optString("status").ifBlank { "ACTIVE" },
            timezone = obj.optString("timezone"),
            skills = skills,
            managerStaffId = optStringOrNull(obj, "managerStaffId"),
            managerName = optStringOrNull(obj.optJSONObject("manager"), "displayName")
        )
    }

    private fun parseDeviceSummary(obj: JSONObject): DeviceSummaryDto {
        val loc = obj.optJSONObject("location")
        val wc = obj.optJSONObject("workCenter")
        return DeviceSummaryDto(
            id = obj.optString("id"),
            name = obj.optString("name").ifBlank { obj.optString("deviceCode") },
            deviceCode = obj.optString("deviceCode"),
            deviceType = obj.optString("deviceType").ifBlank { "ANDROID" },
            status = obj.optString("status").ifBlank { "ACTIVE" },
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(loc, "id"),
            locationName = optStringOrNull(loc, "name"),
            workCenterId = optStringOrNull(obj, "workCenterId") ?: optStringOrNull(wc, "id"),
            workCenterName = optStringOrNull(wc, "name"),
            requireUserCheckIn = obj.optBoolean("requireUserCheckIn", false)
        )
    }

    private fun parseShiftPolicy(obj: JSONObject?): ShiftAttendancePolicyDto {
        if (obj == null) return ShiftAttendancePolicyDto()
        return ShiftAttendancePolicyDto(
            earlyCheckInWindowMinutes = obj.optInt("earlyCheckInWindowMinutes", 30),
            lateCheckInCutoffMinutes = obj.optInt("lateCheckInCutoffMinutes", 120),
            requireScheduledShiftForClockIn = obj.optBoolean("requireScheduledShiftForClockIn", false),
            requireLocationMatch = obj.optBoolean("requireLocationMatch", true),
            geofenceEnforcementMode = obj.optString("geofenceEnforcementMode").ifBlank { "OFF" },
            defaultGeofenceRadiusMeters = obj.optInt("defaultGeofenceRadiusMeters", 150),
            requireRegisteredDeviceCheckIn = obj.optBoolean("requireRegisteredDeviceCheckIn", false),
            requireActiveClockInForWorkItems = obj.optBoolean("requireActiveClockInForWorkItems", false),
            requireChecklistCompletionForReview = obj.optBoolean("requireChecklistCompletionForReview", true),
            requireManagerApprovalForWorkItems = obj.optBoolean("requireManagerApprovalForWorkItems", false),
            unclosedTimerBehavior = obj.optString("unclosedTimerBehavior").ifBlank { "BLOCK" },
            requireHandoverOnIncompleteShift = obj.optBoolean("requireHandoverOnIncompleteShift", true),
            lateApprovalThresholdMinutes = obj.optInt("lateApprovalThresholdMinutes", 15),
            overtimeApprovalThresholdMinutes = obj.optInt("overtimeApprovalThresholdMinutes", 0),
            requireManagerApprovalForExceptions = obj.optBoolean("requireManagerApprovalForExceptions", true),
            approvalEscalationMinutes = obj.optInt("approvalEscalationMinutes", 240)
        )
    }

    private fun parseWorkShift(obj: JSONObject): WorkShiftDto {
        val loc = obj.optJSONObject("location")
        val wc = obj.optJSONObject("workCenter")
        val staff = obj.optJSONObject("staff")
        val supervisor = staff?.optJSONObject("manager")
        return WorkShiftDto(
            id = obj.optString("id"),
            shiftNumber = obj.optString("shiftNumber"),
            title = obj.optString("title").ifBlank {
                wc?.optString("name")?.takeIf { it.isNotBlank() } ?: "Scheduled Shift"
            },
            staffId = optStringOrNull(obj, "staffId") ?: optStringOrNull(staff, "id"),
            staffDisplayName = optStringOrNull(staff, "displayName"),
            supervisorName = optStringOrNull(supervisor, "displayName"),
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(loc, "id"),
            locationName = optStringOrNull(loc, "name"),
            workCenterId = optStringOrNull(obj, "workCenterId") ?: optStringOrNull(wc, "id"),
            workCenterName = optStringOrNull(wc, "name"),
            shiftDate = obj.optString("shiftDate"),
            startAt = obj.optString("startAt"),
            endAt = obj.optString("endAt"),
            plannedWorkMinutes = obj.optInt("plannedWorkMinutes", 480),
            plannedBreakMinutes = obj.optInt("plannedBreakMinutes", 30),
            status = obj.optString("status").ifBlank { "PUBLISHED" },
            notes = optStringOrNull(obj, "notes")
        )
    }

    private fun parseAttendanceLog(obj: JSONObject): AttendanceLogDto {
        val loc = obj.optJSONObject("location")
        val reasonsArr = obj.optJSONArray("exceptionReasons") ?: JSONArray()
        val reasons = buildList {
            for (i in 0 until reasonsArr.length()) {
                reasonsArr.optString(i).takeIf { it.isNotBlank() }?.let(::add)
            }
        }
        return AttendanceLogDto(
            id = obj.optString("id"),
            shiftId = optStringOrNull(obj, "shiftId"),
            staffId = obj.optString("staffId"),
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(loc, "id"),
            workCenterId = optStringOrNull(obj, "workCenterId"),
            status = obj.optString("status").ifBlank { "CLOCKED_IN" },
            approvalStatus = obj.optString("approvalStatus").ifBlank { "AUTO_APPROVED" },
            clockInAt = obj.optString("clockInAt"),
            clockOutAt = optStringOrNull(obj, "clockOutAt"),
            workedMinutes = obj.optInt("workedMinutes", 0),
            totalBreakMinutes = obj.optInt("totalBreakMinutes", 0),
            lateMinutes = obj.optInt("lateMinutes", 0),
            earlyLeaveMinutes = obj.optInt("earlyLeaveMinutes", 0),
            overtimeMinutes = obj.optInt("overtimeMinutes", 0),
            geofenceStatus = optStringOrNull(obj, "geofenceStatus"),
            verificationMethod = optStringOrNull(obj, "verificationMethod"),
            notes = optStringOrNull(obj, "notes"),
            checkInLatitude = if (obj.has("checkInLatitude") && !obj.isNull("checkInLatitude")) obj.optDouble("checkInLatitude") else null,
            checkInLongitude = if (obj.has("checkInLongitude") && !obj.isNull("checkInLongitude")) obj.optDouble("checkInLongitude") else null,
            checkInDistanceMeters = if (obj.has("checkInDistanceMeters") && !obj.isNull("checkInDistanceMeters")) obj.optInt("checkInDistanceMeters") else null,
            clockOutDistanceMeters = if (obj.has("clockOutDistanceMeters") && !obj.isNull("clockOutDistanceMeters")) obj.optInt("clockOutDistanceMeters") else null,
            locationName = optStringOrNull(loc, "name") ?: optStringOrNull(obj, "locationName"),
            reviewNote = optStringOrNull(obj, "reviewNote"),
            exceptionReasons = reasons
        )
    }

    private fun parseShiftHandover(obj: JSONObject): ShiftHandoverDto {
        val shift = obj.optJSONObject("shift")
        val staff = obj.optJSONObject("submittedByStaff")
        val carryArr = obj.optJSONArray("carryOverWorkItemIds") ?: JSONArray()
        val carryIds = buildList {
            for (i in 0 until carryArr.length()) {
                carryArr.optString(i).takeIf { it.isNotBlank() }?.let(::add)
            }
        }
        return ShiftHandoverDto(
            id = obj.optString("id"),
            shiftId = obj.optString("shiftId"),
            shiftNumber = shift?.optString("shiftNumber").orEmpty(),
            submittedByStaffId = obj.optString("submittedByStaffId"),
            submittedByName = staff?.optString("displayName").orEmpty(),
            targetNextShiftId = optStringOrNull(obj, "targetNextShiftId"),
            status = obj.optString("status").ifBlank { "SUBMITTED" },
            openWorkItemsCount = obj.optInt("openWorkItemsCount", carryIds.size),
            carryOverWorkItemIds = carryIds,
            notes = optStringOrNull(obj, "notes"),
            createdAt = obj.optString("createdAt")
        )
    }

    private fun parseWorkItemTimer(obj: JSONObject): WorkItemTimerDto {
        val wi = obj.optJSONObject("workItem")
        return WorkItemTimerDto(
            id = obj.optString("id"),
            workItemId = obj.optString("workItemId").ifBlank { wi?.optString("id").orEmpty() },
            workItemTitle = wi?.optString("title").orEmpty(),
            workItemNumber = wi?.optString("itemNumber").orEmpty(),
            startedAt = obj.optString("startedAt"),
            endedAt = optStringOrNull(obj, "endedAt"),
            durationMinutes = obj.optInt("durationMinutes", 0),
            isRunning = obj.optBoolean("isRunning", false)
        )
    }

    private fun parseWorkItem(obj: JSONObject): WorkItemDto {
        val assigned = obj.optJSONObject("assignedStaff")
        val createdBy = obj.optJSONObject("createdByStaff")
        val loc = obj.optJSONObject("location")
        val wc = obj.optJSONObject("workCenter")
        val checklistArr = obj.optJSONArray("checklist") ?: JSONArray()
        val checklist = buildList {
            for (i in 0 until checklistArr.length()) {
                val c = checklistArr.optJSONObject(i) ?: continue
                val label = c.optString("label")
                if (label.isNotBlank()) {
                    add(
                        WorkItemChecklistDto(
                            id = c.optString("id").ifBlank { "step_${i + 1}" },
                            label = label,
                            done = c.optBoolean("done", false)
                        )
                    )
                }
            }
        }
        val timeEntriesArr = obj.optJSONArray("timeEntries") ?: JSONArray()
        var runningId: String? = null
        var runningStarted: String? = null
        for (i in 0 until timeEntriesArr.length()) {
            val te = timeEntriesArr.optJSONObject(i) ?: continue
            if (te.optBoolean("isRunning", false)) {
                runningId = optStringOrNull(te, "id")
                runningStarted = optStringOrNull(te, "startedAt")
                break
            }
        }
        val metadata = obj.optJSONObject("metadata")
        return WorkItemDto(
            id = obj.optString("id"),
            itemNumber = obj.optString("itemNumber").ifBlank { obj.optString("id") },
            title = obj.optString("title").ifBlank { "Work Item" },
            description = obj.optString("description"),
            sourceType = obj.optString("sourceType").ifBlank { "GENERAL" },
            status = obj.optString("status").ifBlank { "TODO" },
            priority = obj.optString("priority").ifBlank { "NORMAL" },
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(loc, "id"),
            locationName = optStringOrNull(loc, "name"),
            assignedStaffId = optStringOrNull(obj, "assignedStaffId") ?: optStringOrNull(assigned, "id"),
            assignedStaffName = optStringOrNull(assigned, "displayName"),
            createdByName = optStringOrNull(createdBy, "displayName"),
            staffShiftId = optStringOrNull(obj, "staffShiftId"),
            workCenterName = optStringOrNull(wc, "name"),
            dueAt = optStringOrNull(obj, "dueAt"),
            estimatedMinutes = obj.optInt("estimatedMinutes", 0),
            actualMinutes = obj.optInt("actualMinutes", 0),
            reworkCount = obj.optInt("reworkCount", 0),
            checklist = checklist,
            runningTimerId = runningId,
            runningTimerStartedAt = runningStarted,
            photoProofUrl = optStringOrNull(metadata, "photoProofUrl"),
            supervisorNote = optStringOrNull(obj, "reviewNote") ?: optStringOrNull(obj, "completionNotes")
        )
    }

    private fun parseShiftWorkspace(root: JSONObject): ShiftWorkspaceDto {
        val staffObj = root.optJSONObject("staff")
        val readinessObj = root.optJSONObject("checkInReadiness")
        val reasonsArr = readinessObj?.optJSONArray("reasons") ?: JSONArray()
        val reasons = buildList {
            for (i in 0 until reasonsArr.length()) {
                reasonsArr.optString(i).takeIf { it.isNotBlank() }?.let(::add)
            }
        }
        val deviceSession = readinessObj?.optJSONObject("activeDeviceSession")
        val targetLocObj = readinessObj?.optJSONObject("targetLocation")
        val readiness = CheckInReadinessDto(
            canClockIn = readinessObj?.optBoolean("canClockIn", true) ?: true,
            reasons = reasons,
            windowOpensAt = optStringOrNull(readinessObj, "windowOpensAt"),
            windowClosesAt = optStringOrNull(readinessObj, "windowClosesAt"),
            geofenceRequired = readinessObj?.optBoolean("geofenceRequired", false) ?: false,
            deviceCheckInRequired = readinessObj?.optBoolean("deviceCheckInRequired", false) ?: false,
            activeDeviceSessionId = optStringOrNull(deviceSession, "id"),
            activeDeviceName = optStringOrNull(deviceSession?.optJSONObject("device"), "name"),
            geofenceEnforcementMode = readinessObj?.optString("geofenceEnforcementMode")?.ifBlank { "OFF" } ?: "OFF",
            geofenceConfigured = readinessObj?.optBoolean("geofenceConfigured", false) ?: false,
            effectiveGeofenceRadiusMeters = readinessObj?.optInt("effectiveGeofenceRadiusMeters", 150) ?: 150,
            targetLocation = targetLocObj?.let(::parseLocation)
        )
        val itemsArr = root.optJSONArray("shiftWorkItems") ?: JSONArray()
        val shiftItems = buildList {
            for (i in 0 until itemsArr.length()) {
                itemsArr.optJSONObject(i)?.let { add(parseWorkItem(it)) }
            }
        }
        val handoversArr = root.optJSONArray("incomingHandovers") ?: JSONArray()
        val handovers = buildList {
            for (i in 0 until handoversArr.length()) {
                handoversArr.optJSONObject(i)?.let { add(parseShiftHandover(it)) }
            }
        }
        return ShiftWorkspaceDto(
            staff = staffObj?.let(::parseStaffProfile),
            policy = parseShiftPolicy(root.optJSONObject("policy")),
            activeAttendance = root.optJSONObject("activeAttendance")?.let(::parseAttendanceLog),
            runningTimer = root.optJSONObject("runningTimer")?.let(::parseWorkItemTimer),
            activeOrUpcomingShift = root.optJSONObject("activeOrUpcomingShift")?.let(::parseWorkShift),
            checkInReadiness = readiness,
            shiftWorkItems = shiftItems,
            incomingHandovers = handovers
        )
    }

    private fun parseShiftSwap(obj: JSONObject): ShiftSwapDto {
        val shift = obj.optJSONObject("shift")
        val reqStaff = obj.optJSONObject("requesterStaff")
        val tgtStaff = obj.optJSONObject("targetStaff")
        return ShiftSwapDto(
            id = obj.optString("id"),
            shiftId = obj.optString("shiftId"),
            shiftNumber = shift?.optString("shiftNumber").orEmpty(),
            requestType = obj.optString("requestType").ifBlank { "DIRECT_SWAP" },
            requesterStaffId = obj.optString("requesterStaffId"),
            requesterName = reqStaff?.optString("displayName").orEmpty(),
            targetStaffId = optStringOrNull(obj, "targetStaffId"),
            targetName = optStringOrNull(tgtStaff, "displayName"),
            status = obj.optString("status").ifBlank { "PENDING_APPROVAL" },
            reason = optStringOrNull(obj, "reason"),
            createdAt = obj.optString("createdAt")
        )
    }

    private fun parseTimeOff(obj: JSONObject): TimeOffDto {
        val staff = obj.optJSONObject("staff")
        return TimeOffDto(
            id = obj.optString("id"),
            staffId = obj.optString("staffId"),
            staffName = staff?.optString("displayName").orEmpty().ifBlank { obj.optString("staffName") },
            leaveType = obj.optString("leaveType").ifBlank { "VACATION" },
            startDate = obj.optString("startDate"),
            endDate = obj.optString("endDate"),
            totalMinutes = obj.optInt("totalMinutes", 480),
            status = obj.optString("status").ifBlank { "PENDING" },
            reason = optStringOrNull(obj, "reason"),
            reviewNote = optStringOrNull(obj, "reviewNote")
        )
    }

    private fun parseLocation(obj: JSONObject): LocationDto {
        return LocationDto(
            id = obj.optString("id"),
            code = obj.optString("code").ifBlank { obj.optString("id") },
            name = obj.optString("name").ifBlank { obj.optString("code") },
            type = obj.optString("type").ifBlank { "RETAIL_STORE" },
            status = obj.optString("status").ifBlank { "ACTIVE" },
            addressLine1 = optStringOrNull(obj, "addressLine1"),
            city = optStringOrNull(obj, "city"),
            latitude = if (obj.has("latitude") && !obj.isNull("latitude")) obj.optDouble("latitude") else null,
            longitude = if (obj.has("longitude") && !obj.isNull("longitude")) obj.optDouble("longitude") else null,
            geofenceRadiusMeters = if (obj.has("geofenceRadiusMeters") && !obj.isNull("geofenceRadiusMeters")) obj.optInt("geofenceRadiusMeters") else null,
            isDefault = obj.optBoolean("isDefault", false)
        )
    }

    private fun parseOrder(obj: JSONObject): OrderDto {
        val loc = obj.optJSONObject("location")
        val customer = obj.optJSONObject("customer")
        val count = obj.optJSONObject("_count")
        val linesArr = obj.optJSONArray("lines") ?: JSONArray()
        val lines = buildList {
            for (i in 0 until linesArr.length()) {
                val l = linesArr.optJSONObject(i) ?: continue
                add(
                    OrderLineDto(
                        id = l.optString("id"),
                        itemId = l.optString("itemId"),
                        description = l.optString("description").ifBlank {
                            l.optJSONObject("item")?.optString("name").orEmpty()
                        }.ifBlank { "Item" },
                        quantity = l.optInt("quantity", 1),
                        unitPriceCents = l.optInt("unitPriceCents", 0)
                    )
                )
            }
        }
        val invoicesArr = obj.optJSONArray("invoices") ?: JSONArray()
        val firstInvoiceId = if (invoicesArr.length() > 0) optStringOrNull(invoicesArr.optJSONObject(0), "id") else null
        val paymentsArr = obj.optJSONArray("payments")
        val firstPaymentMethod = if (paymentsArr != null && paymentsArr.length() > 0) {
            optStringOrNull(paymentsArr.optJSONObject(0), "method")
        } else {
            null
        }
        val resolvedPaymentMethod = optStringOrNull(obj, "paymentMethod")
            ?: firstPaymentMethod
            ?: "CASH"
        return OrderDto(
            id = obj.optString("id"),
            orderNumber = obj.optString("orderNumber").ifBlank { obj.optString("id") },
            channel = obj.optString("channel").ifBlank { "POS" },
            status = obj.optString("status").ifBlank { "COMPLETED" },
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(loc, "id"),
            locationName = optStringOrNull(loc, "name"),
            customerName = customer?.optString("name")?.ifBlank { customer.optString("companyName") }.orEmpty().ifBlank { "Walk-In Customer" },
            paymentMethod = resolvedPaymentMethod,
            paymentRef = obj.optString("reference").ifBlank { obj.optString("orderNumber") },
            currency = obj.optString("currency").ifBlank { "KES" },
            totalCents = obj.optInt("totalCents", 0),
            itemCount = count?.optInt("lines", lines.size) ?: lines.size.coerceAtLeast(1),
            createdAt = obj.optString("createdAt"),
            cashierName = obj.optString("createdByName").ifBlank { obj.optString("channel") },
            invoiceId = firstInvoiceId,
            lines = lines
        )
    }

    private fun parseSalesChannelSplit(obj: JSONObject?): SalesChannelSplitDto {
        if (obj == null) return SalesChannelSplitDto()
        return SalesChannelSplitDto(
            mpesaCents = obj.optInt("mpesaCents", 0),
            cashCents = obj.optInt("cashCents", 0),
            cardCents = obj.optInt("cardCents", 0),
            otherCents = obj.optInt("otherCents", 0),
            mpesaOrderCount = obj.optInt("mpesaOrderCount", 0),
            cashOrderCount = obj.optInt("cashOrderCount", 0),
            cardOrderCount = obj.optInt("cardOrderCount", 0)
        )
    }

    private fun parseSalesSummary(root: JSONObject): SalesSummaryResponseDto {
        val orgObj = root.optJSONObject("organizationTotals")
        val branchesArr = root.optJSONArray("branches") ?: JSONArray()
        val branches = buildList {
            for (i in 0 until branchesArr.length()) {
                val b = branchesArr.optJSONObject(i) ?: continue
                add(
                    BranchSalesBreakdownDto(
                        locationId = b.optString("locationId"),
                        code = b.optString("code"),
                        name = b.optString("name"),
                        status = b.optString("status").ifBlank { "ACTIVE" },
                        orderCount = b.optInt("orderCount", 0),
                        cancelledOrderCount = b.optInt("cancelledOrderCount", 0),
                        totalSalesCents = b.optInt("totalSalesCents", 0),
                        paidSalesCents = b.optInt("paidSalesCents", 0),
                        averageOrderCents = b.optInt("averageOrderCents", 0),
                        channelSplit = parseSalesChannelSplit(b.optJSONObject("channelSplit"))
                    )
                )
            }
        }
        return SalesSummaryResponseDto(
            period = root.optString("period").ifBlank { "today" },
            periodLabel = root.optString("periodLabel").ifBlank { "Today" },
            from = root.optString("from"),
            to = root.optString("to"),
            currency = root.optString("currency").ifBlank { "KES" },
            timezone = root.optString("timezone").ifBlank { "Africa/Nairobi" },
            organizationTotals = OrganizationSalesTotalsDto(
                orderCount = orgObj?.optInt("orderCount", 0) ?: 0,
                cancelledOrderCount = orgObj?.optInt("cancelledOrderCount", 0) ?: 0,
                branchCount = orgObj?.optInt("branchCount", branches.size) ?: branches.size,
                activeBranchCount = orgObj?.optInt("activeBranchCount", branches.size) ?: branches.size,
                totalSalesCents = orgObj?.optInt("totalSalesCents", 0) ?: 0,
                paidSalesCents = orgObj?.optInt("paidSalesCents", 0) ?: 0,
                averageOrderCents = orgObj?.optInt("averageOrderCents", 0) ?: 0,
                channelSplit = parseSalesChannelSplit(orgObj?.optJSONObject("channelSplit"))
            ),
            branches = branches
        )
    }

    private fun parseReceipt(obj: JSONObject): ReceiptDto {
        val order = obj.optJSONObject("order")
        val invoice = obj.optJSONObject("salesInvoice")
        val customer = obj.optJSONObject("customer")
        val payment = obj.optJSONObject("payment")
        return ReceiptDto(
            id = obj.optString("id"),
            receiptNumber = obj.optString("receiptNumber").ifBlank { obj.optString("id") },
            orderId = optStringOrNull(obj, "orderId") ?: optStringOrNull(order, "id"),
            orderNumber = optStringOrNull(order, "orderNumber"),
            salesInvoiceId = optStringOrNull(obj, "salesInvoiceId") ?: optStringOrNull(invoice, "id"),
            invoiceNumber = optStringOrNull(invoice, "invoiceNumber"),
            customerName = optStringOrNull(customer, "name") ?: optStringOrNull(customer, "companyName"),
            paymentMethod = optStringOrNull(payment, "method"),
            paymentNumber = optStringOrNull(payment, "paymentNumber"),
            currency = obj.optString("currency").ifBlank { "KES" },
            totalCents = obj.optInt("totalCents", 0),
            issuedAt = obj.optString("issuedAt")
        )
    }

    private fun parseManagerInboxItem(obj: JSONObject, fallbackOrgId: String?): RemoteApprovalDto? {
        val entityType = obj.optString("entityType")
        val entityId = obj.optString("entityId").ifBlank { obj.optString("id") }
        if (entityId.isBlank()) return null
        val details = obj.optJSONObject("details")
        val staffDisplay = optStringOrNull(obj, "staffDisplayName").orEmpty()
        val ageMinutes = obj.optInt("ageMinutes", 0)
        val isOverdue = obj.optBoolean("isOverdue", false)
        val category = when (entityType) {
            "ATTENDANCE_APPROVAL" -> "Attendance"
            "WORK_ITEM_REVIEW" -> "Work Review"
            "SHIFT_SWAP" -> "Swap"
            "SHIFT_HANDOVER" -> "Handover"
            "TRANSFER_REQUEST" -> "Transfer"
            else -> obj.optString("category").ifBlank { "Request" }
        }
        val geofenceStatus = optStringOrNull(details, "geofenceStatus")
        val checkInDist = if (details != null && details.has("checkInDistanceMeters") && !details.isNull("checkInDistanceMeters")) {
            details.optInt("checkInDistanceMeters")
        } else null
        val geoRadius = if (details != null && details.has("geofenceRadiusMeters") && !details.isNull("geofenceRadiusMeters")) {
            details.optInt("geofenceRadiusMeters")
        } else null
        val locName = optStringOrNull(details, "locationName")
        val locCode = optStringOrNull(details, "locationCode")
        val lateMinutes = details?.optInt("lateMinutes", 0) ?: 0
        val verificationMethod = optStringOrNull(details, "verificationMethod")
        val reasonsArr = details?.optJSONArray("exceptionReasons") ?: JSONArray()
        val exceptionReasons = buildList {
            for (i in 0 until reasonsArr.length()) {
                reasonsArr.optString(i).takeIf { it.isNotBlank() }?.let(::add)
            }
        }
        val subtitleParts = buildList {
            if (staffDisplay.isNotBlank()) add(staffDisplay)
            if (!locCode.isNullOrBlank()) add(locCode) else if (!locName.isNullOrBlank()) add(locName)
            if (checkInDist != null) {
                val rSuffix = geoRadius?.let { " / ${it}m" }.orEmpty()
                add("${checkInDist}m$rSuffix")
            }
            val overtime = details?.optInt("overtimeMinutes", 0) ?: 0
            if (overtime > 0) add("${overtime}m OT")
            if (lateMinutes > 0) add("${lateMinutes}m late")
            if (!verificationMethod.isNullOrBlank()) add(verificationMethod)
            details?.optString("shiftNumber")?.takeIf { it.isNotBlank() && it != "null" }?.let(::add)
            details?.optString("priority")?.takeIf { it.isNotBlank() && it != "null" }?.let(::add)
            if (ageMinutes > 0) add("${ageMinutes}m ago")
        }
        val geoNarrative = when {
            geofenceStatus == "OUTSIDE_GEOFENCE" && checkInDist != null ->
                "Clock-in GPS distance ${checkInDist}m exceeded ${geoRadius ?: 150}m radius at ${locName ?: "branch"}."
            geofenceStatus == "NO_COORDINATES" ->
                "Check-in submitted without valid GPS coordinates."
            else -> null
        }
        val description = details?.optString("reason")?.takeIf { it.isNotBlank() && it != "null" }
            ?: details?.optString("notes")?.takeIf { it.isNotBlank() && it != "null" }
            ?: geoNarrative
            ?: if (isOverdue) "Escalated overdue item (${ageMinutes}m waiting review)." else "Submitted for manager review."
        return RemoteApprovalDto(
            id = entityId,
            title = obj.optString("title").ifBlank { "Request $entityId" },
            subtitle = subtitleParts.joinToString(" · ").ifBlank { entityType.replace('_', ' ') },
            category = category,
            description = description,
            status = "Pending",
            linkedEntityId = details?.optString("shiftId")?.takeIf { it.isNotBlank() && it != "null" } ?: entityId,
            requestedBy = staffDisplay.ifBlank { obj.optString("staffId") },
            organizationId = fallbackOrgId.orEmpty(),
            entityType = entityType,
            staffId = optStringOrNull(obj, "staffId"),
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(details, "locationId"),
            ageMinutes = ageMinutes,
            isOverdue = isOverdue,
            locationName = locName,
            locationCode = locCode,
            geofenceStatus = geofenceStatus,
            checkInDistanceMeters = checkInDist,
            geofenceRadiusMeters = geoRadius,
            lateMinutes = lateMinutes,
            verificationMethod = verificationMethod,
            exceptionReasons = exceptionReasons
        )
    }

    private fun parseRemoteApprovalDto(obj: JSONObject, fallbackOrgId: String?): RemoteApprovalDto? {
        val id = obj.optString("id").ifBlank { obj.optString("entityId").ifBlank { return null } }
        return RemoteApprovalDto(
            id = id,
            title = obj.optString("title").ifBlank { "Request $id" },
            subtitle = obj.optString("subtitle"),
            category = obj.optString("category").ifBlank { "Leave" },
            description = obj.optString("description"),
            status = obj.optString("status").ifBlank { "Pending" },
            linkedEntityId = obj.optString("linkedEntityId"),
            requestedBy = obj.optString("requestedBy"),
            reviewedBy = optStringOrNull(obj, "reviewedBy"),
            reviewedAt = optStringOrNull(obj, "reviewedAt"),
            decisionNote = obj.optString("decisionNote").ifBlank { obj.optString("note") }
                .takeIf { it.isNotBlank() && it != "null" },
            organizationId = obj.optString("organizationId").ifBlank { fallbackOrgId.orEmpty() },
            entityType = obj.optString("entityType"),
            staffId = optStringOrNull(obj, "staffId"),
            locationId = optStringOrNull(obj, "locationId"),
            ageMinutes = obj.optInt("ageMinutes", 0),
            isOverdue = obj.optBoolean("isOverdue", false)
        )
    }

    private fun parsePasskeyOptionsResponse(code: Int, body: String): ApiCallResult<PasskeyOptionsResult> {
        return when (code) {
            in 200..299 -> {
                val root = JSONObject(body)
                val challengeToken = root.optString("challengeToken")
                val optionsVal: Any? = root.opt("options")
                val optionsJson = when (optionsVal) {
                    is JSONObject -> optionsVal.toString()
                    is String -> optionsVal
                    null -> root.toString()
                    else -> root.toString()
                }
                val rpId = root.optString("rpId").ifBlank {
                    runCatching {
                        val optObj = JSONObject(optionsJson)
                        optObj.optJSONObject("rp")?.optString("id")?.takeIf { it.isNotBlank() }
                            ?: optObj.optString("rpId")
                    }.getOrNull().orEmpty().ifBlank { "scace.io" }
                }
                if (challengeToken.isBlank()) {
                    ApiCallResult.Error("Server did not return a passkey challenge token.", code)
                } else {
                    ApiCallResult.Success(
                        PasskeyOptionsResult(
                            challengeToken = challengeToken,
                            expiresInSeconds = root.optInt("expiresInSeconds", 300),
                            rpId = rpId,
                            optionsJson = optionsJson
                        )
                    )
                }
            }
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to obtain passkey challenge options (HTTP $code)."),
                code
            )
        }
    }

    private fun parseOAuthTokenResponse(statusCode: Int, body: String): ApiCallResult<OAuthTokenResult> {
        return when (statusCode) {
            in 200..299 -> {
                val root = JSONObject(body)
                val accessToken = root.optString("access_token")
                if (accessToken.isBlank()) {
                    ApiCallResult.Error("Token endpoint did not return an access_token.", statusCode)
                } else {
                    ApiCallResult.Success(
                        OAuthTokenResult(
                            accessToken = accessToken,
                            refreshToken = root.optString("refresh_token").takeIf { it.isNotBlank() },
                            tokenType = root.optString("token_type").ifBlank { "Bearer" },
                            expiresInSeconds = root.optLong("expires_in", -1L).takeIf { it > 0 },
                            scope = root.optString("scope").takeIf { it.isNotBlank() }
                        )
                    )
                }
            }
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "OAuth session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "OAuth token request failed (HTTP $statusCode)."),
                statusCode
            )
        }
    }

    private fun parseServerPasskeyRecord(obj: JSONObject, fallbackName: String = "Scace Passkey"): ServerPasskeyRecord {
        val id = obj.optString("id").ifBlank { obj.optString("credentialID").ifBlank { obj.optString("credentialId") } }
        val credId = obj.optString("credentialID").ifBlank {
            obj.optString("credentialId").ifBlank { id }
        }
        return ServerPasskeyRecord(
            id = id.ifBlank { credId },
            credentialId = credId,
            name = obj.optString("name").ifBlank { fallbackName },
            rpId = obj.optString("rpId").ifBlank { "scace.io" },
            authenticatorAttachment = obj.optString("deviceType").ifBlank {
                obj.optString("authenticatorAttachment").ifBlank { "platform" }
            },
            backedUp = obj.optBoolean("backedUp", true),
            createdAt = obj.optString("createdAt").ifBlank { "Just now" },
            lastUsedAt = obj.optString("lastUsedAt").takeIf { it.isNotBlank() }
        )
    }

    private fun parseAuthSession(obj: JSONObject): AuthSessionDto {
        return AuthSessionDto(
            id = obj.optString("id"),
            token = obj.optString("token"),
            ipAddress = optStringOrNull(obj, "ipAddress"),
            userAgent = optStringOrNull(obj, "userAgent"),
            createdAt = obj.optString("createdAt"),
            updatedAt = obj.optString("updatedAt"),
            expiresAt = obj.optString("expiresAt")
        )
    }

    private fun parseOrganizationOverview(root: JSONObject): OrganizationOverviewDto {
        val org = root.optJSONObject("organization") ?: root
        val settings = root.optJSONObject("settings")
        return OrganizationOverviewDto(
            id = org.optString("id"),
            name = org.optString("name"),
            slug = org.optString("slug"),
            defaultCurrency = settings?.optString("defaultCurrency")?.ifBlank { "KES" } ?: "KES",
            timezone = settings?.optString("timezone")?.ifBlank { "Africa/Nairobi" } ?: "Africa/Nairobi"
        )
    }

    private fun parseOrganizationInvitation(obj: JSONObject): OrganizationInvitationDto {
        val org = obj.optJSONObject("organization")
        val inviter = obj.optJSONObject("inviter") ?: obj.optJSONObject("user")
        return OrganizationInvitationDto(
            id = obj.optString("id"),
            organizationId = optStringOrNull(obj, "organizationId") ?: org?.optString("id").orEmpty(),
            organizationName = org?.optString("name").orEmpty().ifBlank { obj.optString("organizationName") },
            organizationSlug = org?.optString("slug").orEmpty(),
            email = obj.optString("email"),
            role = obj.optString("role").ifBlank { "member" },
            status = obj.optString("status").ifBlank { "pending" },
            expiresAt = obj.optString("expiresAt"),
            inviterName = optStringOrNull(inviter, "name")
        )
    }

    private fun parseOutboxEvent(obj: JSONObject): CommunicationOutboxEventDto {
        val payload = obj.optJSONObject("payload")
        val channelsArr = obj.optJSONArray("channelHints")
        val firstChannel = channelsArr?.optString(0)?.takeIf { it.isNotBlank() }
        val eventType = obj.optString("eventType").ifBlank { "ALERT" }
        val payloadTitle = optStringOrNull(payload, "title")
            ?: optStringOrNull(payload, "subject")
            ?: optStringOrNull(payload, "itemName")
            ?: eventType.lowercase().replace('_', ' ').replaceFirstChar { it.uppercaseChar() }
        val payloadBody = optStringOrNull(payload, "message")
            ?: optStringOrNull(payload, "body")
            ?: optStringOrNull(payload, "summary")
            ?: obj.optString("lastError").ifBlank { "Event $eventType (${obj.optString("deliveryStatus")})" }
        return CommunicationOutboxEventDto(
            id = obj.optString("id"),
            eventType = eventType,
            severity = obj.optString("severity").ifBlank { "INFO" },
            channel = obj.optString("channel").ifBlank { firstChannel ?: "IN_APP" },
            deliveryStatus = obj.optString("deliveryStatus").ifBlank { "PENDING" },
            title = obj.optString("title").ifBlank { payloadTitle },
            message = obj.optString("message").ifBlank { payloadBody },
            target = optStringOrNull(obj, "target"),
            createdAt = obj.optString("createdAt"),
            acknowledgedAt = optStringOrNull(obj, "acknowledgedAt")
        )
    }

    // ==========================================
    // Staff Notifications & FCM Push Tokens
    // ==========================================

    suspend fun listNotifications(
        bearerToken: String,
        organizationId: String?,
        category: String? = null,
        unreadOnly: Boolean = false,
        limit: Int = 50,
        cursor: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<StaffNotificationPageDto> = runCatching {
        val params = mutableListOf("limit=$limit")
        if (!category.isNullOrBlank()) params.add("category=${enc(category)}")
        if (unreadOnly) params.add("unreadOnly=true")
        if (!cursor.isNullOrBlank()) params.add("cursor=${enc(cursor)}")
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications?${params.joinToString("&")}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val arr = root.optJSONArray("items") ?: JSONArray()
            val items = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { obj ->
                        add(
                            StaffNotificationDto(
                                id = obj.optString("id"),
                                organizationId = obj.optString("organizationId"),
                                userId = obj.optString("userId"),
                                staffId = optStringOrNull(obj, "staffId"),
                                category = obj.optString("category").ifBlank { "SYSTEM" },
                                severity = obj.optString("severity").ifBlank { "INFO" },
                                title = obj.optString("title"),
                                body = obj.optString("body"),
                                targetType = optStringOrNull(obj, "targetType"),
                                referenceId = optStringOrNull(obj, "referenceId"),
                                readAt = optStringOrNull(obj, "readAt"),
                                createdAt = obj.optString("createdAt")
                            )
                        )
                    }
                }
            }
            ApiCallResult.Success(
                StaffNotificationPageDto(
                    items = items,
                    unreadCount = root.optInt("unreadCount", items.count { it.readAt.isNullOrBlank() }),
                    nextCursor = optStringOrNull(root, "nextCursor")
                )
            )
        } else {
            extractErrorResult(code, body, "Failed to load notifications (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading notifications.") }

    suspend fun markNotificationRead(
        bearerToken: String,
        organizationId: String?,
        notificationId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications/${enc(notificationId)}/read"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post("{}".toRequestBody(JSON_MEDIA))
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to mark notification read (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error marking notification read.") }

    suspend fun markAllNotificationsRead(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications/read-all"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post("{}".toRequestBody(JSON_MEDIA))
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to mark all notifications read (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error marking all notifications read.") }

    suspend fun deleteNotification(
        bearerToken: String,
        organizationId: String?,
        notificationId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications/${enc(notificationId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .delete()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to delete notification (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error deleting notification.") }

    suspend fun getNotificationPreferences(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<NotificationPreferencesDto> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications/preferences"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseNotificationPreferences(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to load notification preferences (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading notification preferences.") }

    suspend fun updateNotificationPreferences(
        bearerToken: String,
        organizationId: String?,
        prefs: NotificationPreferencesDto,
        deviceCheckInToken: String? = null
    ): ApiCallResult<NotificationPreferencesDto> = runCatching {
        val payload = JSONObject().apply {
            put("shiftsEnabled", prefs.shiftsEnabled)
            put("tasksEnabled", prefs.tasksEnabled)
            put("approvalsEnabled", prefs.approvalsEnabled)
            put("leaveEnabled", prefs.leaveEnabled)
            put("handoversEnabled", prefs.handoversEnabled)
            put("systemEnabled", prefs.systemEnabled)
            put("pushEnabled", prefs.pushEnabled)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications/preferences"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .put(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parseNotificationPreferences(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to update notification preferences (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating notification preferences.") }

    suspend fun registerPushToken(
        bearerToken: String,
        organizationId: String?,
        token: String,
        deviceLabel: String? = null,
        appVersion: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("token", token)
            put("platform", "ANDROID")
            if (!deviceLabel.isNullOrBlank()) put("deviceLabel", deviceLabel)
            if (!appVersion.isNullOrBlank()) put("appVersion", appVersion)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications/push-tokens"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to register push token (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error registering push token.") }

    suspend fun unregisterPushToken(
        bearerToken: String,
        organizationId: String?,
        token: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/notifications/push-tokens?token=${enc(token)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .delete()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to unregister push token (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error unregistering push token.") }

    private fun parseNotificationPreferences(obj: JSONObject): NotificationPreferencesDto =
        NotificationPreferencesDto(
            shiftsEnabled = obj.optBoolean("shiftsEnabled", true),
            tasksEnabled = obj.optBoolean("tasksEnabled", true),
            approvalsEnabled = obj.optBoolean("approvalsEnabled", true),
            leaveEnabled = obj.optBoolean("leaveEnabled", true),
            handoversEnabled = obj.optBoolean("handoversEnabled", true),
            systemEnabled = obj.optBoolean("systemEnabled", true),
            pushEnabled = obj.optBoolean("pushEnabled", true),
            fcmConfigured = obj.optBoolean("fcmConfigured", false)
        )

    // ==========================================
    // Full Scheduling: Templates, Roster, Conflicts, Holidays, Timesheets
    // ==========================================

    suspend fun listShiftTemplates(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<ShiftTemplateDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/templates"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "templates", "data")
            ApiCallResult.Success(buildList<ShiftTemplateDto> {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { obj ->
                        val skillsArr = obj.optJSONArray("requiredSkills") ?: JSONArray()
                        add(
                            ShiftTemplateDto(
                                id = obj.optString("id"),
                                name = obj.optString("name"),
                                code = optStringOrNull(obj, "code"),
                                startTime = obj.optString("startTime").ifBlank { "09:00" },
                                endTime = obj.optString("endTime").ifBlank { "17:00" },
                                breakMinutes = obj.optInt("breakMinutes", 30),
                                locationId = optStringOrNull(obj, "locationId"),
                                departmentId = optStringOrNull(obj, "departmentId"),
                                workCenterId = optStringOrNull(obj, "workCenterId"),
                                requiredSkills = List(skillsArr.length()) { skillsArr.optString(it) }.filter { it.isNotBlank() },
                                isActive = obj.optBoolean("isActive", true)
                            )
                        )
                    }
                }
            })
        } else {
            extractErrorResult(code, body, "Failed to load shift templates (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading shift templates.") }

    suspend fun createShiftTemplate(
        bearerToken: String,
        organizationId: String?,
        name: String,
        startTime: String,
        endTime: String,
        breakMinutes: Int,
        locationId: String? = null,
        requiredSkills: List<String> = emptyList(),
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("name", name)
            put("startTime", startTime)
            put("endTime", endTime)
            put("breakMinutes", breakMinutes)
            if (!locationId.isNullOrBlank()) put("locationId", locationId)
            if (requiredSkills.isNotEmpty()) put("requiredSkills", JSONArray(requiredSkills))
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/templates"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to create shift template (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error creating shift template.") }

    suspend fun createWorkShift(
        bearerToken: String,
        organizationId: String?,
        title: String?,
        staffId: String?,
        locationId: String?,
        startAtIso: String,
        endAtIso: String,
        plannedBreakMinutes: Int = 30,
        notes: String? = null,
        publish: Boolean = false,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            if (!title.isNullOrBlank()) put("title", title)
            if (!staffId.isNullOrBlank()) put("staffId", staffId)
            if (!locationId.isNullOrBlank()) put("locationId", locationId)
            put("startAt", startAtIso)
            put("endAt", endAtIso)
            put("plannedBreakMinutes", plannedBreakMinutes)
            if (!notes.isNullOrBlank()) put("notes", notes)
            put("publish", publish)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to create shift (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error creating shift.") }

    suspend fun generateRoster(
        bearerToken: String,
        organizationId: String?,
        from: String,
        to: String,
        shiftTemplateId: String? = null,
        locationId: String? = null,
        openSlotsPerDay: Int = 1,
        publishImmediately: Boolean = false,
        skipHolidays: Boolean = true,
        skipApprovedTimeOff: Boolean = true,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Int> = runCatching {
        val payload = JSONObject().apply {
            put("from", from)
            put("to", to)
            if (!shiftTemplateId.isNullOrBlank()) put("shiftTemplateId", shiftTemplateId)
            if (!locationId.isNullOrBlank()) put("locationId", locationId)
            put("openSlotsPerDay", openSlotsPerDay)
            put("publishImmediately", publishImmediately)
            put("skipHolidays", skipHolidays)
            put("skipApprovedTimeOff", skipApprovedTimeOff)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/generate-roster"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val created = root.optInt("createdCount", root.optJSONArray("shifts")?.length() ?: 0)
            ApiCallResult.Success(created)
        } else {
            extractErrorResult(code, body, "Failed to generate roster (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error generating roster.") }

    suspend fun publishShifts(
        bearerToken: String,
        organizationId: String?,
        from: String? = null,
        to: String? = null,
        shiftIds: List<String> = emptyList(),
        deviceCheckInToken: String? = null
    ): ApiCallResult<Int> = runCatching {
        val payload = JSONObject().apply {
            if (!from.isNullOrBlank()) put("from", from)
            if (!to.isNullOrBlank()) put("to", to)
            if (shiftIds.isNotEmpty()) put("shiftIds", JSONArray(shiftIds))
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/publish"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            ApiCallResult.Success(root.optInt("publishedCount", 0))
        } else {
            extractErrorResult(code, body, "Failed to publish shifts (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error publishing shifts.") }

    suspend fun reassignShift(
        bearerToken: String,
        organizationId: String?,
        shiftId: String,
        targetStaffId: String?,
        reason: String? = null,
        allowTimeOffOverride: Boolean = false,
        allowHolidayOverride: Boolean = false,
        allowSkillOverride: Boolean = false,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("targetStaffId", targetStaffId ?: JSONObject.NULL)
            if (!reason.isNullOrBlank()) put("reason", reason)
            put("allowTimeOffOverride", allowTimeOffOverride)
            put("allowHolidayOverride", allowHolidayOverride)
            put("allowSkillOverride", allowSkillOverride)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/${enc(shiftId)}/reassign"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to reassign shift (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error reassigning shift.") }

    suspend fun cancelShift(
        bearerToken: String,
        organizationId: String?,
        shiftId: String,
        reason: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            if (!reason.isNullOrBlank()) put("reason", reason)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/${enc(shiftId)}/cancel"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to cancel shift (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error cancelling shift.") }

    suspend fun reviewShiftSwap(
        bearerToken: String,
        organizationId: String?,
        swapId: String,
        approve: Boolean,
        note: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("approve", approve)
            if (!note.isNullOrBlank()) put("note", note)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/swaps/${enc(swapId)}/review"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to review swap request (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error reviewing swap request.") }

    suspend fun listAttendanceExceptions(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<AttendanceExceptionDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/attendance/exceptions"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "exceptions", "items", "data")
            ApiCallResult.Success(buildList<AttendanceExceptionDto> {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { obj ->
                        val staff = obj.optJSONObject("staff")
                        add(
                            AttendanceExceptionDto(
                                id = obj.optString("id").ifBlank { "${obj.optString("shiftId")}-$i" },
                                shiftId = optStringOrNull(obj, "shiftId"),
                                staffId = optStringOrNull(obj, "staffId") ?: optStringOrNull(staff, "id"),
                                staffName = optStringOrNull(staff, "displayName") ?: obj.optString("staffName"),
                                type = obj.optString("type").ifBlank { obj.optString("exceptionType").ifBlank { "EXCEPTION" } },
                                message = obj.optString("message").ifBlank { obj.optString("reason") },
                                severity = obj.optString("severity").ifBlank { "WARNING" }
                            )
                        )
                    }
                }
            })
        } else {
            extractErrorResult(code, body, "Failed to load attendance exceptions (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading attendance exceptions.") }

    suspend fun listTimesheetPeriods(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<TimesheetPeriodDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/timesheet-periods?limit=30"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "periods", "data")
            ApiCallResult.Success(buildList<TimesheetPeriodDto> {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { obj ->
                        add(
                            TimesheetPeriodDto(
                                id = obj.optString("id"),
                                name = obj.optString("name").ifBlank { obj.optString("code") },
                                startDate = optStringOrNull(obj, "fromDate") ?: obj.optString("startDate"),
                                endDate = optStringOrNull(obj, "toDate") ?: obj.optString("endDate"),
                                status = obj.optString("status").ifBlank { "OPEN" },
                                totalMinutes = obj.optInt("totalMinutes", 0),
                                entryCount = obj.optInt("entryCount", 0)
                            )
                        )
                    }
                }
            })
        } else {
            extractErrorResult(code, body, "Failed to load timesheet periods (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading timesheet periods.") }

    suspend fun createTimesheetPeriod(
        bearerToken: String,
        organizationId: String?,
        name: String,
        fromDate: String,
        toDate: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("name", name)
            put("fromDate", fromDate)
            put("toDate", toDate)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/timesheet-periods"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to create timesheet period (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error creating timesheet period.") }

    suspend fun transitionTimesheetPeriod(
        bearerToken: String,
        organizationId: String?,
        periodId: String,
        action: String, // submit | approve | lock | unlock
        noteOrReason: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            if (action == "unlock") put("reason", noteOrReason?.ifBlank { "Reopened by manager" } ?: "Reopened by manager")
            else if (!noteOrReason.isNullOrBlank()) put("note", noteOrReason)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-shifts/timesheet-periods/${enc(periodId)}/$action"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to $action timesheet period (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error updating timesheet period.") }

    suspend fun listHolidays(
        bearerToken: String,
        organizationId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<HolidayDto>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/holidays"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val arr = extractArray(body, "items", "holidays", "data")
            ApiCallResult.Success(buildList<HolidayDto> {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { obj ->
                        add(
                            HolidayDto(
                                id = obj.optString("id"),
                                name = obj.optString("name"),
                                date = obj.optString("date").take(10),
                                isRecurringAnnual = obj.optBoolean("isRecurringAnnual", false),
                                isHalfDay = obj.optBoolean("isHalfDay", false),
                                locationId = optStringOrNull(obj, "locationId")
                            )
                        )
                    }
                }
            })
        } else {
            extractErrorResult(code, body, "Failed to load holidays (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading holidays.") }

    suspend fun createHoliday(
        bearerToken: String,
        organizationId: String?,
        name: String,
        date: String,
        isRecurringAnnual: Boolean = false,
        isHalfDay: Boolean = false,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("name", name)
            put("date", date)
            put("isRecurringAnnual", isRecurringAnnual)
            put("isHalfDay", isHalfDay)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/holidays"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to add holiday (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error adding holiday.") }

    suspend fun deleteHoliday(
        bearerToken: String,
        organizationId: String?,
        holidayId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/holidays/${enc(holidayId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .delete()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to delete holiday (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error deleting holiday.") }

    // ==========================================
    // Tasks: Assign, Dependencies, Manual Time, Comments & Workload
    // ==========================================

    suspend fun assignWorkItem(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        assignedStaffId: String?,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("assignedStaffId", assignedStaffId ?: JSONObject.NULL)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/assign"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .patch(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to assign task (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error assigning task.") }

    suspend fun addWorkItemDependency(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        dependsOnWorkItemId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("dependsOnWorkItemId", dependsOnWorkItemId)
            put("dependencyType", "BLOCKS")
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/dependencies"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to link dependency (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error linking dependency.") }

    suspend fun removeWorkItemDependency(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        dependsOnWorkItemId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/dependencies/${enc(dependsOnWorkItemId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .delete()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to remove dependency (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error removing dependency.") }

    suspend fun logWorkItemManualTime(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        durationMinutes: Int,
        notes: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("durationMinutes", durationMinutes)
            if (!notes.isNullOrBlank()) put("notes", notes)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/time-entries"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to log time entry (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error logging time entry.") }

    suspend fun addWorkItemComment(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        commentBody: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("body", commentBody)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}/comments"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to post comment (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error posting comment.") }

    suspend fun fetchWorkItemMeta(
        bearerToken: String,
        organizationId: String?,
        workItemId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Pair<List<WorkItemDependencyDto>, List<WorkItemCommentDto>>> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/work-items/${enc(workItemId)}"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val obj = root.optJSONObject("workItem") ?: root.optJSONObject("data") ?: root
            val depsArr = obj.optJSONArray("dependencies") ?: JSONArray()
            val deps = buildList {
                for (i in 0 until depsArr.length()) {
                    depsArr.optJSONObject(i)?.let { d ->
                        val target = d.optJSONObject("dependsOnWorkItem")
                        add(
                            WorkItemDependencyDto(
                                id = d.optString("id"),
                                dependsOnWorkItemId = d.optString("dependsOnWorkItemId").ifBlank { target?.optString("id").orEmpty() },
                                dependsOnItemNumber = target?.optString("itemNumber").orEmpty(),
                                dependsOnTitle = target?.optString("title").orEmpty(),
                                dependsOnStatus = target?.optString("status").orEmpty().ifBlank { "TODO" },
                                type = d.optString("dependencyType").ifBlank { "BLOCKS" }
                            )
                        )
                    }
                }
            }
            val commentsArr = obj.optJSONArray("comments") ?: JSONArray()
            val comments = buildList {
                for (i in 0 until commentsArr.length()) {
                    commentsArr.optJSONObject(i)?.let { c ->
                        val staff = c.optJSONObject("authorStaff")
                        add(
                            WorkItemCommentDto(
                                id = c.optString("id"),
                                body = c.optString("body"),
                                authorName = optStringOrNull(staff, "displayName") ?: c.optString("authorName").ifBlank { "Team Member" },
                                createdAt = c.optString("createdAt")
                            )
                        )
                    }
                }
            }
            ApiCallResult.Success(deps to comments)
        } else {
            extractErrorResult(code, body, "Failed to load task details (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading task details.") }

    suspend fun fetchWorkloadBoard(
        bearerToken: String,
        organizationId: String?,
        locationId: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<WorkloadBoardDto> = runCatching {
        val qs = if (!locationId.isNullOrBlank()) "?locationId=${enc(locationId)}" else ""
        val req = Request.Builder()
            .url(apiUrl("/api/v1/order-planning/workload$qs"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            val root = JSONObject(body)
            val arr = root.optJSONArray("staff") ?: root.optJSONArray("items") ?: JSONArray()
            val items = buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { s ->
                        val skillsArr = s.optJSONArray("skills") ?: JSONArray()
                        add(
                            WorkloadStaffItemDto(
                                staffId = s.optString("staffId").ifBlank { s.optString("id") },
                                displayName = s.optString("displayName").ifBlank { s.optString("name") },
                                roleLabel = s.optString("jobTitle").ifBlank { s.optString("role") },
                                skills = List(skillsArr.length()) { skillsArr.optString(it) }.filter { it.isNotBlank() },
                                assignedMinutes = s.optInt("assignedMinutes", s.optInt("scheduledMinutes", 0)),
                                capacityMinutes = s.optInt("capacityMinutes", 2400),
                                utilizationPct = s.optInt("utilizationPct", 0),
                                activeTaskCount = s.optInt("activeWorkItems", s.optInt("activeTaskCount", 0)),
                                blockedTaskCount = s.optInt("blockedWorkItems", s.optInt("blockedTaskCount", 0))
                            )
                        )
                    }
                }
            }
            ApiCallResult.Success(
                WorkloadBoardDto(
                    items = items,
                    unassignedCount = root.optInt("unassignedCount", 0),
                    windowDays = root.optInt("windowDays", 7)
                )
            )
        } else {
            extractErrorResult(code, body, "Failed to load team workload (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading team workload.") }

    suspend fun assignBalancedWorkload(
        bearerToken: String,
        organizationId: String?,
        workItemIds: List<String>,
        preferredStaffId: String? = null,
        overrideCapacity: Boolean = false,
        overrideReason: String? = null,
        deviceCheckInToken: String? = null
    ): ApiCallResult<Unit> = runCatching {
        val payload = JSONObject().apply {
            put("workItemIds", JSONArray(workItemIds))
            if (!preferredStaffId.isNullOrBlank()) put("preferredStaffId", preferredStaffId)
            put("overrideCapacity", overrideCapacity)
            if (!overrideReason.isNullOrBlank()) put("overrideReason", overrideReason)
        }.toString().toRequestBody(JSON_MEDIA)
        val req = Request.Builder()
            .url(apiUrl("/api/v1/order-planning/workload/assign"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .post(payload)
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) ApiCallResult.Success(Unit)
        else extractErrorResult(code, body, "Failed to balance workload (HTTP $code).")
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error balancing workload.") }

    suspend fun listPreorders(
        bearerToken: String,
        organizationId: String?,
        limit: Int = 50,
        deviceCheckInToken: String? = null
    ): ApiCallResult<List<PreorderSummaryDto>> = runCatching {
        val preorderReq = Request.Builder()
            .url(apiUrl("/api/v1/orders?orderType=PREORDER&limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val customReq = Request.Builder()
            .url(apiUrl("/api/v1/orders?orderType=CUSTOM&limit=$limit"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (preCode, preBody) = executeRaw(preorderReq)
        if (preCode !in 200..299) {
            return@runCatching extractErrorResult(preCode, preBody, "Failed to load preorders (HTTP $preCode).")
        }
        val (customCode, customBody) = executeRaw(customReq)
        if (customCode !in 200..299) {
            return@runCatching extractErrorResult(customCode, customBody, "Failed to load custom orders (HTTP $customCode).")
        }
        val merged = linkedMapOf<String, PreorderSummaryDto>()
        val preArr = extractArray(preBody, "items", "orders", "data")
        for (i in 0 until preArr.length()) {
            preArr.optJSONObject(i)?.let { obj ->
                val dto = parsePreorderSummary(obj)
                if (dto.id.isNotBlank()) merged[dto.id] = dto
            }
        }
        val customArr = extractArray(customBody, "items", "orders", "data")
        for (i in 0 until customArr.length()) {
            customArr.optJSONObject(i)?.let { obj ->
                val dto = parsePreorderSummary(obj)
                if (dto.id.isNotBlank()) merged[dto.id] = dto
            }
        }
        val sorted = merged.values.sortedByDescending { it.createdAt }
        ApiCallResult.Success(sorted)
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading preorders.") }

    suspend fun getOrderTrackingTimeline(
        bearerToken: String,
        organizationId: String?,
        orderId: String,
        deviceCheckInToken: String? = null
    ): ApiCallResult<PreorderTrackingResponseDto> = runCatching {
        val req = Request.Builder()
            .url(apiUrl("/api/v1/order-planning/orders/${enc(orderId)}/tracking"))
            .withAuthHeaders(bearerToken, organizationId, deviceCheckInToken)
            .get()
            .build()
        val (code, body) = executeRaw(req)
        if (code in 200..299) {
            ApiCallResult.Success(parsePreorderTracking(JSONObject(body)))
        } else {
            extractErrorResult(code, body, "Failed to load preorder tracking (HTTP $code).")
        }
    }.getOrElse { ApiCallResult.Error(it.message ?: "Network error loading preorder tracking.") }

    private fun parsePreorderAddon(obj: JSONObject): PreorderAddonDto = PreorderAddonDto(
        id = obj.optString("id"),
        groupCode = obj.optString("groupCode"),
        groupName = obj.optString("groupName").ifBlank { obj.optString("groupCode") },
        optionCode = obj.optString("optionCode"),
        optionName = obj.optString("optionName").ifBlank { obj.optString("optionCode") },
        quantity = obj.optInt("quantity", 1),
        unitPriceDeltaCents = obj.optInt("unitPriceDeltaCents", 0),
        totalPriceDeltaCents = obj.optInt("totalPriceDeltaCents", 0),
        productionInstructions = optStringOrNull(obj, "productionInstructions")
    )

    private fun parsePreorderSummary(obj: JSONObject): PreorderSummaryDto {
        val loc = obj.optJSONObject("location")
        val customer = obj.optJSONObject("customer")
        val fulfillment = obj.optJSONObject("fulfillment")
        val linesArr = obj.optJSONArray("lines") ?: JSONArray()
        var addonCount = 0
        for (i in 0 until linesArr.length()) {
            val l = linesArr.optJSONObject(i) ?: continue
            addonCount += l.optJSONArray("addons")?.length() ?: 0
        }
        val batchesArr = obj.optJSONArray("productionBatches") ?: JSONArray()
        val batches = buildList {
            for (i in 0 until batchesArr.length()) {
                val b = batchesArr.optJSONObject(i) ?: continue
                add(
                    PreorderBatchSummaryDto(
                        id = b.optString("id"),
                        batchNumber = b.optString("batchNumber"),
                        orderLineId = optStringOrNull(b, "orderLineId"),
                        status = b.optString("status").ifBlank { "PLANNED" },
                        plannedOutputQty = b.optInt("plannedOutputQty", 0),
                        actualOutputQty = b.optInt("actualOutputQty", 0),
                        completedAt = optStringOrNull(b, "completedAt")
                    )
                )
            }
        }
        return PreorderSummaryDto(
            id = obj.optString("id"),
            orderNumber = obj.optString("orderNumber").ifBlank { obj.optString("id") },
            orderType = obj.optString("orderType").ifBlank { "PREORDER" },
            status = obj.optString("status").ifBlank { "CONFIRMED" },
            planningStatus = obj.optString("planningStatus").ifBlank { "UNPLANNED" },
            fulfillmentStatus = optStringOrNull(fulfillment, "status"),
            depositStatus = optStringOrNull(fulfillment, "depositStatus"),
            locationId = optStringOrNull(obj, "locationId") ?: optStringOrNull(loc, "id"),
            locationName = optStringOrNull(loc, "name"),
            customerName = customer?.optString("name")?.ifBlank { customer.optString("companyName") }
                .orEmpty().ifBlank { "Walk-In Customer" },
            currency = obj.optString("currency").ifBlank { "KES" },
            totalCents = obj.optInt("totalCents", 0),
            paidAmountCents = obj.optInt("paidAmountCents", 0),
            depositRequiredCents = obj.optInt(
                "depositRequiredCents",
                fulfillment?.optInt("depositRequiredCents", 0) ?: 0
            ),
            itemCount = linesArr.length(),
            addonCount = addonCount,
            scheduledTargetAt = optStringOrNull(obj, "scheduledTargetAt")
                ?: optStringOrNull(fulfillment, "scheduledFulfillmentAt"),
            createdAt = obj.optString("createdAt"),
            batches = batches
        )
    }

    private fun formatCustomizationSpecs(raw: Any?): String? {
        if (raw == null || raw == JSONObject.NULL) return null
        return when (raw) {
            is String -> raw.trim().takeIf { it.isNotEmpty() && it != "null" && it != "{}" }
            is JSONObject -> {
                val keys = raw.keys()
                val parts = mutableListOf<String>()
                while (keys.hasNext()) {
                    val k = keys.next()
                    val v = raw.opt(k)
                    if (v != null && v != JSONObject.NULL && v.toString().isNotBlank()) {
                        val label = k.replace('_', ' ').replaceFirstChar { it.uppercase() }
                        parts.add("$label: $v")
                    }
                }
                parts.joinToString(" · ").takeIf { it.isNotBlank() }
            }
            else -> raw.toString().trim().takeIf { it.isNotEmpty() }
        }
    }

    private fun parsePreorderTracking(root: JSONObject): PreorderTrackingResponseDto {
        val order = root.optJSONObject("order") ?: root
        val loc = order.optJSONObject("location")
        val customer = order.optJSONObject("customer")
        val linesArr = root.optJSONArray("lines") ?: JSONArray()
        val lines = buildList {
            for (i in 0 until linesArr.length()) {
                val l = linesArr.optJSONObject(i) ?: continue
                val addonsArr = l.optJSONArray("addons") ?: JSONArray()
                val addons = buildList {
                    for (j in 0 until addonsArr.length()) {
                        addonsArr.optJSONObject(j)?.let { add(parsePreorderAddon(it)) }
                    }
                }
                add(
                    PreorderTrackingLineDto(
                        id = l.optString("id"),
                        sku = l.optString("sku"),
                        name = l.optString("name").ifBlank { "Item" },
                        isCustom = l.optBoolean("isCustom", false),
                        customizationSpecs = formatCustomizationSpecs(l.opt("customizationSpecs")),
                        customNotes = optStringOrNull(l, "customNotes"),
                        quantity = l.optInt("quantity", 1),
                        orderedBaseQty = l.optDouble("orderedBaseQty", l.optInt("quantity", 1).toDouble()),
                        estimatedProductionMinutes = if (l.has("estimatedProductionMinutes") && !l.isNull("estimatedProductionMinutes")) {
                            l.optInt("estimatedProductionMinutes")
                        } else null,
                        requestedDueAt = optStringOrNull(l, "requestedDueAt"),
                        addonsTotalCents = l.optInt("addonsTotalCents", 0),
                        addons = addons
                    )
                )
            }
        }
        val prod = root.optJSONObject("production")
        val batchesArr = prod?.optJSONArray("batches") ?: JSONArray()
        val batches = buildList {
            for (i in 0 until batchesArr.length()) {
                val b = batchesArr.optJSONObject(i) ?: continue
                add(
                    PreorderTrackingBatchDto(
                        id = b.optString("id"),
                        batchNumber = b.optString("batchNumber"),
                        status = b.optString("status").ifBlank { "PLANNED" },
                        qcStatus = b.optString("qcStatus").ifBlank { "NOT_REQUIRED" },
                        plannedOutputQty = b.optInt("plannedOutputQty", 0),
                        actualOutputQty = b.optInt("actualOutputQty", 0),
                        scheduledStartAt = optStringOrNull(b, "scheduledStartAt"),
                        scheduledEndAt = optStringOrNull(b, "scheduledEndAt"),
                        completedAt = optStringOrNull(b, "completedAt"),
                        qcReleasedAt = optStringOrNull(b, "qcReleasedAt"),
                        progressPct = b.optInt("progressPct", 0),
                        operationsCount = b.optInt("operationsCount", 0),
                        completedOperationsCount = b.optInt("completedOperationsCount", 0)
                    )
                )
            }
        }
        val fulObj = root.optJSONObject("fulfillment")
        val fulfillment = fulObj?.let { f ->
            val jobsArr = f.optJSONArray("staffJobs") ?: JSONArray()
            val jobs = buildList {
                for (i in 0 until jobsArr.length()) {
                    val j = jobsArr.optJSONObject(i) ?: continue
                    add(
                        PreorderTrackingStaffJobDto(
                            id = j.optString("id"),
                            jobNumber = j.optString("jobNumber"),
                            title = j.optString("title"),
                            status = j.optString("status").ifBlank { "OPEN" },
                            targetDueAt = optStringOrNull(j, "targetDueAt"),
                            assignedStaffName = optStringOrNull(j, "assignedStaffName")
                        )
                    )
                }
            }
            PreorderTrackingFulfillmentDto(
                id = f.optString("id"),
                fulfillmentNumber = f.optString("fulfillmentNumber"),
                type = f.optString("type").ifBlank { "PICKUP" },
                status = f.optString("status").ifBlank { "PENDING" },
                deliveryStage = optStringOrNull(f, "deliveryStage"),
                trackingCode = optStringOrNull(f, "trackingCode"),
                depositRequiredCents = f.optInt("depositRequiredCents", 0),
                depositStatus = optStringOrNull(f, "depositStatus"),
                scheduledFulfillmentAt = optStringOrNull(f, "scheduledFulfillmentAt"),
                readyAt = optStringOrNull(f, "readyAt"),
                deliveredAt = optStringOrNull(f, "deliveredAt"),
                completedAt = optStringOrNull(f, "completedAt"),
                staffJobs = jobs
            )
        }
        return PreorderTrackingResponseDto(
            orderId = order.optString("id"),
            orderNumber = order.optString("orderNumber").ifBlank { order.optString("id") },
            channel = order.optString("channel").ifBlank { "POS" },
            orderType = order.optString("orderType").ifBlank { "PREORDER" },
            planningStatus = order.optString("planningStatus").ifBlank { "UNPLANNED" },
            status = order.optString("status").ifBlank { "CONFIRMED" },
            currency = order.optString("currency").ifBlank { "KES" },
            totalCents = order.optInt("totalCents", 0),
            paidAmountCents = order.optInt("paidAmountCents", 0),
            depositRequiredCents = order.optInt("depositRequiredCents", 0),
            scheduledTargetAt = optStringOrNull(order, "scheduledTargetAt"),
            slotWindowStart = optStringOrNull(order, "slotWindowStart"),
            slotWindowEnd = optStringOrNull(order, "slotWindowEnd"),
            locationName = optStringOrNull(loc, "name"),
            customerName = customer?.optString("name")?.ifBlank { customer.optString("companyName") }
                .orEmpty().ifBlank { "Walk-In Customer" },
            lines = lines,
            totalBatches = prod?.optInt("totalBatches", batches.size) ?: batches.size,
            completedBatches = prod?.optInt("completedBatches", 0) ?: 0,
            qcHoldBatches = prod?.optInt("qcHoldBatches", 0) ?: 0,
            overallProgressPct = prod?.optInt("overallProgressPct", 0) ?: 0,
            batches = batches,
            fulfillment = fulfillment
        )
    }
}


