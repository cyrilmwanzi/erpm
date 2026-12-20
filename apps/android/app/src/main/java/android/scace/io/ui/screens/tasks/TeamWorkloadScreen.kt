package android.scace.io.ui.screens.tasks

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.unit.dp
import android.scace.io.auth.WorkloadBoardDto
import android.scace.io.data.local.TaskEntity
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth

@Composable
fun TeamWorkloadScreen(
    workload: WorkloadBoardDto?,
    tasks: List<TaskEntity>,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onAssignBalanced: (workItemIds: List<String>, preferredStaffId: String?, overrideCapacity: Boolean, overrideReason: String?) -> Unit
) {
    val openTasks = remember(tasks) { tasks.filter { it.status != "Completed" } }
    var selectedTaskIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var showOverrideDialog by remember { mutableStateOf(false) }
    var targetStaffId by remember { mutableStateOf<String?>(null) }
    var overrideReason by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        onRefresh()
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Team Workload",
                subtitle = "${workload?.items?.size ?: 0} staff · ${workload?.windowDays ?: 7}d window",
                onBack = onBack,
                actions = {
                    TextButton(onClick = onRefresh) { Text("Refresh") }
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
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                item {
                    ScaceSectionHeader(title = "Staff Capacity & Utilization")
                }

                val staffItems = workload?.items.orEmpty()
                if (staffItems.isEmpty()) {
                    item {
                        ScaceCard {
                            Text(
                                "No workload records returned for this window.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                } else {
                    items(staffItems, key = { it.staffId }) { member ->
                        val ratio = (member.utilizationPct / 100f).coerceIn(0f, 1f)
                        val tone = when {
                            member.utilizationPct >= 95 -> StatusTone.ERROR
                            member.utilizationPct >= 80 -> StatusTone.WARNING
                            else -> StatusTone.SUCCESS
                        }
                        ScaceCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(member.displayName, style = MaterialTheme.typography.titleSmall)
                                    Text(
                                        "${member.roleLabel.ifBlank { "Staff" }} · ${member.activeTaskCount} active · ${member.blockedTaskCount} blocked",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                StatusPill(text = "${member.utilizationPct}%", tone = tone)
                            }
                            LinearProgressIndicator(
                                progress = { ratio },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(8.dp)
                                    .clip(RoundedCornerShape(4.dp)),
                                color = when (tone) {
                                    StatusTone.ERROR -> MaterialTheme.colorScheme.error
                                    StatusTone.WARNING -> MaterialTheme.colorScheme.tertiary
                                    else -> MaterialTheme.colorScheme.primary
                                }
                            )
                            Text(
                                "${member.assignedMinutes} / ${member.capacityMinutes} min allocated",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (selectedTaskIds.isNotEmpty()) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(onClick = {
                                        if (member.utilizationPct >= 95) {
                                            targetStaffId = member.staffId
                                            showOverrideDialog = true
                                        } else {
                                            onAssignBalanced(selectedTaskIds.toList(), member.staffId, false, null)
                                            selectedTaskIds = emptySet()
                                        }
                                    }) {
                                        Text("Assign Selected (${selectedTaskIds.size})")
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        ScaceSectionHeader(title = "Select Tasks to Balance (${openTasks.size})")
                        if (selectedTaskIds.isNotEmpty()) {
                            Button(
                                onClick = {
                                    onAssignBalanced(selectedTaskIds.toList(), null, false, null)
                                    selectedTaskIds = emptySet()
                                },
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text("Auto-Balance (${selectedTaskIds.size})")
                            }
                        }
                    }
                }

                items(openTasks.take(15), key = { it.id }) { task ->
                    val checked = task.id in selectedTaskIds
                    ScaceCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Checkbox(
                                checked = checked,
                                onCheckedChange = {
                                    selectedTaskIds = if (it) selectedTaskIds + task.id else selectedTaskIds - task.id
                                }
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(task.title, style = MaterialTheme.typography.titleSmall)
                                Text(
                                    "${task.priority} · ${task.status} · ${task.assignee.ifBlank { "Unassigned" }}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showOverrideDialog) {
        AlertDialog(
            onDismissRequest = { showOverrideDialog = false },
            title = { Text("Staff near capacity") },
            text = {
                OutlinedTextField(
                    value = overrideReason,
                    onValueChange = { overrideReason = it },
                    label = { Text("Override reason") },
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(onClick = {
                    onAssignBalanced(selectedTaskIds.toList(), targetStaffId, true, overrideReason.ifBlank { "Manager capacity override" })
                    selectedTaskIds = emptySet()
                    overrideReason = ""
                    showOverrideDialog = false
                }) { Text("Override & Assign") }
            },
            dismissButton = { TextButton(onClick = { showOverrideDialog = false }) { Text("Cancel") } }
        )
    }
}
