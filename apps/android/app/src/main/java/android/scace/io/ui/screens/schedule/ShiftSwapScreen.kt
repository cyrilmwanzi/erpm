package android.scace.io.ui.screens.schedule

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
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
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
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun ShiftSwapScreen(
    shift: ShiftEntity?,
    teamMembers: List<TeamMemberEntity>,
    onBack: () -> Unit,
    onSendSwap: (shiftId: String, mode: String, teammate: String, reason: String) -> Unit
) {
    val ext = LocalScaceExtended.current
    var swapMode by remember { mutableStateOf("Teammate") }
    val eligible = remember(teamMembers) {
        teamMembers.filter { it.name == "Samuel Kiprop" || it.name == "Amina Hassan" }
            .ifEmpty { teamMembers }
    }
    var selectedTeammate by remember(eligible) { mutableStateOf(eligible.firstOrNull()?.name ?: "Samuel Kiprop") }
    var reason by remember { mutableStateOf("") }
    var sentBanner by remember { mutableStateOf(false) }

    val shiftId = shift?.id ?: "SHF-8849"

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Shift Swap Request",
                subtitle = "Requires supervisor approval",
                onBack = onBack
            )
        },
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainerLowest,
                tonalElevation = 2.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.windowInsetsPadding(WindowInsets.navigationBars)) {
                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Button(
                            onClick = {
                                onSendSwap(
                                    shiftId,
                                    swapMode,
                                    if (swapMode == "Teammate") selectedTeammate else "Open Pool",
                                    reason
                                )
                                sentBanner = true
                            },
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .adaptiveContentWidth()
                                .height(48.dp)
                                .testTag("send_swap_button")
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                            Text(
                                text = if (sentBanner) "  Swap Request Sent" else "  Send Swap Request",
                                style = MaterialTheme.typography.labelLarge
                            )
                        }
                    }
                }
            }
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
                        visible = sentBanner,
                        message = "Shift swap request for $shiftId submitted to supervisor."
                    )
                }

                // Selected Shift Card
                item {
                    ScaceCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "SELECTED SHIFT",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Text(
                                text = shiftId,
                                style = ext.monoStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Text(
                            text = "${shift?.dateLabel ?: "Fri, Nov 28"} · ${shift?.timeRange ?: "08:00 – 16:30 EAT"}",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "${shift?.station ?: "Line B · Central Hub"} · ${shift?.roleLabel ?: "QA Lead"}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                // Swap Mode Toggle
                item {
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(4.dp),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            listOf("Teammate" to "Swap with Teammate", "OpenPool" to "Drop to Open Pool").forEach { (key, label) ->
                                val selected = swapMode == key
                                Surface(
                                    shape = RoundedCornerShape(4.dp),
                                    color = if (selected) MaterialTheme.colorScheme.surfaceContainerLowest else MaterialTheme.colorScheme.surfaceContainer,
                                    border = if (selected) BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant) else null,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(4.dp))
                                        .clickable { swapMode = key }
                                ) {
                                    Box(
                                        modifier = Modifier.padding(vertical = 8.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = label,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = if (selected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Eligible Teammates
                if (swapMode == "Teammate") {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = "Eligible Teammates",
                                style = MaterialTheme.typography.headlineSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column {
                                    eligible.forEachIndexed { idx, member ->
                                        val isSelected = selectedTeammate == member.name
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable { selectedTeammate = member.name }
                                                .padding(12.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                RadioButton(
                                                    selected = isSelected,
                                                    onClick = { selectedTeammate = member.name }
                                                )
                                                Column {
                                                    Text(member.name, style = MaterialTheme.typography.titleMedium)
                                                    Text(member.qualificationNote, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                            }
                                            StatusPill(
                                                text = if (member.name == "Samuel Kiprop") "Available" else "Trade",
                                                tone = if (member.name == "Samuel Kiprop") StatusTone.SUCCESS else StatusTone.INFO
                                            )
                                        }
                                        if (idx < eligible.lastIndex) {
                                            HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Reason
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Reason for Swap", style = MaterialTheme.typography.labelMedium)
                        OutlinedTextField(
                            value = reason,
                            onValueChange = { reason = it },
                            placeholder = { Text("Add a short note for your supervisor...") },
                            minLines = 3,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }
}
