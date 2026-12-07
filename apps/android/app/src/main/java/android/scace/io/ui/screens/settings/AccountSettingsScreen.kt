package android.scace.io.ui.screens.settings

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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Devices
import androidx.compose.material.icons.filled.LockReset
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import android.scace.io.R
import android.scace.io.data.local.ActiveSessionEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun AccountSettingsScreen(
    preferences: UserPreferences,
    sessions: List<ActiveSessionEntity>,
    passkeyCount: Int = 0,
    bannerMessage: String? = null,
    onBack: () -> Unit,
    onOpenPasskeys: () -> Unit = {},
    onSaveAccount: (fullName: String, workEmail: String, phone: String, emergency: String, newPin: String?) -> Unit,
    onChangePassword: (currentPassword: String, newPassword: String, revokeOtherSessions: Boolean, onSuccess: () -> Unit) -> Unit = { _, _, _, _ -> },
    onRevokeSession: (ActiveSessionEntity) -> Unit,
    onSignOutAllDevices: () -> Unit
) {
    val ext = LocalScaceExtended.current
    var fullName by remember(preferences.fullName) { mutableStateOf(preferences.fullName) }
    var workEmail by remember(preferences.workEmail) { mutableStateOf(preferences.workEmail) }
    var phone by remember(preferences.phoneNumber) { mutableStateOf(preferences.phoneNumber) }
    var emergency by remember(preferences.emergencyContact) { mutableStateOf(preferences.emergencyContact) }
    var newPin by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    var pinError by remember { mutableStateOf<String?>(null) }
    var feedbackMessage by remember { mutableStateOf<String?>(null) }
    var showPasswordDialog by remember { mutableStateOf(false) }
    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var revokeOtherSessionsOnPasswordChange by remember { mutableStateOf(false) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var isUpdatingPassword by remember { mutableStateOf(false) }

    LaunchedEffect(bannerMessage) {
        if (!bannerMessage.isNullOrBlank()) {
            isUpdatingPassword = false
            feedbackMessage = bannerMessage
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Account Settings",
                subtitle = "Identity, PIN & active devices",
                onBack = onBack,
                actions = {
                    Button(
                        onClick = {
                            if (newPin.isNotEmpty() && (newPin.length != 4 || newPin != confirmPin)) {
                                pinError = if (newPin.length != 4) "PIN must be 4 digits." else "PIN confirmation does not match."
                            } else {
                                pinError = null
                                onSaveAccount(
                                    fullName.trim().ifEmpty { preferences.fullName },
                                    workEmail.trim().ifEmpty { preferences.workEmail },
                                    phone.trim().ifEmpty { preferences.phoneNumber },
                                    emergency.trim().ifEmpty { preferences.emergencyContact },
                                    newPin.takeIf { it.length == 4 }
                                )
                                newPin = ""
                                confirmPin = ""
                                feedbackMessage = "Syncing account details…"
                            }
                        },
                        shape = RoundedCornerShape(6.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                        modifier = Modifier.testTag("save_account_button")
                    ) {
                        Text("Save", style = MaterialTheme.typography.labelMedium)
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
                        visible = feedbackMessage != null,
                        message = feedbackMessage.orEmpty()
                    )
                }

                // Identity & Contact
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Identity & Contact")
                        ScaceCard {
                            Text("Full Name", style = MaterialTheme.typography.labelMedium)
                            OutlinedTextField(
                                value = fullName,
                                onValueChange = { fullName = it },
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("account_full_name_input")
                            )

                            Text("Work Email", style = MaterialTheme.typography.labelMedium)
                            OutlinedTextField(
                                value = workEmail,
                                onValueChange = { workEmail = it },
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("account_email_input")
                            )

                            Text("Mobile Number", style = MaterialTheme.typography.labelMedium)
                            OutlinedTextField(
                                value = phone,
                                onValueChange = { phone = it },
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("account_phone_input")
                            )

                            Text("Emergency Contact", style = MaterialTheme.typography.labelMedium)
                            OutlinedTextField(
                                value = emergency,
                                onValueChange = { emergency = it },
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("account_emergency_input")
                            )
                        }
                    }
                }

                // 4-Digit POS Clock-In PIN & Password
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "4-Digit POS Clock-In PIN")
                        ScaceCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text("New PIN", style = MaterialTheme.typography.labelMedium)
                                    OutlinedTextField(
                                        value = newPin,
                                        onValueChange = { if (it.length <= 4 && it.all(Char::isDigit)) newPin = it },
                                        placeholder = { Text("••••") },
                                        singleLine = true,
                                        visualTransformation = PasswordVisualTransformation(),
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("new_pin_input")
                                    )
                                }
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text("Confirm PIN", style = MaterialTheme.typography.labelMedium)
                                    OutlinedTextField(
                                        value = confirmPin,
                                        onValueChange = { if (it.length <= 4 && it.all(Char::isDigit)) confirmPin = it },
                                        placeholder = { Text("••••") },
                                        singleLine = true,
                                        visualTransformation = PasswordVisualTransformation(),
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("confirm_pin_input")
                                    )
                                }
                            }
                            if (pinError != null) {
                                Text(
                                    text = pinError!!,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.error
                                )
                            }
                            OutlinedButton(
                                onClick = { showPasswordDialog = true },
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("open_password_reset_button")
                            ) {
                                Icon(Icons.Default.LockReset, contentDescription = null, modifier = Modifier.size(18.dp))
                                Text("  Update Account Password", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }

                // Passkeys (auth.scace.io)
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Passkeys (${ScacePasskeyManager.RP_ID})")
                        ScaceCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(
                                        painter = painterResource(id = R.drawable.ic_passkey),
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(22.dp)
                                    )
                                    Column {
                                        Text(
                                            text = "WebAuthn Passkeys",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = if (passkeyCount == 0) {
                                                "No passkeys saved for ${ScacePasskeyManager.RP_ID}"
                                            } else {
                                                "$passkeyCount passkey${if (passkeyCount == 1) "" else "s"} active for ${ScacePasskeyManager.RP_ID}"
                                            },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                                OutlinedButton(
                                    onClick = onOpenPasskeys,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier.testTag("manage_passkeys_button")
                                ) {
                                    Text("Manage", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                    }
                }

                // Active Sessions
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Active Sessions")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (sessions.isEmpty()) {
                                Text(
                                    text = "Current session is secured via Scace Encrypted Token Store.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(14.dp)
                                )
                            } else {
                                Column {
                                    sessions.forEachIndexed { idx, session ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(14.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Row(
                                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Default.Devices,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    modifier = Modifier.size(20.dp)
                                                )
                                                Column {
                                                    Text(
                                                        text = session.deviceName,
                                                        style = MaterialTheme.typography.titleMedium,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Text(
                                                        text = session.locationAndTime,
                                                        style = ext.monoStyle,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                            when {
                                                session.isCurrentDevice -> StatusPill(text = "This Device", tone = StatusTone.SUCCESS)
                                                session.isRevoked -> StatusPill(text = "Revoked", tone = StatusTone.ERROR)
                                                else -> OutlinedButton(
                                                    onClick = {
                                                        onRevokeSession(session)
                                                        feedbackMessage = "Revoking session on ${session.deviceName}…"
                                                    },
                                                    enabled = session.token.isNotBlank(),
                                                    shape = RoundedCornerShape(6.dp),
                                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                                    modifier = Modifier.testTag("revoke_session_${session.id}")
                                                ) {
                                                    Text("Revoke", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
                                                }
                                            }
                                        }
                                        if (idx < sessions.lastIndex) {
                                            HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    OutlinedButton(
                        onClick = onSignOutAllDevices,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        shape = RoundedCornerShape(6.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("signout_all_devices_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                        Text("  Sign Out of All Devices", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }

    if (showPasswordDialog) {
        AlertDialog(
            onDismissRequest = {
                if (!isUpdatingPassword) {
                    showPasswordDialog = false
                    passwordError = null
                }
            },
            title = { Text("Update Password") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Enter your current password and choose a new password (8+ characters).",
                        style = MaterialTheme.typography.bodySmall
                    )
                    OutlinedTextField(
                        value = currentPassword,
                        onValueChange = {
                            currentPassword = it
                            passwordError = null
                        },
                        label = { Text("Current Password") },
                        singleLine = true,
                        enabled = !isUpdatingPassword,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("current_password_input")
                    )
                    OutlinedTextField(
                        value = newPassword,
                        onValueChange = {
                            newPassword = it
                            passwordError = null
                        },
                        label = { Text("New Password") },
                        singleLine = true,
                        enabled = !isUpdatingPassword,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("new_password_input")
                    )
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Checkbox(
                            checked = revokeOtherSessionsOnPasswordChange,
                            onCheckedChange = { revokeOtherSessionsOnPasswordChange = it },
                            enabled = !isUpdatingPassword
                        )
                        Text(
                            text = "Sign out other devices after update",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    val dialogError = passwordError ?: bannerMessage
                    if (!dialogError.isNullOrBlank()) {
                        Text(
                            text = dialogError,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = !isUpdatingPassword,
                    onClick = {
                        when {
                            currentPassword.isBlank() -> passwordError = "Current password is required."
                            newPassword.length < 8 -> passwordError = "New password must be at least 8 characters."
                            else -> {
                                passwordError = null
                                isUpdatingPassword = true
                                onChangePassword(
                                    currentPassword,
                                    newPassword,
                                    revokeOtherSessionsOnPasswordChange
                                ) {
                                    isUpdatingPassword = false
                                    showPasswordDialog = false
                                    currentPassword = ""
                                    newPassword = ""
                                    revokeOtherSessionsOnPasswordChange = false
                                    feedbackMessage = "Account password updated."
                                }
                            }
                        }
                    },
                    modifier = Modifier.testTag("confirm_password_update_button")
                ) {
                    Text(if (isUpdatingPassword) "Updating…" else "Update")
                }
            },
            dismissButton = {
                TextButton(
                    enabled = !isUpdatingPassword,
                    onClick = {
                        showPasswordDialog = false
                        passwordError = null
                    }
                ) {
                    Text("Cancel")
                }
            }
        )
    }
}
