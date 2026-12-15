package android.scace.io.ui.screens.notifications

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.TaskAlt
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.NotificationEntity
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun NotificationDetailScreen(
    notification: NotificationEntity?,
    onBack: () -> Unit,
    onToggleReadState: (NotificationEntity) -> Unit,
    onOpenApprovals: () -> Unit,
    onOpenShiftSwap: (String) -> Unit,
    onOpenTaskDetail: (String) -> Unit,
    onAcceptInvitation: (invitationId: String, notificationId: String) -> Unit = { _, _ -> },
    onDeclineInvitation: (invitationId: String, notificationId: String) -> Unit = { _, _ -> },
    onOpenSchedule: () -> Unit = {},
    onOpenShifts: () -> Unit = {},
    onAcknowledgeHandover: (handoverId: String, notificationId: String) -> Unit = { _, _ -> }
) {
    val ext = LocalScaceExtended.current

    if (notification == null) {
        Scaffold(
            topBar = { ScaceContextualTopBar(title = "Notification", onBack = onBack) }
        ) { padding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center
            ) {
                Text("Notification not found.")
            }
        }
        return
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Notification",
                subtitle = notification.id,
                onBack = onBack,
                actions = {
                    OutlinedButton(
                        onClick = { onToggleReadState(notification) },
                        shape = RoundedCornerShape(6.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        modifier = Modifier.testTag("toggle_read_button")
                    ) {
                        Text(
                            text = if (notification.isUnread) "Mark Read" else "Mark Unread",
                            style = MaterialTheme.typography.labelSmall
                        )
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
                modifier = Modifier
                    .adaptiveContentWidth()
                    .testTag("notification_detail_list"),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                item {
                    ScaceCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            val isInformational = notification.targetType == "NONE" || notification.targetType == "SHIFT"
                            StatusPill(text = notification.category, tone = StatusTone.INFO)
                            StatusPill(
                                text = when (notification.targetType) {
                                    "NONE" -> "Logged"
                                    "SHIFT" -> "Shift"
                                    else -> "Action Required"
                                },
                                tone = if (isInformational) StatusTone.NEUTRAL else StatusTone.WARNING
                            )
                        }

                        Text(
                            text = notification.title,
                            style = MaterialTheme.typography.headlineSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = notification.timestampFull,
                            style = ext.monoStyle,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)

                        Text(
                            text = notification.fullMessage,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Shift / Operational Reference")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                DetailRow("Reference ID", notification.referenceId, mono = true)
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                DetailRow("Station", notification.referenceStation)
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                DetailRow("Requested By", notification.requestedBy)
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                DetailRow("Covering / Staff", notification.coveringStaff)
                            }
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        when (notification.targetType) {
                            "APPROVALS" -> {
                                Button(
                                    onClick = onOpenApprovals,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("notif_review_approvals_button")
                                ) {
                                    Icon(Icons.AutoMirrored.Filled.FactCheck, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("  Review in Approvals", style = MaterialTheme.typography.labelLarge)
                                }
                                val isSwapRelated = notification.referenceId.isNotBlank() && (
                                    notification.title.contains("Swap", ignoreCase = true) ||
                                        notification.title.contains("Claim", ignoreCase = true)
                                    )
                                if (isSwapRelated) {
                                    OutlinedButton(
                                        onClick = { onOpenShiftSwap(notification.referenceId) },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                            .testTag("notif_open_swap_button")
                                    ) {
                                        Icon(Icons.Default.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Text("  Open Shift Swap", style = MaterialTheme.typography.labelLarge)
                                    }
                                }
                            }
                            "TASK" -> {
                                Button(
                                    onClick = { onOpenTaskDetail(notification.referenceId) },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("notif_open_task_button")
                                ) {
                                    Icon(Icons.Default.TaskAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("  Open Task Detail", style = MaterialTheme.typography.labelLarge)
                                }
                            }
                            "SWAP" -> {
                                if (notification.id.startsWith("SWP-")) {
                                    Button(
                                        onClick = onOpenSchedule,
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                            .testTag("notif_respond_schedule_button")
                                    ) {
                                        Icon(Icons.Default.CalendarMonth, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Text("  Respond in Schedule", style = MaterialTheme.typography.labelLarge)
                                    }
                                } else {
                                    Button(
                                        onClick = { onOpenShiftSwap(notification.referenceId) },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                            .testTag("notif_open_swap_button")
                                    ) {
                                        Icon(Icons.Default.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Text("  Open Shift Swap", style = MaterialTheme.typography.labelLarge)
                                    }
                                }
                            }
                            "HANDOVER" -> {
                                Button(
                                    onClick = { onAcknowledgeHandover(notification.referenceId, notification.id) },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("notif_acknowledge_handover_button")
                                ) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("  Acknowledge Handover", style = MaterialTheme.typography.labelLarge)
                                }
                                OutlinedButton(
                                    onClick = onOpenShifts,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("notif_view_shifts_button")
                                ) {
                                    Icon(Icons.Default.CalendarMonth, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("  View Shifts", style = MaterialTheme.typography.labelLarge)
                                }
                            }
                            "SHIFT" -> {
                                OutlinedButton(
                                    onClick = onOpenShifts,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("notif_open_shifts_button")
                                ) {
                                    Icon(Icons.Default.CalendarMonth, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("  Open Shifts", style = MaterialTheme.typography.labelLarge)
                                }
                            }
                            "INVITATION" -> {
                                Button(
                                    onClick = { onAcceptInvitation(notification.referenceId, notification.id) },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("notif_accept_invitation_button")
                                ) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("  Accept Workspace Invitation", style = MaterialTheme.typography.labelLarge)
                                }
                                OutlinedButton(
                                    onClick = { onDeclineInvitation(notification.referenceId, notification.id) },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("notif_decline_invitation_button")
                                ) {
                                    Icon(Icons.Default.Close, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("  Decline Invitation", style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DetailRow(label: String, value: String, mono: Boolean = false) {
    val ext = LocalScaceExtended.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            text = value,
            style = if (mono) ext.monoStyle else MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}
