package android.scace.io.ui.screens.shifts

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Coffee
import androidx.compose.material.icons.filled.Devices
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.auth.DeviceCheckInState
import android.scace.io.auth.DeviceSummaryDto
import android.scace.io.auth.HandoverChecklistItemDto
import android.scace.io.auth.ShiftWorkspaceDto
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.platform.CameraCaptureDialog
import android.scace.io.platform.CameraHelper
import android.scace.io.platform.CameraMode
import android.scace.io.platform.GeofenceCheckResult
import android.scace.io.platform.GeofenceEvaluationStatus
import android.scace.io.platform.LocationHelper
import android.scace.io.platform.NotificationHelper
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StaffAvatar
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended
import android.scace.io.viewmodel.ClockOutHandoverState

@Composable
fun ShiftsScreen(
    preferences: UserPreferences,
    shifts: List<ShiftEntity>,
    teamMembers: List<TeamMemberEntity>,
    branches: List<BranchEntity>,
    openTasksCount: Int,
    unreadNotificationsCount: Int,
    geofenceStatus: GeofenceCheckResult?,
    bannerMessage: String?,
    onClearBanner: () -> Unit,
    onToggleBreak: (ShiftEntity) -> Unit,
    onToggleClockInOut: (ShiftEntity, Boolean) -> Unit,
    onVerifyLocationGeofence: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenProfile: () -> Unit,
    onOpenFullRoster: () -> Unit,
    shiftWorkspace: ShiftWorkspaceDto? = null,
    deviceCheckIn: DeviceCheckInState? = null,
    availableDevices: List<DeviceSummaryDto> = emptyList(),
    clockOutDialogState: ClockOutHandoverState? = null,
    onCheckInDevice: (pin: String?, badgeCode: String?, deviceId: String?) -> Unit = { _, _, _ -> },
    onCheckOutDevice: () -> Unit = {},
    onDismissClockOutDialog: () -> Unit = {},
    onSubmitClockOutWithHandover: (
        handoverNotes: String,
        checklist: List<HandoverChecklistItemDto>,
        carryOverIds: List<String>,
        nextShiftId: String?,
        stopTimersFirst: Boolean
    ) -> Unit = { _, _, _, _, _ -> },
    onAcknowledgeHandover: (String) -> Unit = {},
    onBack: (() -> Unit)? = null
) {
    val context = LocalContext.current
    val ext = LocalScaceExtended.current

    val activeShift = shifts.firstOrNull { it.isCurrentActive }
        ?: shifts.firstOrNull { it.status == "Confirmed" || it.status == "Scheduled" || it.status == "On Duty" }
        ?: shifts.firstOrNull()

    val currentBranch = branches.firstOrNull { it.code == preferences.defaultBranchCode }
        ?: branches.firstOrNull()

    val userInitials = remember(preferences.fullName) {
        preferences.fullName.trim()
            .split(Regex("\\s+"))
            .filter { it.isNotBlank() }
            .take(2)
            .joinToString("") { it.first().uppercaseChar().toString() }
            .ifBlank { "SC" }
    }

    var showQrCamera by remember { mutableStateOf(false) }
    var showDeviceCheckInDialog by remember { mutableStateOf(false) }
    var devicePinInput by remember { mutableStateOf("") }
    var selectedDeviceId by remember(availableDevices) { mutableStateOf(availableDevices.firstOrNull()?.id) }

    var hasNotifPerm by remember { mutableStateOf(NotificationHelper.hasNotificationPermission(context)) }
    var hasLocPerm by remember { mutableStateOf(LocationHelper.hasLocationPermission(context)) }

    val notifPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasNotifPerm = granted
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val granted = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            result[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        hasLocPerm = granted
        if (granted) onVerifyLocationGeofence()
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) showQrCamera = true
    }

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasNotifPerm) {
            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (hasLocPerm && geofenceStatus == null) {
            onVerifyLocationGeofence()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface)
    ) {
        Surface(
            color = MaterialTheme.colorScheme.surfaceContainerLowest,
            tonalElevation = 2.dp,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.windowInsetsPadding(WindowInsets.statusBars)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        if (onBack != null) {
                            IconButton(
                                onClick = onBack,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .size(38.dp)
                                    .clip(RoundedCornerShape(6.dp))
                                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(6.dp))
                                    .background(MaterialTheme.colorScheme.surfaceContainerLow)
                                    .testTag("shifts_back_button")
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                    contentDescription = "Back",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        } else {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(MaterialTheme.colorScheme.primary),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Badge,
                                    contentDescription = "Scace Workforce",
                                    tint = MaterialTheme.colorScheme.onPrimary,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                        Column {
                            Text(
                                text = if (onBack != null) "Shifts & Clock In" else "Scace Workforce",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = currentBranch?.name
                                    ?: preferences.activeOrganizationName.ifBlank { "Assigned Workspace" },
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box {
                            IconButton(
                                onClick = onOpenNotifications,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .size(40.dp)
                                    .clip(RoundedCornerShape(6.dp))
                                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(6.dp))
                                    .background(MaterialTheme.colorScheme.surfaceContainerLow)
                                    .testTag("notifications_bell_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Notifications,
                                    contentDescription = "Notifications",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            if (unreadNotificationsCount > 0) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .padding(6.dp)
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(MaterialTheme.colorScheme.error)
                                )
                            }
                        }

                        Box(
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(CircleShape)
                                .clickable(onClick = onOpenProfile)
                                .testTag("profile_avatar_button"),
                            contentAlignment = Alignment.Center
                        ) {
                            StaffAvatar(
                                avatarKey = null,
                                initials = userInitials,
                                size = 34.dp
                            )
                        }
                    }
                }
                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
            }
        }

        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier
                    .adaptiveContentWidth()
                    .testTag("shifts_list"),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                if (bannerMessage != null) {
                    item {
                        ScaceFeedbackBanner(
                            visible = true,
                            message = bannerMessage,
                            modifier = Modifier.clickable(onClick = onClearBanner)
                        )
                    }
                }

                if (!hasLocPerm || !hasNotifPerm) {
                    item {
                        ScaceCard(
                            containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                            borderColor = MaterialTheme.colorScheme.outline
                        ) {
                            Text(
                                text = "Device Permissions",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "Enable GPS geofencing and shift notifications for automated floor check-ins.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (!hasLocPerm) {
                                    OutlinedButton(
                                        onClick = {
                                            locationPermissionLauncher.launch(
                                                arrayOf(
                                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                                    Manifest.permission.ACCESS_COARSE_LOCATION
                                                )
                                            )
                                        },
                                        modifier = Modifier.testTag("grant_location_button")
                                    ) {
                                        Icon(Icons.Default.LocationOn, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(" Allow Location")
                                    }
                                }
                                if (!hasNotifPerm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                    OutlinedButton(
                                        onClick = {
                                            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                        },
                                        modifier = Modifier.testTag("grant_notifications_button")
                                    ) {
                                        Icon(Icons.Default.Notifications, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(" Allow Alerts")
                                    }
                                }
                            }
                        }
                    }
                }

                // Registered Device Session Strip (Enterprise Device Check-In)
                val showDeviceCard = deviceCheckIn != null ||
                    shiftWorkspace?.policy?.requireRegisteredDeviceCheckIn == true ||
                    availableDevices.isNotEmpty()
                if (showDeviceCard) {
                    item {
                        ScaceCard(
                            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                            borderColor = MaterialTheme.colorScheme.outlineVariant
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Devices,
                                        contentDescription = "Terminal Device",
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(20.dp)
                                    )
                                    Column {
                                        Text(
                                            text = if (deviceCheckIn != null) {
                                                "Checked into ${deviceCheckIn.deviceName.ifBlank { deviceCheckIn.deviceCode }}"
                                            } else {
                                                "Floor Terminal Device Check-In"
                                            },
                                            style = MaterialTheme.typography.titleSmall
                                        )
                                        Text(
                                            text = if (deviceCheckIn != null) {
                                                "${deviceCheckIn.locationName ?: "Branch"} · Staff ${deviceCheckIn.employeeCode}"
                                            } else if (shiftWorkspace?.policy?.requireRegisteredDeviceCheckIn == true) {
                                                "Required by org policy before clocking in"
                                            } else {
                                                "${availableDevices.size} registered terminal(s) available"
                                            },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                                if (deviceCheckIn != null) {
                                    OutlinedButton(onClick = onCheckOutDevice) {
                                        Text("Check Out")
                                    }
                                } else {
                                    Button(onClick = { showDeviceCheckInDialog = true }) {
                                        Text("Device PIN")
                                    }
                                }
                            }
                        }
                    }
                }

                // Incoming Handovers Strip
                val pendingHandovers = shiftWorkspace?.incomingHandovers
                    ?.filter { it.status == "SUBMITTED" }
                    .orEmpty()
                if (pendingHandovers.isNotEmpty()) {
                    item {
                        pendingHandovers.forEach { handover ->
                            ScaceCard(
                                containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                                borderColor = MaterialTheme.colorScheme.outline
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Incoming Shift Handover · ${handover.shiftNumber}",
                                            style = MaterialTheme.typography.titleSmall
                                        )
                                        Text(
                                            text = "From ${handover.submittedByName.ifBlank { "Previous Shift" }} · ${handover.openWorkItemsCount} carry-over item(s)",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        if (!handover.notes.isNullOrBlank()) {
                                            Text(
                                                text = handover.notes,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Button(onClick = { onAcknowledgeHandover(handover.id) }) {
                                        Text("Acknowledge")
                                    }
                                }
                            }
                        }
                    }
                }

                if (activeShift != null) {
                    item {
                        val isOnBreak = activeShift.status == "On Break"
                        val isActive = activeShift.isCurrentActive
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(4.dp),
                                        color = MaterialTheme.colorScheme.primaryContainer
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(7.dp)
                                                    .clip(CircleShape)
                                                    .background(
                                                        when {
                                                            !isActive -> ext.warning
                                                            isOnBreak -> ext.warning
                                                            else -> ext.success
                                                        }
                                                    )
                                            )
                                            Text(
                                                text = activeShift.status,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onPrimaryContainer
                                            )
                                        }
                                    }
                                    Text(
                                        text = activeShift.id,
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.Bottom
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Current Shift · ${activeShift.station}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                        Text(
                                            text = activeShift.timeRange.ifBlank { activeShift.dateLabel },
                                            style = MaterialTheme.typography.headlineMedium,
                                            color = MaterialTheme.colorScheme.onPrimary
                                        )
                                        Text(
                                            text = activeShift.roleLabel.ifBlank { activeShift.title },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = "Elapsed",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                        val hrs = activeShift.elapsedMinutes / 60
                                        val mins = activeShift.elapsedMinutes % 60
                                        Text(
                                            text = String.format("%02d:%02d", hrs, mins),
                                            style = MaterialTheme.typography.displayLarge,
                                            color = MaterialTheme.colorScheme.onPrimary
                                        )
                                    }
                                }

                                val readiness = shiftWorkspace?.checkInReadiness
                                val targetBranchName = readiness?.targetLocation?.name
                                    ?: branches.firstOrNull { it.id == activeShift.locationId }?.name
                                    ?: currentBranch?.name
                                    ?: preferences.activeOrganizationName.ifBlank { "branch" }
                                val activeAttendance = shiftWorkspace?.activeAttendance

                                if (activeAttendance != null && activeAttendance.approvalStatus != "AUTO_APPROVED") {
                                    val (reviewLabel, reviewTone) = when (activeAttendance.approvalStatus) {
                                        "PENDING_APPROVAL" -> "Pending Manager Review" to StatusTone.WARNING
                                        "APPROVED" -> "Check-In Approved" to StatusTone.SUCCESS
                                        "REJECTED" -> "Check-In Rejected" to StatusTone.ERROR
                                        else -> activeAttendance.approvalStatus.replace('_', ' ') to StatusTone.INFO
                                    }
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        StatusPill(
                                            text = reviewLabel,
                                            tone = reviewTone,
                                            modifier = Modifier.testTag("attendance_approval_status_pill")
                                        )
                                        if (!activeAttendance.reviewNote.isNullOrBlank()) {
                                            Text(
                                                text = activeAttendance.reviewNote,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onPrimaryContainer
                                            )
                                        }
                                    }
                                }

                                if (readiness != null) {
                                    val enforcementLabel = when (readiness.geofenceEnforcementMode) {
                                        "STRICT" -> "Geofence Strict · ${readiness.effectiveGeofenceRadiusMeters}m"
                                        "WARN" -> "Geofence Warn · ${readiness.effectiveGeofenceRadiusMeters}m"
                                        else -> "Geofence Optional"
                                    }
                                    val readinessLine = if (!isActive && !readiness.canClockIn && readiness.reasons.isNotEmpty()) {
                                        "$enforcementLabel · ${readiness.reasons.joinToString(" · ")}"
                                    } else {
                                        "$enforcementLabel · $targetBranchName"
                                    }
                                    Text(
                                        text = readinessLine,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                }

                                val geoIndicatorColor = when (geofenceStatus?.status) {
                                    GeofenceEvaluationStatus.INSIDE -> ext.success
                                    GeofenceEvaluationStatus.OUTSIDE -> if (readiness?.geofenceEnforcementMode == "STRICT") {
                                        MaterialTheme.colorScheme.error
                                    } else {
                                        ext.warning
                                    }
                                    GeofenceEvaluationStatus.UNCONFIGURED,
                                    GeofenceEvaluationStatus.GPS_UNAVAILABLE -> ext.warning
                                    else -> MaterialTheme.colorScheme.onPrimaryContainer
                                }

                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            if (hasLocPerm) {
                                                onVerifyLocationGeofence()
                                            } else {
                                                locationPermissionLauncher.launch(
                                                    arrayOf(
                                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                                    )
                                                )
                                            }
                                        }
                                        .testTag("geofence_check_chip")
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(8.dp)
                                                .clip(CircleShape)
                                                .background(geoIndicatorColor)
                                        )
                                        Icon(
                                            imageVector = Icons.Default.LocationOn,
                                            contentDescription = "GPS Geofence",
                                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Text(
                                            text = geofenceStatus?.message
                                                ?: "Tap to verify GPS geofence at $targetBranchName",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Button(
                                        onClick = { onToggleBreak(activeShift) },
                                        enabled = isActive,
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = MaterialTheme.colorScheme.primaryContainer,
                                            contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                                        ),
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(44.dp)
                                            .testTag("toggle_break_button")
                                    ) {
                                        Icon(Icons.Default.Coffee, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(
                                            text = if (isOnBreak) " End Break" else " Start Break",
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                    }

                                    Button(
                                        onClick = { onToggleClockInOut(activeShift, false) },
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
                                            contentColor = MaterialTheme.colorScheme.onSurface
                                        ),
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(44.dp)
                                            .testTag("clock_inout_button")
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(
                                            text = if (isActive) " Clock Out" else " Clock In",
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                    }
                                }

                                OutlinedButton(
                                    onClick = {
                                        if (CameraHelper.hasCameraPermission(context)) {
                                            showQrCamera = true
                                        } else {
                                            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                                        }
                                    },
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.5f)),
                                    colors = ButtonDefaults.outlinedButtonColors(
                                        contentColor = MaterialTheme.colorScheme.onPrimary
                                    ),
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(42.dp)
                                        .testTag("qr_checkin_button")
                                ) {
                                    Icon(Icons.Default.QrCodeScanner, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Text("  Camera QR Station Check-In", style = MaterialTheme.typography.labelMedium)
                                }
                            }
                        }
                    }
                } else {
                    item {
                        ScaceCard {
                            Text(
                                text = "No Active Shift Scheduled",
                                style = MaterialTheme.typography.titleMedium
                            )
                            Text(
                                text = "Check Weekly Schedule to view upcoming assignments or claim open pool shifts.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                item {
                    val activeCount = teamMembers.count { it.status == "On Duty" || it.status == "Active" }
                    val breakCount = teamMembers.count { it.status == "On Break" }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiTile(
                            label = "Team Active",
                            value = "$activeCount / ${teamMembers.size}",
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "On Break",
                            value = "$breakCount",
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Open Tasks",
                            value = "$openTasksCount",
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                item {
                    ScaceSectionHeader(
                        title = "Team On Shift Today",
                        actionLabel = "Full Roster",
                        onActionClick = onOpenFullRoster
                    )
                }

                item {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        if (teamMembers.isEmpty()) {
                            Text(
                                text = "Staff directory will appear here once synced.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(16.dp)
                            )
                        } else {
                            Column {
                                teamMembers.forEachIndexed { index, member ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 14.dp, vertical = 12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            StaffAvatar(
                                                avatarKey = member.avatarKey,
                                                initials = member.initials,
                                                size = 38.dp
                                            )
                                            Column {
                                                Text(
                                                    text = member.name,
                                                    style = MaterialTheme.typography.titleMedium,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                                Text(
                                                    text = member.stationAndTime,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                        Spacer(modifier = Modifier.width(8.dp))
                                        val tone = when (member.status) {
                                            "On Duty", "Active" -> StatusTone.SUCCESS
                                            "On Break" -> StatusTone.WARNING
                                            else -> StatusTone.INFO
                                        }
                                        StatusPill(text = member.status, tone = tone)
                                    }
                                    if (index < teamMembers.lastIndex) {
                                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showQrCamera && activeShift != null) {
        CameraCaptureDialog(
            mode = CameraMode.QR_CHECK_IN,
            onDismiss = { showQrCamera = false },
            onCaptured = {
                showQrCamera = false
                onToggleClockInOut(activeShift, true)
            }
        )
    }

    if (showDeviceCheckInDialog) {
        AlertDialog(
            onDismissRequest = { showDeviceCheckInDialog = false },
            title = { Text("Device Check-In") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Enter your 4-digit staff PIN to bind this terminal session.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    if (availableDevices.isNotEmpty()) {
                        availableDevices.take(4).forEach { dev ->
                            val isSelected = selectedDeviceId == dev.id
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { selectedDeviceId = dev.id }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "${if (isSelected) "●" else "○"} ${dev.name} (${dev.deviceCode})",
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        }
                    }
                    OutlinedTextField(
                        value = devicePinInput,
                        onValueChange = { if (it.length <= 6) devicePinInput = it },
                        label = { Text("Staff PIN") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showDeviceCheckInDialog = false
                        onCheckInDevice(devicePinInput.ifBlank { null }, null, selectedDeviceId)
                        devicePinInput = ""
                    }
                ) {
                    Text("Check In")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeviceCheckInDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }

    if (clockOutDialogState != null) {
        var handoverNotes by remember(clockOutDialogState) { mutableStateOf("") }
        var stepSafetyChecked by remember(clockOutDialogState) { mutableStateOf(true) }
        var stepStationChecked by remember(clockOutDialogState) { mutableStateOf(true) }
        var stopTimersChecked by remember(clockOutDialogState) {
            mutableStateOf(clockOutDialogState.unclosedTimerWorkItemIds.isNotEmpty())
        }

        AlertDialog(
            onDismissRequest = onDismissClockOutDialog,
            title = { Text("Shift Handover & Clock-Out") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (!clockOutDialogState.errorMessage.isNullOrBlank()) {
                        Text(
                            text = clockOutDialogState.errorMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }
                    if (clockOutDialogState.unclosedTimerWorkItemIds.isNotEmpty()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.clickable { stopTimersChecked = !stopTimersChecked }
                        ) {
                            Checkbox(
                                checked = stopTimersChecked,
                                onCheckedChange = { stopTimersChecked = it }
                            )
                            Text(
                                text = "Stop ${clockOutDialogState.unclosedTimerWorkItemIds.size} running timer(s) automatically",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.clickable { stepSafetyChecked = !stepSafetyChecked }
                    ) {
                        Checkbox(checked = stepSafetyChecked, onCheckedChange = { stepSafetyChecked = it })
                        Text("Equipment & safety checks verified", style = MaterialTheme.typography.bodySmall)
                    }
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.clickable { stepStationChecked = !stepStationChecked }
                    ) {
                        Checkbox(checked = stepStationChecked, onCheckedChange = { stepStationChecked = it })
                        Text("Carry-over work items documented", style = MaterialTheme.typography.bodySmall)
                    }
                    OutlinedTextField(
                        value = handoverNotes,
                        onValueChange = { handoverNotes = it },
                        label = { Text("Handover Notes") },
                        placeholder = { Text("Note open tasks or station conditions...") },
                        minLines = 2,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onSubmitClockOutWithHandover(
                            handoverNotes,
                            listOf(
                                HandoverChecklistItemDto("safety", "Equipment & safety checks verified", stepSafetyChecked),
                                HandoverChecklistItemDto("carryover", "Carry-over work items documented", stepStationChecked)
                            ),
                            clockOutDialogState.incompleteWorkItemIds,
                            null,
                            stopTimersChecked
                        )
                    }
                ) {
                    Text("Submit & Clock Out")
                }
            },
            dismissButton = {
                TextButton(onClick = onDismissClockOutDialog) {
                    Text("Cancel")
                }
            }
        )
    }
}
