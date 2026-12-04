package android.scace.io.ui.screens.settings

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import android.scace.io.R
import android.scace.io.auth.AndroidPasskeyServerConfig
import android.scace.io.auth.ServerPasskeyRecord
import android.scace.io.data.local.PasskeyEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.platform.PasskeyRegistrationResult
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

private sealed interface PasskeyDialogTarget {
    data class Local(val entity: PasskeyEntity) : PasskeyDialogTarget
    data class Server(val record: ServerPasskeyRecord) : PasskeyDialogTarget
}

@Composable
fun PasskeysScreen(
    preferences: UserPreferences,
    passkeys: List<PasskeyEntity>,
    serverPasskeys: List<ServerPasskeyRecord> = emptyList(),
    androidPasskeyConfig: AndroidPasskeyServerConfig? = null,
    isBusy: Boolean,
    onBack: () -> Unit,
    onRefreshServerPasskeys: () -> Unit = {},
    onCreatePasskey: (Context, (PasskeyRegistrationResult) -> Unit) -> Unit,
    onRenamePasskey: (PasskeyEntity, String) -> Unit,
    onDeletePasskey: (String) -> Unit,
    onRenameServerPasskey: (ServerPasskeyRecord, String) -> Unit = { _, _ -> },
    onDeleteServerPasskey: (ServerPasskeyRecord) -> Unit = {}
) {
    val context = LocalContext.current
    val ext = LocalScaceExtended.current
    var feedbackMessage by remember { mutableStateOf<String?>(null) }
    var isErrorFeedback by remember { mutableStateOf(false) }
    var renameTarget by remember { mutableStateOf<PasskeyDialogTarget?>(null) }
    var renameText by remember { mutableStateOf("") }
    var deleteTarget by remember { mutableStateOf<PasskeyDialogTarget?>(null) }
    var showDomainSetup by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        onRefreshServerPasskeys()
    }

    val effectiveRpId = androidPasskeyConfig?.rpId?.ifBlank { null } ?: ScacePasskeyManager.RP_ID
    val effectiveAssetLinksUrl = androidPasskeyConfig?.assetLinksUrl?.ifBlank { null }
        ?: ScacePasskeyManager.ASSET_LINKS_URL
    val totalCount = if (serverPasskeys.isNotEmpty()) serverPasskeys.size else passkeys.size

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Passkeys",
                subtitle = "Relying Party · $effectiveRpId",
                onBack = onBack,
                actions = {
                    IconButton(
                        onClick = onRefreshServerPasskeys,
                        modifier = Modifier.testTag("refresh_passkeys_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Refresh,
                            contentDescription = "Refresh passkeys from server"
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
                    .testTag("passkeys_list"),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                item {
                    if (isErrorFeedback && feedbackMessage != null) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = MaterialTheme.colorScheme.errorContainer,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = feedbackMessage.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
                            )
                        }
                    } else {
                        ScaceFeedbackBanner(
                            visible = feedbackMessage != null,
                            message = feedbackMessage.orEmpty()
                        )
                    }
                }

                // Hero Card: Register Passkey
                item {
                    ScaceCard {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    painter = painterResource(id = R.drawable.ic_passkey),
                                    contentDescription = "Passkey icon",
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(24.dp)
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Passwordless Sign-In",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "${preferences.workEmail} · ${preferences.staffId}",
                                    style = ext.monoStyle,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            StatusPill(text = effectiveRpId, tone = StatusTone.INFO)
                        }

                        Text(
                            text = "Passkeys let you sign in to Scace Workforce using your fingerprint, face unlock, or hardware key via Android Credential Manager.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        Button(
                            onClick = {
                                feedbackMessage = null
                                isErrorFeedback = false
                                onCreatePasskey(context) { result ->
                                    when (result) {
                                        is PasskeyRegistrationResult.Success -> {
                                            isErrorFeedback = false
                                            feedbackMessage = "Passkey created and synced for ${result.passkey.rpId}."
                                        }
                                        is PasskeyRegistrationResult.Cancelled -> {
                                            isErrorFeedback = false
                                            feedbackMessage = result.message
                                        }
                                        is PasskeyRegistrationResult.Error -> {
                                            isErrorFeedback = true
                                            feedbackMessage = result.message
                                        }
                                    }
                                }
                            },
                            enabled = !isBusy,
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("create_passkey_button")
                        ) {
                            if (isBusy) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = MaterialTheme.colorScheme.onPrimary
                                )
                                Text(
                                    text = "  Waiting for Credential Manager...",
                                    style = MaterialTheme.typography.labelLarge
                                )
                            } else {
                                Icon(
                                    painter = painterResource(id = R.drawable.ic_passkey),
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "  Create a passkey",
                                    style = MaterialTheme.typography.labelLarge
                                )
                            }
                        }
                    }
                }

                // Saved Passkeys Section
                item {
                    ScaceSectionHeader(title = "Registered Passkeys ($totalCount)")
                }

                if (totalCount == 0) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("passkeys_empty_state")
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    painter = painterResource(id = R.drawable.ic_passkey),
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(32.dp)
                                )
                                Text(
                                    text = "No passkeys registered yet",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Tap \"Create a passkey\" above to bind a passkey for $effectiveRpId to your credential provider.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                    }
                } else if (serverPasskeys.isNotEmpty()) {
                    items(serverPasskeys, key = { it.id }) { record ->
                        PasskeyDisplayCard(
                            credentialId = record.credentialId.ifBlank { record.id },
                            label = record.name,
                            providerSubtitle = "${record.authenticatorAttachment} · ${record.rpId}",
                            isSynced = record.backedUp,
                            metaLine = "ID: ${record.credentialId.ifBlank { record.id }.take(18)}… · Created ${record.createdAt}${record.lastUsedAt?.let { " · Used $it" } ?: ""}",
                            monoStyle = ext.monoStyle,
                            onRename = {
                                renameTarget = PasskeyDialogTarget.Server(record)
                                renameText = record.name
                            },
                            onDelete = {
                                deleteTarget = PasskeyDialogTarget.Server(record)
                            }
                        )
                    }
                } else {
                    items(passkeys, key = { it.credentialId }) { passkey ->
                        PasskeyDisplayCard(
                            credentialId = passkey.credentialId,
                            label = passkey.label,
                            providerSubtitle = "${passkey.providerName} · ${passkey.rpId}",
                            isSynced = passkey.isSynced,
                            metaLine = "ID: ${passkey.credentialId.take(18)}… · Created ${passkey.createdAtLabel} · ${passkey.lastUsedLabel}",
                            monoStyle = ext.monoStyle,
                            onRename = {
                                renameTarget = PasskeyDialogTarget.Local(passkey)
                                renameText = passkey.label
                            },
                            onDelete = {
                                deleteTarget = PasskeyDialogTarget.Local(passkey)
                            }
                        )
                    }
                }

                // Digital Asset Links Verification Info
                item {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { showDomainSetup = !showDomainSetup }
                                .padding(14.dp)
                                .testTag("toggle_domain_setup_button"),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.VerifiedUser,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(20.dp)
                                )
                                Column {
                                    Text(
                                        text = "Domain Verification ($effectiveRpId)",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = "Digital Asset Links & SHA-256 fingerprint",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            Icon(
                                imageVector = if (showDomainSetup) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                contentDescription = if (showDomainSetup) "Collapse domain setup" else "Expand domain setup",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                if (showDomainSetup) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.padding(14.dp)
                            ) {
                                Text(
                                    text = "Android Credential Manager verifies relying party $effectiveRpId via:",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = effectiveAssetLinksUrl,
                                    style = ext.monoStyle,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerLowest,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = ScacePasskeyManager.buildAssetLinksJson(),
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(10.dp)
                                    )
                                }
                            }
                        }
                    }

                    item {
                        OutlinedButton(
                            onClick = {
                                val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                clipboard.setPrimaryClip(
                                    ClipData.newPlainText(
                                        "assetlinks.json",
                                        ScacePasskeyManager.buildAssetLinksJson()
                                    )
                                )
                                isErrorFeedback = false
                                feedbackMessage = "Copied assetlinks.json for $effectiveRpId to clipboard."
                            },
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("copy_assetlinks_button")
                        ) {
                            Icon(
                                imageVector = Icons.Default.ContentCopy,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Text("  Copy assetlinks.json", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            }
        }
    }

    if (renameTarget != null) {
        val target = renameTarget!!
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            title = { Text("Rename passkey") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Choose a descriptive name to recognize this passkey in Scace.",
                        style = MaterialTheme.typography.bodySmall
                    )
                    OutlinedTextField(
                        value = renameText,
                        onValueChange = { renameText = it },
                        singleLine = true,
                        label = { Text("Passkey label") },
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("rename_passkey_input")
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        when (target) {
                            is PasskeyDialogTarget.Local -> onRenamePasskey(target.entity, renameText)
                            is PasskeyDialogTarget.Server -> onRenameServerPasskey(target.record, renameText)
                        }
                        renameTarget = null
                    },
                    modifier = Modifier.testTag("confirm_rename_passkey_button")
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { renameTarget = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    if (deleteTarget != null) {
        val target = deleteTarget!!
        val isLast = totalCount <= 1
        val targetLabel = when (target) {
            is PasskeyDialogTarget.Local -> target.entity.label
            is PasskeyDialogTarget.Server -> target.record.name
        }
        val targetRpId = when (target) {
            is PasskeyDialogTarget.Local -> target.entity.rpId
            is PasskeyDialogTarget.Server -> target.record.rpId
        }
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Delete passkey?") },
            text = {
                Text(
                    text = if (isLast) {
                        "This is your last passkey for $targetRpId. Deleting it means you will need your Scace password, Email OTP, or SSO to sign in until you register another passkey."
                    } else {
                        "Remove \"$targetLabel\" from Scace?"
                    },
                    style = MaterialTheme.typography.bodyMedium
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        when (target) {
                            is PasskeyDialogTarget.Local -> onDeletePasskey(target.entity.credentialId)
                            is PasskeyDialogTarget.Server -> onDeleteServerPasskey(target.record)
                        }
                        deleteTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    modifier = Modifier.testTag("confirm_delete_passkey_button")
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { deleteTarget = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun PasskeyDisplayCard(
    credentialId: String,
    label: String,
    providerSubtitle: String,
    isSynced: Boolean,
    metaLine: String,
    monoStyle: androidx.compose.ui.text.TextStyle,
    onRename: () -> Unit,
    onDelete: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("passkey_card_$credentialId")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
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
                            text = label,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = providerSubtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                StatusPill(
                    text = if (isSynced) "Synced" else "Device-bound",
                    tone = if (isSynced) StatusTone.SUCCESS else StatusTone.WARNING
                )
            }

            Text(
                text = metaLine,
                style = monoStyle,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End
            ) {
                IconButton(
                    onClick = onRename,
                    modifier = Modifier.testTag("rename_passkey_$credentialId")
                ) {
                    Icon(
                        imageVector = Icons.Default.Edit,
                        contentDescription = "Rename passkey",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                IconButton(
                    onClick = onDelete,
                    modifier = Modifier.testTag("delete_passkey_$credentialId")
                ) {
                    Icon(
                        imageVector = Icons.Default.Delete,
                        contentDescription = "Delete",
                        tint = MaterialTheme.colorScheme.error
                    )
                }
            }
        }
    }
}
