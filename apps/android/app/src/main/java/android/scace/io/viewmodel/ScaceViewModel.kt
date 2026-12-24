package android.scace.io.viewmodel

import android.app.Application
import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import java.io.File
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import android.scace.io.auth.ApiCallResult
import android.scace.io.auth.AuthUiState
import android.scace.io.auth.DeviceCheckInState
import android.scace.io.auth.DeviceSummaryDto
import android.scace.io.auth.EmailOtpPurpose
import android.scace.io.auth.EncryptedTokenStore
import android.scace.io.auth.HandoverChecklistItemDto
import android.scace.io.auth.MeProfileResult
import android.scace.io.auth.OAuthCallbackBus
import android.scace.io.auth.OAuthPkceHelper
import android.scace.io.auth.OtpActionResult
import android.scace.io.auth.PreorderSummaryDto
import android.scace.io.auth.PreorderTrackingResponseDto
import android.scace.io.auth.RemoteApprovalDto
import android.scace.io.auth.SalesSummaryResponseDto
import android.scace.io.auth.ScaceAuthApi
import android.scace.io.auth.ScaceAuthCoordinator
import android.scace.io.auth.ServerPasskeyRecord
import android.scace.io.auth.ShiftAttendancePolicyDto
import android.scace.io.auth.ShiftWorkspaceDto
import android.scace.io.auth.WorkItemChecklistDto
import android.scace.io.data.local.ActiveSessionEntity
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.LeaveRequestEntity
import android.scace.io.data.local.NotificationEntity
import android.scace.io.data.local.PasskeyEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.data.local.SaleLineItemEntity
import android.scace.io.data.local.ScaceDatabase
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.ShiftSwapRequestEntity
import android.scace.io.data.local.TaskChecklistItemEntity
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.data.preferences.UserPreferencesRepository
import android.scace.io.data.repository.ScaceRepository
import android.scace.io.auth.AttendanceExceptionDto
import android.scace.io.auth.HolidayDto
import android.scace.io.auth.NotificationPreferencesDto
import android.scace.io.auth.ShiftTemplateDto
import android.scace.io.auth.TimesheetPeriodDto
import android.scace.io.auth.WorkItemCommentDto
import android.scace.io.auth.WorkItemDependencyDto
import android.scace.io.auth.WorkloadBoardDto
import android.scace.io.platform.FcmTokenManager
import android.scace.io.platform.GeofenceCheckResult
import android.scace.io.platform.LocationHelper
import android.scace.io.platform.NotificationHelper
import android.scace.io.platform.PasskeyRegistrationResult
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.telemetry.ScaceAnalytics
import android.scace.io.telemetry.ScaceTelemetry
import android.scace.io.ui.theme.DisplayDensity
import android.scace.io.ui.theme.TextSizeOption
import android.scace.io.ui.theme.ThemeMode
import io.sentry.SentryLevel
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Collections

data class ClockOutHandoverState(
    val shift: ShiftEntity,
    val attendanceId: String,
    val requiresHandover: Boolean = false,
    val unclosedTimerWorkItemIds: List<String> = emptyList(),
    val incompleteWorkItemIds: List<String> = emptyList(),
    val errorMessage: String? = null
)

class ScaceViewModel(
    application: Application,
    private val repository: ScaceRepository,
    private val prefsRepository: UserPreferencesRepository,
    private val authCoordinator: ScaceAuthCoordinator = ScaceAuthCoordinator(
        api = ScaceAuthApi(),
        tokenStore = EncryptedTokenStore(application)
    )
) : AndroidViewModel(application) {

    val preferences: StateFlow<UserPreferences> = prefsRepository.preferencesFlow
        .stateIn(viewModelScope, SharingStarted.Eagerly, UserPreferences())

    val authState: StateFlow<AuthUiState> = authCoordinator.state
    val deviceCheckIn: StateFlow<DeviceCheckInState?> = authCoordinator.deviceCheckInState

    val shifts: StateFlow<List<ShiftEntity>> = repository.shifts
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val teamMembers: StateFlow<List<TeamMemberEntity>> = repository.teamMembers
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val tasks: StateFlow<List<TaskEntity>> = repository.tasks
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val checklistItems: StateFlow<List<TaskChecklistItemEntity>> = repository.checklistItems
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val branches: StateFlow<List<BranchEntity>> = repository.branches
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val sales: StateFlow<List<SaleEntity>> = repository.sales
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val saleLineItems: StateFlow<List<SaleLineItemEntity>> = repository.saleLineItems
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val approvals: StateFlow<List<ApprovalRequestEntity>> = repository.approvals
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val leaveRequests: StateFlow<List<LeaveRequestEntity>> = repository.leaveRequests
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val notifications: StateFlow<List<NotificationEntity>> = repository.notifications
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val sessions: StateFlow<List<ActiveSessionEntity>> = repository.sessions
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val shiftSwaps: StateFlow<List<ShiftSwapRequestEntity>> = repository.shiftSwaps
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val passkeys: StateFlow<List<PasskeyEntity>> = repository.passkeys
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _shiftWorkspace = MutableStateFlow<ShiftWorkspaceDto?>(null)
    val shiftWorkspace: StateFlow<ShiftWorkspaceDto?> = _shiftWorkspace.asStateFlow()

    private val _availableDevices = MutableStateFlow<List<DeviceSummaryDto>>(emptyList())
    val availableDevices: StateFlow<List<DeviceSummaryDto>> = _availableDevices.asStateFlow()

    private val _clockOutDialogState = MutableStateFlow<ClockOutHandoverState?>(null)
    val clockOutDialogState: StateFlow<ClockOutHandoverState?> = _clockOutDialogState.asStateFlow()

    private val _isWorkspaceSyncing = MutableStateFlow(false)
    val isWorkspaceSyncing: StateFlow<Boolean> = _isWorkspaceSyncing.asStateFlow()

    private val _geofenceStatus = MutableStateFlow<GeofenceCheckResult?>(null)
    val geofenceStatus: StateFlow<GeofenceCheckResult?> = _geofenceStatus.asStateFlow()

    private val _bannerMessage = MutableStateFlow<String?>(null)
    val bannerMessage: StateFlow<String?> = _bannerMessage.asStateFlow()

    private val _isPasskeyBusy = MutableStateFlow(false)
    val isPasskeyBusy: StateFlow<Boolean> = _isPasskeyBusy.asStateFlow()

    private val _isApprovalsSyncing = MutableStateFlow(false)
    val isApprovalsSyncing: StateFlow<Boolean> = _isApprovalsSyncing.asStateFlow()

    private val _salesSummary = MutableStateFlow<SalesSummaryResponseDto?>(null)
    val salesSummary: StateFlow<SalesSummaryResponseDto?> = _salesSummary.asStateFlow()

    private val _selectedSalesPeriod = MutableStateFlow("today")
    val selectedSalesPeriod: StateFlow<String> = _selectedSalesPeriod.asStateFlow()

    private val _isSalesSummaryLoading = MutableStateFlow(false)
    val isSalesSummaryLoading: StateFlow<Boolean> = _isSalesSummaryLoading.asStateFlow()

    private val _preorders = MutableStateFlow<List<PreorderSummaryDto>>(emptyList())
    val preorders: StateFlow<List<PreorderSummaryDto>> = _preorders.asStateFlow()

    private val _isPreordersLoading = MutableStateFlow(false)
    val isPreordersLoading: StateFlow<Boolean> = _isPreordersLoading.asStateFlow()

    private val _preordersError = MutableStateFlow<String?>(null)
    val preordersError: StateFlow<String?> = _preordersError.asStateFlow()

    private val _preorderTracking = MutableStateFlow<PreorderTrackingResponseDto?>(null)
    val preorderTracking: StateFlow<PreorderTrackingResponseDto?> = _preorderTracking.asStateFlow()

    private val _isPreorderTrackingLoading = MutableStateFlow(false)
    val isPreorderTrackingLoading: StateFlow<Boolean> = _isPreorderTrackingLoading.asStateFlow()

    private val _preorderTrackingError = MutableStateFlow<String?>(null)
    val preorderTrackingError: StateFlow<String?> = _preorderTrackingError.asStateFlow()

    private val _attendancePolicy = MutableStateFlow<ShiftAttendancePolicyDto?>(null)
    val attendancePolicy: StateFlow<ShiftAttendancePolicyDto?> = _attendancePolicy.asStateFlow()

    private val _notificationPreferences = MutableStateFlow(NotificationPreferencesDto())
    val notificationPreferences: StateFlow<NotificationPreferencesDto> = _notificationPreferences.asStateFlow()

    private val _isFcmRegistered = MutableStateFlow(false)
    val isFcmRegistered: StateFlow<Boolean> = _isFcmRegistered.asStateFlow()

    private val _shiftTemplates = MutableStateFlow<List<ShiftTemplateDto>>(emptyList())
    val shiftTemplates: StateFlow<List<ShiftTemplateDto>> = _shiftTemplates.asStateFlow()

    private val _holidays = MutableStateFlow<List<HolidayDto>>(emptyList())
    val holidays: StateFlow<List<HolidayDto>> = _holidays.asStateFlow()

    private val _timesheetPeriods = MutableStateFlow<List<TimesheetPeriodDto>>(emptyList())
    val timesheetPeriods: StateFlow<List<TimesheetPeriodDto>> = _timesheetPeriods.asStateFlow()

    private val _attendanceExceptions = MutableStateFlow<List<AttendanceExceptionDto>>(emptyList())
    val attendanceExceptions: StateFlow<List<AttendanceExceptionDto>> = _attendanceExceptions.asStateFlow()

    private val _workloadBoard = MutableStateFlow<WorkloadBoardDto?>(null)
    val workloadBoard: StateFlow<WorkloadBoardDto?> = _workloadBoard.asStateFlow()

    private val _taskDependencies = MutableStateFlow<Map<String, List<WorkItemDependencyDto>>>(emptyMap())
    val taskDependencies: StateFlow<Map<String, List<WorkItemDependencyDto>>> = _taskDependencies.asStateFlow()

    private val _taskComments = MutableStateFlow<Map<String, List<WorkItemCommentDto>>>(emptyMap())
    val taskComments: StateFlow<Map<String, List<WorkItemCommentDto>>> = _taskComments.asStateFlow()

    val canManageApprovals: StateFlow<Boolean> = combine(preferences, authState) { prefs, auth ->
        isAdminAuthorized(prefs, auth)
    }.stateIn(
        viewModelScope,
        SharingStarted.Eagerly,
        isAdminAuthorized(preferences.value, authState.value)
    )

    val canManageShiftPolicy: StateFlow<Boolean> = combine(preferences, authState) { prefs, auth ->
        isPolicyAdminAuthorized(prefs, auth)
    }.stateIn(
        viewModelScope,
        SharingStarted.Eagerly,
        isPolicyAdminAuthorized(preferences.value, authState.value)
    )

    private val _isSessionRestored = MutableStateFlow(false)
    val isSessionRestored: StateFlow<Boolean> = _isSessionRestored.asStateFlow()

    private val deliveredOsNotificationIds: MutableSet<String> = Collections.synchronizedSet(mutableSetOf())
    private var hasSyncedWorkItemsOnce = false
    private var lastWorkspaceSyncTimeMs = 0L
    private var foregroundPollingJob: Job? = null

    private val telemetryExceptionHandler = CoroutineExceptionHandler { _, throwable ->
        ScaceTelemetry.captureException(throwable, "viewmodel_coroutine")
        _bannerMessage.value = throwable.message ?: "Unexpected error occurred."
    }

    init {
        viewModelScope.launch(telemetryExceptionHandler) {
            repository.initialize()
            NotificationHelper.ensureChannels(getApplication())
        }

        viewModelScope.launch(telemetryExceptionHandler) {
            FcmTokenManager.tokenEvents.collect { newToken ->
                if (authCoordinator.getValidBearerSession() != null) {
                    val res = authCoordinator.registerPushToken(
                        pushToken = newToken,
                        deviceLabel = "${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}".trim()
                    )
                    _isFcmRegistered.value = res is ApiCallResult.Success
                }
            }
        }

        viewModelScope.launch(telemetryExceptionHandler) {
            FcmTokenManager.inboxRefreshEvents.collect {
                if (authCoordinator.getValidBearerSession() != null) {
                    refreshNotificationsOnly()
                }
            }
        }

        viewModelScope.launch(telemetryExceptionHandler) {
            try {
                val prefs = prefsRepository.preferencesFlow.first()
                val restored = authCoordinator.restoreSessionOnLaunch()
                if (restored != null) {
                    syncAuthenticatedProfile(
                        me = restored,
                        method = "session_restore",
                        keepSignedIn = true,
                        trackSignInEvent = false
                    )
                } else if (prefs.isLoggedIn) {
                    prefsRepository.clearAuthenticatedUser()
                    repository.clearWorkspaceCache()
                }
            } finally {
                _isSessionRestored.value = true
            }
        }

        viewModelScope.launch(telemetryExceptionHandler) {
            var lastHandledUri: String? = null
            OAuthCallbackBus.callbacks.collect { uri ->
                val raw = uri.toString()
                if (raw != lastHandledUri) {
                    lastHandledUri = raw
                    handleOAuthCallback(uri)
                }
            }
        }
    }

    fun clearBanner() {
        _bannerMessage.value = null
    }

    fun clearAuthMessages() {
        authCoordinator.clearMessages()
    }

    fun dismissVerificationPrompt() {
        authCoordinator.dismissVerificationPrompt()
    }

    fun resetOtpPrompt() {
        authCoordinator.resetOtpPrompt()
    }

    fun dismissClockOutDialog() {
        _clockOutDialogState.value = null
    }

    private suspend fun requireActiveSession(): Boolean {
        if (authCoordinator.getValidBearerSession() == null) {
            _bannerMessage.value = "Sign in to Scace to perform this action."
            return false
        }
        return true
    }

    fun refreshWorkspace() {
        viewModelScope.launch(telemetryExceptionHandler) {
            syncWorkspaceFromServer(showBannerOnSuccess = true)
        }
    }

    fun onAppForegrounded() {
        if (!_isSessionRestored.value) return
        val now = System.currentTimeMillis()
        if (now - lastWorkspaceSyncTimeMs < 15_000L) return
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() != null) {
                syncWorkspaceFromServer(showBannerOnSuccess = false)
            }
        }
    }

    fun setAppForegroundState(isForeground: Boolean) {
        if (isForeground) {
            if (foregroundPollingJob?.isActive == true) return
            foregroundPollingJob = viewModelScope.launch(telemetryExceptionHandler) {
                while (isActive) {
                    delay(45_000L)
                    if (_isSessionRestored.value &&
                        preferences.value.isLoggedIn &&
                        authCoordinator.getValidBearerSession() != null &&
                        !_isWorkspaceSyncing.value
                    ) {
                        syncWorkspaceFromServer(showBannerOnSuccess = false)
                    }
                }
            }
        } else {
            foregroundPollingJob?.cancel()
            foregroundPollingJob = null
        }
    }

    fun signInWithEmailPassword(
        email: String,
        password: String,
        keepSignedIn: Boolean,
        onSuccess: () -> Unit = {}
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val result = authCoordinator.signInWithEmailPassword(email, password, keepSignedIn)
            result.onSuccess { me ->
                syncAuthenticatedProfile(me, method = "password", keepSignedIn = keepSignedIn)
                onSuccess()
            }.onFailure { err ->
                ScaceTelemetry.recordBreadcrumb(
                    category = "auth",
                    message = "Password sign-in failed",
                    level = SentryLevel.WARNING,
                    data = mapOf("reason" to (err.message ?: "unknown"))
                )
                ScaceAnalytics.trackFeature("auth_sign_in_failed", mapOf("method" to "password"))
            }
        }
    }

    fun sendEmailOtp(email: String, purpose: EmailOtpPurpose) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val res = authCoordinator.sendEmailOtp(email, purpose)
            if (res is OtpActionResult.Success) {
                ScaceAnalytics.trackFeature("auth_otp_sent", mapOf("purpose" to purpose.wireValue))
            } else {
                ScaceAnalytics.trackFeature("auth_otp_send_failed", mapOf("purpose" to purpose.wireValue))
            }
        }
    }

    fun verifyEmailOtp(email: String, otp: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val res = authCoordinator.verifyEmailAndSignInRetry(email, otp)
            if (res is OtpActionResult.Success) {
                ScaceAnalytics.trackFeature("auth_email_verified")
            }
        }
    }

    fun signInWithEmailOtp(
        email: String,
        otp: String,
        onSuccess: () -> Unit = {}
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val result = authCoordinator.signInWithEmailOtp(email, otp)
            result.onSuccess { me ->
                syncAuthenticatedProfile(me, method = "email_otp", keepSignedIn = true)
                onSuccess()
            }.onFailure {
                ScaceAnalytics.trackFeature("auth_sign_in_failed", mapOf("method" to "email_otp"))
            }
        }
    }

    fun resetPasswordWithOtp(
        email: String,
        otp: String,
        newPassword: String,
        onSuccess: () -> Unit = {}
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val res = authCoordinator.resetPasswordWithOtp(email, otp, newPassword)
            if (res is OtpActionResult.Success) {
                ScaceAnalytics.trackFeature("auth_password_reset_completed")
                onSuccess()
            }
        }
    }

    fun launchOAuthPkce(
        context: Context,
        redirectUri: String = OAuthPkceHelper.REDIRECT_URI_CUSTOM_SCHEME
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val launched = authCoordinator.launchOAuthPkce(context, redirectUri)
            if (launched.isSuccess) {
                ScaceTelemetry.recordBreadcrumb("auth", "Launched Chrome Custom Tabs OAuth2 PKCE flow")
                ScaceAnalytics.trackFeature("auth_oauth_pkce_launched")
            }
        }
    }

    fun handleOAuthCallback(uri: Uri, onSuccess: () -> Unit = {}) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val result = authCoordinator.handleOAuthCallback(uri)
            result.onSuccess { me ->
                syncAuthenticatedProfile(me, method = "oauth_pkce", keepSignedIn = true)
                onSuccess()
            }.onFailure {
                ScaceAnalytics.trackFeature("auth_sign_in_failed", mapOf("method" to "oauth_pkce"))
            }
        }
    }

    fun signOut(revokeAllDevices: Boolean = false) {
        viewModelScope.launch(telemetryExceptionHandler) {
            foregroundPollingJob?.cancel()
            foregroundPollingJob = null
            deliveredOsNotificationIds.clear()
            hasSyncedWorkItemsOnce = false
            lastWorkspaceSyncTimeMs = 0L
            val currentPushToken = FcmTokenManager.currentToken.value
            if (!currentPushToken.isNullOrBlank() && authCoordinator.getValidBearerSession() != null) {
                runCatching { authCoordinator.unregisterPushToken(currentPushToken) }
            }
            FcmTokenManager.clearToken()
            _isFcmRegistered.value = false
            val res = authCoordinator.signOut(revokeAllDevices = revokeAllDevices)
            repository.clearWorkspaceCache()
            prefsRepository.clearAuthenticatedUser()
            _shiftWorkspace.value = null
            _availableDevices.value = emptyList()
            _clockOutDialogState.value = null
            _geofenceStatus.value = null
            _salesSummary.value = null
            _selectedSalesPeriod.value = "today"
            _preorders.value = emptyList()
            _preordersError.value = null
            _preorderTracking.value = null
            _preorderTrackingError.value = null
            _attendancePolicy.value = null
            _shiftTemplates.value = emptyList()
            _holidays.value = emptyList()
            _timesheetPeriods.value = emptyList()
            _attendanceExceptions.value = emptyList()
            _workloadBoard.value = null
            _taskDependencies.value = emptyMap()
            _taskComments.value = emptyMap()
            ScaceTelemetry.recordBreadcrumb("auth", "User signed out")
            ScaceTelemetry.clearUserContext()
            ScaceAnalytics.trackFeature("auth_sign_out", mapOf("all_devices" to revokeAllDevices))
            ScaceAnalytics.resetUser()
            if (res is ApiCallResult.Error) {
                _bannerMessage.value = res.message
            }
        }
    }

    fun switchOrganization(organizationId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val result = authCoordinator.switchActiveOrganization(organizationId)
            result.onSuccess { me ->
                deliveredOsNotificationIds.clear()
                hasSyncedWorkItemsOnce = false
                lastWorkspaceSyncTimeMs = 0L
                repository.clearWorkspaceCache()
                _shiftWorkspace.value = null
                _availableDevices.value = emptyList()
                _salesSummary.value = null
                _selectedSalesPeriod.value = "today"
                _preorders.value = emptyList()
                _preordersError.value = null
                _preorderTracking.value = null
                _preorderTrackingError.value = null
                _attendancePolicy.value = null
                _geofenceStatus.value = null
                val activeOrg = me.organizations.firstOrNull { it.id == (me.activeOrganizationId ?: organizationId) }
                if (activeOrg != null) {
                    prefsRepository.setActiveOrganization(
                        organizationId = activeOrg.id,
                        organizationName = activeOrg.name,
                        organizationRole = activeOrg.role
                    )
                    _bannerMessage.value = "Switched workspace to ${activeOrg.name}."
                }
                syncAuthenticatedProfile(
                    me = me,
                    method = "workspace_switch",
                    keepSignedIn = preferences.value.keepSignedIn,
                    trackSignInEvent = false
                )
                ScaceTelemetry.recordBreadcrumb(
                    category = "workspace",
                    message = "Switched active organization",
                    data = mapOf("org_id" to organizationId)
                )
                ScaceAnalytics.trackFeature(
                    "workspace_switched",
                    mapOf("org_id" to organizationId, "role" to (activeOrg?.role ?: "staff"))
                )
            }
        }
    }

    fun setSupervisorMode(enabled: Boolean) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val p = preferences.value
            prefsRepository.setSupervisorMode(enabled)
            ScaceTelemetry.setUserContext(p.staffId, p.defaultBranchCode, enabled)
            ScaceTelemetry.recordBreadcrumb("role", "Supervisor mode toggled", data = mapOf("enabled" to enabled))
            ScaceAnalytics.identifyUser(p.staffId, p.defaultBranchCode, p.fullName, p.workEmail, enabled)
            ScaceAnalytics.trackFeature("supervisor_mode_toggled", mapOf("enabled" to enabled))
        }
    }

    // ==========================================
    // Registered Device Check-In / Out
    // ==========================================

    fun checkInDevice(pin: String? = null, badgeCode: String? = null, deviceId: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val staffId = _shiftWorkspace.value?.staff?.id
            when (val res = authCoordinator.checkInDevice(
                pin = pin,
                badgeCode = badgeCode,
                deviceId = deviceId,
                staffId = staffId
            )) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Checked into ${res.data.deviceName.ifBlank { res.data.deviceCode.ifBlank { "device" } }}."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun checkOutDevice() {
        viewModelScope.launch(telemetryExceptionHandler) {
            when (val res = authCoordinator.checkOutDevice()) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Checked out of device."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    // ==========================================
    // Shifts, Attendance, Handover & Swaps
    // ==========================================

    fun toggleBreak(shift: ShiftEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val isBreaking = shift.status == "On Break"
            val newStatus = if (isBreaking) "On Duty" else "On Break"
            val attendanceId = shift.activeAttendanceId ?: _shiftWorkspace.value?.activeAttendance?.id
            if (attendanceId.isNullOrBlank()) {
                _bannerMessage.value = "No active attendance session found for ${shift.title}."
                return@launch
            }

            val action = if (isBreaking) "END" else "START"
            when (val res = authCoordinator.toggleAttendanceBreak(attendanceId, action)) {
                is ApiCallResult.Success -> {
                    refreshWorkspaceAndShiftsOnly()
                }
                is ApiCallResult.Error -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
            }

            ScaceAnalytics.trackFeature(
                "shift_break_toggled",
                mapOf("shift_id" to shift.id, "station" to shift.station, "new_status" to newStatus)
            )
            val breakTitle = if (isBreaking) "Break Ended" else "Break Started"
            val breakBody = "${shift.title} · ${shift.station} is now $newStatus."
            val breakNotif = repository.addClockNotification(
                title = breakTitle,
                body = breakBody,
                shiftId = shift.id,
                station = shift.station,
                staffName = preferences.value.fullName,
                category = "Shift Clock",
                targetType = "SHIFT"
            )
            if (preferences.value.shiftReminders) {
                dispatchOsNotification(
                    dedupeKey = breakNotif.id,
                    channelId = NotificationHelper.CHANNEL_SHIFTS,
                    title = breakTitle,
                    body = breakBody,
                    targetNotificationId = breakNotif.id,
                    targetType = breakNotif.targetType,
                    referenceId = breakNotif.referenceId
                )
            }
        }
    }

    fun toggleClockInOut(shift: ShiftEntity, qrVerified: Boolean = false) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val isClockedIn = shift.isCurrentActive
            val currentBranches = branches.value.ifEmpty { repository.branches.first() }
            val readiness = _shiftWorkspace.value?.checkInReadiness
            val targetLocationId = shift.locationId.ifBlank {
                readiness?.targetLocation?.id
                    ?: currentBranches.firstOrNull { it.code == preferences.value.defaultBranchCode }?.id.orEmpty()
            }.ifBlank { null }
            val geoCheck = LocationHelper.checkNearestBranch(
                context = getApplication(),
                branches = currentBranches,
                targetLocationId = targetLocationId,
                defaultRadiusMeters = readiness?.effectiveGeofenceRadiusMeters
            )
            if (geoCheck.hasPermission) {
                _geofenceStatus.value = geoCheck
            }
            val coords = if (geoCheck.latitude != null && geoCheck.longitude != null) {
                geoCheck.latitude to geoCheck.longitude
            } else {
                LocationHelper.getCurrentCoordinates(getApplication())
            }

            if (!isClockedIn) {
                val verificationMethod = when {
                    qrVerified -> "KIOSK_BADGE"
                    deviceCheckIn.value != null -> "KIOSK_PIN"
                    coords != null -> "GEO"
                    else -> "SELF"
                }
                val locationId = targetLocationId ?: geoCheck.nearestBranch?.id?.ifBlank { null }

                when (val res = authCoordinator.clockInAttendance(
                    shiftId = shift.id,
                    locationId = locationId,
                    latitude = coords?.first,
                    longitude = coords?.second,
                    verificationMethod = verificationMethod
                )) {
                    is ApiCallResult.Success -> {
                        refreshWorkspaceAndShiftsOnly()
                        val log = res.data
                        val msg = when {
                            log.approvalStatus == "PENDING_APPROVAL" -> {
                                val distSuffix = log.checkInDistanceMeters?.let { " (${it}m from branch)" }.orEmpty()
                                "Clocked in — flagged for manager review$distSuffix."
                            }
                            qrVerified -> "QR & GPS verified clock-in for ${shift.title}."
                            else -> "Clocked into ${shift.title} (${shift.station})."
                        }
                        if (log.approvalStatus == "PENDING_APPROVAL") {
                            syncApprovalsInternal(showBannerOnSuccess = false)
                        }
                        recordClockEvent(isClockedIn = false, shift = shift, qrVerified = qrVerified, msg = msg)
                    }
                    is ApiCallResult.Error -> _bannerMessage.value = res.message
                    is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
                }
            } else {
                val attendanceId = shift.activeAttendanceId ?: _shiftWorkspace.value?.activeAttendance?.id
                if (attendanceId.isNullOrBlank()) {
                    refreshWorkspaceAndShiftsOnly()
                    _bannerMessage.value = "Active attendance session not found; please retry after refresh."
                    return@launch
                }

                when (val res = authCoordinator.clockOutAttendance(
                    attendanceId = attendanceId,
                    latitude = coords?.first,
                    longitude = coords?.second
                )) {
                    is ApiCallResult.Success -> {
                        refreshWorkspaceAndShiftsOnly()
                        val msg = "Clocked out of ${shift.title} (${shift.station})."
                        recordClockEvent(isClockedIn = true, shift = shift, qrVerified = qrVerified, msg = msg)
                    }
                    is ApiCallResult.Error -> {
                        if (res.errorCode == "UNCLOSED_WORK_ITEM_TIMERS" || res.errorCode == "SHIFT_HANDOVER_REQUIRED") {
                            _clockOutDialogState.value = ClockOutHandoverState(
                                shift = shift,
                                attendanceId = attendanceId,
                                requiresHandover = res.errorCode == "SHIFT_HANDOVER_REQUIRED",
                                unclosedTimerWorkItemIds = if (res.errorCode == "UNCLOSED_WORK_ITEM_TIMERS") res.detailIds else emptyList(),
                                incompleteWorkItemIds = if (res.errorCode == "SHIFT_HANDOVER_REQUIRED") res.detailIds else emptyList(),
                                errorMessage = res.message
                            )
                        } else {
                            _bannerMessage.value = res.message
                        }
                    }
                    is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
                }
            }
        }
    }

    fun submitClockOutWithHandover(
        handoverNotes: String,
        handoverChecklist: List<HandoverChecklistItemDto>,
        carryOverWorkItemIds: List<String>,
        targetNextShiftId: String? = null,
        stopRunningTimersFirst: Boolean = false
    ) {
        val state = _clockOutDialogState.value ?: return
        viewModelScope.launch(telemetryExceptionHandler) {
            if (stopRunningTimersFirst) {
                val runningItems = tasks.value.ifEmpty { repository.tasks.first() }
                    .filter { it.runningTimerId != null }
                for (task in runningItems) {
                    val entryId = task.runningTimerId ?: continue
                    authCoordinator.stopWorkItemTimer(task.id, entryId, "Stopped before shift clock-out")
                }
            }
            val coords = LocationHelper.getCurrentCoordinates(getApplication())
            when (val res = authCoordinator.clockOutAttendance(
                attendanceId = state.attendanceId,
                latitude = coords?.first,
                longitude = coords?.second,
                handoverNotes = handoverNotes.ifBlank { null },
                handoverChecklist = handoverChecklist,
                carryOverWorkItemIds = carryOverWorkItemIds,
                targetNextShiftId = targetNextShiftId,
                reassignCarryOverToNextShift = !targetNextShiftId.isNullOrBlank()
            )) {
                is ApiCallResult.Success -> {
                    _clockOutDialogState.value = null
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                    val msg = "Shift clocked out & handover submitted."
                    recordClockEvent(isClockedIn = true, shift = state.shift, qrVerified = false, msg = msg)
                }
                is ApiCallResult.Error -> {
                    _clockOutDialogState.value = state.copy(errorMessage = res.message)
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                }
            }
        }
    }

    private suspend fun recordClockEvent(
        isClockedIn: Boolean,
        shift: ShiftEntity,
        qrVerified: Boolean,
        msg: String
    ) {
        ScaceTelemetry.recordBreadcrumb(
            category = "shift",
            message = if (isClockedIn) "Clocked out of ${shift.id}" else "Clocked into ${shift.id}",
            data = mapOf("qr_verified" to qrVerified, "station" to shift.station)
        )
        ScaceAnalytics.trackFeature(
            eventName = if (isClockedIn) "shift_clock_out" else "shift_clock_in",
            properties = mapOf(
                "shift_id" to shift.id,
                "station" to shift.station,
                "qr_verified" to qrVerified
            )
        )
        val clockTitle = if (isClockedIn) "Clocked Out" else "Clocked In"
        val clockNotif = repository.addClockNotification(
            title = clockTitle,
            body = msg,
            shiftId = shift.id,
            station = shift.station,
            staffName = preferences.value.fullName,
            category = "Shift Clock",
            targetType = "SHIFT"
        )
        if (preferences.value.shiftReminders) {
            dispatchOsNotification(
                dedupeKey = clockNotif.id,
                channelId = NotificationHelper.CHANNEL_SHIFTS,
                title = clockTitle,
                body = msg,
                targetNotificationId = clockNotif.id,
                targetType = clockNotif.targetType,
                referenceId = clockNotif.referenceId
            )
        }
        _bannerMessage.value = msg
    }

    fun claimOpenShift(shift: ShiftEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.claimWorkShift(shift.id)) {
                is ApiCallResult.Success -> {
                    refreshWorkspaceAndShiftsOnly()
                    _bannerMessage.value = "Open shift ${res.data.shiftNumber.ifBlank { shift.title }} claimed."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun acknowledgeHandover(handoverId: String, note: String? = null, notificationId: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            when (val res = authCoordinator.acknowledgeHandover(handoverId, "ACKNOWLEDGED", note)) {
                is ApiCallResult.Success -> {
                    val resolvedNotifId = notificationId ?: "HND-$handoverId"
                    repository.markNotificationReadById(resolvedNotifId)
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                    _bannerMessage.value = "Shift handover acknowledged."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun verifyLocationGeofence(autoSelectBranch: Boolean = false) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val currentBranches = branches.value.ifEmpty { repository.branches.first() }
            val readiness = _shiftWorkspace.value?.checkInReadiness
            val targetId = if (autoSelectBranch) {
                null
            } else {
                _shiftWorkspace.value?.activeOrUpcomingShift?.locationId?.takeIf { it.isNotBlank() }
                    ?: readiness?.targetLocation?.id?.takeIf { it.isNotBlank() }
                    ?: currentBranches.firstOrNull { it.code == preferences.value.defaultBranchCode }?.id?.takeIf { it.isNotBlank() }
            }
            val result = LocationHelper.checkNearestBranch(
                context = getApplication(),
                branches = currentBranches,
                targetLocationId = targetId,
                defaultRadiusMeters = readiness?.effectiveGeofenceRadiusMeters
            )
            _geofenceStatus.value = result
            ScaceTelemetry.recordBreadcrumb(
                category = "location",
                message = "Geofence check completed",
                data = mapOf(
                    "has_permission" to result.hasPermission,
                    "verified" to result.isVerified,
                    "branch" to (result.nearestBranch?.code ?: "none")
                )
            )
            ScaceAnalytics.trackFeature(
                eventName = "geofence_checked",
                properties = mapOf(
                    "has_permission" to result.hasPermission,
                    "verified" to result.isVerified,
                    "branch_code" to (result.nearestBranch?.code ?: "none"),
                    "auto_select" to autoSelectBranch
                )
            )
            if (autoSelectBranch && result.nearestBranch != null) {
                prefsRepository.setDefaultBranch(result.nearestBranch.code, true)
                _bannerMessage.value = result.message
            }
        }
    }

    // ==========================================
    // Work Items, Timers, Review & Proof Upload
    // ==========================================

    fun startTaskTimer(task: TaskEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            when (val res = authCoordinator.startWorkItemTimer(task.id)) {
                is ApiCallResult.Success -> {
                    refreshWorkItemsOnly()
                    _bannerMessage.value = "Timer started for ${task.itemNumber.ifBlank { task.title }}."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun stopTaskTimer(task: TaskEntity) {
        val entryId = task.runningTimerId ?: return
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            when (val res = authCoordinator.stopWorkItemTimer(task.id, entryId)) {
                is ApiCallResult.Success -> {
                    refreshWorkItemsOnly()
                    _bannerMessage.value = "Timer stopped (${res.data.durationMinutes}m logged)."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun toggleTaskCompletion(task: TaskEntity, completed: Boolean) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val requiresReview = _shiftWorkspace.value?.policy?.requireManagerApprovalForWorkItems == true
            val res = if (completed && requiresReview) {
                authCoordinator.submitWorkItemForReview(task.id)
            } else {
                val target = if (completed) "DONE" else "IN_PROGRESS"
                authCoordinator.updateWorkItemStatus(task.id, target)
            }
            when (res) {
                is ApiCallResult.Success -> {
                    refreshWorkItemsOnly()
                    if (completed && requiresReview) {
                        syncApprovalsInternal(showBannerOnSuccess = false)
                        _bannerMessage.value = "${task.itemNumber.ifBlank { task.title }} submitted for manager review."
                    }
                }
                is ApiCallResult.Error -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
            }
            ScaceAnalytics.trackFeature(
                eventName = "task_toggled",
                properties = mapOf(
                    "task_id" to task.id,
                    "completed" to completed,
                    "priority" to task.priority
                )
            )
            if (completed && preferences.value.taskAssignments) {
                val taskLabel = task.itemNumber.ifBlank { task.id }
                dispatchOsNotification(
                    dedupeKey = "NTF-TSK-DONE-${task.id}",
                    channelId = NotificationHelper.CHANNEL_TASKS,
                    title = "Task Updated",
                    body = "$taskLabel: ${task.title}",
                    targetNotificationId = null,
                    targetType = "TASK",
                    referenceId = task.id
                )
            }
        }
    }

    fun submitTaskForReview(task: TaskEntity, completionNotes: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.submitWorkItemForReview(task.id, completionNotes)) {
                is ApiCallResult.Success -> {
                    refreshWorkItemsOnly()
                    syncApprovalsInternal(showBannerOnSuccess = false)
                    _bannerMessage.value = "${task.itemNumber.ifBlank { task.title }} submitted for review."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun reviewWorkItem(task: TaskEntity, approve: Boolean, note: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val decision = if (approve) "APPROVE" else "REJECT"
            when (val res = authCoordinator.reviewWorkItem(
                workItemId = task.id,
                decision = decision,
                note = note,
                targetStatus = if (approve) null else "IN_PROGRESS"
            )) {
                is ApiCallResult.Success -> {
                    refreshWorkItemsOnly()
                    syncApprovalsInternal(showBannerOnSuccess = false)
                    _bannerMessage.value = if (approve) {
                        "${task.itemNumber.ifBlank { task.title }} approved."
                    } else {
                        "${task.itemNumber.ifBlank { task.title }} returned for rework."
                    }
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun attachTaskProof(task: TaskEntity, uri: Uri?) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            if (uri == null) {
                _bannerMessage.value = "Capture or select a photo to upload proof."
                return@launch
            }
            val uploadBytes = readUriBytes(getApplication(), uri)
            if (uploadBytes == null) {
                _bannerMessage.value = "Unable to read photo file for upload."
                return@launch
            }
            val (filename, mimeType, bytes) = uploadBytes
            when (val res = authCoordinator.uploadStorageObject(
                filename = filename,
                mimeType = mimeType,
                bytes = bytes,
                entityType = "DELIVERY_PROOF",
                entityId = task.id
            )) {
                is ApiCallResult.Success -> {
                    val storedProofUrl = res.data.contentUrl.ifBlank { uri.toString() }
                    val persistRes = authCoordinator.updateWorkItemPhotoProof(task.id, storedProofUrl)
                    repository.attachTaskPhotoProof(task, storedProofUrl)
                    ScaceAnalytics.trackFeature(
                        eventName = "task_photo_proof_attached",
                        properties = mapOf("task_id" to task.id, "has_uri" to true)
                    )
                    _bannerMessage.value = if (persistRes is ApiCallResult.Error) {
                        "Photo proof uploaded, but could not attach to work item: ${persistRes.message}"
                    } else {
                        "QA photo proof uploaded for ${task.itemNumber.ifBlank { task.id }}."
                    }
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    private suspend fun readUriBytes(context: Context, uri: Uri): Triple<String, String, ByteArray>? =
        withContext(Dispatchers.IO) {
            runCatching {
                if (uri.scheme == ContentResolver.SCHEME_FILE) {
                    val path = uri.path ?: return@runCatching null
                    val file = File(path)
                    if (!file.exists()) return@runCatching null
                    val ext = file.extension.lowercase()
                    val mimeType = when (ext) {
                        "png" -> "image/png"
                        "webp" -> "image/webp"
                        else -> "image/jpeg"
                    }
                    return@runCatching Triple(file.name.ifBlank { "proof_${System.currentTimeMillis()}.jpg" }, mimeType, file.readBytes())
                }
                val resolver = context.contentResolver
                val mimeType = resolver.getType(uri) ?: "image/jpeg"
                var filename = uri.lastPathSegment?.takeIf { it.isNotBlank() } ?: "proof_${System.currentTimeMillis()}.jpg"
                runCatching {
                    resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                        if (cursor.moveToFirst()) {
                            cursor.getString(0)?.takeIf { it.isNotBlank() }?.let { filename = it }
                        }
                    }
                }
                val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return@runCatching null
                Triple(filename, mimeType, bytes)
            }.getOrNull()
        }

    fun toggleChecklistItem(item: TaskChecklistItemEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val allForTask = checklistItems.value.ifEmpty { repository.checklistItems.first() }
                .filter { it.taskId == item.taskId }
            val updatedDtos = allForTask.mapIndexed { idx, entry ->
                val doneState = if (entry.id == item.id) !entry.isDone else entry.isDone
                WorkItemChecklistDto(
                    id = entry.itemKey.ifBlank { "step_${idx + 1}" },
                    label = entry.label,
                    done = doneState
                )
            }
            when (val res = authCoordinator.updateWorkItemChecklist(item.taskId, updatedDtos)) {
                is ApiCallResult.Success -> {
                    repository.toggleChecklistItem(item)
                    ScaceAnalytics.trackFeature(
                        eventName = "task_checklist_step_toggled",
                        properties = mapOf("task_id" to item.taskId, "completed" to !item.isDone)
                    )
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun createTask(
        title: String,
        priority: String,
        instructions: String,
        assignee: String,
        stationArea: String,
        linkedShiftId: String,
        dueDate: String,
        dueTime: String,
        steps: List<String>,
        assignedStaffId: String? = null,
        locationId: String? = null
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val prefs = preferences.value
            val wirePriority = when {
                priority.contains("High", ignoreCase = true) -> "HIGH"
                priority.contains("Low", ignoreCase = true) -> "LOW"
                else -> "NORMAL"
            }
            val resolvedStaffId = assignedStaffId ?: teamMembers.value.ifEmpty { repository.teamMembers.first() }.firstOrNull {
                it.name.equals(assignee.trim(), ignoreCase = true)
            }?.staffId?.ifBlank { null }
            val resolvedLocationId = locationId ?: branches.value.ifEmpty { repository.branches.first() }.firstOrNull {
                it.code == prefs.defaultBranchCode || stationArea.contains(it.name, ignoreCase = true)
            }?.id?.ifBlank { null }
            val checklistDtos = steps.filter { it.isNotBlank() }.mapIndexed { idx, label ->
                WorkItemChecklistDto(id = "step_${idx + 1}", label = label.trim(), done = false)
            }
            val cleanDueDate = dueDate.trim().takeIf { it.matches(Regex("\\d{4}-\\d{2}-\\d{2}")) }
            val cleanDueTime = dueTime.trim().takeIf { it.matches(Regex("\\d{2}:\\d{2}")) } ?: "17:00"
            val dueAtIso = cleanDueDate?.let { "${it}T${cleanDueTime}:00Z" }

            val createdWorkItem = when (val res = authCoordinator.createWorkItem(
                title = title,
                description = instructions.ifBlank { null },
                priority = wirePriority,
                assignedStaffId = resolvedStaffId,
                staffShiftId = linkedShiftId.ifBlank { null },
                locationId = resolvedLocationId,
                dueAtIso = dueAtIso,
                checklist = checklistDtos
            )) {
                is ApiCallResult.Success -> {
                    res.data
                }
                is ApiCallResult.Error -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
            }
            val createdTaskNotifId = "NTF-TSK-${createdWorkItem.id}"
            deliveredOsNotificationIds.add(createdTaskNotifId)
            repository.insertNotificationIfAbsent(
                NotificationEntity(
                    id = createdTaskNotifId,
                    category = if (priority.contains("High", ignoreCase = true)) "High Priority" else "Task",
                    filterBucket = "Tasks",
                    title = "New Task: $title",
                    body = "Assigned to $assignee${if (dueTime.isNotBlank()) " · Due $dueTime" else ""}",
                    fullMessage = "New task ${createdWorkItem.itemNumber.ifBlank { createdWorkItem.id }} ($title) assigned to $assignee at $stationArea.",
                    timeAgo = "Just now",
                    timestampFull = "Today · Just now",
                    referenceId = createdWorkItem.id,
                    referenceStation = stationArea,
                    requestedBy = prefs.fullName.ifBlank { "Supervisor" },
                    coveringStaff = assignee,
                    isUnread = true,
                    isToday = true,
                    targetType = "TASK"
                )
            )
            refreshWorkItemsOnly()
            ScaceAnalytics.trackFeature(
                eventName = "task_created",
                properties = mapOf(
                    "priority" to priority,
                    "station" to stationArea,
                    "step_count" to steps.size
                )
            )
            if (prefs.taskAssignments) {
                NotificationHelper.showNotification(
                    context = getApplication(),
                    channelId = NotificationHelper.CHANNEL_TASKS,
                    title = "New Task Assigned",
                    body = "$title assigned to $assignee ($dueTime)",
                    notificationId = NotificationHelper.stableNotificationId(createdTaskNotifId),
                    targetNotificationId = createdTaskNotifId,
                    targetType = "TASK",
                    referenceId = createdWorkItem.id
                )
            }
            _bannerMessage.value = "Task \"$title\" created."
        }
    }

    fun isAdminAuthorized(
        prefs: UserPreferences = preferences.value,
        auth: AuthUiState = authState.value
    ): Boolean {
        val activeOrgId = auth.activeOrganizationId ?: prefs.activeOrganizationId.takeIf { it.isNotBlank() }
        val orgMembership = auth.organizations.firstOrNull { it.id == activeOrgId }
        val rolePrivileged = (orgMembership?.role ?: prefs.activeOrganizationRole)
            .trim()
            .lowercase() in setOf("owner", "admin", "manager", "supervisor")
        return if (orgMembership != null) {
            rolePrivileged && prefs.isSupervisorMode
        } else {
            prefs.isSupervisorMode
        }
    }

    fun isPolicyAdminAuthorized(
        prefs: UserPreferences = preferences.value,
        auth: AuthUiState = authState.value
    ): Boolean {
        val activeOrgId = auth.activeOrganizationId ?: prefs.activeOrganizationId.takeIf { it.isNotBlank() }
        val orgMembership = auth.organizations.firstOrNull { it.id == activeOrgId }
        val role = (orgMembership?.role ?: prefs.activeOrganizationRole).trim().lowercase()
        return role in setOf("owner", "admin") && prefs.isSupervisorMode
    }

    fun submitLeaveRequest(leaveType: String, startDate: String, endDate: String, reason: String = "") {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val prefs = prefsRepository.preferencesFlow.first()
            val wireLeaveType = when {
                leaveType.contains("Sick", ignoreCase = true) -> "SICK"
                leaveType.contains("Personal", ignoreCase = true) -> "PERSONAL"
                leaveType.contains("Unpaid", ignoreCase = true) -> "UNPAID"
                leaveType.contains("Parental", ignoreCase = true) -> "PARENTAL"
                else -> "VACATION"
            }
            when (val res = authCoordinator.createTimeOff(
                leaveType = wireLeaveType,
                startDate = startDate.trim(),
                endDate = endDate.trim(),
                reason = reason.ifBlank { null }
            )) {
                is ApiCallResult.Success -> {
                    val timeOffRes = authCoordinator.listMyTimeOff()
                    if (timeOffRes is ApiCallResult.Success) {
                        repository.reconcileTimeOffRequests(timeOffRes.data)
                    }
                    syncApprovalsInternal(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
            }
            ScaceAnalytics.trackFeature(
                eventName = "leave_request_submitted",
                properties = mapOf("leave_type" to leaveType)
            )
            if (prefs.swapLeaveUpdates) {
                dispatchOsNotification(
                    dedupeKey = "NTF-LV-SUB-${startDate}_${endDate}",
                    channelId = NotificationHelper.CHANNEL_APPROVALS,
                    title = "Leave Request Submitted",
                    body = "$leaveType ($startDate – $endDate) sent for supervisor approval.",
                    targetType = "NONE"
                )
            }
            _bannerMessage.value = "Leave request submitted."
        }
    }

    fun submitShiftSwap(shiftId: String, mode: String, teammate: String, reason: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val prefs = prefsRepository.preferencesFlow.first()
            val requestType = if (mode == "OpenPool") "OPEN_OFFER" else "DIRECT_SWAP"
            val targetStaffId = if (mode == "OpenPool") {
                null
            } else {
                teamMembers.value.ifEmpty { repository.teamMembers.first() }.firstOrNull {
                    it.name.equals(teammate.trim(), ignoreCase = true)
                }?.staffId?.ifBlank { null }
            }
            when (val res = authCoordinator.createShiftSwap(
                shiftId = shiftId,
                requestType = requestType,
                targetStaffId = targetStaffId,
                reason = reason.ifBlank { null }
            )) {
                is ApiCallResult.Success -> {
                    refreshWorkspaceAndShiftsOnly()
                    syncApprovalsInternal(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
            }
            ScaceAnalytics.trackFeature(
                eventName = "shift_swap_submitted",
                properties = mapOf("shift_id" to shiftId, "mode" to mode)
            )
            if (prefs.swapLeaveUpdates) {
                dispatchOsNotification(
                    dedupeKey = "NTF-SWP-SUB-$shiftId",
                    channelId = NotificationHelper.CHANNEL_APPROVALS,
                    title = "Shift Swap Sent",
                    body = "$shiftId swap request submitted.",
                    targetType = "SWAP",
                    referenceId = shiftId
                )
            }
            _bannerMessage.value = "Swap request sent."
        }
    }

    fun respondToShiftSwap(swapId: String, accept: Boolean, note: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.respondToShiftSwap(swapId, accept, note)) {
                is ApiCallResult.Success -> {
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                    _bannerMessage.value = if (accept) {
                        "Shift swap accepted and routed for manager sign-off."
                    } else {
                        "Shift swap declined."
                    }
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun decideApproval(approval: ApprovalRequestEntity, decision: String, note: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            processApprovalDecisions(listOf(approval), decision, note, onlyPending = false)
        }
    }

    fun decideApprovalsBulk(approvals: List<ApprovalRequestEntity>, decision: String, note: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            processApprovalDecisions(approvals, decision, note, onlyPending = true)
        }
    }

    fun syncApprovalsFromServer() {
        viewModelScope.launch(telemetryExceptionHandler) {
            syncApprovalsInternal(showBannerOnSuccess = true)
        }
    }

    private suspend fun processApprovalDecisions(
        targets: List<ApprovalRequestEntity>,
        decision: String,
        note: String?,
        onlyPending: Boolean
    ) {
        if (!requireActiveSession()) return
        val prefs = prefsRepository.preferencesFlow.first()
        val auth = authState.value
        val reviewerName = auth.meProfile?.user?.name?.takeIf { it.isNotBlank() }
            ?: prefs.fullName
        if (!isAdminAuthorized(prefs, auth)) {
            ScaceTelemetry.recordBreadcrumb(
                category = "security",
                message = "Blocked unauthorized approval attempt",
                level = SentryLevel.WARNING,
                data = mapOf("decision" to decision, "count" to targets.size)
            )
            ScaceAnalytics.trackFeature(
                eventName = "approval_unauthorized_blocked",
                properties = mapOf("decision" to decision, "count" to targets.size)
            )
            _bannerMessage.value = "Admin or supervisor permissions required to review requests."
            return
        }

        val candidates = targets
            .distinctBy { it.id }
            .filter { !onlyPending || it.status == "Pending" }
        if (candidates.isEmpty()) {
            _bannerMessage.value = "No pending requests to update."
            return
        }

        val remoteTargets = candidates.map { it.toRemoteDto() }
        val syncResult = authCoordinator.syncDecideApprovalsUnified(
            approvals = remoteTargets,
            decision = decision,
            note = note,
            reviewedBy = reviewerName
        )

        when (syncResult) {
            is ApiCallResult.Success -> {
                val succeededIds = syncResult.data.map { it.id }.toSet()
                val updatedItems = if (succeededIds.isNotEmpty()) {
                    candidates.filter { it.id in succeededIds }.ifEmpty { candidates }
                } else {
                    candidates
                }
                val updated = repository.decideApprovalsBulk(
                    approvals = updatedItems,
                    decision = decision,
                    reviewedBy = reviewerName,
                    decisionNote = note,
                    syncState = "SYNCED",
                    onlyPending = false
                )

                val hasNote = !note.isNullOrBlank()
                if (updated.size == 1) {
                    val item = updated.first()
                    ScaceTelemetry.recordBreadcrumb(
                        category = "admin",
                        message = "Approval ${item.id} $decision",
                        data = mapOf("category" to item.category, "has_note" to hasNote)
                    )
                    ScaceAnalytics.trackFeature(
                        eventName = "approval_decided",
                        properties = mapOf(
                            "approval_id" to item.id,
                            "category" to item.category,
                            "decision" to decision,
                            "has_note" to hasNote
                        )
                    )
                } else {
                    ScaceTelemetry.recordBreadcrumb(
                        category = "admin",
                        message = "Bulk approval ${updated.size} items $decision",
                        data = mapOf("count" to updated.size, "has_note" to hasNote)
                    )
                    ScaceAnalytics.trackFeature(
                        eventName = "approvals_bulk_decided",
                        properties = mapOf(
                            "count" to updated.size,
                            "decision" to decision,
                            "has_note" to hasNote
                        )
                    )
                }

                if (prefs.swapLeaveUpdates && updated.isNotEmpty()) {
                    val notifTitle = if (updated.size == 1) {
                        "Request $decision"
                    } else {
                        "${updated.size} Requests $decision"
                    }
                    val notifBody = if (updated.size == 1) {
                        "${updated.first().title} was $decision."
                    } else {
                        "${updated.size} pending team requests were $decision."
                    }
                    val firstUpdated = updated.first()
                    NotificationHelper.showNotification(
                        context = getApplication(),
                        channelId = NotificationHelper.CHANNEL_APPROVALS,
                        title = notifTitle,
                        body = notifBody,
                        notificationId = NotificationHelper.stableNotificationId("APR-${firstUpdated.id}-$decision"),
                        targetType = if (firstUpdated.category == "Work Item" || firstUpdated.entityType == "WORK_ITEM") "TASK" else "APPROVALS",
                        referenceId = firstUpdated.linkedEntityId.ifBlank { firstUpdated.id }
                    )
                }

                _bannerMessage.value = if (updated.size == 1) {
                    "${updated.first().title} $decision."
                } else {
                    "${updated.size} requests $decision."
                }
                syncApprovalsInternal(showBannerOnSuccess = false)
            }
            is ApiCallResult.Error -> {
                _bannerMessage.value = if (syncResult.statusCode == 403) {
                    "Server denied: admin permissions required."
                } else {
                    syncResult.message
                }
            }
            is ApiCallResult.Unauthorized -> {
                _bannerMessage.value = syncResult.message
            }
        }
    }

    private suspend fun syncApprovalsInternal(showBannerOnSuccess: Boolean = false) {
        if (authCoordinator.getValidBearerSession() == null) return
        _isApprovalsSyncing.value = true
        try {
            val pendingSync = repository.getApprovalsPendingSync()
                .filter { it.status == "Approved" || it.status == "Declined" }
            if (pendingSync.isNotEmpty()) {
                pendingSync
                    .groupBy { Triple(it.status, it.decisionNote, it.reviewedBy ?: preferences.value.fullName) }
                    .forEach { (key, items) ->
                        val (decision, note, reviewer) = key
                        val res = authCoordinator.syncDecideApprovalsUnified(
                            approvals = items.map { it.toRemoteDto() },
                            decision = decision,
                            note = note,
                            reviewedBy = reviewer
                        )
                        if (res is ApiCallResult.Success) {
                            repository.markApprovalsSynced(items.map { it.id })
                        }
                    }
            }

            when (val remoteRes = authCoordinator.syncFetchUnifiedApprovals()) {
                is ApiCallResult.Success -> {
                    val orgId = authState.value.activeOrganizationId ?: preferences.value.activeOrganizationId
                    repository.reconcileRemoteApprovals(
                        remoteApprovals = remoteRes.data,
                        organizationId = orgId,
                        clearSyncedWhenEmpty = true
                    )
                    if (showBannerOnSuccess) {
                        _bannerMessage.value = "Approvals synced with Scace."
                    }
                }
                is ApiCallResult.Error -> {
                    if (showBannerOnSuccess) {
                        _bannerMessage.value = remoteRes.message
                    }
                }
                is ApiCallResult.Unauthorized -> Unit
            }
        } finally {
            _isApprovalsSyncing.value = false
        }
    }

    private fun ApprovalRequestEntity.toRemoteDto() = RemoteApprovalDto(
        id = id,
        title = title,
        subtitle = subtitle,
        category = category,
        description = description,
        status = status,
        linkedEntityId = linkedEntityId,
        requestedBy = requestedBy,
        reviewedBy = reviewedBy,
        reviewedAt = reviewedAt,
        decisionNote = decisionNote,
        organizationId = organizationId,
        entityType = entityType,
        staffId = staffId,
        locationId = locationId,
        ageMinutes = ageMinutes,
        isOverdue = isOverdue,
        reviewNote = decisionNote,
        locationName = locationName,
        geofenceStatus = geofenceStatus,
        checkInDistanceMeters = checkInDistanceMeters,
        geofenceRadiusMeters = geofenceRadiusMeters,
        lateMinutes = lateMinutes,
        verificationMethod = verificationMethod,
        exceptionReasons = exceptionReasons.split(',').filter { it.isNotBlank() }
    )

    fun toggleBranchRegister(branch: BranchEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            if (branch.id.isBlank()) {
                _bannerMessage.value = "Branch record is missing a server identifier."
                return@launch
            }
            val targetStatus = if (branch.isPaused) "ACTIVE" else "INACTIVE"
            when (val res = authCoordinator.updateLocationStatus(branch.id, targetStatus)) {
                is ApiCallResult.Success -> repository.toggleBranchRegister(branch)
                is ApiCallResult.Error -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
            }
            ScaceTelemetry.recordBreadcrumb(
                category = "admin",
                message = "Branch status toggled for ${branch.code}",
                data = mapOf("previously_paused" to branch.isPaused)
            )
            ScaceAnalytics.trackFeature(
                eventName = "branch_register_toggled",
                properties = mapOf("branch_code" to branch.code, "paused" to !branch.isPaused)
            )
        }
    }

    fun updateBranchGeofence(
        branch: BranchEntity,
        latitude: Double?,
        longitude: Double?,
        geofenceRadiusMeters: Int
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            if (branch.id.isBlank()) {
                _bannerMessage.value = "Branch record is missing a server identifier."
                return@launch
            }
            when (val res = authCoordinator.updateLocationGeofence(
                locationId = branch.id,
                latitude = latitude,
                longitude = longitude,
                geofenceRadiusMeters = geofenceRadiusMeters
            )) {
                is ApiCallResult.Success -> {
                    repository.updateBranchGeofence(branch, res.data.latitude, res.data.longitude, res.data.geofenceRadiusMeters ?: geofenceRadiusMeters)
                    refreshWorkspaceAndShiftsOnly()
                    verifyLocationGeofence(false)
                    _bannerMessage.value = "Saved GPS geofence (${geofenceRadiusMeters}m) for ${branch.name}."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun updateGeofenceEnforcementPolicy(mode: String, defaultRadiusMeters: Int? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.updateShiftAttendancePolicy(
                geofenceEnforcementMode = mode,
                defaultGeofenceRadiusMeters = defaultRadiusMeters
            )) {
                is ApiCallResult.Success -> {
                    _attendancePolicy.value = res.data
                    refreshWorkspaceAndShiftsOnly()
                    _bannerMessage.value = "Geofence enforcement policy set to $mode."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun loadSalesSummary(period: String = _selectedSalesPeriod.value, locationId: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            _selectedSalesPeriod.value = period
            if (authCoordinator.getValidBearerSession() == null) return@launch
            _isSalesSummaryLoading.value = true
            try {
                when (val res = authCoordinator.fetchSalesSummary(period = period, locationId = locationId)) {
                    is ApiCallResult.Success -> _salesSummary.value = res.data
                    is ApiCallResult.Error -> _bannerMessage.value = res.message
                    is ApiCallResult.Unauthorized -> Unit
                }
            } finally {
                _isSalesSummaryLoading.value = false
            }
        }
    }

    fun loadOrderDetail(orderId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null || orderId.isBlank()) return@launch
            when (val res = authCoordinator.getOrder(orderId)) {
                is ApiCallResult.Success -> repository.upsertOrderDetail(res.data)
                else -> Unit
            }
        }
    }

    fun loadPreorders(limit: Int = 50) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) {
                _preordersError.value = "Sign in to view preorders."
                return@launch
            }
            _isPreordersLoading.value = true
            _preordersError.value = null
            try {
                when (val res = authCoordinator.listPreorders(limit = limit)) {
                    is ApiCallResult.Success -> _preorders.value = res.data
                    is ApiCallResult.Error -> _preordersError.value = res.message
                    is ApiCallResult.Unauthorized -> _preordersError.value = res.message
                }
            } finally {
                _isPreordersLoading.value = false
            }
        }
    }

    fun loadPreorderTracking(orderId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (orderId.isBlank()) return@launch
            if (authCoordinator.getValidBearerSession() == null) {
                _preorderTrackingError.value = "Sign in to view preorder tracking."
                return@launch
            }
            if (_preorderTracking.value?.orderId != orderId) {
                _preorderTracking.value = null
            }
            _isPreorderTrackingLoading.value = true
            _preorderTrackingError.value = null
            try {
                when (val res = authCoordinator.getOrderTrackingTimeline(orderId)) {
                    is ApiCallResult.Success -> _preorderTracking.value = res.data
                    is ApiCallResult.Error -> _preorderTrackingError.value = res.message
                    is ApiCallResult.Unauthorized -> _preorderTrackingError.value = res.message
                }
            } finally {
                _isPreorderTrackingLoading.value = false
            }
        }
    }

    fun issueRefund(sale: SaleEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val res: ApiCallResult<*> = if (!sale.invoiceId.isNullOrBlank()) {
                authCoordinator.voidInvoice(sale.invoiceId, "Voided from Scace Mobile")
            } else {
                authCoordinator.cancelOrder(sale.id, "Cancelled from Scace Mobile")
            }
            when (res) {
                is ApiCallResult.Success -> {
                    repository.issueRefund(sale)
                }
                is ApiCallResult.Error -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = res.message
                    return@launch
                }
            }
            ScaceTelemetry.recordBreadcrumb(
                category = "sales",
                message = "Void/cancel issued for ${sale.id}",
                level = SentryLevel.WARNING,
                data = mapOf("branch" to sale.branchCode, "amount" to sale.totalAmount)
            )
            ScaceAnalytics.trackFeature(
                eventName = "sale_refund_issued",
                properties = mapOf(
                    "sale_id" to sale.id,
                    "branch_code" to sale.branchCode,
                    "amount" to sale.totalAmount
                )
            )
            _bannerMessage.value = "Void / cancellation processed for ${sale.orderNumber.ifBlank { sale.id }}."
        }
    }

    fun toggleNotificationRead(notification: NotificationEntity) {
        viewModelScope.launch {
            val markingRead = notification.isUnread
            repository.toggleNotificationRead(notification)
            if (markingRead && authCoordinator.getValidBearerSession() != null) {
                if (notification.id.startsWith("NTF-")) {
                    authCoordinator.markNotificationRead(notification.id.removePrefix("NTF-"))
                } else if (notification.id.startsWith("OUT-")) {
                    authCoordinator.acknowledgeCommunicationOutbox(notification.referenceId)
                }
            }
            ScaceAnalytics.trackFeature(
                eventName = "notification_read_toggled",
                properties = mapOf("notification_id" to notification.id, "marked_unread" to !notification.isUnread)
            )
        }
    }

    fun markNotificationRead(notification: NotificationEntity) {
        viewModelScope.launch {
            val wasUnread = notification.isUnread
            repository.markNotificationRead(notification)
            if (wasUnread && authCoordinator.getValidBearerSession() != null) {
                if (notification.id.startsWith("NTF-")) {
                    authCoordinator.markNotificationRead(notification.id.removePrefix("NTF-"))
                } else if (notification.id.startsWith("OUT-")) {
                    authCoordinator.acknowledgeCommunicationOutbox(notification.referenceId)
                }
            }
            ScaceAnalytics.trackFeature(
                eventName = "notification_opened",
                properties = mapOf("notification_id" to notification.id, "category" to notification.category)
            )
        }
    }

    fun markNotificationReadById(notificationId: String) {
        viewModelScope.launch {
            val existing = repository.markNotificationReadById(notificationId)
            if (existing != null && existing.isUnread && authCoordinator.getValidBearerSession() != null) {
                if (existing.id.startsWith("NTF-")) {
                    authCoordinator.markNotificationRead(existing.id.removePrefix("NTF-"))
                } else if (existing.id.startsWith("OUT-")) {
                    authCoordinator.acknowledgeCommunicationOutbox(existing.referenceId)
                }
            }
            if (existing != null) {
                ScaceAnalytics.trackFeature(
                    eventName = "notification_opened",
                    properties = mapOf("notification_id" to existing.id, "category" to existing.category)
                )
            }
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            val current = notifications.value.ifEmpty { repository.notifications.first() }
            val outboxIds = current.filter { it.isUnread && it.id.startsWith("OUT-") }.map { it.referenceId }
            val hasStaffNotifs = current.any { it.isUnread && it.id.startsWith("NTF-") }
            repository.markAllNotificationsRead()
            if (authCoordinator.getValidBearerSession() != null) {
                if (hasStaffNotifs) {
                    authCoordinator.markAllNotificationsRead()
                }
                outboxIds.forEach { authCoordinator.acknowledgeCommunicationOutbox(it) }
            }
            ScaceAnalytics.trackFeature("notification_all_marked_read")
        }
    }

    fun deleteNotification(notification: NotificationEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            repository.deleteNotificationById(notification.id)
            if (notification.id.startsWith("NTF-") && authCoordinator.getValidBearerSession() != null) {
                authCoordinator.deleteNotification(notification.id.removePrefix("NTF-"))
            }
        }
    }

    fun loadNotificationPreferences() {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            when (val res = authCoordinator.getNotificationPreferences()) {
                is ApiCallResult.Success -> _notificationPreferences.value = res.data
                else -> Unit
            }
        }
    }

    fun updateNotificationPreferences(updated: NotificationPreferencesDto) {
        viewModelScope.launch(telemetryExceptionHandler) {
            _notificationPreferences.value = updated
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.updateNotificationPreferences(updated)) {
                is ApiCallResult.Success -> {
                    _notificationPreferences.value = res.data
                    _bannerMessage.value = "Notification preferences saved."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun syncFcmPushToken() {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            val token = FcmTokenManager.fetchToken(getApplication()) ?: return@launch
            val res = authCoordinator.registerPushToken(
                pushToken = token,
                deviceLabel = "${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}".trim()
            )
            _isFcmRegistered.value = res is ApiCallResult.Success
        }
    }

    fun refreshNotificationsOnly() {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            val notifsRes = authCoordinator.listNotifications(limit = 50)
            if (notifsRes is ApiCallResult.Success) {
                val invitationsList = (authCoordinator.listMyInvitations() as? ApiCallResult.Success)?.data.orEmpty()
                val swapsList = (authCoordinator.listShiftSwaps() as? ApiCallResult.Success)?.data.orEmpty()
                val handoversList = (authCoordinator.listShiftHandovers() as? ApiCallResult.Success)?.data.orEmpty()
                repository.reconcileNotificationsFromServer(
                    invitations = invitationsList,
                    outboxEvents = emptyList(),
                    handovers = handoversList,
                    swaps = swapsList,
                    myStaffId = _shiftWorkspace.value?.staff?.id,
                    staffNotifications = notifsRes.data.items
                )
            }
        }
    }

    fun acceptOrganizationInvitation(invitationId: String, notificationId: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.respondToInvitation(invitationId, accept = true)) {
                is ApiCallResult.Success -> {
                    notificationId?.let { repository.deleteNotificationById(it) }
                    val meRes = authCoordinator.refreshMe()
                    if (meRes is ApiCallResult.Success) {
                        val activeOrg = meRes.data.organizations.firstOrNull { it.id == meRes.data.activeOrganizationId }
                        if (activeOrg != null) {
                            prefsRepository.setActiveOrganization(activeOrg.id, activeOrg.name, activeOrg.role)
                        }
                    }
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                    _bannerMessage.value = "Workspace invitation accepted."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun declineOrganizationInvitation(invitationId: String, notificationId: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.respondToInvitation(invitationId, accept = false)) {
                is ApiCallResult.Success -> {
                    notificationId?.let { repository.deleteNotificationById(it) }
                    _bannerMessage.value = "Workspace invitation declined."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun revokeSession(session: ActiveSessionEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            if (session.token.isBlank()) {
                _bannerMessage.value = "Session token unavailable; use Sign Out on All Devices."
                return@launch
            }
            when (val res = authCoordinator.revokeAuthSession(session.token)) {
                is ApiCallResult.Success -> {
                    when (val refreshed = authCoordinator.listAuthSessions()) {
                        is ApiCallResult.Success -> {
                            val currentToken = authCoordinator.getValidBearerSession()?.bearerToken
                            repository.reconcileSessions(refreshed.data, currentToken)
                        }
                        else -> repository.revokeSession(session)
                    }
                    ScaceAnalytics.trackFeature("session_revoked", mapOf("device" to session.deviceName))
                    _bannerMessage.value = "Session ${session.deviceName} revoked."
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun changeAccountPassword(
        currentPassword: String,
        newPassword: String,
        revokeOtherSessions: Boolean = false,
        onSuccess: () -> Unit = {}
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.changePassword(currentPassword, newPassword, revokeOtherSessions)) {
                is ApiCallResult.Success -> {
                    if (revokeOtherSessions) {
                        val sessionsRes = authCoordinator.listAuthSessions()
                        if (sessionsRes is ApiCallResult.Success) {
                            repository.reconcileSessions(
                                sessionsRes.data,
                                authCoordinator.getValidBearerSession()?.bearerToken
                            )
                        }
                    }
                    ScaceAnalytics.trackFeature("auth_password_changed")
                    _bannerMessage.value = "Password updated successfully."
                    onSuccess()
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun saveAccountSettings(
        fullName: String,
        workEmail: String,
        phone: String,
        emergency: String,
        newPin: String?
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            val userRes = authCoordinator.updateAuthUser(fullName)
            if (userRes is ApiCallResult.Error) {
                _bannerMessage.value = userRes.message
                return@launch
            } else if (userRes is ApiCallResult.Unauthorized) {
                _bannerMessage.value = userRes.message
                return@launch
            }

            val staffRes = authCoordinator.updateStaffMe(
                displayName = fullName,
                phone = phone,
                emergencyContact = emergency
            )
            if (staffRes is ApiCallResult.Error) {
                _bannerMessage.value = staffRes.message
                return@launch
            } else if (staffRes is ApiCallResult.Unauthorized) {
                _bannerMessage.value = staffRes.message
                return@launch
            }

            if (!newPin.isNullOrBlank() && newPin.length == 4) {
                val staffUuid = _shiftWorkspace.value?.staff?.id
                    ?: (authCoordinator.fetchStaffMe() as? ApiCallResult.Success)?.data?.id
                if (!staffUuid.isNullOrBlank()) {
                    when (val pinRes = authCoordinator.updateStaffDeviceCredential(staffUuid, newPin)) {
                        is ApiCallResult.Error -> {
                            _bannerMessage.value = pinRes.message
                            return@launch
                        }
                        is ApiCallResult.Unauthorized -> {
                            _bannerMessage.value = pinRes.message
                            return@launch
                        }
                        else -> Unit
                    }
                }
            }
            prefsRepository.updateAccountDetails(fullName, workEmail, phone, emergency, newPin)
            ScaceAnalytics.trackFeature("settings_account_updated", mapOf("pin_updated" to !newPin.isNullOrBlank()))
            _bannerMessage.value = "Account details updated."
        }
    }

    fun saveDefaultBranch(branchCode: String, autoGeofence: Boolean) {
        viewModelScope.launch(telemetryExceptionHandler) {
            prefsRepository.setDefaultBranch(branchCode, autoGeofence)
            ScaceAnalytics.trackFeature(
                eventName = "settings_default_branch_updated",
                properties = mapOf("branch_code" to branchCode, "auto_geofence" to autoGeofence)
            )
            _bannerMessage.value = "Default branch updated."
        }
    }

    fun saveLanguageRegion(language: String, timeZone: String, weekStart: String, use24h: Boolean) {
        viewModelScope.launch(telemetryExceptionHandler) {
            prefsRepository.setLanguageRegion(language, timeZone, weekStart, use24h)
            if (authCoordinator.getValidBearerSession() != null) {
                authCoordinator.updateStaffMe(timezone = timeZone)
            }
            ScaceAnalytics.trackFeature(
                eventName = "settings_language_region_updated",
                properties = mapOf("language" to language, "use_24h" to use24h)
            )
            _bannerMessage.value = "Language & region preferences saved."
        }
    }

    fun saveAppearance(
        themeMode: ThemeMode,
        density: DisplayDensity,
        textSize: TextSizeOption,
        highContrast: Boolean,
        reduceMotion: Boolean
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            prefsRepository.setAppearance(themeMode, density, textSize, highContrast, reduceMotion)
            ScaceAnalytics.trackFeature(
                eventName = "settings_appearance_updated",
                properties = mapOf(
                    "theme_mode" to themeMode.name,
                    "density" to density.name,
                    "text_size" to textSize.name,
                    "high_contrast" to highContrast,
                    "reduce_motion" to reduceMotion
                )
            )
            _bannerMessage.value = "Appearance preferences saved."
        }
    }

    fun saveNotificationToggles(shifts: Boolean, tasks: Boolean, swaps: Boolean) {
        viewModelScope.launch(telemetryExceptionHandler) {
            prefsRepository.setNotificationToggles(shifts, tasks, swaps)
            ScaceAnalytics.trackFeature(
                eventName = "settings_notifications_updated",
                properties = mapOf("shifts" to shifts, "tasks" to tasks, "swaps" to swaps)
            )
        }
    }

    fun saveBiometric(enabled: Boolean) {
        viewModelScope.launch(telemetryExceptionHandler) {
            prefsRepository.setBiometric(enabled)
            ScaceAnalytics.trackFeature("settings_biometric_toggled", mapOf("enabled" to enabled))
        }
    }

    fun refreshServerPasskeys() {
        viewModelScope.launch(telemetryExceptionHandler) {
            authCoordinator.refreshServerPasskeys()
            if (authCoordinator.state.value.androidPasskeyConfig == null) {
                authCoordinator.loadAndroidPasskeyConfig()
            }
        }
    }

    fun registerPasskey(
        activityContext: Context,
        passkeyLabel: String = "Scace Android Passkey",
        onResult: (PasskeyRegistrationResult) -> Unit = {}
    ) {
        if (_isPasskeyBusy.value) return
        viewModelScope.launch(telemetryExceptionHandler) {
            _isPasskeyBusy.value = true
            try {
                val p = preferences.value
                val result = authCoordinator.registerPasskey(
                    activityContext = activityContext,
                    passkeyLabel = passkeyLabel,
                    staffId = p.staffId,
                    userEmail = p.workEmail
                )
                if (result is PasskeyRegistrationResult.Success) {
                    repository.savePasskey(result.passkey)
                    ScaceAnalytics.trackFeature("passkey_registered", mapOf("rp_id" to result.passkey.rpId))
                    if (p.shiftReminders) {
                        dispatchOsNotification(
                            dedupeKey = "NTF-PK-${result.passkey.credentialId}",
                            channelId = NotificationHelper.CHANNEL_SHIFTS,
                            title = "Passkey Registered",
                            body = "Passkey saved for ${result.passkey.rpId}.",
                            targetType = "NONE"
                        )
                    }
                    _bannerMessage.value = "Passkey created for ${result.passkey.rpId}."
                } else {
                    ScaceAnalytics.trackFeature(
                        "passkey_registration_failed",
                        mapOf("result" to (result::class.simpleName ?: "unknown"))
                    )
                }
                onResult(result)
            } finally {
                _isPasskeyBusy.value = false
            }
        }
    }

    fun signInWithPasskey(
        activityContext: Context,
        emailHint: String? = null,
        onSuccess: () -> Unit = {},
        onError: (String) -> Unit = {}
    ) {
        if (_isPasskeyBusy.value) return
        viewModelScope.launch(telemetryExceptionHandler) {
            _isPasskeyBusy.value = true
            try {
                val result = authCoordinator.signInWithPasskey(activityContext, emailHint)
                result.onSuccess { me ->
                    syncAuthenticatedProfile(me, method = "passkey", keepSignedIn = true)
                    ScaceTelemetry.recordBreadcrumb(
                        category = "auth",
                        message = "Signed in with passkey",
                        data = mapOf("rp_id" to ScacePasskeyManager.RP_ID)
                    )
                    onSuccess()
                }.onFailure { err ->
                    ScaceAnalytics.trackFeature("auth_sign_in_failed", mapOf("method" to "passkey"))
                    onError(err.message ?: "Passkey sign-in failed.")
                }
            } finally {
                _isPasskeyBusy.value = false
            }
        }
    }

    fun renamePasskey(passkey: PasskeyEntity, newLabel: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            repository.renamePasskey(passkey, newLabel)
            val serverMatch = authState.value.serverPasskeys.firstOrNull {
                it.credentialId == passkey.credentialId || it.id == passkey.credentialId
            }
            if (serverMatch != null) {
                authCoordinator.renameServerPasskey(serverMatch.id, newLabel)
            }
            ScaceAnalytics.trackFeature("passkey_renamed")
            _bannerMessage.value = "Passkey renamed."
        }
    }

    fun renameServerPasskey(serverPasskey: ServerPasskeyRecord, newLabel: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            authCoordinator.renameServerPasskey(serverPasskey.id, newLabel)
                .onSuccess {
                    passkeys.value.firstOrNull { it.credentialId == serverPasskey.credentialId }?.let { local ->
                        repository.renamePasskey(local, newLabel)
                    }
                    ScaceAnalytics.trackFeature("passkey_renamed")
                    _bannerMessage.value = "Passkey renamed."
                }
                .onFailure { err ->
                    _bannerMessage.value = err.message ?: "Unable to rename passkey."
                }
        }
    }

    fun deletePasskey(credentialId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            repository.deletePasskey(credentialId)
            val serverMatch = authState.value.serverPasskeys.firstOrNull {
                it.credentialId == credentialId || it.id == credentialId
            }
            if (serverMatch != null) {
                authCoordinator.deleteServerPasskey(serverMatch.id)
            }
            ScaceTelemetry.recordBreadcrumb("auth", "Passkey deleted", data = mapOf("rp_id" to ScacePasskeyManager.RP_ID))
            ScaceAnalytics.trackFeature("passkey_deleted", mapOf("rp_id" to ScacePasskeyManager.RP_ID))
            _bannerMessage.value = "Passkey deleted from Scace."
        }
    }

    fun deleteServerPasskey(serverPasskey: ServerPasskeyRecord) {
        viewModelScope.launch(telemetryExceptionHandler) {
            authCoordinator.deleteServerPasskey(serverPasskey.id)
                .onSuccess {
                    repository.deletePasskey(serverPasskey.credentialId)
                    ScaceTelemetry.recordBreadcrumb("auth", "Server passkey deleted", data = mapOf("rp_id" to serverPasskey.rpId))
                    ScaceAnalytics.trackFeature("passkey_deleted", mapOf("rp_id" to serverPasskey.rpId))
                    _bannerMessage.value = "Passkey deleted from Scace."
                }
                .onFailure { err ->
                    _bannerMessage.value = err.message ?: "Unable to delete passkey."
                }
        }
    }

    private suspend fun syncAuthenticatedProfile(
        me: MeProfileResult,
        method: String,
        keepSignedIn: Boolean,
        trackSignInEvent: Boolean = true
    ) {
        val currentPrefs = preferences.value
        val activeOrg = me.organizations.firstOrNull { it.id == me.activeOrganizationId }
            ?: me.organizations.firstOrNull()
        val resolvedStaffId = me.user.id.ifBlank { currentPrefs.staffId }
        val resolvedName = me.user.name.ifBlank { currentPrefs.fullName }
        val resolvedEmail = me.user.email.ifBlank { currentPrefs.workEmail }

        prefsRepository.applyAuthenticatedUser(
            staffId = resolvedStaffId,
            fullName = resolvedName,
            workEmail = resolvedEmail,
            organizationId = activeOrg?.id ?: me.activeOrganizationId,
            organizationName = activeOrg?.name,
            organizationRole = activeOrg?.role,
            keepSignedIn = keepSignedIn
        )

        val supervisorPrivileged = activeOrg?.role?.lowercase()
            ?.let { it in setOf("owner", "admin", "manager", "supervisor") }
            ?: currentPrefs.isSupervisorMode

        ScaceTelemetry.setUserContext(resolvedStaffId, currentPrefs.defaultBranchCode, supervisorPrivileged)
        ScaceTelemetry.recordBreadcrumb(
            category = "auth",
            message = "Authenticated via $method",
            data = mapOf("org_id" to (activeOrg?.id ?: "none"))
        )
        ScaceAnalytics.identifyUser(
            staffId = resolvedStaffId,
            branchCode = currentPrefs.defaultBranchCode,
            fullName = resolvedName,
            workEmail = resolvedEmail,
            isSupervisor = supervisorPrivileged
        )
        if (trackSignInEvent) {
            ScaceAnalytics.trackFeature(
                eventName = "auth_sign_in",
                properties = mapOf(
                    "method" to method,
                    "keep_signed_in" to keepSignedIn,
                    "org_id" to (activeOrg?.id ?: "none")
                )
            )
        }
        viewModelScope.launch(telemetryExceptionHandler) {
            syncWorkspaceFromServer(showBannerOnSuccess = false)
        }
    }

    private suspend fun refreshWorkspaceAndShiftsOnly() {
        val (workspaceRes, shiftsRes, swapsRes) = coroutineScope {
            val w = async { authCoordinator.fetchShiftWorkspace() }
            val s = async { authCoordinator.listWorkShifts() }
            val sw = async { authCoordinator.listShiftSwaps() }
            Triple(w.await(), s.await(), sw.await())
        }
        val workspace = (workspaceRes as? ApiCallResult.Success)?.data
        if (workspace != null) {
            _shiftWorkspace.value = workspace
            _attendancePolicy.value = workspace.policy
        }
        val shiftsList = (shiftsRes as? ApiCallResult.Success)?.data.orEmpty()
        if (workspace != null || shiftsRes is ApiCallResult.Success) {
            repository.reconcileWorkspaceAndShifts(workspace, shiftsList)
        }
        if (swapsRes is ApiCallResult.Success) {
            repository.reconcileShiftSwaps(swapsRes.data)
        }
        if (workspace?.shiftWorkItems?.isNotEmpty() == true) {
            val itemsRes = authCoordinator.listWorkItems(myQueueOnly = false)
            val allItems = (itemsRes as? ApiCallResult.Success)?.data.orEmpty()
            repository.reconcileWorkItems(allItems, workspace.shiftWorkItems)
        }
    }

    private suspend fun refreshWorkItemsOnly() {
        val (itemsRes, workspaceRes) = coroutineScope {
            val i = async { authCoordinator.listWorkItems(myQueueOnly = false) }
            val w = async { authCoordinator.fetchShiftWorkspace() }
            i.await() to w.await()
        }
        val workspace = (workspaceRes as? ApiCallResult.Success)?.data
        if (workspace != null) {
            _shiftWorkspace.value = workspace
        }
        if (itemsRes is ApiCallResult.Success || workspace != null) {
            val allItems = (itemsRes as? ApiCallResult.Success)?.data.orEmpty()
            repository.reconcileWorkItems(allItems, workspace?.shiftWorkItems.orEmpty())
        }
    }

    private suspend fun syncWorkspaceFromServer(showBannerOnSuccess: Boolean = false) {
        val currentSession = authCoordinator.getValidBearerSession() ?: return
        _isWorkspaceSyncing.value = true
        try {
            coroutineScope {
                val staffMeDeferred = async { authCoordinator.fetchStaffMe() }
                val staffDirDeferred = async { authCoordinator.listStaff() }
                val devicesDeferred = async { authCoordinator.listDevices() }
                val locationsDeferred = async { authCoordinator.listLocations() }
                val workspaceDeferred = async { authCoordinator.fetchShiftWorkspace() }
                val shiftsDeferred = async { authCoordinator.listWorkShifts() }
                val swapsDeferred = async { authCoordinator.listShiftSwaps() }
                val handoversDeferred = async { authCoordinator.listShiftHandovers() }
                val attendanceDeferred = async { authCoordinator.listAttendanceLogs() }
                val workItemsDeferred = async { authCoordinator.listWorkItems(myQueueOnly = false) }
                val myTimeOffDeferred = async { authCoordinator.listMyTimeOff() }
                val ordersDeferred = async { authCoordinator.listOrders() }
                val receiptsDeferred = async { authCoordinator.listReceipts() }
                val orgOverviewDeferred = async { authCoordinator.getCurrentOrganization() }
                val sessionsDeferred = async { authCoordinator.listAuthSessions() }
                val invitationsDeferred = async { authCoordinator.listMyInvitations() }
                val notificationsDeferred = async { authCoordinator.listNotifications(limit = 50) }
                val salesSummaryDeferred = async { authCoordinator.fetchSalesSummary(period = _selectedSalesPeriod.value) }

                val staffMeRes = staffMeDeferred.await()
                val staffDirRes = staffDirDeferred.await()
                val devicesRes = devicesDeferred.await()
                val locationsRes = locationsDeferred.await()
                val workspaceRes = workspaceDeferred.await()
                val shiftsRes = shiftsDeferred.await()
                val swapsRes = swapsDeferred.await()
                val handoversRes = handoversDeferred.await()
                val attendanceRes = attendanceDeferred.await()
                val workItemsRes = workItemsDeferred.await()
                val myTimeOffRes = myTimeOffDeferred.await()
                val ordersRes = ordersDeferred.await()
                val receiptsRes = receiptsDeferred.await()
                val orgOverviewRes = orgOverviewDeferred.await()
                val sessionsRes = sessionsDeferred.await()
                val invitationsRes = invitationsDeferred.await()
                val notificationsRes = notificationsDeferred.await()
                val salesSummaryRes = salesSummaryDeferred.await()

                val workspace = (workspaceRes as? ApiCallResult.Success)?.data
                if (workspace != null) {
                    _shiftWorkspace.value = workspace
                    _attendancePolicy.value = workspace.policy
                }
                if (salesSummaryRes is ApiCallResult.Success) {
                    _salesSummary.value = salesSummaryRes.data
                }

                if (orgOverviewRes is ApiCallResult.Success) {
                    prefsRepository.applyOrgSettings(
                        currency = orgOverviewRes.data.defaultCurrency,
                        timezone = orgOverviewRes.data.timezone
                    )
                }

                val staffProfile = (staffMeRes as? ApiCallResult.Success)?.data ?: workspace?.staff
                if (staffProfile != null) {
                    val prefs = prefsRepository.preferencesFlow.first()
                    prefsRepository.updateAccountDetails(
                        fullName = staffProfile.displayName.ifBlank { prefs.fullName },
                        workEmail = staffProfile.workEmail.ifBlank { prefs.workEmail },
                        phone = staffProfile.phone.ifBlank { prefs.phoneNumber },
                        emergency = prefs.emergencyContact,
                        newPin = null
                    )
                }

                val staffDirList = (staffDirRes as? ApiCallResult.Success)?.data.orEmpty()
                if (staffDirRes is ApiCallResult.Success) {
                    repository.reconcileStaffDirectory(staffDirList)
                }
                if (devicesRes is ApiCallResult.Success) {
                    _availableDevices.value = devicesRes.data
                }
                val shiftsList = (shiftsRes as? ApiCallResult.Success)?.data.orEmpty()
                if (workspace != null || shiftsRes is ApiCallResult.Success) {
                    repository.reconcileWorkspaceAndShifts(workspace, shiftsList)
                }
                val swapsList = (swapsRes as? ApiCallResult.Success)?.data.orEmpty()
                val updatedSwaps = if (swapsRes is ApiCallResult.Success) {
                    repository.reconcileShiftSwaps(swapsList)
                } else {
                    emptyList()
                }
                val newTasks = if (workItemsRes is ApiCallResult.Success || workspace != null) {
                    val workItemsList = (workItemsRes as? ApiCallResult.Success)?.data.orEmpty()
                    repository.reconcileWorkItems(workItemsList, workspace?.shiftWorkItems.orEmpty())
                } else {
                    emptyList()
                }
                val updatedLeaves = if (myTimeOffRes is ApiCallResult.Success) {
                    repository.reconcileTimeOffRequests(myTimeOffRes.data)
                } else {
                    emptyList()
                }
                if (ordersRes is ApiCallResult.Success || receiptsRes is ApiCallResult.Success) {
                    val ordersList = (ordersRes as? ApiCallResult.Success)?.data.orEmpty()
                    val receiptsList = (receiptsRes as? ApiCallResult.Success)?.data.orEmpty()
                    repository.reconcileOrdersAndReceipts(ordersList, receiptsList)
                }
                val attendanceList = (attendanceRes as? ApiCallResult.Success)?.data.orEmpty()
                if (locationsRes is ApiCallResult.Success) {
                    val currentSales = repository.sales.first()
                    repository.reconcileLocations(
                        locations = locationsRes.data,
                        salesSnapshot = currentSales,
                        staffList = staffDirList,
                        shiftsList = shiftsList,
                        attendanceList = attendanceList
                    )
                    val staffLocId = staffProfile?.locationId
                    val prefs = prefsRepository.preferencesFlow.first()
                    if (prefs.defaultBranchCode.isBlank()) {
                        val matchedLoc = locationsRes.data.firstOrNull { it.id == staffLocId }
                            ?: locationsRes.data.firstOrNull { it.isDefault }
                            ?: locationsRes.data.firstOrNull()
                        if (matchedLoc != null) {
                            prefsRepository.setDefaultBranch(matchedLoc.code.ifBlank { matchedLoc.id.take(8) }, prefs.autoSwitchGeofence)
                        }
                    }
                }
                if (sessionsRes is ApiCallResult.Success) {
                    repository.reconcileSessions(sessionsRes.data, currentSession.bearerToken)
                }
                val handoversList = (handoversRes as? ApiCallResult.Success)?.data ?: workspace?.incomingHandovers.orEmpty()
                val invitationsList = (invitationsRes as? ApiCallResult.Success)?.data.orEmpty()
                val staffNotificationsList = (notificationsRes as? ApiCallResult.Success)?.data?.items.orEmpty()
                val newlyArrivedServerNotifs = repository.reconcileNotificationsFromServer(
                    invitations = invitationsList,
                    outboxEvents = emptyList(),
                    handovers = handoversList,
                    swaps = swapsList,
                    myStaffId = staffProfile?.id,
                    staffNotifications = staffNotificationsList
                )
                syncFcmPushToken()

                val latestPrefs = prefsRepository.preferencesFlow.first()
                dispatchSyncedNotifications(
                    prefs = latestPrefs,
                    myStaffId = staffProfile?.id,
                    newlyArrivedServerNotifs = newlyArrivedServerNotifs,
                    newTasks = newTasks,
                    updatedLeaves = updatedLeaves,
                    updatedSwaps = updatedSwaps
                )
                hasSyncedWorkItemsOnce = true
            }
            syncApprovalsInternal(showBannerOnSuccess = false)
            lastWorkspaceSyncTimeMs = System.currentTimeMillis()
            if (showBannerOnSuccess) {
                _bannerMessage.value = "Workspace synced with Scace."
            }
        } finally {
            _isWorkspaceSyncing.value = false
        }
    }

    private suspend fun dispatchSyncedNotifications(
        prefs: UserPreferences,
        myStaffId: String?,
        newlyArrivedServerNotifs: List<NotificationEntity>,
        newTasks: List<TaskEntity>,
        updatedLeaves: List<LeaveRequestEntity>,
        updatedSwaps: List<ShiftSwapRequestEntity>
    ) {
        // 1. Server inbox alerts (invitations, incoming swaps, handovers, outbox events)
        newlyArrivedServerNotifs.take(6).forEach { notif ->
            val (channel, enabled) = when {
                notif.id.startsWith("INV-") -> NotificationHelper.CHANNEL_APPROVALS to (prefs.swapLeaveUpdates || prefs.shiftReminders)
                notif.id.startsWith("SWP-") -> NotificationHelper.CHANNEL_APPROVALS to prefs.swapLeaveUpdates
                notif.id.startsWith("HND-") -> NotificationHelper.CHANNEL_SHIFTS to prefs.shiftReminders
                notif.filterBucket == "Shifts" -> NotificationHelper.CHANNEL_SHIFTS to prefs.shiftReminders
                else -> NotificationHelper.CHANNEL_TASKS to prefs.taskAssignments
            }
            if (enabled) {
                dispatchOsNotification(
                    dedupeKey = notif.id,
                    channelId = channel,
                    title = notif.title,
                    body = notif.body,
                    targetNotificationId = notif.id,
                    targetType = notif.targetType,
                    referenceId = notif.referenceId
                )
            }
        }

        // 2. Newly assigned work items / high-priority tasks
        val relevantTasks = newTasks.filter { task ->
            val assignedToMe = myStaffId.isNullOrBlank() ||
                task.assignedStaffId.isNullOrBlank() ||
                task.assignedStaffId == myStaffId
            assignedToMe && (hasSyncedWorkItemsOnce || task.priority == "High Priority" || task.isDueToday)
        }
        relevantTasks.take(5).forEach { task ->
            val notifId = "NTF-TSK-${task.id}"
            val notif = NotificationEntity(
                id = notifId,
                category = if (task.priority == "High Priority") "High Priority" else "Task",
                filterBucket = "Tasks",
                title = "Task Assigned: ${task.title}",
                body = "${task.stationArea}${if (task.dueTime.isNotBlank()) " · Due ${task.dueTime}" else ""}",
                fullMessage = task.description.ifBlank { "Assigned task ${task.itemNumber.ifBlank { task.id }} (${task.priority})." },
                timeAgo = "Just now",
                timestampFull = "Today · Just now",
                referenceId = task.id,
                referenceStation = task.stationArea,
                requestedBy = task.assignedBy.ifBlank { "Supervisor" },
                coveringStaff = task.assignee,
                isUnread = true,
                isToday = true,
                targetType = "TASK"
            )
            val inserted = repository.insertNotificationIfAbsent(notif)
            if (inserted && prefs.taskAssignments) {
                dispatchOsNotification(
                    dedupeKey = notifId,
                    channelId = NotificationHelper.CHANNEL_TASKS,
                    title = notif.title,
                    body = notif.body,
                    targetNotificationId = notifId,
                    targetType = "TASK",
                    referenceId = task.id
                )
            }
        }

        // 3. Remote Leave & Swap approval decisions
        updatedLeaves.forEach { leave ->
            val notifId = "NTF-LV-${leave.id}-${leave.status}"
            val notif = NotificationEntity(
                id = notifId,
                category = "Approval",
                filterBucket = "Shifts",
                title = "${leave.leaveType} ${leave.status}",
                body = "${leave.dateRange} (${leave.daysCount}d) was ${leave.status.lowercase()}.",
                fullMessage = "${leave.leaveType} (${leave.dateRange}) status updated to ${leave.status}.${leave.decisionNote?.let { " Note: $it" }.orEmpty()}",
                timeAgo = "Just now",
                timestampFull = "Today · Just now",
                referenceId = leave.id,
                referenceStation = "Leave Request",
                requestedBy = "Supervisor",
                coveringStaff = prefs.fullName,
                isUnread = true,
                isToday = true,
                targetType = "NONE"
            )
            val inserted = repository.insertNotificationIfAbsent(notif)
            if (inserted && prefs.swapLeaveUpdates) {
                dispatchOsNotification(
                    dedupeKey = notifId,
                    channelId = NotificationHelper.CHANNEL_APPROVALS,
                    title = notif.title,
                    body = notif.body,
                    targetNotificationId = notifId,
                    targetType = "NONE",
                    referenceId = leave.id
                )
            }
        }

        updatedSwaps.forEach { swap ->
            val key = swap.serverId.ifBlank { swap.shiftId }
            val notifId = "NTF-SWP-${key}-${swap.status}"
            val notif = NotificationEntity(
                id = notifId,
                category = "Shift Swap",
                filterBucket = "Shifts",
                title = "Shift Swap ${swap.status}",
                body = "${swap.shiftNumber.ifBlank { swap.shiftId }} swap with ${swap.targetTeammate} was ${swap.status.lowercase()}.",
                fullMessage = "Shift swap for ${swap.shiftNumber.ifBlank { swap.shiftId }} was ${swap.status.lowercase()}.",
                timeAgo = "Just now",
                timestampFull = "Today · Just now",
                referenceId = swap.shiftId,
                referenceStation = swap.shiftNumber.ifBlank { swap.shiftId },
                requestedBy = swap.requesterName.ifBlank { "Supervisor" },
                coveringStaff = swap.targetTeammate,
                isUnread = true,
                isToday = true,
                targetType = "SHIFT"
            )
            val inserted = repository.insertNotificationIfAbsent(notif)
            if (inserted && prefs.swapLeaveUpdates) {
                dispatchOsNotification(
                    dedupeKey = notifId,
                    channelId = NotificationHelper.CHANNEL_APPROVALS,
                    title = notif.title,
                    body = notif.body,
                    targetNotificationId = notifId,
                    targetType = "SHIFT",
                    referenceId = swap.shiftId
                )
            }
        }

        // 4. Upcoming shift reminders (within 30 mins before shift start)
        checkUpcomingShiftReminders(prefs)
    }

    private suspend fun checkUpcomingShiftReminders(prefs: UserPreferences) {
        val nowMs = System.currentTimeMillis()
        val thirtyMinutesMs = 30 * 60_000L
        val currentShifts = repository.shifts.first()
        currentShifts.forEach { shift ->
            if (!shift.isCurrentActive && shift.status in setOf("Confirmed", "Scheduled")) {
                val startMs = ScaceRepository.parseIsoDate(shift.startAtIso)?.time ?: return@forEach
                val diffMs = startMs - nowMs
                if (diffMs in 1..thirtyMinutesMs) {
                    val minsUntil = ((diffMs + 59_999L) / 60_000L).coerceAtLeast(1L)
                    val notifId = "NTF-REM-${shift.id}"
                    val notif = NotificationEntity(
                        id = notifId,
                        category = "Shift Reminder",
                        filterBucket = "Shifts",
                        title = "Shift Starting Soon",
                        body = "${shift.title} · ${shift.station} starts in $minsUntil min.",
                        fullMessage = "Your scheduled shift ${shift.title} (${shift.timeRange}) at ${shift.station} starts in approximately $minsUntil minute(s).",
                        timeAgo = "In ${minsUntil}m",
                        timestampFull = "Today · ${shift.timeRange}",
                        referenceId = shift.id,
                        referenceStation = shift.station,
                        requestedBy = shift.supervisor.ifBlank { "Schedule" },
                        coveringStaff = prefs.fullName,
                        isUnread = true,
                        isToday = true,
                        targetType = "SHIFT"
                    )
                    val inserted = repository.insertNotificationIfAbsent(notif)
                    if (inserted && prefs.shiftReminders) {
                        dispatchOsNotification(
                            dedupeKey = notifId,
                            channelId = NotificationHelper.CHANNEL_SHIFTS,
                            title = notif.title,
                            body = notif.body,
                            targetNotificationId = notifId,
                            targetType = "SHIFT",
                            referenceId = shift.id
                        )
                    }
                }
            }
        }
    }

    private fun dispatchOsNotification(
        dedupeKey: String,
        channelId: String,
        title: String,
        body: String,
        targetNotificationId: String? = null,
        targetType: String? = null,
        referenceId: String? = null
    ) {
        if (!deliveredOsNotificationIds.add(dedupeKey)) return
        NotificationHelper.showNotification(
            context = getApplication(),
            channelId = channelId,
            title = title,
            body = body,
            notificationId = NotificationHelper.stableNotificationId(dedupeKey),
            targetNotificationId = targetNotificationId,
            targetType = targetType,
            referenceId = referenceId
        )
    }

    // ==========================================
    // Full Scheduling, Holidays & Timesheets Actions
    // ==========================================

    fun loadSchedulingExtras() {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            coroutineScope {
                val templatesJob = async { authCoordinator.listShiftTemplates() }
                val holidaysJob = async { authCoordinator.listHolidays() }
                val periodsJob = async { authCoordinator.listTimesheetPeriods() }
                val exceptionsJob = async { authCoordinator.listAttendanceExceptions() }

                (templatesJob.await() as? ApiCallResult.Success)?.let { _shiftTemplates.value = it.data }
                (holidaysJob.await() as? ApiCallResult.Success)?.let { _holidays.value = it.data }
                (periodsJob.await() as? ApiCallResult.Success)?.let { _timesheetPeriods.value = it.data }
                (exceptionsJob.await() as? ApiCallResult.Success)?.let { _attendanceExceptions.value = it.data }
            }
        }
    }

    fun createShiftTemplate(
        name: String,
        startTime: String,
        endTime: String,
        breakMinutes: Int,
        requiredSkills: List<String> = emptyList()
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.createShiftTemplate(name, startTime, endTime, breakMinutes, null, requiredSkills)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Shift template '$name' created."
                    loadSchedulingExtras()
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun createWorkShift(
        title: String,
        staffId: String?,
        locationId: String?,
        startAtIso: String,
        endAtIso: String,
        breakMinutes: Int = 30,
        notes: String? = null,
        publish: Boolean = false
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.createWorkShift(title.ifBlank { null }, staffId, locationId, startAtIso, endAtIso, breakMinutes, notes, publish)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = if (publish) "Shift created and published." else "Draft shift created."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun generateRosterFromTemplate(
        from: String,
        to: String,
        templateId: String?,
        openSlotsPerDay: Int,
        publishImmediately: Boolean
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.generateRoster(from, to, templateId, null, openSlotsPerDay, publishImmediately)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Generated ${res.data} shift(s)."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun publishDraftShifts(from: String? = null, to: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.publishShifts(from, to)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Published ${res.data} shift(s)."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun reassignShift(shiftId: String, targetStaffId: String?, allowOverride: Boolean = false) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.reassignShift(shiftId, targetStaffId, null, allowOverride, allowOverride, allowOverride)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Shift assignment updated."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun cancelShift(shiftId: String, reason: String?) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.cancelShift(shiftId, reason)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Shift cancelled."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun reviewShiftSwap(swapId: String, approve: Boolean, note: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.reviewShiftSwap(swapId, approve, note)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = if (approve) "Shift swap approved." else "Shift swap declined."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun createHoliday(name: String, date: String, isRecurringAnnual: Boolean, isHalfDay: Boolean) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.createHoliday(name, date, isRecurringAnnual, isHalfDay)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Holiday '$name' added."
                    loadSchedulingExtras()
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun deleteHoliday(holidayId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.deleteHoliday(holidayId)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Holiday removed."
                    loadSchedulingExtras()
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun createTimesheetPeriod(name: String, fromDate: String, toDate: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.createTimesheetPeriod(name, fromDate, toDate)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Timesheet period '$name' created."
                    loadSchedulingExtras()
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun transitionTimesheetPeriod(periodId: String, action: String, reason: String? = null) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.transitionTimesheetPeriod(periodId, action, reason)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Timesheet period ${action}ed."
                    loadSchedulingExtras()
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    // ==========================================
    // Tasks: Dependencies, Comments, Manual Time, Bulk & Workload Actions
    // ==========================================

    fun loadTaskMeta(taskId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            when (val res = authCoordinator.fetchWorkItemMeta(taskId)) {
                is ApiCallResult.Success -> {
                    _taskDependencies.value = _taskDependencies.value + (taskId to res.data.first)
                    _taskComments.value = _taskComments.value + (taskId to res.data.second)
                }
                else -> Unit
            }
        }
    }

    fun assignTask(taskId: String, staffId: String?) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.assignWorkItem(taskId, staffId)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Task assignee updated."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun bulkAssignTasks(taskIds: List<String>, staffId: String?) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            var success = 0
            taskIds.forEach { id ->
                if (authCoordinator.assignWorkItem(id, staffId) is ApiCallResult.Success) success++
            }
            _bannerMessage.value = "Assigned $success of ${taskIds.size} task(s)."
            syncWorkspaceFromServer(showBannerOnSuccess = false)
        }
    }

    fun bulkUpdateTaskStatus(taskIds: List<String>, status: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            var success = 0
            taskIds.forEach { id ->
                if (authCoordinator.updateWorkItemStatus(id, status) is ApiCallResult.Success) success++
            }
            _bannerMessage.value = "Updated $success of ${taskIds.size} task(s)."
            syncWorkspaceFromServer(showBannerOnSuccess = false)
        }
    }

    fun addTaskDependency(taskId: String, dependsOnTaskId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.addWorkItemDependency(taskId, dependsOnTaskId)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Prerequisite task linked."
                    loadTaskMeta(taskId)
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun removeTaskDependency(taskId: String, dependsOnTaskId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.removeWorkItemDependency(taskId, dependsOnTaskId)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Prerequisite removed."
                    loadTaskMeta(taskId)
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun logManualTaskTime(taskId: String, durationMinutes: Int, notes: String?) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.logWorkItemManualTime(taskId, durationMinutes, notes)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Logged ${durationMinutes}m."
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun addTaskComment(taskId: String, body: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.addWorkItemComment(taskId, body)) {
                is ApiCallResult.Success -> loadTaskMeta(taskId)
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    fun loadWorkloadBoard() {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (authCoordinator.getValidBearerSession() == null) return@launch
            when (val res = authCoordinator.fetchWorkloadBoard()) {
                is ApiCallResult.Success -> _workloadBoard.value = res.data
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                else -> Unit
            }
        }
    }

    fun assignBalancedWorkload(
        workItemIds: List<String>,
        preferredStaffId: String?,
        overrideCapacity: Boolean = false,
        overrideReason: String? = null
    ) {
        viewModelScope.launch(telemetryExceptionHandler) {
            if (!requireActiveSession()) return@launch
            when (val res = authCoordinator.assignBalancedWorkload(workItemIds, preferredStaffId, overrideCapacity, overrideReason)) {
                is ApiCallResult.Success -> {
                    _bannerMessage.value = "Workload balanced for ${workItemIds.size} task(s)."
                    loadWorkloadBoard()
                    syncWorkspaceFromServer(showBannerOnSuccess = false)
                }
                is ApiCallResult.Error -> _bannerMessage.value = res.message
                is ApiCallResult.Unauthorized -> _bannerMessage.value = res.message
            }
        }
    }

    class Factory(private val application: Application) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            val db = ScaceDatabase.getInstance(application)
            val repo = ScaceRepository(db)
            val prefs = UserPreferencesRepository(application)
            val coordinator = ScaceAuthCoordinator(
                api = ScaceAuthApi(),
                tokenStore = EncryptedTokenStore(application)
            )
            return ScaceViewModel(application, repo, prefs, coordinator) as T
        }
    }
}
