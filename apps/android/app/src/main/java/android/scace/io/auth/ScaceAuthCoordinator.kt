package android.scace.io.auth

import android.content.Context
import android.net.Uri
import android.scace.io.BuildConfig
import android.scace.io.platform.PasskeyRegistrationResult
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.platform.ServerPasskeyAuthOutcome
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class AuthUiState(
    val isBusy: Boolean = false,
    val isHydratingWorkspace: Boolean = false,
    val activeSession: StoredAuthSession? = null,
    val meProfile: MeProfileResult? = null,
    val organizations: List<OrganizationMembership> = emptyList(),
    val activeOrganizationId: String? = null,
    val serverPasskeys: List<ServerPasskeyRecord> = emptyList(),
    val androidPasskeyConfig: AndroidPasskeyServerConfig? = null,
    val pendingVerificationEmail: String? = null,
    val otpSentToEmail: String? = null,
    val authError: String? = null,
    val authInfoMessage: String? = null,
    val isMockMode: Boolean = false
)

class ScaceAuthCoordinator(
    private val api: ScaceAuthApi,
    private val tokenStore: EncryptedTokenStore,
    private val oauthClientIdProvider: () -> String? = {
        OAuthPkceHelper.resolveClientId(BuildConfig.SCACE_OAUTH_CLIENT_ID)
    },
    private val mockBackend: MockScaceAuthBackend = MockScaceAuthBackend()
) {
    private val _state = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    fun setMockMode(enabled: Boolean) {
        _state.value = _state.value.copy(
            isMockMode = enabled,
            otpSentToEmail = null,
            authError = null,
            authInfoMessage = null
        )
    }

    fun clearMessages() {
        _state.value = _state.value.copy(authError = null, authInfoMessage = null)
    }

    fun dismissVerificationPrompt() {
        _state.value = _state.value.copy(pendingVerificationEmail = null)
    }

    fun resetOtpPrompt() {
        _state.value = _state.value.copy(otpSentToEmail = null, authError = null, authInfoMessage = null)
    }

    suspend fun restoreSessionOnLaunch(): MeProfileResult? {
        val stored = tokenStore.loadSession() ?: return null
        if (!stored.keepSignedIn) {
            tokenStore.clearSession()
            return null
        }

        if (stored.isMockMode) {
            _state.value = _state.value.copy(
                isMockMode = true,
                activeSession = stored,
                activeOrganizationId = stored.activeOrganizationId,
                isHydratingWorkspace = true
            )
            val fallbackUser = ScaceUserSummary(
                id = stored.userId,
                email = stored.userEmail,
                name = stored.userName
            )
            val meResult = mockBackend.fetchMe(stored.activeOrganizationId, fallbackUser)
            applyHydratedMe(stored, meResult)
            refreshServerPasskeys()
            _state.value = _state.value.copy(isHydratingWorkspace = false)
            return meResult
        }

        val validSession = ensureFreshSession(stored)
        if (validSession == null) {
            tokenStore.clearSession()
            _state.value = _state.value.copy(activeSession = null)
            return null
        }

        _state.value = _state.value.copy(
            activeSession = validSession,
            activeOrganizationId = validSession.activeOrganizationId,
            isHydratingWorkspace = true
        )

        val meResult = when (val res = api.fetchMe(validSession.bearerToken, validSession.activeOrganizationId)) {
            is ApiCallResult.Success -> res.data
            is ApiCallResult.Unauthorized -> {
                val refreshed = tryRefreshOAuthSession(validSession)
                if (refreshed != null) {
                    (api.fetchMe(refreshed.bearerToken, refreshed.activeOrganizationId) as? ApiCallResult.Success)?.data
                } else {
                    tokenStore.clearSession()
                    _state.value = AuthUiState(isMockMode = _state.value.isMockMode)
                    return null
                }
            }
            is ApiCallResult.Error -> {
                // Keep cached encrypted session if offline temporarily while still restoring profile from stored session
                MeProfileResult(
                    user = ScaceUserSummary(
                        id = validSession.userId,
                        email = validSession.userEmail,
                        name = validSession.userName
                    ),
                    activeOrganizationId = validSession.activeOrganizationId,
                    organizations = emptyList()
                )
            }
        }

        if (meResult != null) {
            applyHydratedMe(validSession, meResult)
        }
        _state.value = _state.value.copy(isHydratingWorkspace = false)
        return meResult
    }

    suspend fun signInWithEmailPassword(
        email: String,
        password: String,
        keepSignedIn: Boolean
    ): Result<MeProfileResult> {
        _state.value = _state.value.copy(isBusy = true, authError = null, authInfoMessage = null)
        return try {
            when (val res = api.signInWithEmail(email, password, rememberMe = keepSignedIn)) {
                is EmailSignInResult.Success -> {
                    val baseSession = StoredAuthSession(
                        authMethod = AuthMethod.PASSWORD,
                        bearerToken = res.token,
                        userId = res.user.id,
                        userEmail = res.user.email,
                        userName = res.user.name,
                        keepSignedIn = keepSignedIn
                    )
                    tokenStore.saveSession(baseSession)
                    val hydrated = hydrateAfterSignIn(baseSession, fallbackUser = res.user)
                    Result.success(hydrated)
                }
                is EmailSignInResult.EmailVerificationRequired -> {
                    _state.value = _state.value.copy(
                        pendingVerificationEmail = email.trim(),
                        authError = res.message
                    )
                    Result.failure(IllegalStateException(res.message))
                }
                is EmailSignInResult.Error -> {
                    _state.value = _state.value.copy(authError = res.message)
                    Result.failure(IllegalStateException(res.message))
                }
            }
        } finally {
            _state.value = _state.value.copy(isBusy = false)
        }
    }

    suspend fun sendEmailOtp(email: String, purpose: EmailOtpPurpose): OtpActionResult {
        _state.value = _state.value.copy(isBusy = true, authError = null, authInfoMessage = null)
        return try {
            val result = if (_state.value.isMockMode) {
                mockBackend.sendVerificationOtp(email, purpose)
            } else {
                api.sendVerificationOtp(email, purpose)
            }
            when (result) {
                is OtpActionResult.Success -> {
                    _state.value = _state.value.copy(
                        otpSentToEmail = if (purpose == EmailOtpPurpose.SIGN_IN) email.trim() else _state.value.otpSentToEmail,
                        authInfoMessage = result.message
                    )
                }
                is OtpActionResult.Error -> {
                    _state.value = _state.value.copy(authError = result.message)
                }
            }
            result
        } finally {
            _state.value = _state.value.copy(isBusy = false)
        }
    }

    suspend fun verifyEmailAndSignInRetry(email: String, otp: String): OtpActionResult {
        _state.value = _state.value.copy(isBusy = true, authError = null, authInfoMessage = null)
        return try {
            when (val res = api.verifyEmailOtp(email, otp)) {
                is ApiCallResult.Success -> {
                    _state.value = _state.value.copy(
                        pendingVerificationEmail = null,
                        authInfoMessage = "Email verified. You can now sign in with your password."
                    )
                    OtpActionResult.Success("Email verified. You can now sign in with your password.")
                }
                is ApiCallResult.Unauthorized -> {
                    _state.value = _state.value.copy(authError = res.message)
                    OtpActionResult.Error(res.message, 401)
                }
                is ApiCallResult.Error -> {
                    _state.value = _state.value.copy(authError = res.message)
                    OtpActionResult.Error(res.message, res.statusCode)
                }
            }
        } finally {
            _state.value = _state.value.copy(isBusy = false)
        }
    }

    suspend fun signInWithEmailOtp(email: String, otp: String): Result<MeProfileResult> {
        _state.value = _state.value.copy(isBusy = true, authError = null, authInfoMessage = null)
        return try {
            val isMock = _state.value.isMockMode
            val res = if (isMock) {
                mockBackend.signInWithEmailOtp(email, otp)
            } else {
                api.signInWithEmailOtp(email, otp)
            }
            when (res) {
                is EmailSignInResult.Success -> {
                    val baseSession = StoredAuthSession(
                        authMethod = AuthMethod.EMAIL_OTP,
                        bearerToken = res.token,
                        userId = res.user.id,
                        userEmail = res.user.email,
                        userName = res.user.name,
                        keepSignedIn = true,
                        isMockMode = isMock
                    )
                    tokenStore.saveSession(baseSession)
                    _state.value = _state.value.copy(otpSentToEmail = null)
                    val hydrated = hydrateAfterSignIn(baseSession, fallbackUser = res.user)
                    Result.success(hydrated)
                }
                is EmailSignInResult.EmailVerificationRequired -> {
                    _state.value = _state.value.copy(authError = res.message)
                    Result.failure(IllegalStateException(res.message))
                }
                is EmailSignInResult.Error -> {
                    _state.value = _state.value.copy(authError = res.message)
                    Result.failure(IllegalStateException(res.message))
                }
            }
        } finally {
            _state.value = _state.value.copy(isBusy = false)
        }
    }

    suspend fun resetPasswordWithOtp(email: String, otp: String, newPassword: String): OtpActionResult {
        _state.value = _state.value.copy(isBusy = true, authError = null, authInfoMessage = null)
        return try {
            val result = api.resetPasswordWithOtp(email, otp, newPassword)
            when (result) {
                is OtpActionResult.Success -> _state.value = _state.value.copy(authInfoMessage = result.message)
                is OtpActionResult.Error -> _state.value = _state.value.copy(authError = result.message)
            }
            result
        } finally {
            _state.value = _state.value.copy(isBusy = false)
        }
    }

    suspend fun launchOAuthPkce(
        context: Context,
        redirectUri: String = OAuthPkceHelper.REDIRECT_URI_CUSTOM_SCHEME
    ): Result<Unit> {
        val clientId = oauthClientIdProvider()
        if (clientId.isNullOrBlank()) {
            val msg = "Configure SCACE_OAUTH_CLIENT_ID in AI Studio Secrets to enable Chrome Custom Tabs OAuth2 PKCE login."
            _state.value = _state.value.copy(authError = msg)
            return Result.failure(IllegalStateException(msg))
        }
        val verifier = OAuthPkceHelper.generateCodeVerifier()
        val challenge = OAuthPkceHelper.generateCodeChallengeS256(verifier)
        val state = OAuthPkceHelper.generateState()
        tokenStore.savePendingPkce(
            PendingPkceState(
                codeVerifier = verifier,
                state = state,
                redirectUri = redirectUri,
                clientId = clientId
            )
        )
        return runCatching {
            OAuthPkceHelper.launchCustomTabsLogin(
                context = context,
                authBaseUrl = api.authBaseUrl,
                clientId = clientId,
                redirectUri = redirectUri,
                codeChallenge = challenge,
                state = state
            )
        }.onFailure { err ->
            tokenStore.clearPendingPkce()
            _state.value = _state.value.copy(
                authError = err.message ?: "Unable to open Chrome Custom Tabs for Scace Auth."
            )
        }
    }

    suspend fun handleOAuthCallback(uri: Uri): Result<MeProfileResult> {
        val parsed = OAuthPkceHelper.parseCallbackUri(uri)
        val pending = tokenStore.consumePendingPkce()
        when (parsed) {
            is OAuthCallbackParseResult.Error -> {
                val msg = parsed.description ?: "OAuth error: ${parsed.error}"
                _state.value = _state.value.copy(authError = msg)
                return Result.failure(IllegalStateException(msg))
            }
            is OAuthCallbackParseResult.Invalid -> {
                _state.value = _state.value.copy(authError = parsed.reason)
                return Result.failure(IllegalStateException(parsed.reason))
            }
            is OAuthCallbackParseResult.AuthorizationCode -> {
                if (pending == null) {
                    val msg = "No active OAuth2 PKCE request found for this callback."
                    _state.value = _state.value.copy(authError = msg)
                    return Result.failure(IllegalStateException(msg))
                }
                if (parsed.state != pending.state) {
                    val msg = "OAuth state mismatch. Rejected callback for security."
                    _state.value = _state.value.copy(authError = msg)
                    return Result.failure(SecurityException(msg))
                }

                _state.value = _state.value.copy(isBusy = true, authError = null, authInfoMessage = null)
                return try {
                    when (val tokenRes = api.exchangeOAuthCode(
                        clientId = pending.clientId,
                        code = parsed.code,
                        redirectUri = pending.redirectUri,
                        codeVerifier = pending.codeVerifier
                    )) {
                        is ApiCallResult.Success -> {
                            val tokens = tokenRes.data
                            val expiresAt = tokens.expiresInSeconds?.let {
                                System.currentTimeMillis() + (it * 1000L)
                            }
                            val session = StoredAuthSession(
                                authMethod = AuthMethod.OAUTH_PKCE,
                                bearerToken = tokens.accessToken,
                                refreshToken = tokens.refreshToken,
                                expiresAtEpochMs = expiresAt,
                                keepSignedIn = true
                            )
                            tokenStore.saveSession(session)
                            val hydrated = hydrateAfterSignIn(session, fallbackUser = null)
                            Result.success(hydrated)
                        }
                        is ApiCallResult.Unauthorized -> {
                            _state.value = _state.value.copy(authError = tokenRes.message)
                            Result.failure(IllegalStateException(tokenRes.message))
                        }
                        is ApiCallResult.Error -> {
                            _state.value = _state.value.copy(authError = tokenRes.message)
                            Result.failure(IllegalStateException(tokenRes.message))
                        }
                    }
                } finally {
                    _state.value = _state.value.copy(isBusy = false)
                }
            }
        }
    }

    suspend fun signInWithPasskey(
        activityContext: Context,
        emailHint: String?
    ): Result<MeProfileResult> {
        _state.value = _state.value.copy(isBusy = true, authError = null, authInfoMessage = null)
        return try {
            val isMock = _state.value.isMockMode
            val outcome = if (isMock) {
                mockBackend.signInWithPasskey(emailHint)
            } else {
                ScacePasskeyManager.signInWithPasskeyServer(activityContext, api, emailHint)
            }
            when (outcome) {
                is ServerPasskeyAuthOutcome.Success -> {
                    val verified = outcome.result
                    val session = StoredAuthSession(
                        authMethod = AuthMethod.PASSKEY,
                        bearerToken = verified.token,
                        activeOrganizationId = verified.activeOrganizationId ?: verified.organizations.firstOrNull()?.id,
                        userId = verified.user.id,
                        userEmail = verified.user.email,
                        userName = verified.user.name,
                        keepSignedIn = true,
                        isMockMode = isMock
                    )
                    tokenStore.saveSession(session)
                    val me = if (verified.organizations.isNotEmpty()) {
                        val profile = MeProfileResult(
                            user = verified.user,
                            activeOrganizationId = session.activeOrganizationId,
                            organizations = verified.organizations
                        )
                        applyHydratedMe(session, profile)
                        runCatching { refreshServerPasskeys() }
                        profile
                    } else {
                        hydrateAfterSignIn(session, fallbackUser = verified.user)
                    }
                    Result.success(me)
                }
                is ServerPasskeyAuthOutcome.Cancelled -> {
                    _state.value = _state.value.copy(authError = outcome.message)
                    Result.failure(IllegalStateException(outcome.message))
                }
                is ServerPasskeyAuthOutcome.NoCredentials -> {
                    _state.value = _state.value.copy(authError = outcome.message)
                    Result.failure(IllegalStateException(outcome.message))
                }
                is ServerPasskeyAuthOutcome.Error -> {
                    _state.value = _state.value.copy(authError = outcome.message)
                    Result.failure(IllegalStateException(outcome.message))
                }
            }
        } finally {
            _state.value = _state.value.copy(isBusy = false)
        }
    }

    suspend fun registerPasskey(
        activityContext: Context,
        passkeyLabel: String,
        staffId: String,
        userEmail: String
    ): PasskeyRegistrationResult {
        val session = getValidBearerSession()
            ?: return PasskeyRegistrationResult.Error("Sign in to Scace Auth first before registering a passkey.")
        val result = if (_state.value.isMockMode || session.isMockMode) {
            mockBackend.registerPasskey(
                passkeyLabel = passkeyLabel,
                staffId = staffId,
                userEmail = userEmail
            )
        } else {
            ScacePasskeyManager.registerPasskeyWithServer(
                context = activityContext,
                apiClient = api,
                bearerToken = session.bearerToken,
                organizationId = session.activeOrganizationId,
                passkeyLabel = passkeyLabel,
                staffId = staffId,
                userEmail = userEmail
            )
        }
        if (result is PasskeyRegistrationResult.Success) {
            refreshServerPasskeys()
        }
        return result
    }

    suspend fun refreshServerPasskeys(): List<ServerPasskeyRecord> {
        val session = getValidBearerSession() ?: return _state.value.serverPasskeys
        val listResult = if (_state.value.isMockMode || session.isMockMode) {
            mockBackend.listPasskeys()
        } else {
            api.listPasskeys(session.bearerToken, session.activeOrganizationId)
        }
        if (listResult is ApiCallResult.Success) {
            _state.value = _state.value.copy(serverPasskeys = listResult.data)
            return listResult.data
        }
        return _state.value.serverPasskeys
    }

    suspend fun loadAndroidPasskeyConfig(): AndroidPasskeyServerConfig? {
        val res = if (_state.value.isMockMode) {
            mockBackend.getAndroidPasskeyConfig()
        } else {
            api.getAndroidPasskeyConfig()
        }
        return when (res) {
            is ApiCallResult.Success -> {
                _state.value = _state.value.copy(androidPasskeyConfig = res.data)
                res.data
            }
            else -> null
        }
    }

    suspend fun renameServerPasskey(passkeyId: String, newName: String): Result<Unit> {
        val session = getValidBearerSession()
            ?: return Result.failure(IllegalStateException("Active session required."))
        val res = if (_state.value.isMockMode || session.isMockMode) {
            mockBackend.renamePasskey(passkeyId, newName)
        } else {
            api.renamePasskey(session.bearerToken, session.activeOrganizationId, passkeyId, newName)
        }
        return when (res) {
            is ApiCallResult.Success -> {
                refreshServerPasskeys()
                Result.success(Unit)
            }
            is ApiCallResult.Unauthorized -> Result.failure(IllegalStateException(res.message))
            is ApiCallResult.Error -> Result.failure(IllegalStateException(res.message))
        }
    }

    suspend fun deleteServerPasskey(passkeyId: String): Result<Unit> {
        val session = getValidBearerSession()
            ?: return Result.failure(IllegalStateException("Active session required."))
        val res = if (_state.value.isMockMode || session.isMockMode) {
            mockBackend.deletePasskey(passkeyId)
        } else {
            api.deletePasskey(session.bearerToken, session.activeOrganizationId, passkeyId)
        }
        return when (res) {
            is ApiCallResult.Success -> {
                refreshServerPasskeys()
                Result.success(Unit)
            }
            is ApiCallResult.Unauthorized -> Result.failure(IllegalStateException(res.message))
            is ApiCallResult.Error -> Result.failure(IllegalStateException(res.message))
        }
    }

    suspend fun switchActiveOrganization(organizationId: String): Result<MeProfileResult> {
        val session = getValidBearerSession()
            ?: return Result.failure(IllegalStateException("No active Scace session."))
        _state.value = _state.value.copy(isHydratingWorkspace = true, authError = null)
        return try {
            val res = if (_state.value.isMockMode || session.isMockMode) {
                mockBackend.setActiveOrganization(organizationId)
            } else {
                api.setActiveOrganization(session.bearerToken, organizationId)
            }
            when (res) {
                is ApiCallResult.Success -> {
                    val updated = tokenStore.updateActiveOrganization(organizationId)
                        ?: session.copy(activeOrganizationId = organizationId)
                    val me = hydrateAfterSignIn(updated, fallbackUser = _state.value.meProfile?.user)
                    Result.success(me)
                }
                is ApiCallResult.Unauthorized -> {
                    _state.value = _state.value.copy(authError = res.message)
                    Result.failure(IllegalStateException(res.message))
                }
                is ApiCallResult.Error -> {
                    _state.value = _state.value.copy(authError = res.message)
                    Result.failure(IllegalStateException(res.message))
                }
            }
        } finally {
            _state.value = _state.value.copy(isHydratingWorkspace = false)
        }
    }

    suspend fun signOut() {
        val current = _state.value.activeSession ?: tokenStore.loadSession()
        val keepMockMode = _state.value.isMockMode
        if (!keepMockMode && current?.authMethod == AuthMethod.OAUTH_PKCE) {
            val clientId = oauthClientIdProvider()
            if (!clientId.isNullOrBlank()) {
                runCatching { api.revokeOAuthToken(clientId, current.refreshToken ?: current.bearerToken) }
            }
        }
        tokenStore.clearSession()
        tokenStore.clearPendingPkce()
        _state.value = AuthUiState(isMockMode = keepMockMode)
    }

    suspend fun getValidBearerSession(): StoredAuthSession? {
        val session = _state.value.activeSession ?: tokenStore.loadSession() ?: return null
        return ensureFreshSession(session)
    }

    suspend fun syncFetchApprovals(): ApiCallResult<List<RemoteApprovalDto>> {
        val session = getValidBearerSession()
            ?: return ApiCallResult.Unauthorized("No active Scace session.")
        if (_state.value.isMockMode || session.isMockMode) {
            return mockBackend.fetchApprovals()
        }
        return when (val first = api.fetchApprovals(session.bearerToken, session.activeOrganizationId)) {
            is ApiCallResult.Unauthorized -> {
                val refreshed = tryRefreshOAuthSession(session)
                if (refreshed != null) {
                    api.fetchApprovals(refreshed.bearerToken, refreshed.activeOrganizationId)
                } else {
                    first
                }
            }
            else -> first
        }
    }

    suspend fun syncSingleApprovalDecision(
        approvalId: String,
        decision: String,
        note: String?,
        reviewedBy: String
    ): ApiCallResult<RemoteApprovalDto?> {
        val session = getValidBearerSession()
            ?: return ApiCallResult.Unauthorized("No active Scace session.")
        if (_state.value.isMockMode || session.isMockMode) {
            return mockBackend.submitApprovalDecision(approvalId, decision, note, reviewedBy)
        }
        return when (val first = api.submitApprovalDecision(
            bearerToken = session.bearerToken,
            organizationId = session.activeOrganizationId,
            approvalId = approvalId,
            decision = decision,
            note = note,
            reviewedBy = reviewedBy
        )) {
            is ApiCallResult.Unauthorized -> {
                val refreshed = tryRefreshOAuthSession(session)
                if (refreshed != null) {
                    api.submitApprovalDecision(
                        bearerToken = refreshed.bearerToken,
                        organizationId = refreshed.activeOrganizationId,
                        approvalId = approvalId,
                        decision = decision,
                        note = note,
                        reviewedBy = reviewedBy
                    )
                } else {
                    first
                }
            }
            else -> first
        }
    }

    suspend fun syncBulkApprovalDecisions(
        approvalIds: List<String>,
        decision: String,
        note: String?,
        reviewedBy: String
    ): ApiCallResult<List<RemoteApprovalDto>> {
        if (approvalIds.isEmpty()) return ApiCallResult.Success(emptyList())
        val session = getValidBearerSession()
            ?: return ApiCallResult.Unauthorized("No active Scace session.")
        if (_state.value.isMockMode || session.isMockMode) {
            return mockBackend.submitBulkApprovalDecisions(approvalIds, decision, note, reviewedBy)
        }
        return when (val first = api.submitBulkApprovalDecisions(
            bearerToken = session.bearerToken,
            organizationId = session.activeOrganizationId,
            approvalIds = approvalIds,
            decision = decision,
            note = note,
            reviewedBy = reviewedBy
        )) {
            is ApiCallResult.Unauthorized -> {
                val refreshed = tryRefreshOAuthSession(session)
                if (refreshed != null) {
                    api.submitBulkApprovalDecisions(
                        bearerToken = refreshed.bearerToken,
                        organizationId = refreshed.activeOrganizationId,
                        approvalIds = approvalIds,
                        decision = decision,
                        note = note,
                        reviewedBy = reviewedBy
                    )
                } else {
                    first
                }
            }
            else -> first
        }
    }

    private suspend fun ensureFreshSession(session: StoredAuthSession): StoredAuthSession? {
        if (session.isMockMode) return session
        val expiresAt = session.expiresAtEpochMs
        if (session.authMethod == AuthMethod.OAUTH_PKCE &&
            expiresAt != null &&
            System.currentTimeMillis() >= expiresAt - 30_000L
        ) {
            return tryRefreshOAuthSession(session)
        }
        return session
    }

    private suspend fun tryRefreshOAuthSession(session: StoredAuthSession): StoredAuthSession? {
        val refresh = session.refreshToken ?: return null
        val clientId = oauthClientIdProvider() ?: return null
        return when (val refreshed = api.refreshOAuthToken(clientId, refresh)) {
            is ApiCallResult.Success -> {
                val data = refreshed.data
                val newSession = session.copy(
                    bearerToken = data.accessToken,
                    refreshToken = data.refreshToken ?: session.refreshToken,
                    expiresAtEpochMs = data.expiresInSeconds?.let { System.currentTimeMillis() + (it * 1000L) }
                )
                tokenStore.saveSession(newSession)
                _state.value = _state.value.copy(activeSession = newSession)
                newSession
            }
            else -> null
        }
    }

    private suspend fun hydrateAfterSignIn(
        session: StoredAuthSession,
        fallbackUser: ScaceUserSummary?
    ): MeProfileResult {
        _state.value = _state.value.copy(isHydratingWorkspace = true, activeSession = session)
        val meResult = if (_state.value.isMockMode || session.isMockMode) {
            mockBackend.fetchMe(session.activeOrganizationId, fallbackUser)
        } else {
            when (val meRes = api.fetchMe(session.bearerToken, session.activeOrganizationId)) {
                is ApiCallResult.Success -> meRes.data
                else -> {
                    val user = fallbackUser ?: ScaceUserSummary(
                        id = session.userId,
                        email = session.userEmail,
                        name = session.userName
                    )
                    MeProfileResult(
                        user = user,
                        activeOrganizationId = session.activeOrganizationId,
                        organizations = emptyList()
                    )
                }
            }
        }
        val persistedSession = session.copy(
            userId = meResult.user.id.ifBlank { session.userId },
            userEmail = meResult.user.email.ifBlank { session.userEmail },
            userName = meResult.user.name.ifBlank { session.userName },
            activeOrganizationId = meResult.activeOrganizationId ?: session.activeOrganizationId
        )
        tokenStore.saveSession(persistedSession)
        applyHydratedMe(persistedSession, meResult)
        runCatching { refreshServerPasskeys() }
        _state.value = _state.value.copy(isHydratingWorkspace = false)
        return meResult
    }

    private fun applyHydratedMe(session: StoredAuthSession, me: MeProfileResult) {
        _state.value = _state.value.copy(
            activeSession = session,
            meProfile = me,
            organizations = me.organizations,
            activeOrganizationId = me.activeOrganizationId ?: session.activeOrganizationId
        )
    }
}
