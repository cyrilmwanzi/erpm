package android.scace.io.auth

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.FormBody
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ScaceAuthApi(
    val apiBaseUrl: String = DEFAULT_API_BASE_URL,
    val authBaseUrl: String = DEFAULT_AUTH_BASE_URL,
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

    private fun Request.Builder.withAuthHeaders(
        bearerToken: String,
        organizationId: String? = null
    ): Request.Builder {
        header("Authorization", "Bearer $bearerToken")
        if (!organizationId.isNullOrBlank()) {
            header("X-Organization-Id", organizationId)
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
            403 -> {
                EmailSignInResult.EmailVerificationRequired(
                    extractErrorMessage(body, "Email verification is required before signing in.")
                )
            }
            else -> {
                EmailSignInResult.Error(
                    extractErrorMessage(body, "Sign-in failed (HTTP $code)."),
                    code
                )
            }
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
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired. Please sign in again."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Passkey registration verification failed (HTTP $code)."),
                code
            )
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
                val trimmed = body.trim()
                val array = if (trimmed.startsWith("[")) {
                    JSONArray(trimmed)
                } else {
                    val root = JSONObject(trimmed)
                    root.optJSONArray("passkeys")
                        ?: root.optJSONArray("data")
                        ?: JSONArray()
                }
                val records = buildList {
                    for (i in 0 until array.length()) {
                        val obj = array.optJSONObject(i) ?: continue
                        add(parseServerPasskeyRecord(obj))
                    }
                }
                ApiCallResult.Success(records)
            }
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to load passkeys (HTTP $code)."),
                code
            )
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
            .url(apiUrl("/api/v1/auth/passkeys/$passkeyId"))
            .withAuthHeaders(bearerToken, organizationId)
            .patch(payload)
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> ApiCallResult.Success(Unit)
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to rename passkey (HTTP $code)."),
                code
            )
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
            .url(apiUrl("/api/v1/auth/passkeys/$passkeyId"))
            .withAuthHeaders(bearerToken, organizationId)
            .delete()
            .build()

        val (code, body) = executeRaw(req)
        when (code) {
            in 200..299 -> ApiCallResult.Success(Unit)
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to delete passkey (HTTP $code)."),
                code
            )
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
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to load profile from /api/v1/me (HTTP $code)."),
                code
            )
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
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to switch organization (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error switching organization.")
    }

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
                val trimmed = body.trim()
                val array = when {
                    trimmed.isBlank() -> JSONArray()
                    trimmed.startsWith("[") -> JSONArray(trimmed)
                    else -> {
                        val root = JSONObject(trimmed)
                        root.optJSONArray("approvals")
                            ?: root.optJSONArray("data")
                            ?: JSONArray()
                    }
                }
                val items = buildList {
                    for (i in 0 until array.length()) {
                        val obj = array.optJSONObject(i) ?: continue
                        parseRemoteApprovalDto(obj, organizationId)?.let(::add)
                    }
                }
                ApiCallResult.Success(items)
            }
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to fetch approvals (HTTP $code)."),
                code
            )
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
        val encodedId = java.net.URLEncoder.encode(approvalId, Charsets.UTF_8.name())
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
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to submit approval decision (HTTP $code)."),
                code
            )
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
                val trimmed = body.trim()
                val items = when {
                    trimmed.isBlank() -> emptyList()
                    trimmed.startsWith("[") -> {
                        val arr = JSONArray(trimmed)
                        buildList {
                            for (i in 0 until arr.length()) {
                                arr.optJSONObject(i)?.let { parseRemoteApprovalDto(it, organizationId)?.let(::add) }
                            }
                        }
                    }
                    else -> {
                        val root = JSONObject(trimmed)
                        val arr = root.optJSONArray("approvals") ?: root.optJSONArray("data")
                        if (arr != null) {
                            buildList {
                                for (i in 0 until arr.length()) {
                                    arr.optJSONObject(i)?.let { parseRemoteApprovalDto(it, organizationId)?.let(::add) }
                                }
                            }
                        } else {
                            emptyList()
                        }
                    }
                }
                ApiCallResult.Success(items)
            }
            401 -> ApiCallResult.Unauthorized(extractErrorMessage(body, "Session expired."))
            else -> ApiCallResult.Error(
                extractErrorMessage(body, "Failed to submit bulk approval decisions (HTTP $code)."),
                code
            )
        }
    }.getOrElse { error ->
        ApiCallResult.Error(error.message ?: "Network error submitting bulk approval decisions.")
    }

    private fun parseRemoteApprovalDto(obj: JSONObject, fallbackOrgId: String?): RemoteApprovalDto? {
        val id = obj.optString("id").ifBlank { return null }
        return RemoteApprovalDto(
            id = id,
            title = obj.optString("title").ifBlank { "Request $id" },
            subtitle = obj.optString("subtitle"),
            category = obj.optString("category").ifBlank { "Leave" },
            description = obj.optString("description"),
            status = obj.optString("status").ifBlank { "Pending" },
            linkedEntityId = obj.optString("linkedEntityId"),
            requestedBy = obj.optString("requestedBy"),
            reviewedBy = obj.optString("reviewedBy").takeIf { it.isNotBlank() && it != "null" },
            reviewedAt = obj.optString("reviewedAt").takeIf { it.isNotBlank() && it != "null" },
            decisionNote = obj.optString("decisionNote").ifBlank { obj.optString("note") }
                .takeIf { it.isNotBlank() && it != "null" },
            organizationId = obj.optString("organizationId").ifBlank { fallbackOrgId.orEmpty() }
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
}
