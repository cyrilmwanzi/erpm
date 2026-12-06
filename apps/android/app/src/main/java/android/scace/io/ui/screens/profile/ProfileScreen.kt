package android.scace.io.ui.screens.profile

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.auth.OrganizationMembership
import android.scace.io.data.local.LeaveRequestEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.StaffAvatar
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(
    preferences: UserPreferences,
    leaveRequests: List<LeaveRequestEntity>,
    organizations: List<OrganizationMembership> = emptyList(),
    activeOrganizationId: String = preferences.activeOrganizationId,
    isHydratingWorkspace: Boolean = false,
    authError: String? = null,
    onSwitchOrganization: (String) -> Unit = {},
    onBack: () -> Unit,
    onToggleSupervisorMode: (Boolean) -> Unit,
    onOpenAdminHub: () -> Unit,
    onSubmitLeave: (leaveType: String, startDate: String, endDate: String) -> Unit,
    onSignOut: () -> Unit
) {
    val ext = LocalScaceExtended.current
    val (defaultStartDate, defaultEndDate) = remember {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val cal = Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, 7) }
        val start = fmt.format(cal.time)
        cal.add(Calendar.DAY_OF_MONTH, 4)
        val end = fmt.format(cal.time)
        start to end
    }
    var leaveType by remember { mutableStateOf("Annual Leave") }
    var startDate by remember { mutableStateOf(defaultStartDate) }
    var endDate by remember { mutableStateOf(defaultEndDate) }
    var leaveMenuExpanded by remember { mutableStateOf(false) }
    var submittedBanner by remember { mutableStateOf(false) }

    val initials = remember(preferences.fullName) {
        preferences.fullName.trim()
            .split(" ")
            .filter { it.isNotBlank() }
            .take(2)
            .mapNotNull { it.firstOrNull()?.uppercaseChar() }
            .joinToString("")
            .ifBlank { "SC" }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Profile & Leave",
                onBack = onBack,
                actions = {
                    OutlinedButton(
                        onClick = onSignOut,
                        shape = RoundedCornerShape(6.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        modifier = Modifier.testTag("profile_signout_button")
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.Logout,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(" Sign Out", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
                    }
                }
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier.adaptiveContentWidth(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                item {
                    ScaceFeedbackBanner(
                        visible = submittedBanner,
                        message = "Leave request submitted for supervisor approval."
                    )
                }

                // Staff Identity Card
                item {
                    ScaceCard {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            StaffAvatar(avatarKey = null, initials = initials, size = 56.dp)
                            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = preferences.fullName.ifBlank { "Signed-In Staff" },
                                        style = MaterialTheme.typography.headlineSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    StatusPill(text = "Active", tone = StatusTone.SUCCESS)
                                    if (preferences.isMockMode) {
                                        StatusPill(text = "Mock Mode", tone = StatusTone.WARNING)
                                    }
                                }
                                Text(
                                    text = listOfNotNull(
                                        preferences.staffId.takeIf { it.isNotBlank() },
                                        preferences.activeOrganizationRole.takeIf { it.isNotBlank() }
                                    ).joinToString(" · ").ifBlank { "Staff Member" },
                                    style = ext.monoStyle,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = listOfNotNull(
                                        preferences.activeOrganizationName.takeIf { it.isNotBlank() },
                                        preferences.workEmail.takeIf { it.isNotBlank() }
                                    ).joinToString(" · ").ifBlank { "Workspace connected" },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }

                // Organization Workspace Switcher
                item {
                    ScaceCard(modifier = Modifier.testTag("workspace_switcher_card")) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Business,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(20.dp)
                                )
                                Column {
                                    Text(
                                        text = "Workspace Organization",
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = "Active: ${preferences.activeOrganizationName.ifBlank { "Workspace" }}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            if (isHydratingWorkspace) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp
                                )
                            } else {
                                StatusPill(
                                    text = preferences.activeOrganizationRole.ifBlank { "staff" }
                                        .replaceFirstChar { it.uppercase() },
                                    tone = StatusTone.INFO
                                )
                            }
                        }

                        if (!authError.isNullOrBlank()) {
                            Text(
                                text = authError,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error
                            )
                        }

                        if (organizations.isEmpty()) {
                            Text(
                                text = "Connected to ${preferences.activeOrganizationName.ifBlank { "your Scace workspace" }}. Additional organization workspaces appear here when assigned to your Scace account.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column {
                                    organizations.forEachIndexed { idx, org ->
                                        val isCurrent = org.id == activeOrganizationId
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable(enabled = !isHydratingWorkspace && !isCurrent) {
                                                    onSwitchOrganization(org.id)
                                                }
                                                .padding(horizontal = 12.dp, vertical = 10.dp)
                                                .testTag("workspace_option_${org.id}"),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = org.name,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                                Text(
                                                    text = "${org.slug.ifBlank { org.id }} · ${org.role}",
                                                    style = ext.monoStyle,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            if (isCurrent) {
                                                Row(
                                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.Default.CheckCircle,
                                                        contentDescription = "Active workspace",
                                                        tint = MaterialTheme.colorScheme.primary,
                                                        modifier = Modifier.size(16.dp)
                                                    )
                                                    StatusPill(text = "Active", tone = StatusTone.SUCCESS)
                                                }
                                            } else {
                                                StatusPill(text = "Switch", tone = StatusTone.NEUTRAL)
                                            }
                                        }
                                        if (idx < organizations.lastIndex) {
                                            HorizontalDivider(
                                                thickness = 1.dp,
                                                color = MaterialTheme.colorScheme.outlineVariant
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Role Switcher & Admin Hub Link
                item {
                    ScaceCard {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onToggleSupervisorMode(!preferences.isSupervisorMode) },
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Supervisor Role Mode",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = if (preferences.isSupervisorMode) "Supervisor tools active" else "Staff view only",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Switch(
                                checked = preferences.isSupervisorMode,
                                onCheckedChange = onToggleSupervisorMode,
                                modifier = Modifier.testTag("supervisor_role_switch")
                            )
                        }

                        AnimatedVisibility(visible = preferences.isSupervisorMode) {
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 8.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable(onClick = onOpenAdminHub)
                                    .testTag("admin_hub_entry_card")
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(38.dp)
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(MaterialTheme.colorScheme.primary),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = Icons.Default.AdminPanelSettings,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onPrimary,
                                                modifier = Modifier.size(20.dp)
                                            )
                                        }
                                        Column {
                                            Text("Admin Hub", style = MaterialTheme.typography.titleMedium)
                                            Text(
                                                "Approvals, task creation & branch sales",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                    Icon(
                                        imageVector = Icons.Default.ChevronRight,
                                        contentDescription = "Open Admin Hub",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }

                // Leave Summary
                item {
                    val approvedDays = leaveRequests.filter { it.status == "Approved" }.sumOf { it.daysCount }
                    val pendingCount = leaveRequests.count { it.status == "Pending" }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiTile(label = "Approved", value = "${approvedDays}d", modifier = Modifier.weight(1f))
                        KpiTile(label = "Requests", value = "${leaveRequests.size}", modifier = Modifier.weight(1f))
                        KpiTile(label = "Pending", value = "$pendingCount", modifier = Modifier.weight(1f))
                    }
                }

                // Request Time Off
                item {
                    ScaceCard {
                        Text("Request Time Off", style = MaterialTheme.typography.titleMedium)
                        Text("Leave Type", style = MaterialTheme.typography.labelMedium)
                        ExposedDropdownMenuBox(
                            expanded = leaveMenuExpanded,
                            onExpandedChange = { leaveMenuExpanded = !leaveMenuExpanded }
                        ) {
                            OutlinedTextField(
                                value = leaveType,
                                onValueChange = {},
                                readOnly = true,
                                singleLine = true,
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = leaveMenuExpanded) },
                                modifier = Modifier
                                    .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                                    .fillMaxWidth()
                            )
                            ExposedDropdownMenu(
                                expanded = leaveMenuExpanded,
                                onDismissRequest = { leaveMenuExpanded = false }
                            ) {
                                listOf("Annual Leave", "Sick Leave", "Personal Day").forEach { option ->
                                    DropdownMenuItem(
                                        text = { Text(option) },
                                        onClick = {
                                            leaveType = option
                                            leaveMenuExpanded = false
                                        }
                                    )
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Start Date", style = MaterialTheme.typography.labelMedium)
                                OutlinedTextField(
                                    value = startDate,
                                    onValueChange = { startDate = it },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("End Date", style = MaterialTheme.typography.labelMedium)
                                OutlinedTextField(
                                    value = endDate,
                                    onValueChange = { endDate = it },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }

                        Button(
                            onClick = {
                                onSubmitLeave(leaveType, startDate, endDate)
                                submittedBanner = true
                            },
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp)
                                .testTag("submit_leave_button")
                        ) {
                            Text("Submit Leave Request", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }

                // Recent Leave Requests
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Recent Requests",
                            style = MaterialTheme.typography.headlineSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (leaveRequests.isEmpty()) {
                                Text(
                                    text = "No time-off requests submitted yet.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(14.dp)
                                )
                            } else {
                                Column {
                                    leaveRequests.forEachIndexed { idx, req ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(14.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .padding(end = 8.dp),
                                                verticalArrangement = Arrangement.spacedBy(2.dp)
                                            ) {
                                                Text(
                                                    text = "${req.leaveType} · ${req.daysCount} ${if (req.daysCount == 1) "day" else "days"}",
                                                    style = MaterialTheme.typography.titleMedium
                                                )
                                                Text(
                                                    text = req.dateRange,
                                                    style = ext.monoStyle,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                                if (!req.decisionNote.isNullOrBlank()) {
                                                    Text(
                                                        text = "Note: ${req.decisionNote}",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = if (req.status == "Declined") {
                                                            MaterialTheme.colorScheme.error
                                                        } else {
                                                            MaterialTheme.colorScheme.onSurfaceVariant
                                                        },
                                                        modifier = Modifier.testTag("leave_note_${req.id}")
                                                    )
                                                }
                                            }
                                            StatusPill(
                                                text = req.status,
                                                tone = when (req.status) {
                                                    "Approved" -> StatusTone.SUCCESS
                                                    "Declined" -> StatusTone.ERROR
                                                    else -> StatusTone.WARNING
                                                }
                                            )
                                        }
                                        if (idx < leaveRequests.lastIndex) {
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
    }
}
