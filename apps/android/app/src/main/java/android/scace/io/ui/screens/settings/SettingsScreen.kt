package android.scace.io.ui.screens.settings

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.platform.NotificationHelper
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StaffAvatar
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended
import android.scace.io.ui.theme.ThemeMode

@Composable
fun SettingsScreen(
    preferences: UserPreferences,
    branches: List<BranchEntity>,
    passkeyCount: Int = 0,
    onOpenAccountSettings: () -> Unit,
    onOpenPasskeys: () -> Unit = {},
    onOpenDefaultBranch: () -> Unit,
    onOpenLanguageRegion: () -> Unit,
    onOpenAppearance: () -> Unit,
    onOpenProfile: () -> Unit,
    onUpdateNotificationToggles: (Boolean, Boolean, Boolean) -> Unit,
    onToggleBiometric: (Boolean) -> Unit,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    val ext = LocalScaceExtended.current
    var hasOsNotificationPermission by remember {
        mutableStateOf(NotificationHelper.hasNotificationPermission(context))
    }
    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasOsNotificationPermission = granted
    }
    val requestNotificationPermissionIfNeeded: (Boolean) -> Unit = { enabling ->
        hasOsNotificationPermission = NotificationHelper.hasNotificationPermission(context)
        if (enabling && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasOsNotificationPermission) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
    val branchName = branches.firstOrNull { it.code == preferences.defaultBranchCode }?.name
        ?: branches.firstOrNull()?.name
        ?: preferences.activeOrganizationName.ifBlank { "No branch selected" }
    val userInitials = preferences.fullName.trim()
        .split(Regex("\\s+"))
        .filter { it.isNotBlank() }
        .take(2)
        .mapNotNull { it.firstOrNull()?.uppercaseChar() }
        .joinToString("")
        .ifBlank { "SC" }
    val themeSummary = when (preferences.themeMode) {
        ThemeMode.SYSTEM -> "System Default (Discord Dark / Light)"
        ThemeMode.DARK -> "Discord Dark"
        ThemeMode.LIGHT -> "Light Mode"
    }
    val langSummary = when (preferences.appLanguage) {
        "sw-KE" -> "Kiswahili · EAT (UTC+3)"
        "en-GB" -> "English (UK) · EAT (UTC+3)"
        else -> "English (KE) · EAT (UTC+3)"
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
                    Column {
                        Text(
                            text = "Settings & Account",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Preferences & security",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    TextButton(onClick = onOpenProfile, modifier = Modifier.testTag("settings_profile_done")) {
                        Text("Profile", style = MaterialTheme.typography.labelMedium)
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
                modifier = Modifier.adaptiveContentWidth(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Account Identity Block
                item {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                StaffAvatar(avatarKey = null, initials = userInitials, size = 44.dp)
                                Column {
                                    Text(
                                        text = preferences.fullName.ifBlank { "Signed-In Staff" },
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = preferences.workEmail.ifBlank { "Account synced" },
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            OutlinedButton(
                                onClick = onOpenAccountSettings,
                                shape = RoundedCornerShape(6.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                modifier = Modifier.testTag("edit_account_button")
                            ) {
                                Text("Edit", style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }

                // App Preferences
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "App Preferences")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                SettingsNavRow(
                                    title = "Default Branch",
                                    subtitle = branchName,
                                    onClick = onOpenDefaultBranch,
                                    testTag = "nav_default_branch"
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                SettingsNavRow(
                                    title = "Language & Region",
                                    subtitle = langSummary,
                                    onClick = onOpenLanguageRegion,
                                    testTag = "nav_language_region"
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                SettingsNavRow(
                                    title = "Appearance",
                                    subtitle = themeSummary,
                                    onClick = onOpenAppearance,
                                    testTag = "nav_appearance"
                                )
                            }
                        }
                    }
                }

                // Notifications
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Notifications")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasOsNotificationPermission) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable {
                                                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                            }
                                            .padding(14.dp)
                                            .testTag("settings_enable_os_notifications_row"),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text("Device Notifications Blocked", style = MaterialTheme.typography.titleMedium)
                                            Text(
                                                text = "Tap to allow Android status-bar alerts",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        StatusPill(text = "Enable", tone = StatusTone.WARNING)
                                    }
                                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                }
                                SettingsToggleRow(
                                    title = "Shift Reminders",
                                    subtitle = "Alert 30 mins before shift start",
                                    checked = preferences.shiftReminders,
                                    onCheckedChange = { enabled ->
                                        requestNotificationPermissionIfNeeded(enabled)
                                        onUpdateNotificationToggles(enabled, preferences.taskAssignments, preferences.swapLeaveUpdates)
                                    }
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                SettingsToggleRow(
                                    title = "Task Assignments",
                                    subtitle = "Push alert for high-priority tasks",
                                    checked = preferences.taskAssignments,
                                    onCheckedChange = { enabled ->
                                        requestNotificationPermissionIfNeeded(enabled)
                                        onUpdateNotificationToggles(preferences.shiftReminders, enabled, preferences.swapLeaveUpdates)
                                    }
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                SettingsToggleRow(
                                    title = "Swap & Leave Updates",
                                    subtitle = "Notify when supervisor approves",
                                    checked = preferences.swapLeaveUpdates,
                                    onCheckedChange = { enabled ->
                                        requestNotificationPermissionIfNeeded(enabled)
                                        onUpdateNotificationToggles(preferences.shiftReminders, preferences.taskAssignments, enabled)
                                    }
                                )
                            }
                        }
                    }
                }

                // Account & Security
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Account & Security")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                SettingsToggleRow(
                                    title = "Biometric Unlock",
                                    subtitle = "Use fingerprint to clock in & open app",
                                    checked = preferences.biometricUnlock,
                                    onCheckedChange = onToggleBiometric
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Two-Factor Auth (Scace Auth)", style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            text = preferences.phoneNumber.ifBlank { "Email OTP & Passkeys active" },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    StatusPill(text = "Enabled", tone = StatusTone.SUCCESS)
                                }
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                SettingsNavRow(
                                    title = "Passkeys (auth.scace.io)",
                                    subtitle = if (passkeyCount == 0) {
                                        "No passkey registered · Register via Credential Manager"
                                    } else {
                                        "$passkeyCount passkey${if (passkeyCount == 1) "" else "s"} registered"
                                    },
                                    onClick = onOpenPasskeys,
                                    testTag = "nav_passkeys"
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                SettingsNavRow(
                                    title = "Change Password & Staff PIN",
                                    subtitle = if (preferences.staffPin.isNotBlank()) "4-digit terminal PIN set" else "Configure password & terminal PIN",
                                    onClick = onOpenAccountSettings,
                                    testTag = "nav_change_pin"
                                )
                            }
                        }
                    }
                }

                // Sign Out
                item {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(bottom = 12.dp)
                    ) {
                        OutlinedButton(
                            onClick = onSignOut,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("settings_signout_button")
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                            Text("  Sign Out of Scace Workforce", style = MaterialTheme.typography.labelLarge)
                        }
                        Text(
                            text = "Scace Workforce v2.4 · Android",
                            style = ext.monoStyle,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsNavRow(
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    testTag: String
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(14.dp)
            .testTag(testTag),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Icon(
            imageVector = Icons.Default.ChevronRight,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@Composable
private fun SettingsToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onCheckedChange(!checked) }
            .padding(horizontal = 14.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
