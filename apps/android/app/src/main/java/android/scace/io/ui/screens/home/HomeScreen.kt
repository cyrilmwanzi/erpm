package android.scace.io.ui.screens.home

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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.AddTask
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Approval
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Devices
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import android.scace.io.auth.DeviceCheckInState
import android.scace.io.auth.SalesSummaryResponseDto
import android.scace.io.auth.ShiftWorkspaceDto
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.NotificationEntity
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.ShiftSwapRequestEntity
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.platform.GeofenceCheckResult
import android.scace.io.platform.GeofenceEvaluationStatus
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StaffAvatar
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrency
import android.scace.io.ui.theme.LocalScaceExtended
import java.util.Locale

private data class HomeShortcutItem(
    val id: String,
    val title: String,
    val subtitle: String,
    val icon: ImageVector,
    val badgeText: String? = null,
    val badgeTone: StatusTone = StatusTone.INFO,
    val testTag: String,
    val onClick: () -> Unit
)

@Composable
fun HomeScreen(
    preferences: UserPreferences,
    shifts: List<ShiftEntity>,
    tasks: List<TaskEntity>,
    approvals: List<ApprovalRequestEntity>,
    notifications: List<NotificationEntity>,
    branches: List<BranchEntity>,
    teamMembers: List<TeamMemberEntity> = emptyList(),
    shiftSwaps: List<ShiftSwapRequestEntity> = emptyList(),
    canManageApprovals: Boolean = false,
    passkeyCount: Int = 0,
    shiftWorkspace: ShiftWorkspaceDto? = null,
    deviceCheckIn: DeviceCheckInState? = null,
    geofenceStatus: GeofenceCheckResult? = null,
    salesSummary: SalesSummaryResponseDto? = null,
    bannerMessage: String? = null,
    onClearBanner: () -> Unit = {},
    onOpenShifts: () -> Unit,
    onOpenSchedule: () -> Unit,
    onOpenTasks: () -> Unit,
    onOpenCreateTask: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenNotification: (NotificationEntity) -> Unit,
    onOpenProfile: () -> Unit,
    onOpenDefaultBranch: () -> Unit,
    onOpenPasskeys: () -> Unit,
    onOpenApprovals: () -> Unit = {},
    onOpenAdminHub: () -> Unit = {},
    onOpenBranches: () -> Unit = {},
    onOpenBranchSales: () -> Unit = {},
    onOpenPreorders: () -> Unit = {}
) {
    val ext = LocalScaceExtended.current
    val cs = MaterialTheme.colorScheme
    val isSupervisor = canManageApprovals || preferences.isSupervisorMode

    val activeShift = remember(shifts) {
        shifts.firstOrNull { it.isCurrentActive }
            ?: shifts.firstOrNull {
                it.status == "On Duty" || it.status == "On Break" ||
                    it.status == "Confirmed" || it.status == "Scheduled"
            }
            ?: shifts.firstOrNull()
    }

    val currentBranch = remember(branches, preferences.defaultBranchCode) {
        branches.firstOrNull { it.code == preferences.defaultBranchCode }
            ?: branches.firstOrNull()
    }

    val userInitials = remember(preferences.fullName) {
        preferences.fullName.trim()
            .split(Regex("\\s+"))
            .filter { it.isNotBlank() }
            .take(2)
            .joinToString("") { it.first().uppercaseChar().toString() }
            .ifBlank { "SC" }
    }

    val firstName = remember(preferences.fullName) {
        preferences.fullName.trim().split(Regex("\\s+")).firstOrNull()?.takeIf { it.isNotBlank() }
            ?: "Team"
    }

    val openTasksCount = remember(tasks) { tasks.count { it.status != "Completed" } }
    val pendingApprovalsCount = remember(approvals) { approvals.count { it.status == "Pending" } }
    val unreadNotificationsCount = remember(notifications) { notifications.count { it.isUnread } }
    val pendingSwapsCount = remember(shiftSwaps) { shiftSwaps.count { it.status == "Pending" } }

    val shiftElapsedLabel = remember(activeShift, shiftWorkspace) {
        val elapsedMins = activeShift?.elapsedMinutes ?: 0
        when {
            elapsedMins > 0 -> {
                val hrs = elapsedMins / 60
                val mins = elapsedMins % 60
                String.format(Locale.US, "%dh %02dm elapsed", hrs, mins)
            }
            activeShift != null -> "${activeShift.timeRange} · ${activeShift.hoursLabel}"
            shiftWorkspace?.activeAttendance != null || shiftWorkspace?.activeOrUpcomingShift != null -> "Active workspace shift"
            else -> "No shift scheduled today"
        }
    }

    val shiftTone = when (activeShift?.status) {
        "On Duty" -> StatusTone.SUCCESS
        "On Break" -> StatusTone.WARNING
        "Confirmed", "Scheduled" -> StatusTone.INFO
        else -> StatusTone.NEUTRAL
    }

    val salesKpiValue = remember(salesSummary, branches, preferences.defaultCurrency) {
        val totalCents = salesSummary?.organizationTotals?.totalSalesCents
        val totalAmount = totalCents?.div(100)
            ?: branches.sumOf { it.todaySalesAmount }
        val currency = salesSummary?.currency?.ifBlank { preferences.defaultCurrency }
            ?: preferences.defaultCurrency
        val prefix = if (currency.equals("KES", ignoreCase = true) || currency.isBlank()) {
            "Ksh"
        } else {
            currency.uppercase()
        }
        if (totalAmount >= 1000) {
            "$prefix ${totalAmount / 1000}k"
        } else {
            formatCurrency(totalAmount, currency)
        }
    }

    val recentAlerts = remember(notifications) {
        notifications
            .sortedByDescending { it.isUnread }
            .take(4)
    }

    val shortcuts = remember(
        activeShift,
        openTasksCount,
        pendingSwapsCount,
        unreadNotificationsCount,
        currentBranch,
        passkeyCount,
        isSupervisor,
        pendingApprovalsCount,
        branches
    ) {
        buildList {
            add(
                HomeShortcutItem(
                    id = "shifts",
                    title = "Shifts & Clock In",
                    subtitle = activeShift?.station?.ifBlank { activeShift.title } ?: "Attendance & handover",
                    icon = Icons.Default.Schedule,
                    badgeText = activeShift?.status ?: "Clock In",
                    badgeTone = shiftTone,
                    testTag = "shortcut_shifts",
                    onClick = onOpenShifts
                )
            )
            add(
                HomeShortcutItem(
                    id = "create_task",
                    title = "New Task",
                    subtitle = "$openTasksCount open in queue",
                    icon = Icons.Default.AddTask,
                    badgeText = if (openTasksCount > 0) "$openTasksCount Open" else "Clear",
                    badgeTone = if (openTasksCount > 0) StatusTone.INFO else StatusTone.SUCCESS,
                    testTag = "shortcut_create_task",
                    onClick = onOpenCreateTask
                )
            )
            if (isSupervisor) {
                add(
                    HomeShortcutItem(
                        id = "approvals",
                        title = "Approvals Queue",
                        subtitle = "Leave, swaps & exceptions",
                        icon = Icons.Default.Approval,
                        badgeText = if (pendingApprovalsCount > 0) "$pendingApprovalsCount Pending" else "Up to date",
                        badgeTone = if (pendingApprovalsCount > 0) StatusTone.WARNING else StatusTone.SUCCESS,
                        testTag = "shortcut_approvals",
                        onClick = onOpenApprovals
                    )
                )
                add(
                    HomeShortcutItem(
                        id = "admin_hub",
                        title = "Admin Hub",
                        subtitle = "${branches.size} active locations",
                        icon = Icons.Default.AdminPanelSettings,
                        badgeText = "Operations",
                        badgeTone = StatusTone.PRIMARY,
                        testTag = "shortcut_admin_hub",
                        onClick = onOpenAdminHub
                    )
                )
                add(
                    HomeShortcutItem(
                        id = "branch_sales",
                        title = "Branch Sales",
                        subtitle = "POS & channel split",
                        icon = Icons.Default.PointOfSale,
                        testTag = "shortcut_branch_sales",
                        onClick = onOpenBranchSales
                    )
                )
                add(
                    HomeShortcutItem(
                        id = "branches",
                        title = "Branches",
                        subtitle = "${branches.count { !it.isPaused && it.status != "Paused" }} open hubs",
                        icon = Icons.Default.Storefront,
                        testTag = "shortcut_branches",
                        onClick = onOpenBranches
                    )
                )
            }
            add(
                HomeShortcutItem(
                    id = "preorders",
                    title = "Preorders",
                    subtitle = "Track custom & preorder status",
                    icon = Icons.Default.Inventory2,
                    testTag = "shortcut_preorders",
                    onClick = onOpenPreorders
                )
            )
            add(
                HomeShortcutItem(
                    id = "schedule",
                    title = "Roster & Swaps",
                    subtitle = if (pendingSwapsCount > 0) "$pendingSwapsCount pending swap" else "${shifts.size} scheduled shifts",
                    icon = Icons.Default.CalendarMonth,
                    testTag = "shortcut_schedule",
                    onClick = onOpenSchedule
                )
            )
            add(
                HomeShortcutItem(
                    id = "notifications",
                    title = "Alerts Inbox",
                    subtitle = if (unreadNotificationsCount > 0) "$unreadNotificationsCount unread notices" else "No unread notices",
                    icon = Icons.Default.Notifications,
                    badgeText = if (unreadNotificationsCount > 0) "$unreadNotificationsCount New" else null,
                    badgeTone = StatusTone.WARNING,
                    testTag = "shortcut_notifications",
                    onClick = onOpenNotifications
                )
            )
            add(
                HomeShortcutItem(
                    id = "branch",
                    title = "Default Branch",
                    subtitle = currentBranch?.name ?: "Select working hub",
                    icon = Icons.Default.LocationOn,
                    badgeText = currentBranch?.shortCode?.takeIf { it.isNotBlank() },
                    badgeTone = StatusTone.NEUTRAL,
                    testTag = "shortcut_branch",
                    onClick = onOpenDefaultBranch
                )
            )
            add(
                HomeShortcutItem(
                    id = "passkeys",
                    title = "Passkeys & Auth",
                    subtitle = if (passkeyCount > 0) "$passkeyCount credential synced" else "Set up biometric login",
                    icon = Icons.Default.Fingerprint,
                    testTag = "shortcut_passkeys",
                    onClick = onOpenPasskeys
                )
            )
        }
    }

    val shortcutRows = remember(shortcuts) { shortcuts.chunked(2) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(cs.surface)
    ) {
        // Enterprise Workspace Header
        Surface(
            color = cs.surfaceContainerLowest,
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
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(cs.primary),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Badge,
                                contentDescription = "Scace Workspace",
                                tint = cs.onPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "Welcome, $firstName",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = cs.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                StatusPill(
                                    text = if (isSupervisor) "Supervisor" else "Staff",
                                    tone = if (isSupervisor) StatusTone.PRIMARY else StatusTone.NEUTRAL
                                )
                            }
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(4.dp))
                                    .clickable(onClick = onOpenDefaultBranch)
                                    .padding(vertical = 1.dp)
                                    .testTag("home_branch_chip")
                            ) {
                                Text(
                                    text = currentBranch?.name
                                        ?: preferences.activeOrganizationName.ifBlank { "Assigned Workspace" },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = cs.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Icon(
                                    imageVector = Icons.Default.ChevronRight,
                                    contentDescription = null,
                                    tint = cs.onSurfaceVariant,
                                    modifier = Modifier.size(14.dp)
                                )
                            }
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
                                    .size(38.dp)
                                    .clip(RoundedCornerShape(6.dp))
                                    .border(1.dp, cs.outlineVariant, RoundedCornerShape(6.dp))
                                    .background(cs.surfaceContainerLow)
                                    .testTag("home_notifications_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Notifications,
                                    contentDescription = "Notifications",
                                    tint = cs.onSurface,
                                    modifier = Modifier.size(19.dp)
                                )
                            }
                            if (unreadNotificationsCount > 0) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .padding(5.dp)
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(cs.error)
                                )
                            }
                        }

                        Box(
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(CircleShape)
                                .clickable(onClick = onOpenProfile)
                                .testTag("home_profile_button"),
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
                HorizontalDivider(thickness = 1.dp, color = cs.outlineVariant)
            }
        }

        // Scrollable Command Center Content
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier
                    .adaptiveContentWidth()
                    .testTag("home_list"),
                contentPadding = PaddingValues(if (ext.isCompact) 12.dp else 16.dp),
                verticalArrangement = Arrangement.spacedBy(if (ext.isCompact) 12.dp else 14.dp)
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

                // 1. Live Shift & Device Status Hero Card
                item {
                    ScaceCard(
                        onClick = onOpenShifts,
                        containerColor = cs.surfaceContainerLowest,
                        borderColor = if (activeShift?.status == "On Duty") ext.success else cs.outlineVariant,
                        modifier = Modifier.testTag("home_shift_banner")
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.AccessTime,
                                    contentDescription = null,
                                    tint = if (activeShift?.status == "On Duty") ext.success else cs.primary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = activeShift?.title ?: "Shift Attendance & Handover",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = cs.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            StatusPill(
                                text = activeShift?.status ?: "Off Duty",
                                tone = shiftTone
                            )
                        }

                        Text(
                            text = if (activeShift != null) {
                                "${activeShift.station} · ${activeShift.branchName}"
                            } else {
                                currentBranch?.name ?: "Tap below to review shifts, check in a device, or clock in."
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = cs.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            StatusPill(
                                text = shiftElapsedLabel,
                                tone = StatusTone.NEUTRAL
                            )
                            if (deviceCheckIn != null) {
                                StatusPill(
                                    text = deviceCheckIn.deviceName.ifBlank { "Device Checked In" },
                                    tone = StatusTone.INFO
                                )
                            }
                            if (geofenceStatus != null) {
                                val geoTone = when (geofenceStatus.status) {
                                    GeofenceEvaluationStatus.INSIDE -> StatusTone.SUCCESS
                                    GeofenceEvaluationStatus.OUTSIDE -> StatusTone.WARNING
                                    else -> StatusTone.NEUTRAL
                                }
                                StatusPill(
                                    text = when (geofenceStatus.status) {
                                        GeofenceEvaluationStatus.INSIDE -> "Geofence OK"
                                        GeofenceEvaluationStatus.OUTSIDE -> "Outside Zone"
                                        else -> "GPS Check"
                                    },
                                    tone = geoTone
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Button(
                                onClick = onOpenShifts,
                                shape = RoundedCornerShape(6.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = cs.primary,
                                    contentColor = cs.onPrimary
                                ),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(40.dp)
                                    .testTag("home_open_shifts_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Devices,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = when (activeShift?.status) {
                                        "On Duty", "On Break" -> "Manage Active Shift"
                                        else -> "Open Shifts & Clock In"
                                    },
                                    style = MaterialTheme.typography.labelLarge,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                                    contentDescription = null,
                                    modifier = Modifier.size(15.dp)
                                )
                            }
                        }
                    }
                }

                // 2. Executive KPI Summary Strip
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Operations Snapshot")
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("home_kpi_strip"),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            KpiTile(
                                label = "Open Tasks",
                                value = "$openTasksCount",
                                valueColor = if (openTasksCount > 0) ext.info else ext.success,
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable(onClick = onOpenTasks)
                            )
                            if (isSupervisor) {
                                KpiTile(
                                    label = "Approvals",
                                    value = "$pendingApprovalsCount",
                                    valueColor = if (pendingApprovalsCount > 0) ext.warning else ext.success,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable(onClick = onOpenApprovals)
                                )
                                KpiTile(
                                    label = "Today Sales",
                                    value = salesKpiValue,
                                    valueColor = cs.primary,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable(onClick = onOpenBranchSales)
                                )
                            } else {
                                val teamOnDuty = teamMembers.count {
                                    it.status == "On Duty" || it.status == "On Break" || it.status == "Active"
                                }
                                KpiTile(
                                    label = "Team Active",
                                    value = "$teamOnDuty",
                                    valueColor = cs.onSurface,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable(onClick = onOpenSchedule)
                                )
                                KpiTile(
                                    label = "Alerts",
                                    value = "$unreadNotificationsCount",
                                    valueColor = if (unreadNotificationsCount > 0) ext.warning else ext.success,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable(onClick = onOpenNotifications)
                                )
                            }
                        }
                    }
                }

                // 3. Role-Aware Enterprise Shortcuts Grid
                item {
                    ScaceSectionHeader(
                        title = if (isSupervisor) "Enterprise & Supervisor Shortcuts" else "Quick Shortcuts",
                        modifier = Modifier.testTag("home_shortcuts_grid")
                    )
                }
                items(shortcutRows) { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        pair.forEach { shortcut ->
                            EnterpriseShortcutCard(
                                item = shortcut,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        if (pair.size == 1) {
                            Spacer(modifier = Modifier.weight(1f))
                        }
                    }
                }

                // 4. Recent Alerts & Activity Feed
                item {
                    ScaceSectionHeader(
                        title = "Recent Alerts & Activity",
                        actionLabel = "View all",
                        onActionClick = onOpenNotifications
                    )
                }

                if (recentAlerts.isEmpty()) {
                    item {
                        ScaceCard(modifier = Modifier.testTag("home_activity_empty")) {
                            Text(
                                text = "No recent alerts",
                                style = MaterialTheme.typography.titleSmall,
                                color = cs.onSurface
                            )
                            Text(
                                text = "Shift handovers, task assignments, and approval updates will appear here.",
                                style = MaterialTheme.typography.bodySmall,
                                color = cs.onSurfaceVariant
                            )
                        }
                    }
                } else {
                    items(recentAlerts, key = { it.id }) { alert ->
                        ActivityFeedRow(
                            notification = alert,
                            onClick = { onOpenNotification(alert) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun EnterpriseShortcutCard(
    item: HomeShortcutItem,
    modifier: Modifier = Modifier
) {
    val cs = MaterialTheme.colorScheme
    val ext = LocalScaceExtended.current

    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(onClick = item.onClick)
            .testTag(item.testTag),
        shape = RoundedCornerShape(8.dp),
        color = cs.surfaceContainerLow,
        border = BorderStroke(1.dp, cs.outlineVariant),
        tonalElevation = 1.dp
    ) {
        Column(
            modifier = Modifier.padding(if (ext.isCompact) 10.dp else 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(30.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(cs.surfaceContainerHigh),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = item.icon,
                        contentDescription = null,
                        tint = cs.primary,
                        modifier = Modifier.size(16.dp)
                    )
                }
                if (!item.badgeText.isNullOrBlank()) {
                    StatusPill(text = item.badgeText, tone = item.badgeTone)
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = item.title,
                    style = MaterialTheme.typography.titleSmall,
                    color = cs.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = item.subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = cs.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun ActivityFeedRow(
    notification: NotificationEntity,
    onClick: () -> Unit
) {
    val cs = MaterialTheme.colorScheme
    val tone = when (notification.targetType) {
        "APPROVALS" -> StatusTone.WARNING
        "TASK" -> StatusTone.INFO
        "SWAP" -> StatusTone.PRIMARY
        else -> StatusTone.NEUTRAL
    }

    ScaceCard(
        onClick = onClick,
        containerColor = if (notification.isUnread) cs.surfaceContainerLowest else cs.surfaceContainerLow,
        borderColor = if (notification.isUnread) cs.outline else cs.outlineVariant,
        modifier = Modifier.testTag("home_activity_item_${notification.id}")
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            StatusPill(
                text = notification.category.ifBlank { notification.filterBucket },
                tone = tone
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (notification.isUnread) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(cs.primary)
                    )
                }
                Text(
                    text = notification.timeAgo,
                    style = MaterialTheme.typography.labelSmall,
                    color = cs.onSurfaceVariant
                )
            }
        }
        Text(
            text = notification.title,
            style = MaterialTheme.typography.titleSmall,
            color = cs.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = notification.body,
            style = MaterialTheme.typography.bodySmall,
            color = cs.onSurfaceVariant,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}
