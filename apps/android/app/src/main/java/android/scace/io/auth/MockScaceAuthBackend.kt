package android.scace.io.auth

import android.scace.io.data.local.PasskeyEntity
import android.scace.io.platform.PasskeyRegistrationResult
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.platform.ServerPasskeyAuthOutcome
import java.util.UUID

/**
 * In-memory offline mock implementation of Scace Auth & Scace API for testing
 * Email OTP, Passkeys, multi-organization workspaces, and admin approval syncing
 * without making live network calls.
 */
class MockScaceAuthBackend {
    private val lock = Any()

    private val defaultOrganizations = listOf(
        OrganizationMembership(
            id = "org_central_hub",
            name = "Central Hub",
            slug = "central-hub",
            role = "admin"
        ),
        OrganizationMembership(
            id = "org_mombasa_depot",
            name = "Mombasa Depot",
            slug = "mombasa-depot",
            role = "manager"
        ),
        OrganizationMembership(
            id = "org_westlands_express",
            name = "Westlands Express",
            slug = "westlands-express",
            role = "staff"
        )
    )

    private var currentUser: ScaceUserSummary = ScaceUserSummary(
        id = "EMP-0419",
        email = "elena.rostova@scace.io",
        name = "Elena Rostova",
        emailVerified = true
    )
    private var activeOrganizationId: String = defaultOrganizations.first().id
    private val serverPasskeys = mutableListOf<ServerPasskeyRecord>()
    private val syncedApprovals = mutableMapOf<String, RemoteApprovalDto>()

    fun sendVerificationOtp(email: String, purpose: EmailOtpPurpose): OtpActionResult {
        val normalized = email.trim()
        val atIdx = normalized.indexOf('@')
        if (atIdx <= 0 || atIdx >= normalized.lastIndex) {
            return OtpActionResult.Error("Enter a valid email address.", 400)
        }
        return OtpActionResult.Success(
            "Mock OTP ready for $normalized (${purpose.wireValue}). Enter any 6 digits (e.g. 123456)."
        )
    }

    fun signInWithEmailOtp(email: String, otp: String): EmailSignInResult {
        val normalized = email.trim()
        val code = otp.trim()
        val atIdx = normalized.indexOf('@')
        if (atIdx <= 0 || atIdx >= normalized.lastIndex) {
            return EmailSignInResult.Error("Enter a valid email address.", 400)
        }
        if (code.length != 6 || !code.all(Char::isDigit)) {
            return EmailSignInResult.Error("Enter any 6-digit numeric code in Mock Mode (e.g. 123456).", 400)
        }
        synchronized(lock) {
            currentUser = buildUserFromEmail(normalized)
            ensureDefaultPasskeySeededLocked()
            return EmailSignInResult.Success(
                token = "mock_token_otp_${UUID.randomUUID().toString().take(8)}",
                user = currentUser
            )
        }
    }

    fun signInWithPasskey(emailHint: String?): ServerPasskeyAuthOutcome {
        synchronized(lock) {
            val targetEmail = emailHint?.trim()?.takeIf { it.contains("@") }
                ?: currentUser.email.ifBlank { "elena.rostova@scace.io" }
            currentUser = buildUserFromEmail(targetEmail)
            ensureDefaultPasskeySeededLocked()
            val nowLabel = ScacePasskeyManager.formatNowTimestamp()
            if (serverPasskeys.isNotEmpty()) {
                serverPasskeys[0] = serverPasskeys[0].copy(lastUsedAt = nowLabel)
            }
            val result = PasskeyAuthVerifyResult(
                token = "mock_token_passkey_${UUID.randomUUID().toString().take(8)}",
                expiresAt = null,
                user = currentUser,
                activeOrganizationId = activeOrganizationId,
                organizations = defaultOrganizations
            )
            return ServerPasskeyAuthOutcome.Success(result)
        }
    }

    fun registerPasskey(
        passkeyLabel: String,
        staffId: String,
        userEmail: String
    ): PasskeyRegistrationResult {
        synchronized(lock) {
            val nowLabel = ScacePasskeyManager.formatNowTimestamp()
            val credId = "mock_cred_${UUID.randomUUID().toString().take(8)}"
            val recordId = "pk_${UUID.randomUUID().toString().take(8)}"
            val resolvedLabel = passkeyLabel.trim().ifBlank { "Mock Android Passkey" }

            val serverRecord = ServerPasskeyRecord(
                id = recordId,
                credentialId = credId,
                name = resolvedLabel,
                rpId = ScacePasskeyManager.RP_ID,
                authenticatorAttachment = "platform",
                backedUp = true,
                createdAt = nowLabel,
                lastUsedAt = null
            )
            serverPasskeys.add(0, serverRecord)

            val entity = PasskeyEntity(
                credentialId = credId,
                label = resolvedLabel,
                providerName = "Mock Passkey Provider",
                rpId = ScacePasskeyManager.RP_ID,
                userEmail = userEmail.ifBlank { currentUser.email },
                staffId = staffId.ifBlank { currentUser.id },
                authenticatorAttachment = "platform",
                isSynced = true,
                createdAtLabel = nowLabel,
                lastUsedLabel = "Registered $nowLabel (Mock)",
                rawResponseJson = """{"id":"$credId","type":"public-key","mock":true}"""
            )
            return PasskeyRegistrationResult.Success(entity)
        }
    }

    fun fetchMe(organizationId: String? = null, fallbackUser: ScaceUserSummary? = null): MeProfileResult {
        synchronized(lock) {
            if (fallbackUser != null && fallbackUser.email.isNotBlank()) {
                currentUser = fallbackUser
            }
            if (!organizationId.isNullOrBlank() && defaultOrganizations.any { it.id == organizationId }) {
                activeOrganizationId = organizationId
            }
            return MeProfileResult(
                user = currentUser,
                activeOrganizationId = activeOrganizationId,
                organizations = defaultOrganizations
            )
        }
    }

    fun setActiveOrganization(organizationId: String): ApiCallResult<Unit> {
        synchronized(lock) {
            val match = defaultOrganizations.firstOrNull { it.id == organizationId }
                ?: return ApiCallResult.Error("Mock organization '$organizationId' not found.", 404)
            activeOrganizationId = match.id
            return ApiCallResult.Success(Unit)
        }
    }

    fun listPasskeys(): ApiCallResult<List<ServerPasskeyRecord>> {
        synchronized(lock) {
            ensureDefaultPasskeySeededLocked()
            return ApiCallResult.Success(serverPasskeys.toList())
        }
    }

    fun renamePasskey(passkeyId: String, newName: String): ApiCallResult<Unit> {
        synchronized(lock) {
            val idx = serverPasskeys.indexOfFirst { it.id == passkeyId || it.credentialId == passkeyId }
            if (idx >= 0) {
                serverPasskeys[idx] = serverPasskeys[idx].copy(name = newName.trim())
            }
            return ApiCallResult.Success(Unit)
        }
    }

    fun deletePasskey(passkeyId: String): ApiCallResult<Unit> {
        synchronized(lock) {
            serverPasskeys.removeAll { it.id == passkeyId || it.credentialId == passkeyId }
            return ApiCallResult.Success(Unit)
        }
    }

    fun getAndroidPasskeyConfig(): ApiCallResult<AndroidPasskeyServerConfig> {
        return ApiCallResult.Success(
            AndroidPasskeyServerConfig(
                packageName = "android.scace.io",
                rpId = ScacePasskeyManager.RP_ID,
                rpName = ScacePasskeyManager.RP_NAME,
                sha256Fingerprints = listOf(ScacePasskeyManager.DEBUG_SHA256_FINGERPRINT),
                assetLinksUrl = ScacePasskeyManager.ASSET_LINKS_URL
            )
        )
    }

    fun fetchApprovals(): ApiCallResult<List<RemoteApprovalDto>> {
        synchronized(lock) {
            return ApiCallResult.Success(syncedApprovals.values.toList())
        }
    }

    fun submitApprovalDecision(
        approvalId: String,
        decision: String,
        note: String?,
        reviewedBy: String
    ): ApiCallResult<RemoteApprovalDto?> {
        synchronized(lock) {
            val existing = syncedApprovals[approvalId]
            val updated = (existing ?: RemoteApprovalDto(
                id = approvalId,
                title = "Approval $approvalId",
                subtitle = "",
                category = "Request",
                description = "",
                status = decision,
                organizationId = activeOrganizationId
            )).copy(
                status = decision,
                reviewedBy = reviewedBy,
                reviewedAt = ScacePasskeyManager.formatNowTimestamp(),
                decisionNote = note
            )
            syncedApprovals[approvalId] = updated
            return ApiCallResult.Success(updated)
        }
    }

    fun submitBulkApprovalDecisions(
        approvalIds: List<String>,
        decision: String,
        note: String?,
        reviewedBy: String
    ): ApiCallResult<List<RemoteApprovalDto>> {
        val results = approvalIds.mapNotNull { id ->
            (submitApprovalDecision(id, decision, note, reviewedBy) as? ApiCallResult.Success)?.data
        }
        return ApiCallResult.Success(results)
    }

    private fun ensureDefaultPasskeySeededLocked() {
        if (serverPasskeys.isEmpty()) {
            serverPasskeys.add(
                ServerPasskeyRecord(
                    id = "pk_mock_default",
                    credentialId = "cred_mock_default_device",
                    name = "Mock Android Passkey (Test Device)",
                    rpId = ScacePasskeyManager.RP_ID,
                    authenticatorAttachment = "platform",
                    backedUp = true,
                    createdAt = ScacePasskeyManager.formatNowTimestamp(),
                    lastUsedAt = null
                )
            )
        }
    }

    private fun buildUserFromEmail(email: String): ScaceUserSummary {
        val localPart = email.substringBefore("@").trim()
        val displayName = localPart
            .split(".", "_", "-")
            .filter { it.isNotBlank() }
            .joinToString(" ") { part ->
                part.replaceFirstChar { ch -> ch.uppercaseChar() }
            }
            .ifBlank { "Scace Tester" }

        return ScaceUserSummary(
            id = "EMP-${(email.hashCode() and 0x7FFF).toString().padStart(4, '0')}",
            email = email,
            name = displayName,
            emailVerified = true
        )
    }
}
