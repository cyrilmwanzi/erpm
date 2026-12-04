package android.scace.io.auth

import kotlinx.serialization.Serializable

@Serializable
enum class AuthMethod(val label: String) {
    PASSWORD("Scace Password"),
    EMAIL_OTP("Email OTP"),
    PASSKEY("Passkey"),
    OAUTH_PKCE("Scace SSO (OAuth2)")
}

enum class EmailOtpPurpose(val wireValue: String) {
    SIGN_IN("sign-in"),
    EMAIL_VERIFICATION("email-verification"),
    FORGET_PASSWORD("forget-password"),
    CHANGE_EMAIL("change-email")
}

@Serializable
data class ScaceUserSummary(
    val id: String,
    val email: String,
    val name: String,
    val emailVerified: Boolean = true
)

@Serializable
data class OrganizationMembership(
    val id: String,
    val name: String,
    val slug: String = "",
    val role: String = "staff"
)

@Serializable
data class StoredAuthSession(
    val authMethod: AuthMethod,
    val bearerToken: String,
    val refreshToken: String? = null,
    val expiresAtEpochMs: Long? = null,
    val activeOrganizationId: String? = null,
    val userId: String = "",
    val userEmail: String = "",
    val userName: String = "",
    val keepSignedIn: Boolean = true,
    val isMockMode: Boolean = false
)

@Serializable
data class PendingPkceState(
    val codeVerifier: String,
    val state: String,
    val redirectUri: String,
    val clientId: String,
    val createdAtEpochMs: Long = System.currentTimeMillis()
)

data class MeProfileResult(
    val user: ScaceUserSummary,
    val activeOrganizationId: String?,
    val organizations: List<OrganizationMembership>
)

sealed interface EmailSignInResult {
    data class Success(val token: String, val user: ScaceUserSummary) : EmailSignInResult
    data class EmailVerificationRequired(val message: String) : EmailSignInResult
    data class Error(val message: String, val statusCode: Int = 0) : EmailSignInResult
}

sealed interface OtpActionResult {
    data class Success(val message: String) : OtpActionResult
    data class Error(val message: String, val statusCode: Int = 0) : OtpActionResult
}

data class PasskeyOptionsResult(
    val challengeToken: String,
    val expiresInSeconds: Int,
    val rpId: String,
    val optionsJson: String
)

data class PasskeyAuthVerifyResult(
    val token: String,
    val expiresAt: String?,
    val user: ScaceUserSummary,
    val activeOrganizationId: String?,
    val organizations: List<OrganizationMembership>
)

data class ServerPasskeyRecord(
    val id: String,
    val credentialId: String,
    val name: String,
    val rpId: String,
    val authenticatorAttachment: String,
    val backedUp: Boolean,
    val createdAt: String,
    val lastUsedAt: String?
)

data class OAuthTokenResult(
    val accessToken: String,
    val refreshToken: String?,
    val tokenType: String,
    val expiresInSeconds: Long?,
    val scope: String?
)

data class AndroidPasskeyServerConfig(
    val packageName: String,
    val rpId: String,
    val rpName: String,
    val sha256Fingerprints: List<String>,
    val assetLinksUrl: String
)

@Serializable
data class RemoteApprovalDto(
    val id: String,
    val title: String,
    val subtitle: String,
    val category: String,
    val description: String,
    val status: String,
    val linkedEntityId: String = "",
    val requestedBy: String = "",
    val reviewedBy: String? = null,
    val reviewedAt: String? = null,
    val decisionNote: String? = null,
    val organizationId: String = ""
)

data class ApprovalSyncOutcome(
    val syncedCount: Int,
    val serverAvailable: Boolean
)

sealed interface ApiCallResult<out T> {
    data class Success<T>(val data: T) : ApiCallResult<T>
    data class Unauthorized(val message: String) : ApiCallResult<Nothing>
    data class Error(val message: String, val statusCode: Int = 0) : ApiCallResult<Nothing>
}
