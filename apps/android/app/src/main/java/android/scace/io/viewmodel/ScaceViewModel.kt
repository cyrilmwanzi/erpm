package android.scace.io.viewmodel

import android.app.Application
import android.content.Context
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import android.scace.io.auth.ApiCallResult
import android.scace.io.auth.AuthUiState
import android.scace.io.auth.EmailOtpPurpose
import android.scace.io.auth.EncryptedTokenStore
import android.scace.io.auth.MeProfileResult
import android.scace.io.auth.OAuthCallbackBus
import android.scace.io.auth.OAuthPkceHelper
import android.scace.io.auth.OtpActionResult
import android.scace.io.auth.ScaceAuthApi
import android.scace.io.auth.ScaceAuthCoordinator
import android.scace.io.auth.ServerPasskeyRecord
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
import android.scace.io.data.local.TaskChecklistItemEntity
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.data.preferences.UserPreferencesRepository
import android.scace.io.data.repository.ScaceRepository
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
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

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

    val passkeys: StateFlow<List<PasskeyEntity>> = repository.passkeys
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _geofenceStatus = MutableStateFlow<GeofenceCheckResult?>(null)
    val geofenceStatus: StateFlow<GeofenceCheckResult?> = _geofenceStatus.asStateFlow()

    private val _bannerMessage = MutableStateFlow<String?>(null)
    val bannerMessage: StateFlow<String?> = _bannerMessage.asStateFlow()

    private val _isPasskeyBusy = MutableStateFlow(false)
    val isPasskeyBusy: StateFlow<Boolean> = _isPasskeyBusy.asStateFlow()

    private val _isApprovalsSyncing = MutableStateFlow(false)
    val isApprovalsSyncing: StateFlow<Boolean> = _isApprovalsSyncing.asStateFlow()

    val canManageApprovals: StateFlow<Boolean> = combine(preferences, authState) { prefs, auth ->
        isAdminAuthorized(prefs, auth)
    }.stateIn(
        viewModelScope,
        SharingStarted.Eagerly,
        isAdminAuthorized(preferences.value, authState.value)
    )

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
            val prefs = prefsRepository.preferencesFlow.first()
            if (prefs.isMockMode) {
                authCoordinator.setMockMode(true)
            }
            val restored = authCoordinator.restoreSessionOnLaunch()
            if (restored != null) {
                syncAuthenticatedProfile(
                    me = restored,
                    method = "session_restore",
                    keepSignedIn = true,
                    trackSignInEvent = false
                )
            } else if (prefs.isLoggedIn) {
                prefsRepository.setLoggedIn(loggedIn = false, keepSignedIn = false)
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

    fun setMockMode(enabled: Boolean) {
        authCoordinator.setMockMode(enabled)
        viewModelScope.launch(telemetryExceptionHandler) {
            prefsRepository.setMockMode(enabled)
            ScaceAnalytics.trackFeature("auth_mock_mode_toggled", mapOf("enabled" to enabled))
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

    fun signOut() {
        viewModelScope.launch(telemetryExceptionHandler) {
            authCoordinator.signOut()
            prefsRepository.setLoggedIn(loggedIn = false, keepSignedIn = false)
            ScaceTelemetry.recordBreadcrumb("auth", "User signed out")
            ScaceTelemetry.clearUserContext()
            ScaceAnalytics.trackFeature("auth_sign_out")
            ScaceAnalytics.resetUser()
        }
    }

    fun switchOrganization(organizationId: String) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val result = authCoordinator.switchActiveOrganization(organizationId)
            result.onSuccess { me ->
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

    fun toggleBreak(shift: ShiftEntity) {
        viewModelScope.launch {
            val isBreaking = shift.status == "On Break"
            val newStatus = if (isBreaking) "On Duty" else "On Break"
            repository.updateShiftStatus(shift, newStatus, isActive = true)
            ScaceAnalytics.trackFeature(
                "shift_break_toggled",
                mapOf("shift_id" to shift.id, "station" to shift.station, "new_status" to newStatus)
            )
            if (preferences.value.shiftReminders) {
                NotificationHelper.showNotification(
                    getApplication(),
                    NotificationHelper.CHANNEL_SHIFTS,
                    if (isBreaking) "Break Ended" else "Break Started",
                    "${shift.id} · ${shift.station} is now $newStatus."
                )
            }
        }
    }

    fun toggleClockInOut(shift: ShiftEntity, qrVerified: Boolean = false) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val isClockedIn = shift.isCurrentActive
            val newStatus = if (isClockedIn) "Completed" else "On Duty"
            repository.updateShiftStatus(shift, newStatus, isActive = !isClockedIn)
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
            val msg = if (isClockedIn) {
                "Clocked out of ${shift.id} (${shift.station})."
            } else if (qrVerified) {
                "QR & GPS verified clock-in for ${shift.id}."
            } else {
                "Clocked into ${shift.id} (${shift.station})."
            }
            repository.addClockNotification(
                title = if (isClockedIn) "Shift Clock-Out Recorded" else "Shift Clock-In Verified",
                body = msg
            )
            if (preferences.value.shiftReminders) {
                NotificationHelper.showNotification(
                    getApplication(),
                    NotificationHelper.CHANNEL_SHIFTS,
                    if (isClockedIn) "Clocked Out" else "Clocked In",
                    msg
                )
            }
            _bannerMessage.value = msg
        }
    }

    fun verifyLocationGeofence(autoSelectBranch: Boolean = false) {
        viewModelScope.launch(telemetryExceptionHandler) {
            val currentBranches = branches.value.ifEmpty { repository.branches.first() }
            val result = LocationHelper.checkNearestBranch(getApplication(), currentBranches)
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

    fun toggleTaskCompletion(task: TaskEntity, completed: Boolean) {
        viewModelScope.launch {
            repository.toggleTaskCompletion(task, completed)
            ScaceAnalytics.trackFeature(
                eventName = "task_toggled",
                properties = mapOf(
                    "task_id" to task.id,
                    "completed" to completed,
                    "priority" to task.priority
                )
            )
            if (completed && preferences.value.taskAssignments) {
                NotificationHelper.showNotification(
                    getApplication(),
                    NotificationHelper.CHANNEL_TASKS,
                    "Task Completed",
                    "${task.id}: ${task.title}"
                )
            }
        }
    }

    fun attachTaskProof(task: TaskEntity, uri: Uri?) {
        viewModelScope.launch {
            val uriStr = uri?.toString() ?: "verified_camera_capture"
            repository.attachTaskPhotoProof(task, uriStr)
            ScaceAnalytics.trackFeature(
                eventName = "task_photo_proof_attached",
                properties = mapOf("task_id" to task.id, "has_uri" to (uri != null))
            )
            _bannerMessage.value = "QA photo proof attached to ${task.id}."
        }
    }

    fun toggleChecklistItem(item: TaskChecklistItemEntity) {
        viewModelScope.launch {
            repository.toggleChecklistItem(item)
            ScaceAnalytics.trackFeature(
                eventName = "task_checklist_step_toggled",
                properties = mapOf("task_id" to item.taskId, "completed" to !item.isDone)
            )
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
        steps: List<String>
    ) {
        viewModelScope.launch {
            repository.createTask(
                title = title,
                priority = priority,
                instructions = instructions,
                assignee = assignee,
                stationArea = stationArea,
                linkedShiftId = linkedShiftId,
                dueDate = dueDate,
                dueTime = dueTime,
                steps = steps
            )
            ScaceAnalytics.trackFeature(
                eventName = "task_created",
                properties = mapOf(
                    "priority" to priority,
                    "station" to stationArea,
                    "step_count" to steps.size
                )
            )
            if (preferences.value.taskAssignments) {
                NotificationHelper.showNotification(
                    getApplication(),
                    NotificationHelper.CHANNEL_TASKS,
                    "New Task Assigned",
                    "$title assigned to $assignee ($dueTime)"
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

    fun submitLeaveRequest(leaveType: String, startDate: String, endDate: String) {
        viewModelScope.launch {
            val prefs = prefsRepository.preferencesFlow.first()
            val orgId = authState.value.activeOrganizationId ?: prefs.activeOrganizationId
            repository.submitLeaveRequest(
                leaveType = leaveType,
                startDate = startDate,
                endDate = endDate,
                requestedBy = prefs.fullName,
                organizationId = orgId
            )
            ScaceAnalytics.trackFeature(
                eventName = "leave_request_submitted",
                properties = mapOf("leave_type" to leaveType)
            )
            if (prefs.swapLeaveUpdates) {
                NotificationHelper.showNotification(
                    getApplication(),
                    NotificationHelper.CHANNEL_APPROVALS,
                    "Leave Request Submitted",
                    "$leaveType ($startDate – $endDate) sent for supervisor approval."
                )
            }
            _bannerMessage.value = "Leave request submitted."
        }
    }

    fun submitShiftSwap(shiftId: String, mode: String, teammate: String, reason: String) {
        viewModelScope.launch {
            val prefs = prefsRepository.preferencesFlow.first()
            val orgId = authState.value.activeOrganizationId ?: prefs.activeOrganizationId
            repository.submitShiftSwap(
                shiftId = shiftId,
                mode = mode,
                teammate = teammate,
                reason = reason,
                requestedBy = prefs.fullName,
                organizationId = orgId
            )
            ScaceAnalytics.trackFeature(
                eventName = "shift_swap_submitted",
                properties = mapOf("shift_id" to shiftId, "mode" to mode)
            )
            if (prefs.swapLeaveUpdates) {
                NotificationHelper.showNotification(
                    getApplication(),
                    NotificationHelper.CHANNEL_APPROVALS,
                    "Shift Swap Sent",
                    "$shiftId swap request submitted."
                )
            }
            _bannerMessage.value = "Swap request sent."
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

        val updated = repository.decideApprovalsBulk(
            approvals = targets,
            decision = decision,
            reviewedBy = reviewerName,
            decisionNote = note,
            syncState = "PENDING_SYNC",
            onlyPending = onlyPending
        )
        if (updated.isEmpty()) {
            _bannerMessage.value = "No pending requests to update."
            return
        }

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

        if (prefs.swapLeaveUpdates) {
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
            NotificationHelper.showNotification(
                getApplication(),
                NotificationHelper.CHANNEL_APPROVALS,
                notifTitle,
                notifBody
            )
        }

        val hasSession = authCoordinator.getValidBearerSession() != null
        if (hasSession) {
            val syncResult = if (updated.size == 1) {
                when (val res = authCoordinator.syncSingleApprovalDecision(
                    approvalId = updated.first().id,
                    decision = decision,
                    note = note,
                    reviewedBy = reviewerName
                )) {
                    is ApiCallResult.Success -> ApiCallResult.Success(Unit)
                    is ApiCallResult.Unauthorized -> res
                    is ApiCallResult.Error -> res
                }
            } else {
                when (val res = authCoordinator.syncBulkApprovalDecisions(
                    approvalIds = updated.map { it.id },
                    decision = decision,
                    note = note,
                    reviewedBy = reviewerName
                )) {
                    is ApiCallResult.Success -> ApiCallResult.Success(Unit)
                    is ApiCallResult.Unauthorized -> res
                    is ApiCallResult.Error -> res
                }
            }

            when (syncResult) {
                is ApiCallResult.Success -> {
                    repository.markApprovalsSynced(updated.map { it.id })
                    _bannerMessage.value = if (updated.size == 1) {
                        "${updated.first().title} $decision."
                    } else {
                        "${updated.size} requests $decision & synced."
                    }
                }
                is ApiCallResult.Error -> {
                    _bannerMessage.value = if (syncResult.statusCode == 403) {
                        "Server denied: admin permissions required."
                    } else {
                        "${updated.size} request(s) $decision (saved locally, queued for sync)."
                    }
                }
                is ApiCallResult.Unauthorized -> {
                    _bannerMessage.value = "${updated.size} request(s) $decision (saved locally, queued for sync)."
                }
            }
        } else {
            _bannerMessage.value = if (updated.size == 1) {
                "${updated.first().title} $decision."
            } else {
                "${updated.size} requests $decision."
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
                        val res = authCoordinator.syncBulkApprovalDecisions(
                            approvalIds = items.map { it.id },
                            decision = decision,
                            note = note,
                            reviewedBy = reviewer
                        )
                        if (res is ApiCallResult.Success) {
                            repository.markApprovalsSynced(items.map { it.id })
                        }
                    }
            }

            when (val remoteRes = authCoordinator.syncFetchApprovals()) {
                is ApiCallResult.Success -> {
                    val orgId = authState.value.activeOrganizationId ?: preferences.value.activeOrganizationId
                    repository.reconcileRemoteApprovals(remoteRes.data, orgId)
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

    fun toggleBranchRegister(branch: BranchEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            repository.toggleBranchRegister(branch)
            ScaceTelemetry.recordBreadcrumb(
                category = "admin",
                message = "Branch register toggled for ${branch.code}",
                data = mapOf("previously_paused" to branch.isPaused)
            )
            ScaceAnalytics.trackFeature(
                eventName = "branch_register_toggled",
                properties = mapOf("branch_code" to branch.code, "paused" to !branch.isPaused)
            )
        }
    }

    fun issueRefund(sale: SaleEntity) {
        viewModelScope.launch(telemetryExceptionHandler) {
            repository.issueRefund(sale)
            ScaceTelemetry.recordBreadcrumb(
                category = "sales",
                message = "Refund issued for ${sale.id}",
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
            _bannerMessage.value = "Refund issued for ${sale.id}."
        }
    }

    fun toggleNotificationRead(notification: NotificationEntity) {
        viewModelScope.launch {
            repository.toggleNotificationRead(notification)
            ScaceAnalytics.trackFeature(
                eventName = "notification_read_toggled",
                properties = mapOf("notification_id" to notification.id, "marked_unread" to !notification.isUnread)
            )
        }
    }

    fun markNotificationRead(notification: NotificationEntity) {
        viewModelScope.launch {
            repository.markNotificationRead(notification)
            ScaceAnalytics.trackFeature(
                eventName = "notification_opened",
                properties = mapOf("notification_id" to notification.id, "category" to notification.category)
            )
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            repository.markAllNotificationsRead()
            ScaceAnalytics.trackFeature("notification_all_marked_read")
        }
    }

    fun revokeSession(session: ActiveSessionEntity) {
        viewModelScope.launch {
            repository.revokeSession(session)
            ScaceAnalytics.trackFeature("session_revoked", mapOf("device" to session.deviceName))
            _bannerMessage.value = "Session ${session.deviceName} revoked."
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
                        NotificationHelper.showNotification(
                            getApplication(),
                            NotificationHelper.CHANNEL_SHIFTS,
                            "Passkey Registered",
                            "Passkey saved for ${result.passkey.rpId}."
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
            syncApprovalsInternal(showBannerOnSuccess = false)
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
