package android.scace.io.ui.screens.notifications

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import android.scace.io.auth.NotificationPreferencesDto
import android.scace.io.platform.FcmTokenManager
import android.scace.io.platform.NotificationHelper
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth

@Composable
fun NotificationPreferencesScreen(
    preferences: NotificationPreferencesDto,
    isFcmRegistered: Boolean,
    onBack: () -> Unit,
    onLoadPreferences: () -> Unit,
    onUpdatePreferences: (NotificationPreferencesDto) -> Unit,
    onRetryPushRegistration: () -> Unit
) {
    val context = LocalContext.current
    val hasOsPermission = NotificationHelper.hasNotificationPermission(context)
    val firebaseAvailable = FcmTokenManager.isAvailable(context)

    LaunchedEffect(Unit) {
        onLoadPreferences()
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Notification Preferences",
                subtitle = "Push & category alerts",
                onBack = onBack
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
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Device Push Status")
                        ScaceCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("OS Notification Permission", style = MaterialTheme.typography.bodyMedium)
                                StatusPill(
                                    text = if (hasOsPermission) "Allowed" else "Blocked",
                                    tone = if (hasOsPermission) StatusTone.SUCCESS else StatusTone.WARNING
                                )
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Push Registration", style = MaterialTheme.typography.bodyMedium)
                                StatusPill(
                                    text = when {
                                        isFcmRegistered -> "Connected"
                                        !firebaseAvailable -> "In-App Only"
                                        else -> "Pending"
                                    },
                                    tone = if (isFcmRegistered) StatusTone.SUCCESS else StatusTone.NEUTRAL
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (!hasOsPermission) {
                                    OutlinedButton(onClick = {
                                        val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                                            putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                                        }
                                        runCatching { context.startActivity(intent) }
                                    }) {
                                        Text("Open Settings")
                                    }
                                }
                                if (firebaseAvailable && !isFcmRegistered) {
                                    OutlinedButton(onClick = onRetryPushRegistration) {
                                        Text("Retry Registration")
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Delivery & Categories")
                        ScaceCard {
                            PrefToggleRow(
                                title = "Push Notifications",
                                subtitle = "Receive Firebase push alerts when app is in background",
                                checked = preferences.pushEnabled,
                                onCheckedChange = { onUpdatePreferences(preferences.copy(pushEnabled = it)) }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            PrefToggleRow(
                                title = "Shifts & Roster",
                                subtitle = "Published schedules, reassignments, and cancellations",
                                checked = preferences.shiftsEnabled,
                                onCheckedChange = { onUpdatePreferences(preferences.copy(shiftsEnabled = it)) }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            PrefToggleRow(
                                title = "Tasks & QA",
                                subtitle = "Task assignments, review feedback, and SLA alerts",
                                checked = preferences.tasksEnabled,
                                onCheckedChange = { onUpdatePreferences(preferences.copy(tasksEnabled = it)) }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            PrefToggleRow(
                                title = "Approvals & Swaps",
                                subtitle = "Pending review submissions and swap decisions",
                                checked = preferences.approvalsEnabled,
                                onCheckedChange = { onUpdatePreferences(preferences.copy(approvalsEnabled = it)) }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            PrefToggleRow(
                                title = "Leave Requests",
                                subtitle = "Time-off requests, approvals, and rejections",
                                checked = preferences.leaveEnabled,
                                onCheckedChange = { onUpdatePreferences(preferences.copy(leaveEnabled = it)) }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            PrefToggleRow(
                                title = "Shift Handovers",
                                subtitle = "Incoming carry-over notes from outgoing shifts",
                                checked = preferences.handoversEnabled,
                                onCheckedChange = { onUpdatePreferences(preferences.copy(handoversEnabled = it)) }
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            PrefToggleRow(
                                title = "System Alerts",
                                subtitle = "Workflow escalations and workspace updates",
                                checked = preferences.systemEnabled,
                                onCheckedChange = { onUpdatePreferences(preferences.copy(systemEnabled = it)) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PrefToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
