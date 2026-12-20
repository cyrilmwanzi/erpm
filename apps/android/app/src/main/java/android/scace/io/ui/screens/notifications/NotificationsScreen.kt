package android.scace.io.ui.screens.notifications

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AssignmentLate
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.IconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.NotificationEntity
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

private enum class NotificationFilter { ALL, UNREAD, SHIFTS, TASKS, APPROVALS }

@Composable
fun NotificationsScreen(
    notifications: List<NotificationEntity>,
    onBack: () -> Unit,
    onMarkAllRead: () -> Unit,
    onOpenNotification: (NotificationEntity) -> Unit,
    onOpenPreferences: () -> Unit = {},
    onDeleteNotification: (NotificationEntity) -> Unit = {}
) {
    var filter by remember { mutableStateOf(NotificationFilter.ALL) }
    val unreadCount = notifications.count { it.isUnread }

    val filtered = remember(notifications, filter) {
        when (filter) {
            NotificationFilter.ALL -> notifications
            NotificationFilter.UNREAD -> notifications.filter { it.isUnread }
            NotificationFilter.SHIFTS -> notifications.filter { it.filterBucket == "Shifts" }
            NotificationFilter.TASKS -> notifications.filter { it.filterBucket == "Tasks" }
            NotificationFilter.APPROVALS -> notifications.filter {
                it.category.equals("Approval", true) ||
                    it.category.equals("Leave", true) ||
                    it.category.equals("Shift Swap", true)
            }
        }
    }

    val todayItems = filtered.filter { it.isToday }
    val earlierItems = filtered.filter { !it.isToday }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Notifications",
                subtitle = "$unreadCount unread alerts",
                onBack = onBack,
                actions = {
                    TextButton(
                        onClick = onMarkAllRead,
                        modifier = Modifier.testTag("mark_all_read_button")
                    ) {
                        Text("Mark all read", style = MaterialTheme.typography.labelMedium)
                    }
                    IconButton(onClick = onOpenPreferences) {
                        Icon(Icons.Default.Settings, contentDescription = "Notification preferences")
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
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = filter == NotificationFilter.ALL,
                            onClick = { filter = NotificationFilter.ALL },
                            label = { Text("All (${notifications.size})") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            )
                        )
                        FilterChip(
                            selected = filter == NotificationFilter.UNREAD,
                            onClick = { filter = NotificationFilter.UNREAD },
                            label = { Text("Unread ($unreadCount)") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            )
                        )
                        FilterChip(
                            selected = filter == NotificationFilter.SHIFTS,
                            onClick = { filter = NotificationFilter.SHIFTS },
                            label = { Text("Shifts") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            )
                        )
                        FilterChip(
                            selected = filter == NotificationFilter.TASKS,
                            onClick = { filter = NotificationFilter.TASKS },
                            label = { Text("Tasks") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            )
                        )
                        FilterChip(
                            selected = filter == NotificationFilter.APPROVALS,
                            onClick = { filter = NotificationFilter.APPROVALS },
                            label = { Text("Approvals") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            )
                        )
                    }
                }

                if (todayItems.isNotEmpty()) {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            ScaceSectionHeader(title = "Today")
                            NotificationGroupCard(
                                items = todayItems,
                                onOpenNotification = onOpenNotification,
                                onDeleteNotification = onDeleteNotification
                            )
                        }
                    }
                }

                if (earlierItems.isNotEmpty()) {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            ScaceSectionHeader(title = "Earlier")
                            NotificationGroupCard(
                                items = earlierItems,
                                onOpenNotification = onOpenNotification,
                                onDeleteNotification = onDeleteNotification
                            )
                        }
                    }
                }

                if (filtered.isEmpty()) {
                    item {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 32.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "No notifications in this filter.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NotificationGroupCard(
    items: List<NotificationEntity>,
    onOpenNotification: (NotificationEntity) -> Unit,
    onDeleteNotification: (NotificationEntity) -> Unit
) {
    val ext = LocalScaceExtended.current
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column {
            items.forEachIndexed { idx, notif ->
                val (icon, iconBg, iconTint) = when (notif.category) {
                    "Shift Swap" -> Triple(Icons.Default.SwapHoriz, ext.infoContainer, ext.onInfoContainer)
                    "High Priority" -> Triple(Icons.Default.AssignmentLate, MaterialTheme.colorScheme.errorContainer, MaterialTheme.colorScheme.onErrorContainer)
                    "Approval" -> Triple(Icons.AutoMirrored.Filled.FactCheck, ext.warningContainer, ext.onWarningContainer)
                    "Inventory" -> Triple(Icons.Default.LocalShipping, ext.successContainer, ext.onSuccessContainer)
                    "Security" -> Triple(Icons.Default.PointOfSale, MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.colorScheme.onSurface)
                    else -> Triple(Icons.Default.CalendarMonth, MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.colorScheme.onSurface)
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenNotification(notif) }
                        .padding(14.dp)
                        .testTag("notif_row_${notif.id}"),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(iconBg),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(icon, contentDescription = notif.category, tint = iconTint, modifier = Modifier.size(18.dp))
                    }

                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = notif.category,
                                style = MaterialTheme.typography.labelSmall,
                                color = when (notif.category) {
                                    "Shift Swap" -> ext.info
                                    "High Priority" -> MaterialTheme.colorScheme.error
                                    "Approval" -> ext.warning
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                }
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = notif.timeAgo,
                                    style = ext.monoStyle,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                if (notif.isUnread) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(MaterialTheme.colorScheme.primary)
                                    )
                                }
                            }
                        }
                        Text(
                            text = notif.title,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = notif.body,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(
                        onClick = { onDeleteNotification(notif) },
                        modifier = Modifier.size(32.dp)
                    ) {
                        Icon(
                            Icons.Default.DeleteOutline,
                            contentDescription = "Delete notification",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
                if (idx < items.lastIndex) {
                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        }
    }
}
