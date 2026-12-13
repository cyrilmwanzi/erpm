package android.scace.io.ui.screens.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

private enum class ApprovalFilter(val label: String) {
    PENDING("Pending"),
    SWAPS("Swaps & Claims"),
    LEAVE("Leave"),
    ATTENDANCE("Check-Ins"),
    WORK_REVIEW("Work Review"),
    ALL("All")
}

@Composable
fun ApprovalsScreen(
    approvals: List<ApprovalRequestEntity>,
    canManageApprovals: Boolean = true,
    isSyncing: Boolean = false,
    onBack: () -> Unit,
    onRefreshApprovals: () -> Unit = {},
    onDecideApproval: (ApprovalRequestEntity, String, String?) -> Unit,
    onBulkDecideApprovals: (List<ApprovalRequestEntity>, String, String?) -> Unit = { _, _, _ -> }
) {
    val ext = LocalScaceExtended.current
    var filter by remember { mutableStateOf(ApprovalFilter.PENDING) }
    var lastDecisionMessage by remember { mutableStateOf<String?>(null) }
    var selectedIds by remember { mutableStateOf(setOf<String>()) }
    var pendingBulkApproveTargets by remember { mutableStateOf<List<ApprovalRequestEntity>?>(null) }
    var pendingRejectTargets by remember { mutableStateOf<List<ApprovalRequestEntity>?>(null) }
    var rejectionNoteText by remember { mutableStateOf("") }

    val pendingCount = approvals.count { it.status == "Pending" }
    val filtered = remember(approvals, filter) {
        when (filter) {
            ApprovalFilter.PENDING -> approvals.filter { it.status == "Pending" }
            ApprovalFilter.SWAPS -> approvals.filter {
                it.category.equals("Swap", ignoreCase = true) ||
                    it.category.equals("Claim", ignoreCase = true) ||
                    it.category.equals("Shift Swap", ignoreCase = true) ||
                    it.category.equals("Handover", ignoreCase = true)
            }
            ApprovalFilter.LEAVE -> approvals.filter {
                it.category.equals("Leave", ignoreCase = true) ||
                    it.category.equals("Leave Request", ignoreCase = true)
            }
            ApprovalFilter.ATTENDANCE -> approvals.filter {
                it.category.equals("Attendance", ignoreCase = true) ||
                    it.entityType.equals("ATTENDANCE_APPROVAL", ignoreCase = true) ||
                    it.category.equals("Overtime", ignoreCase = true) ||
                    it.category.equals("Timesheet", ignoreCase = true)
            }
            ApprovalFilter.WORK_REVIEW -> approvals.filter {
                it.category.equals("Work Review", ignoreCase = true)
            }
            ApprovalFilter.ALL -> approvals
        }
    }
    val filteredPending = remember(filtered) {
        filtered.filter { it.status == "Pending" }
    }
    val selectedPending = remember(filteredPending, selectedIds) {
        filteredPending.filter { it.id in selectedIds }
    }
    val bulkActionTargets = selectedPending.ifEmpty { filteredPending }
    val allFilteredSelected = filteredPending.isNotEmpty() && selectedPending.size == filteredPending.size

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Team Approvals",
                subtitle = "$pendingCount pending requests",
                onBack = onBack,
                actions = {
                    IconButton(
                        onClick = onRefreshApprovals,
                        enabled = !isSyncing,
                        modifier = Modifier.testTag("approvals_sync_button")
                    ) {
                        if (isSyncing) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Default.Sync,
                                contentDescription = "Sync approvals",
                                tint = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                    StatusPill(
                        text = if (pendingCount > 0) "$pendingCount Open" else "All Clear",
                        tone = if (pendingCount > 0) StatusTone.WARNING else StatusTone.SUCCESS
                    )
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
                modifier = Modifier
                    .adaptiveContentWidth()
                    .testTag("approvals_list"),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    ScaceFeedbackBanner(
                        visible = lastDecisionMessage != null,
                        message = lastDecisionMessage.orEmpty()
                    )
                }

                if (!canManageApprovals) {
                    item {
                        ScaceCard(
                            modifier = Modifier.testTag("approvals_restricted_banner")
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Lock,
                                    contentDescription = "Restricted access",
                                    tint = MaterialTheme.colorScheme.error
                                )
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = "Admin or Supervisor Role Required",
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = "Approval and rejection actions are restricted to organization owners, admins, managers, and supervisors.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ApprovalFilter.entries.forEach { option ->
                            val selected = filter == option
                            FilterChip(
                                selected = selected,
                                onClick = { filter = option },
                                label = {
                                    Text(
                                        text = if (option == ApprovalFilter.PENDING) "Pending ($pendingCount)" else option.label,
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                                ),
                                modifier = Modifier.testTag("approval_filter_${option.name.lowercase()}")
                            )
                        }
                    }
                }

                if (canManageApprovals && filteredPending.isNotEmpty()) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("approvals_bulk_bar")
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            selectedIds = if (allFilteredSelected) {
                                                emptySet()
                                            } else {
                                                filteredPending.map { it.id }.toSet()
                                            }
                                        },
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Checkbox(
                                            checked = allFilteredSelected,
                                            onCheckedChange = { checked ->
                                                selectedIds = if (checked) {
                                                    filteredPending.map { it.id }.toSet()
                                                } else {
                                                    emptySet()
                                                }
                                            },
                                            modifier = Modifier.testTag("bulk_select_all_checkbox")
                                        )
                                        Text(
                                            text = if (selectedPending.isNotEmpty()) {
                                                "${selectedPending.size} selected"
                                            } else {
                                                "Select all (${filteredPending.size} pending)"
                                            },
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                    StatusPill(
                                        text = "${bulkActionTargets.size} Ready",
                                        tone = StatusTone.INFO
                                    )
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            rejectionNoteText = ""
                                            pendingRejectTargets = bulkActionTargets
                                        },
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                                        colors = ButtonDefaults.outlinedButtonColors(
                                            contentColor = MaterialTheme.colorScheme.error
                                        ),
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(48.dp)
                                            .testTag("bulk_reject_all_button")
                                    ) {
                                        Text(
                                            text = if (selectedPending.isNotEmpty()) {
                                                "Reject (${selectedPending.size})"
                                            } else {
                                                "Reject All (${filteredPending.size})"
                                            },
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                    }
                                    Button(
                                        onClick = {
                                            pendingBulkApproveTargets = bulkActionTargets
                                        },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(48.dp)
                                            .testTag("bulk_approve_all_button")
                                    ) {
                                        Text(
                                            text = if (selectedPending.isNotEmpty()) {
                                                "Approve (${selectedPending.size})"
                                            } else {
                                                "Approve All (${filteredPending.size})"
                                            },
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (filtered.isEmpty()) {
                    item {
                        ScaceCard {
                            Text(
                                text = "No matching approval requests",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "All requests in this filter have been reviewed.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                } else {
                    items(filtered, key = { it.id }) { item ->
                        val catTone = when (item.category) {
                            "Swap", "Shift Swap", "Claim" -> StatusTone.INFO
                            "Leave", "Leave Request" -> StatusTone.WARNING
                            "Attendance", "Overtime", "Work Review", "Handover" -> StatusTone.PRIMARY
                            else -> StatusTone.PRIMARY
                        }
                        val statusTone = when (item.status) {
                            "Approved" -> StatusTone.SUCCESS
                            "Declined" -> StatusTone.ERROR
                            else -> StatusTone.WARNING
                        }
                        val isChecked = item.id in selectedIds
                        ScaceCard(modifier = Modifier.testTag("approval_card_${item.id}")) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    if (canManageApprovals && item.status == "Pending") {
                                        Checkbox(
                                            checked = isChecked,
                                            onCheckedChange = { checked ->
                                                selectedIds = if (checked) {
                                                    selectedIds + item.id
                                                } else {
                                                    selectedIds - item.id
                                                }
                                            },
                                            modifier = Modifier.testTag("approval_checkbox_${item.id}")
                                        )
                                    }
                                    StatusPill(text = item.category, tone = catTone)
                                    StatusPill(text = item.status, tone = statusTone)
                                    if (item.isOverdue && item.status == "Pending") {
                                        StatusPill(text = "Overdue", tone = StatusTone.ERROR)
                                    }
                                    if (item.status != "Pending" || item.syncState == "PENDING_SYNC") {
                                        StatusPill(
                                            text = if (item.syncState == "PENDING_SYNC") "Queued" else "Synced",
                                            tone = if (item.syncState == "PENDING_SYNC") StatusTone.WARNING else StatusTone.NEUTRAL
                                        )
                                    }
                                }
                                Text(
                                    text = item.id,
                                    style = ext.monoStyle,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }

                            Text(
                                text = item.title,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = item.subtitle,
                                style = ext.monoStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (item.requestedBy.isNotBlank()) {
                                Text(
                                    text = "Requested by ${item.requestedBy}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text(
                                text = item.description,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            val hasAttendanceEvidence = item.entityType == "ATTENDANCE_APPROVAL" ||
                                !item.locationName.isNullOrBlank() ||
                                !item.geofenceStatus.isNullOrBlank() ||
                                item.checkInDistanceMeters != null ||
                                item.lateMinutes > 0 ||
                                item.exceptionReasons.isNotBlank()
                            if (hasAttendanceEvidence) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    if (!item.locationName.isNullOrBlank()) {
                                        StatusPill(text = item.locationName, tone = StatusTone.INFO)
                                    }
                                    if (item.checkInDistanceMeters != null) {
                                        val limit = item.geofenceRadiusMeters ?: 150
                                        val isOutside = item.geofenceStatus == "OUTSIDE_GEOFENCE" || item.checkInDistanceMeters > limit
                                        StatusPill(
                                            text = "${item.checkInDistanceMeters}m / ${limit}m",
                                            tone = if (isOutside) StatusTone.ERROR else StatusTone.SUCCESS
                                        )
                                    }
                                    if (!item.geofenceStatus.isNullOrBlank()) {
                                        val (geoLabel, geoTone) = when (item.geofenceStatus) {
                                            "OUTSIDE_GEOFENCE" -> "Outside Geofence" to StatusTone.ERROR
                                            "NO_COORDINATES" -> "Missing GPS" to StatusTone.WARNING
                                            "INSIDE_GEOFENCE" -> "Inside Geofence" to StatusTone.SUCCESS
                                            else -> item.geofenceStatus.replace('_', ' ') to StatusTone.NEUTRAL
                                        }
                                        StatusPill(text = geoLabel, tone = geoTone)
                                    }
                                    if (item.lateMinutes > 0) {
                                        StatusPill(text = "Late ${item.lateMinutes}m", tone = StatusTone.WARNING)
                                    }
                                    if (!item.verificationMethod.isNullOrBlank()) {
                                        StatusPill(text = "Via ${item.verificationMethod}", tone = StatusTone.NEUTRAL)
                                    }
                                }
                                if (item.exceptionReasons.isNotBlank()) {
                                    Text(
                                        text = "Exception flags: ${item.exceptionReasons.replace(",", " · ").replace('_', ' ')}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }

                            if (!item.reviewedBy.isNullOrBlank()) {
                                val timestampPart = item.reviewedAt?.let { " · $it" }.orEmpty()
                                Text(
                                    text = "Reviewed by ${item.reviewedBy}$timestampPart",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }

                            if (!item.decisionNote.isNullOrBlank()) {
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("approval_note_${item.id}")
                                ) {
                                    Text(
                                        text = "Note: ${item.decisionNote}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)
                                    )
                                }
                            }

                            if (canManageApprovals && item.status == "Pending") {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 4.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            rejectionNoteText = ""
                                            pendingRejectTargets = listOf(item)
                                        },
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(48.dp)
                                            .testTag("decline_${item.id}")
                                    ) {
                                        Text("Decline", style = MaterialTheme.typography.labelMedium)
                                    }
                                    Button(
                                        onClick = {
                                            onDecideApproval(item, "Approved", null)
                                            selectedIds = selectedIds - item.id
                                            lastDecisionMessage = "${item.title} approved."
                                        },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(48.dp)
                                            .testTag("approve_${item.id}")
                                    ) {
                                        Text("Approve", style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    pendingBulkApproveTargets?.let { targets ->
        val categorySummary = targets.groupBy { it.category }
            .entries
            .joinToString(", ") { "${it.value.size} ${it.key}" }
        AlertDialog(
            onDismissRequest = { pendingBulkApproveTargets = null },
            modifier = Modifier.testTag("confirm_bulk_approve_dialog"),
            title = {
                Text("Approve ${targets.size} Requests?")
            },
            text = {
                Text(
                    text = "This will approve $categorySummary and automatically update linked shift schedules and leave balances.",
                    style = MaterialTheme.typography.bodyMedium
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onBulkDecideApprovals(targets, "Approved", null)
                        selectedIds = selectedIds - targets.map { it.id }.toSet()
                        lastDecisionMessage = "${targets.size} requests approved."
                        pendingBulkApproveTargets = null
                    },
                    modifier = Modifier.testTag("confirm_bulk_approve_button")
                ) {
                    Text("Approve All")
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { pendingBulkApproveTargets = null },
                    modifier = Modifier.testTag("cancel_bulk_approve_button")
                ) {
                    Text("Cancel")
                }
            }
        )
    }

    pendingRejectTargets?.let { targets ->
        val isBulk = targets.size > 1
        AlertDialog(
            onDismissRequest = { pendingRejectTargets = null },
            modifier = Modifier.testTag("reject_note_dialog"),
            title = {
                Text(if (isBulk) "Reject ${targets.size} Requests?" else "Decline Request")
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = if (isBulk) {
                            "Declining ${targets.size} pending requests. Add an optional reason shared with requesters."
                        } else {
                            "Declining \"${targets.first().title}\". Add an optional reason for the requester."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = rejectionNoteText,
                        onValueChange = { if (it.length <= 300) rejectionNoteText = it },
                        label = { Text("Rejection reason (optional)") },
                        maxLines = 3,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("reject_note_input")
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val note = rejectionNoteText.trim().ifBlank { null }
                        if (isBulk) {
                            onBulkDecideApprovals(targets, "Declined", note)
                            lastDecisionMessage = "${targets.size} requests declined."
                        } else {
                            onDecideApproval(targets.first(), "Declined", note)
                            lastDecisionMessage = "${targets.first().title} declined."
                        }
                        selectedIds = selectedIds - targets.map { it.id }.toSet()
                        pendingRejectTargets = null
                        rejectionNoteText = ""
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.error,
                        contentColor = MaterialTheme.colorScheme.onError
                    ),
                    modifier = Modifier.testTag("confirm_reject_button")
                ) {
                    Text(if (isBulk) "Reject All" else "Confirm Decline")
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { pendingRejectTargets = null },
                    modifier = Modifier.testTag("cancel_reject_button")
                ) {
                    Text("Cancel")
                }
            }
        )
    }
}
