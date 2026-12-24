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

object ScaceAuthHeaderStore {
    @Volatile
    var bearerToken: String? = null

    @Volatile
    var organizationId: String? = null

    @Volatile
    var deviceCheckInToken: String? = null

    @Volatile
    var apiBaseUrl: String = ScaceAuthApi.DEFAULT_API_BASE_URL

    fun update(
        bearerToken: String? = this.bearerToken,
        organizationId: String? = this.organizationId,
        deviceCheckInToken: String? = this.deviceCheckInToken,
        apiBaseUrl: String = this.apiBaseUrl
    ) {
        this.bearerToken = bearerToken
        this.organizationId = organizationId
        this.deviceCheckInToken = deviceCheckInToken
        this.apiBaseUrl = apiBaseUrl
    }

    fun clear() {
        bearerToken = null
        organizationId = null
        deviceCheckInToken = null
    }
}

data class AuthUiState(
    val isBusy: Boolean = false,
    val isHydratingWorkspace: Boolean = false,
    val activeSession: StoredAuthSession? = null,
    val meProfile: MeProfileResult? = null,
    val organizations: List<OrganizationMembership> = emptyList(),
    val activeOrganizationId: String? = null,
    val organizationOverview: OrganizationOverviewDto? = null,
    val serverPasskeys: List<ServerPasskeyRecord> = emptyList(),
    val androidPasskeyConfig: AndroidPasskeyServerConfig? = null,
    val deviceCheckIn: DeviceCheckInState? = null,
    val pendingVerificationEmail: String? = null,
    val otpSentToEmail: String? = null,
    val authError: String? = null,
    val authInfoMessage: String? = null
)

class ScaceAuthCoordinator(
    private val api: ScaceAuthApi,
    private val tokenStore: EncryptedTokenStore,
    private val oauthClientIdProvider: () -> String? = {
        OAuthPkceHelper.resolveClientId(BuildConfig.SCACE_OAUTH_CLIENT_ID)
            ?: OAuthPkceHelper.DEFAULT_FIRST_PARTY_CLIENT_ID
    }
) {
    init {
        ScaceAuthHeaderStore.apiBaseUrl = api.apiBaseUrl
    }

    private val _state = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    private val _deviceCheckInState = MutableStateFlow<DeviceCheckInState?>(null)
    val deviceCheckInState: StateFlow<DeviceCheckInState?> = _deviceCheckInState.asStateFlow()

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
            _deviceCheckInState.value = null
            return null
        }

        val restoredDeviceCheckIn = tokenStore.loadDeviceCheckIn()
        _deviceCheckInState.value = restoredDeviceCheckIn

        val validSession = ensureFreshSession(stored)
        if (validSession == null) {
            tokenStore.clearSession()
            _deviceCheckInState.value = null
            ScaceAuthHeaderStore.clear()
            _state.value = _state.value.copy(activeSession = null, deviceCheckIn = null)
            return null
        }

        ScaceAuthHeaderStore.update(
            bearerToken = validSession.bearerToken,
            organizationId = validSession.activeOrganizationId,
            deviceCheckInToken = restoredDeviceCheckIn?.checkInToken,
            apiBaseUrl = api.apiBaseUrl
        )

        _state.value = _state.value.copy(
            activeSession = validSession,
            activeOrganizationId = validSession.activeOrganizationId,
            deviceCheckIn = restoredDeviceCheckIn,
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
                    _deviceCheckInState.value = null
                    ScaceAuthHeaderStore.clear()
                    _state.value = AuthUiState()
                    return null
                }
            }
            is ApiCallResult.Error -> {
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

    suspend fun refreshMe(): ApiCallResult<MeProfileResult> {
        val res = withValidToken { token, orgId, _ -> api.fetchMe(token, orgId) }
        if (res is ApiCallResult.Success) {
            val session = getValidBearerSession()
            if (session != null) {
                val updated = session.copy(
                    userId = res.data.user.id.ifBlank { session.userId },
                    userEmail = res.data.user.email.ifBlank { session.userEmail },
                    userName = res.data.user.name.ifBlank { session.userName },
                    activeOrganizationId = res.data.activeOrganizationId ?: session.activeOrganizationId
                )
                tokenStore.saveSession(updated)
                applyHydratedMe(updated, res.data)
            }
        }
        return res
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
            val result = api.sendVerificationOtp(email, purpose)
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
            when (val res = api.signInWithEmailOtp(email, otp)) {
                is EmailSignInResult.Success -> {
                    val baseSession = StoredAuthSession(
                        authMethod = AuthMethod.EMAIL_OTP,
                        bearerToken = res.token,
                        userId = res.user.id,
                        userEmail = res.user.email,
                        userName = res.user.name,
                        keepSignedIn = true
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
            when (val outcome = ScacePasskeyManager.signInWithPasskeyServer(activityContext, api, emailHint)) {
                is ServerPasskeyAuthOutcome.Success -> {
                    val verified = outcome.result
                    val session = StoredAuthSession(
                        authMethod = AuthMethod.PASSKEY,
                        bearerToken = verified.token,
                        activeOrganizationId = verified.activeOrganizationId ?: verified.organizations.firstOrNull()?.id,
                        userId = verified.user.id,
                        userEmail = verified.user.email,
                        userName = verified.user.name,
                        keepSignedIn = true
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
        val result = ScacePasskeyManager.registerPasskeyWithServer(
            context = activityContext,
            apiClient = api,
            bearerToken = session.bearerToken,
            organizationId = session.activeOrganizationId,
            passkeyLabel = passkeyLabel,
            staffId = staffId,
            userEmail = userEmail
        )
        if (result is PasskeyRegistrationResult.Success) {
            refreshServerPasskeys()
        }
        return result
    }

    suspend fun refreshServerPasskeys(): List<ServerPasskeyRecord> {
        val session = getValidBearerSession() ?: return _state.value.serverPasskeys
        val listResult = api.listPasskeys(session.bearerToken, session.activeOrganizationId)
        if (listResult is ApiCallResult.Success) {
            _state.value = _state.value.copy(serverPasskeys = listResult.data)
            return listResult.data
        }
        return _state.value.serverPasskeys
    }

    suspend fun loadAndroidPasskeyConfig(): AndroidPasskeyServerConfig? {
        return when (val res = api.getAndroidPasskeyConfig()) {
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
        return when (val res = api.renamePasskey(session.bearerToken, session.activeOrganizationId, passkeyId, newName)) {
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
        return when (val res = api.deletePasskey(session.bearerToken, session.activeOrganizationId, passkeyId)) {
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
            when (val res = api.setActiveOrganization(session.bearerToken, organizationId)) {
                is ApiCallResult.Success -> {
                    clearDeviceCheckIn()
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

    suspend fun clearDeviceCheckIn() {
        tokenStore.clearDeviceCheckIn()
        _deviceCheckInState.value = null
        ScaceAuthHeaderStore.deviceCheckInToken = null
        _state.value = _state.value.copy(deviceCheckIn = null)
    }

    suspend fun signOut(revokeAllDevices: Boolean = false): ApiCallResult<Unit> {
        val current = _state.value.activeSession ?: tokenStore.loadSession()
        var remoteResult: ApiCallResult<Unit> = ApiCallResult.Success(Unit)
        if (revokeAllDevices && current != null) {
            remoteResult = api.revokeAllAuthSessions(current.bearerToken)
        }
        if (current?.authMethod == AuthMethod.OAUTH_PKCE) {
            val clientId = oauthClientIdProvider()
            if (!clientId.isNullOrBlank()) {
                runCatching { api.revokeOAuthToken(clientId, current.refreshToken ?: current.bearerToken) }
            }
        }
        tokenStore.clearSession()
        tokenStore.clearPendingPkce()
        _deviceCheckInState.value = null
        ScaceAuthHeaderStore.clear()
        _state.value = AuthUiState()
        return remoteResult
    }

    suspend fun getValidBearerSession(): StoredAuthSession? {
        val session = _state.value.activeSession ?: tokenStore.loadSession() ?: return null
        return ensureFreshSession(session)
    }

    private suspend fun <T> withValidToken(
        liveBlock: suspend (bearerToken: String, organizationId: String?, deviceCheckInToken: String?) -> ApiCallResult<T>
    ): ApiCallResult<T> {
        val session = getValidBearerSession()
            ?: return ApiCallResult.Unauthorized("No active Scace session.")
        val checkInToken = _deviceCheckInState.value?.checkInToken
        return when (val first = liveBlock(session.bearerToken, session.activeOrganizationId, checkInToken)) {
            is ApiCallResult.Unauthorized -> {
                val refreshed = tryRefreshOAuthSession(session)
                if (refreshed != null) {
                    liveBlock(refreshed.bearerToken, refreshed.activeOrganizationId, checkInToken)
                } else {
                    first
                }
            }
            else -> first
        }
    }

    // ==========================================
    // Account, Sessions, Org & Communications
    // ==========================================

    suspend fun updateAuthUser(name: String): ApiCallResult<Unit> = withValidToken { token, _, _ ->
        api.updateAuthUser(token, name)
    }

    suspend fun changePassword(
        currentPassword: String,
        newPassword: String,
        revokeOtherSessions: Boolean = false
    ): ApiCallResult<Unit> = withValidToken { token, _, _ ->
        api.changePassword(token, currentPassword, newPassword, revokeOtherSessions)
    }

    suspend fun listAuthSessions(): ApiCallResult<List<AuthSessionDto>> = withValidToken { token, _, _ ->
        api.listAuthSessions(token)
    }

    suspend fun revokeAuthSession(sessionToken: String): ApiCallResult<Unit> = withValidToken { token, _, _ ->
        api.revokeAuthSession(token, sessionToken)
    }

    suspend fun revokeAllAuthSessions(): ApiCallResult<Unit> = withValidToken { token, _, _ ->
        api.revokeAllAuthSessions(token)
    }

    suspend fun getCurrentOrganization(): ApiCallResult<OrganizationOverviewDto> {
        val res = withValidToken { token, orgId, checkIn ->
            api.getCurrentOrganization(token, orgId, checkIn)
        }
        if (res is ApiCallResult.Success) {
            _state.value = _state.value.copy(organizationOverview = res.data)
        }
        return res
    }

    suspend fun listMyInvitations(): ApiCallResult<List<OrganizationInvitationDto>> = withValidToken { token, _, _ ->
        api.listMyInvitations(token)
    }

    suspend fun respondToInvitation(invitationId: String, accept: Boolean): ApiCallResult<Unit> =
        withValidToken { token, _, _ ->
            api.respondToInvitation(token, invitationId, accept)
        }

    suspend fun listCommunicationOutbox(limit: Int = 25): ApiCallResult<List<CommunicationOutboxEventDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listCommunicationOutbox(token, orgId, limit, checkIn)
        }

    suspend fun acknowledgeCommunicationOutbox(eventId: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.acknowledgeCommunicationOutbox(token, orgId, eventId, checkIn)
        }

    // ==========================================
    // Staff & Devices
    // ==========================================

    suspend fun fetchStaffMe(): ApiCallResult<StaffProfileDto> = withValidToken { token, orgId, checkIn ->
        api.fetchStaffMe(token, orgId, checkIn)
    }

    suspend fun updateStaffMe(
        displayName: String? = null,
        phone: String? = null,
        timezone: String? = null,
        emergencyContact: String? = null
    ): ApiCallResult<StaffProfileDto> = withValidToken { token, orgId, checkIn ->
        api.updateStaffMe(token, orgId, displayName, phone, timezone, emergencyContact, checkIn)
    }

    suspend fun listStaff(): ApiCallResult<List<StaffProfileDto>> = withValidToken { token, orgId, checkIn ->
        api.listStaff(token, orgId, 100, checkIn)
    }

    suspend fun listDevices(): ApiCallResult<List<DeviceSummaryDto>> = withValidToken { token, orgId, checkIn ->
        api.listDevices(token, orgId, checkIn)
    }

    suspend fun checkInDevice(
        pin: String? = null,
        badgeCode: String? = null,
        deviceId: String? = null,
        staffId: String? = null
    ): ApiCallResult<DeviceCheckInState> {
        val res = withValidToken { token, orgId, checkIn ->
            api.checkInDevice(token, orgId, pin, badgeCode, deviceId, staffId, checkIn)
        }
        if (res is ApiCallResult.Success) {
            tokenStore.saveDeviceCheckIn(res.data)
            _deviceCheckInState.value = res.data
            ScaceAuthHeaderStore.deviceCheckInToken = res.data.checkInToken
            _state.value = _state.value.copy(deviceCheckIn = res.data)
        }
        return res
    }

    suspend fun checkOutDevice(reason: String = "USER_CHECKOUT"): ApiCallResult<Unit> {
        val res = withValidToken { token, orgId, checkIn ->
            api.checkOutDevice(token, orgId, reason, checkIn)
        }
        if (res is ApiCallResult.Success) {
            clearDeviceCheckIn()
        }
        return res
    }

    suspend fun updateStaffDeviceCredential(staffId: String, pin: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.updateStaffDeviceCredential(token, orgId, staffId, pin, checkIn)
        }

    // ==========================================
    // Shifts, Workspace, Attendance, Handovers & Swaps
    // ==========================================

    suspend fun fetchShiftWorkspace(): ApiCallResult<ShiftWorkspaceDto> = withValidToken { token, orgId, checkIn ->
        api.fetchShiftWorkspace(token, orgId, checkIn)
    }

    suspend fun listWorkShifts(): ApiCallResult<List<WorkShiftDto>> = withValidToken { token, orgId, checkIn ->
        api.listWorkShifts(token, orgId, 100, checkIn)
    }

    suspend fun claimWorkShift(shiftId: String, staffId: String? = null): ApiCallResult<WorkShiftDto> =
        withValidToken { token, orgId, checkIn ->
            api.claimWorkShift(token, orgId, shiftId, staffId, checkIn)
        }

    suspend fun createShiftSwap(
        shiftId: String,
        requestType: String,
        targetStaffId: String? = null,
        reason: String? = null
    ): ApiCallResult<ShiftSwapDto> = withValidToken { token, orgId, checkIn ->
        api.createShiftSwap(token, orgId, shiftId, requestType, targetStaffId, reason, checkIn)
    }

    suspend fun listShiftSwaps(status: String? = null): ApiCallResult<List<ShiftSwapDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listShiftSwaps(token, orgId, status, 50, checkIn)
        }

    suspend fun respondToShiftSwap(
        swapId: String,
        accept: Boolean,
        note: String? = null
    ): ApiCallResult<ShiftSwapDto> = withValidToken { token, orgId, checkIn ->
        api.respondToShiftSwap(token, orgId, swapId, accept, note, checkIn)
    }

    suspend fun listShiftHandovers(): ApiCallResult<List<ShiftHandoverDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listShiftHandovers(token, orgId, 50, checkIn)
        }

    suspend fun listAttendanceLogs(status: String? = null): ApiCallResult<List<AttendanceLogDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listAttendanceLogs(token, orgId, status, 50, checkIn)
        }

    suspend fun clockInAttendance(
        shiftId: String? = null,
        locationId: String? = null,
        latitude: Double? = null,
        longitude: Double? = null,
        verificationMethod: String = "GEO"
    ): ApiCallResult<AttendanceLogDto> {
        val currentDevice = _deviceCheckInState.value
        return withValidToken { token, orgId, checkIn ->
            api.clockInAttendance(
                bearerToken = token,
                organizationId = orgId,
                shiftId = shiftId,
                locationId = locationId,
                latitude = latitude,
                longitude = longitude,
                deviceId = currentDevice?.deviceId,
                deviceCheckInSessionId = currentDevice?.checkInSessionId,
                verificationMethod = verificationMethod,
                deviceCheckInToken = checkIn
            )
        }
    }

    suspend fun toggleAttendanceBreak(attendanceId: String, action: String): ApiCallResult<AttendanceLogDto> =
        withValidToken { token, orgId, checkIn ->
            api.toggleAttendanceBreak(token, orgId, attendanceId, action, checkIn)
        }

    suspend fun clockOutAttendance(
        attendanceId: String,
        latitude: Double? = null,
        longitude: Double? = null,
        handoverNotes: String? = null,
        handoverChecklist: List<HandoverChecklistItemDto> = emptyList(),
        carryOverWorkItemIds: List<String> = emptyList(),
        targetNextShiftId: String? = null,
        reassignCarryOverToNextShift: Boolean = false
    ): ApiCallResult<AttendanceLogDto> = withValidToken { token, orgId, checkIn ->
        api.clockOutAttendance(
            bearerToken = token,
            organizationId = orgId,
            attendanceId = attendanceId,
            latitude = latitude,
            longitude = longitude,
            handoverNotes = handoverNotes,
            handoverChecklist = handoverChecklist,
            carryOverWorkItemIds = carryOverWorkItemIds,
            targetNextShiftId = targetNextShiftId,
            reassignCarryOverToNextShift = reassignCarryOverToNextShift,
            deviceCheckInToken = checkIn
        )
    }

    suspend fun acknowledgeHandover(
        handoverId: String,
        status: String = "ACKNOWLEDGED",
        note: String? = null
    ): ApiCallResult<ShiftHandoverDto> = withValidToken { token, orgId, checkIn ->
        api.acknowledgeHandover(token, orgId, handoverId, status, note, checkIn)
    }

    suspend fun getShiftAttendancePolicy(): ApiCallResult<ShiftAttendancePolicyDto> =
        withValidToken { token, orgId, checkIn ->
            api.getShiftAttendancePolicy(token, orgId, checkIn)
        }

    suspend fun updateShiftAttendancePolicy(
        geofenceEnforcementMode: String? = null,
        defaultGeofenceRadiusMeters: Int? = null,
        requireManagerApprovalForExceptions: Boolean? = null
    ): ApiCallResult<ShiftAttendancePolicyDto> = withValidToken { token, orgId, checkIn ->
        api.updateShiftAttendancePolicy(
            bearerToken = token,
            organizationId = orgId,
            geofenceEnforcementMode = geofenceEnforcementMode,
            defaultGeofenceRadiusMeters = defaultGeofenceRadiusMeters,
            requireManagerApprovalForExceptions = requireManagerApprovalForExceptions,
            deviceCheckInToken = checkIn
        )
    }

    suspend fun reviewAttendance(
        attendanceId: String,
        approve: Boolean,
        note: String? = null
    ): ApiCallResult<AttendanceLogDto> = withValidToken { token, orgId, checkIn ->
        api.reviewAttendance(token, orgId, attendanceId, approve, note, checkIn)
    }

    // ==========================================
    // Work Items, Timers & Storage Proof Upload
    // ==========================================

    suspend fun listWorkItems(myQueueOnly: Boolean = false): ApiCallResult<List<WorkItemDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listWorkItems(token, orgId, myQueueOnly, 100, checkIn)
        }

    suspend fun createWorkItem(
        title: String,
        description: String?,
        priority: String,
        assignedStaffId: String?,
        staffShiftId: String?,
        locationId: String?,
        dueAtIso: String?,
        checklist: List<WorkItemChecklistDto>
    ): ApiCallResult<WorkItemDto> = withValidToken { token, orgId, checkIn ->
        api.createWorkItem(token, orgId, title, description, priority, assignedStaffId, staffShiftId, locationId, dueAtIso, checklist, checkIn)
    }

    suspend fun updateWorkItemChecklist(
        workItemId: String,
        checklist: List<WorkItemChecklistDto>
    ): ApiCallResult<WorkItemDto> = withValidToken { token, orgId, checkIn ->
        api.updateWorkItemChecklist(token, orgId, workItemId, checklist, checkIn)
    }

    suspend fun updateWorkItemStatus(
        workItemId: String,
        status: String,
        completionNotes: String? = null
    ): ApiCallResult<WorkItemDto> = withValidToken { token, orgId, checkIn ->
        api.updateWorkItemStatus(token, orgId, workItemId, status, completionNotes, checkIn)
    }

    suspend fun submitWorkItemForReview(
        workItemId: String,
        completionNotes: String? = null,
        waiveChecklist: Boolean = false
    ): ApiCallResult<WorkItemDto> = withValidToken { token, orgId, checkIn ->
        api.submitWorkItemForReview(token, orgId, workItemId, completionNotes, waiveChecklist, checkIn)
    }

    suspend fun reviewWorkItem(
        workItemId: String,
        decision: String,
        note: String? = null,
        targetStatus: String? = null
    ): ApiCallResult<WorkItemDto> = withValidToken { token, orgId, checkIn ->
        api.reviewWorkItem(token, orgId, workItemId, decision, note, targetStatus, checkIn)
    }

    suspend fun startWorkItemTimer(workItemId: String, notes: String? = null): ApiCallResult<WorkItemTimerDto> =
        withValidToken { token, orgId, checkIn ->
            api.startWorkItemTimer(token, orgId, workItemId, notes, checkIn)
        }

    suspend fun stopWorkItemTimer(workItemId: String, entryId: String, notes: String? = null): ApiCallResult<WorkItemTimerDto> =
        withValidToken { token, orgId, checkIn ->
            api.stopWorkItemTimer(token, orgId, workItemId, entryId, notes, checkIn)
        }

    suspend fun uploadStorageObject(
        filename: String,
        mimeType: String,
        bytes: ByteArray,
        entityType: String = "DELIVERY_PROOF",
        entityId: String? = null
    ): ApiCallResult<UploadedStorageObjectDto> = withValidToken { token, orgId, checkIn ->
        api.uploadStorageObject(token, orgId, filename, mimeType, bytes, entityType, entityId, checkIn)
    }

    suspend fun updateWorkItemPhotoProof(
        workItemId: String,
        photoProofUrl: String
    ): ApiCallResult<WorkItemDto> = withValidToken { token, orgId, checkIn ->
        api.updateWorkItemPhotoProof(token, orgId, workItemId, photoProofUrl, checkIn)
    }

    // ==========================================
    // Unified Manager Approvals & Leave Requests
    // ==========================================

    suspend fun syncFetchUnifiedApprovals(): ApiCallResult<List<RemoteApprovalDto>> {
        val session = getValidBearerSession()
            ?: return ApiCallResult.Unauthorized("No active Scace session.")
        val checkIn = _deviceCheckInState.value?.checkInToken
        val managerRes = when (val first = api.fetchManagerApprovals(session.bearerToken, session.activeOrganizationId, 100, checkIn)) {
            is ApiCallResult.Unauthorized -> {
                val refreshed = tryRefreshOAuthSession(session)
                if (refreshed != null) {
                    api.fetchManagerApprovals(refreshed.bearerToken, refreshed.activeOrganizationId, 100, checkIn)
                } else {
                    first
                }
            }
            else -> first
        }
        if (managerRes is ApiCallResult.Unauthorized) return managerRes

        val activeTokenSession = getValidBearerSession() ?: session
        val leaveRes = api.listTimeOff(
            bearerToken = activeTokenSession.bearerToken,
            organizationId = activeTokenSession.activeOrganizationId,
            mineOnly = false,
            status = "PENDING",
            limit = 50,
            deviceCheckInToken = checkIn
        )

        val combined = mutableListOf<RemoteApprovalDto>()
        if (managerRes is ApiCallResult.Success) {
            combined.addAll(managerRes.data)
        }
        if (leaveRes is ApiCallResult.Success) {
            val orgId = activeTokenSession.activeOrganizationId.orEmpty()
            leaveRes.data.forEach { leave ->
                val who = leave.staffName.ifBlank { leave.staffId }
                combined.add(
                    RemoteApprovalDto(
                        id = leave.id,
                        title = "${leave.leaveType.lowercase().replaceFirstChar { it.uppercaseChar() }} Leave — $who",
                        subtitle = "${leave.startDate.take(10)} → ${leave.endDate.take(10)}",
                        category = "Leave Request",
                        description = leave.reason.orEmpty(),
                        status = leave.status,
                        linkedEntityId = leave.id,
                        requestedBy = who,
                        organizationId = orgId,
                        entityType = "TIME_OFF",
                        staffId = leave.staffId
                    )
                )
            }
        }
        if (managerRes is ApiCallResult.Error && leaveRes is ApiCallResult.Error) {
            return managerRes
        }
        return ApiCallResult.Success(combined)
    }

    suspend fun syncDecideApprovalsUnified(
        approvals: List<RemoteApprovalDto>,
        decision: String,
        note: String?,
        reviewedBy: String
    ): ApiCallResult<List<RemoteApprovalDto>> {
        if (approvals.isEmpty()) return ApiCallResult.Success(emptyList())
        getValidBearerSession()
            ?: return ApiCallResult.Unauthorized("No active Scace session.")

        val approve = decision.equals("Approved", ignoreCase = true) || decision.equals("APPROVE", ignoreCase = true)
        val wireDecision = if (approve) "APPROVE" else "REJECT"
        val uiStatus = if (approve) "Approved" else "Declined"

        val managerItems = approvals.filter {
            it.entityType in setOf("ATTENDANCE_APPROVAL", "WORK_ITEM_REVIEW", "SHIFT_SWAP", "SHIFT_HANDOVER", "TRANSFER_REQUEST")
        }
        val timeOffItems = approvals.filter { it.entityType == "TIME_OFF" }
        val legacyItems = approvals.filter {
            it.entityType.isBlank()
        }

        val updated = mutableListOf<RemoteApprovalDto>()
        var lastError: ApiCallResult.Error? = null

        if (managerItems.isNotEmpty()) {
            val inputs = managerItems.map { item ->
                BatchApprovalDecisionInput(
                    entityType = item.entityType,
                    entityId = item.id.ifBlank { item.linkedEntityId },
                    decision = wireDecision,
                    note = note
                )
            }
            when (val res = withValidToken { token, orgId, checkIn ->
                api.batchDecideManagerApprovals(token, orgId, inputs, continueOnError = true, deviceCheckInToken = checkIn)
            }) {
                is ApiCallResult.Success -> {
                    val succeededSet = res.data.succeededIds.toSet()
                    managerItems.forEach { item ->
                        val eid = item.id.ifBlank { item.linkedEntityId }
                        if (eid in succeededSet || res.data.failed == 0) {
                            updated.add(item.copy(status = uiStatus, reviewedBy = reviewedBy, decisionNote = note))
                        }
                    }
                    if (res.data.failed > 0 && res.data.failedMessages.isNotEmpty()) {
                        lastError = ApiCallResult.Error(res.data.failedMessages.first())
                    }
                }
                is ApiCallResult.Unauthorized -> return res
                is ApiCallResult.Error -> lastError = res
            }
        }

        for (item in timeOffItems) {
            val eid = item.linkedEntityId.ifBlank { item.id }
            when (val res = withValidToken { token, orgId, checkIn ->
                api.decideTimeOff(token, orgId, eid, approve, note, checkIn)
            }) {
                is ApiCallResult.Success -> {
                    updated.add(item.copy(status = uiStatus, reviewedBy = reviewedBy, decisionNote = note))
                }
                is ApiCallResult.Unauthorized -> return res
                is ApiCallResult.Error -> lastError = res
            }
        }

        if (legacyItems.isNotEmpty()) {
            when (val res = syncBulkApprovalDecisions(legacyItems.map { it.id }, decision, note, reviewedBy)) {
                is ApiCallResult.Success -> updated.addAll(res.data)
                is ApiCallResult.Unauthorized -> return res
                is ApiCallResult.Error -> lastError = res
            }
        }

        return if (updated.isEmpty() && lastError != null) {
            lastError
        } else {
            ApiCallResult.Success(updated)
        }
    }

    suspend fun listMyTimeOff(): ApiCallResult<List<TimeOffDto>> = withValidToken { token, orgId, checkIn ->
        api.listTimeOff(token, orgId, mineOnly = true, status = null, limit = 50, deviceCheckInToken = checkIn)
    }

    suspend fun createTimeOff(
        leaveType: String,
        startDate: String,
        endDate: String,
        reason: String? = null
    ): ApiCallResult<TimeOffDto> = withValidToken { token, orgId, checkIn ->
        api.createTimeOff(token, orgId, leaveType, startDate, endDate, reason, checkIn)
    }

    // ==========================================
    // Locations (Branches) & Orders / Receipts / Invoices
    // ==========================================

    suspend fun listLocations(): ApiCallResult<List<LocationDto>> = withValidToken { token, orgId, checkIn ->
        api.listLocations(token, orgId, 100, checkIn)
    }

    suspend fun updateLocationStatus(locationId: String, status: String): ApiCallResult<LocationDto> =
        withValidToken { token, orgId, checkIn ->
            api.updateLocationStatus(token, orgId, locationId, status, checkIn)
        }

    suspend fun updateLocationGeofence(
        locationId: String,
        latitude: Double?,
        longitude: Double?,
        geofenceRadiusMeters: Int
    ): ApiCallResult<LocationDto> = withValidToken { token, orgId, checkIn ->
        api.updateLocationGeofence(token, orgId, locationId, latitude, longitude, geofenceRadiusMeters, checkIn)
    }

    suspend fun fetchSalesSummary(
        period: String = "today",
        locationId: String? = null
    ): ApiCallResult<SalesSummaryResponseDto> = withValidToken { token, orgId, checkIn ->
        api.fetchSalesSummary(token, orgId, period, locationId, checkIn)
    }

    suspend fun listOrders(): ApiCallResult<List<OrderDto>> = withValidToken { token, orgId, checkIn ->
        api.listOrders(token, orgId, 50, checkIn)
    }

    suspend fun getOrder(orderId: String): ApiCallResult<OrderDto> = withValidToken { token, orgId, checkIn ->
        api.getOrder(token, orgId, orderId, checkIn)
    }

    suspend fun listPreorders(limit: Int = 50): ApiCallResult<List<PreorderSummaryDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listPreorders(token, orgId, limit, checkIn)
        }

    suspend fun getOrderTrackingTimeline(orderId: String): ApiCallResult<PreorderTrackingResponseDto> =
        withValidToken { token, orgId, checkIn ->
            api.getOrderTrackingTimeline(token, orgId, orderId, checkIn)
        }

    suspend fun cancelOrder(orderId: String, reason: String? = "Cancelled from Scace Mobile"): ApiCallResult<OrderDto> =
        withValidToken { token, orgId, checkIn ->
            api.cancelOrder(token, orgId, orderId, reason, checkIn)
        }

    suspend fun listReceipts(): ApiCallResult<List<ReceiptDto>> = withValidToken { token, orgId, checkIn ->
        api.listReceipts(token, orgId, 50, checkIn)
    }

    suspend fun voidInvoice(invoiceId: String, reason: String? = "Voided from Scace Mobile"): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.voidInvoice(token, orgId, invoiceId, reason, checkIn)
        }

    // ==========================================
    // Legacy Approvals Endpoints (Kept for Compatibility & Unit Tests)
    // ==========================================

    suspend fun syncFetchApprovals(): ApiCallResult<List<RemoteApprovalDto>> {
        val session = getValidBearerSession()
            ?: return ApiCallResult.Unauthorized("No active Scace session.")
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
                ScaceAuthHeaderStore.update(
                    bearerToken = newSession.bearerToken,
                    organizationId = newSession.activeOrganizationId,
                    deviceCheckInToken = _deviceCheckInState.value?.checkInToken,
                    apiBaseUrl = api.apiBaseUrl
                )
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
        val meResult = when (val meRes = api.fetchMe(session.bearerToken, session.activeOrganizationId)) {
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
        val resolvedOrgId = me.activeOrganizationId ?: session.activeOrganizationId
        ScaceAuthHeaderStore.update(
            bearerToken = session.bearerToken,
            organizationId = resolvedOrgId,
            deviceCheckInToken = _deviceCheckInState.value?.checkInToken,
            apiBaseUrl = api.apiBaseUrl
        )
        _state.value = _state.value.copy(
            activeSession = session,
            meProfile = me,
            organizations = me.organizations,
            activeOrganizationId = resolvedOrgId
        )
    }

    // ==========================================
    // Staff Notifications & FCM Push Tokens
    // ==========================================

    suspend fun listNotifications(
        category: String? = null,
        unreadOnly: Boolean = false,
        limit: Int = 50,
        cursor: String? = null
    ): ApiCallResult<StaffNotificationPageDto> = withValidToken { token, orgId, checkIn ->
        api.listNotifications(token, orgId, category, unreadOnly, limit, cursor, checkIn)
    }

    suspend fun markNotificationRead(notificationId: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.markNotificationRead(token, orgId, notificationId, checkIn)
        }

    suspend fun markAllNotificationsRead(): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.markAllNotificationsRead(token, orgId, checkIn)
        }

    suspend fun deleteNotification(notificationId: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.deleteNotification(token, orgId, notificationId, checkIn)
        }

    suspend fun getNotificationPreferences(): ApiCallResult<NotificationPreferencesDto> =
        withValidToken { token, orgId, checkIn ->
            api.getNotificationPreferences(token, orgId, checkIn)
        }

    suspend fun updateNotificationPreferences(
        prefs: NotificationPreferencesDto
    ): ApiCallResult<NotificationPreferencesDto> = withValidToken { token, orgId, checkIn ->
        api.updateNotificationPreferences(token, orgId, prefs, checkIn)
    }

    suspend fun registerPushToken(
        pushToken: String,
        deviceLabel: String? = null,
        appVersion: String? = null
    ): ApiCallResult<Unit> = withValidToken { token, orgId, checkIn ->
        api.registerPushToken(token, orgId, pushToken, deviceLabel, appVersion, checkIn)
    }

    suspend fun unregisterPushToken(pushToken: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.unregisterPushToken(token, orgId, pushToken, checkIn)
        }

    // ==========================================
    // Full Scheduling, Holidays & Timesheets
    // ==========================================

    suspend fun listShiftTemplates(): ApiCallResult<List<ShiftTemplateDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listShiftTemplates(token, orgId, checkIn)
        }

    suspend fun createShiftTemplate(
        name: String,
        startTime: String,
        endTime: String,
        breakMinutes: Int,
        locationId: String? = null,
        requiredSkills: List<String> = emptyList()
    ): ApiCallResult<Unit> = withValidToken { token, orgId, checkIn ->
        api.createShiftTemplate(token, orgId, name, startTime, endTime, breakMinutes, locationId, requiredSkills, checkIn)
    }

    suspend fun createWorkShift(
        title: String?,
        staffId: String?,
        locationId: String?,
        startAtIso: String,
        endAtIso: String,
        plannedBreakMinutes: Int = 30,
        notes: String? = null,
        publish: Boolean = false
    ): ApiCallResult<Unit> = withValidToken { token, orgId, checkIn ->
        api.createWorkShift(token, orgId, title, staffId, locationId, startAtIso, endAtIso, plannedBreakMinutes, notes, publish, checkIn)
    }

    suspend fun generateRoster(
        from: String,
        to: String,
        shiftTemplateId: String? = null,
        locationId: String? = null,
        openSlotsPerDay: Int = 1,
        publishImmediately: Boolean = false
    ): ApiCallResult<Int> = withValidToken { token, orgId, checkIn ->
        api.generateRoster(token, orgId, from, to, shiftTemplateId, locationId, openSlotsPerDay, publishImmediately, true, true, checkIn)
    }

    suspend fun publishShifts(
        from: String? = null,
        to: String? = null,
        shiftIds: List<String> = emptyList()
    ): ApiCallResult<Int> = withValidToken { token, orgId, checkIn ->
        api.publishShifts(token, orgId, from, to, shiftIds, checkIn)
    }

    suspend fun reassignShift(
        shiftId: String,
        targetStaffId: String?,
        reason: String? = null,
        allowTimeOffOverride: Boolean = false,
        allowHolidayOverride: Boolean = false,
        allowSkillOverride: Boolean = false
    ): ApiCallResult<Unit> = withValidToken { token, orgId, checkIn ->
        api.reassignShift(token, orgId, shiftId, targetStaffId, reason, allowTimeOffOverride, allowHolidayOverride, allowSkillOverride, checkIn)
    }

    suspend fun cancelShift(shiftId: String, reason: String? = null): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.cancelShift(token, orgId, shiftId, reason, checkIn)
        }

    suspend fun reviewShiftSwap(swapId: String, approve: Boolean, note: String? = null): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.reviewShiftSwap(token, orgId, swapId, approve, note, checkIn)
        }

    suspend fun listAttendanceExceptions(): ApiCallResult<List<AttendanceExceptionDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listAttendanceExceptions(token, orgId, checkIn)
        }

    suspend fun listTimesheetPeriods(): ApiCallResult<List<TimesheetPeriodDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listTimesheetPeriods(token, orgId, checkIn)
        }

    suspend fun createTimesheetPeriod(name: String, fromDate: String, toDate: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.createTimesheetPeriod(token, orgId, name, fromDate, toDate, checkIn)
        }

    suspend fun transitionTimesheetPeriod(periodId: String, action: String, noteOrReason: String? = null): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.transitionTimesheetPeriod(token, orgId, periodId, action, noteOrReason, checkIn)
        }

    suspend fun listHolidays(): ApiCallResult<List<HolidayDto>> =
        withValidToken { token, orgId, checkIn ->
            api.listHolidays(token, orgId, checkIn)
        }

    suspend fun createHoliday(
        name: String,
        date: String,
        isRecurringAnnual: Boolean = false,
        isHalfDay: Boolean = false
    ): ApiCallResult<Unit> = withValidToken { token, orgId, checkIn ->
        api.createHoliday(token, orgId, name, date, isRecurringAnnual, isHalfDay, checkIn)
    }

    suspend fun deleteHoliday(holidayId: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.deleteHoliday(token, orgId, holidayId, checkIn)
        }

    // ==========================================
    // Tasks: Assign, Dependencies, Manual Time, Comments & Workload
    // ==========================================

    suspend fun assignWorkItem(workItemId: String, assignedStaffId: String?): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.assignWorkItem(token, orgId, workItemId, assignedStaffId, checkIn)
        }

    suspend fun addWorkItemDependency(workItemId: String, dependsOnWorkItemId: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.addWorkItemDependency(token, orgId, workItemId, dependsOnWorkItemId, checkIn)
        }

    suspend fun removeWorkItemDependency(workItemId: String, dependsOnWorkItemId: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.removeWorkItemDependency(token, orgId, workItemId, dependsOnWorkItemId, checkIn)
        }

    suspend fun logWorkItemManualTime(workItemId: String, durationMinutes: Int, notes: String? = null): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.logWorkItemManualTime(token, orgId, workItemId, durationMinutes, notes, checkIn)
        }

    suspend fun addWorkItemComment(workItemId: String, commentBody: String): ApiCallResult<Unit> =
        withValidToken { token, orgId, checkIn ->
            api.addWorkItemComment(token, orgId, workItemId, commentBody, checkIn)
        }

    suspend fun fetchWorkItemMeta(workItemId: String): ApiCallResult<Pair<List<WorkItemDependencyDto>, List<WorkItemCommentDto>>> =
        withValidToken { token, orgId, checkIn ->
            api.fetchWorkItemMeta(token, orgId, workItemId, checkIn)
        }

    suspend fun fetchWorkloadBoard(locationId: String? = null): ApiCallResult<WorkloadBoardDto> =
        withValidToken { token, orgId, checkIn ->
            api.fetchWorkloadBoard(token, orgId, locationId, checkIn)
        }

    suspend fun assignBalancedWorkload(
        workItemIds: List<String>,
        preferredStaffId: String? = null,
        overrideCapacity: Boolean = false,
        overrideReason: String? = null
    ): ApiCallResult<Unit> = withValidToken { token, orgId, checkIn ->
        api.assignBalancedWorkload(token, orgId, workItemIds, preferredStaffId, overrideCapacity, overrideReason, checkIn)
    }
}

