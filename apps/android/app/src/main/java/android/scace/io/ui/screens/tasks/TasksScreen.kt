package android.scace.io.ui.screens.tasks

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.CheckBox
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

private enum class TaskFilter { ALL, DUE_TODAY, IN_REVIEW, BLOCKED, COMPLETED }

@Composable
fun TasksScreen(
    tasks: List<TaskEntity>,
    onToggleTask: (TaskEntity, Boolean) -> Unit,
    onOpenTaskDetail: (String) -> Unit,
    onOpenCreateTask: () -> Unit,
    canManage: Boolean = false,
    teamMembers: List<TeamMemberEntity> = emptyList(),
    onOpenWorkload: () -> Unit = {},
    onBulkAssign: (List<String>, String?) -> Unit = { _, _ -> },
    onBulkUpdateStatus: (List<String>, String) -> Unit = { _, _ -> }
) {
    val ext = LocalScaceExtended.current
    var filter by remember { mutableStateOf(TaskFilter.ALL) }
    var searchQuery by remember { mutableStateOf("") }
    var bulkMode by remember { mutableStateOf(false) }
    var selectedIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var showBulkAssignDialog by remember { mutableStateOf(false) }

    val openCount = tasks.count { it.status != "Completed" }
    val dueTodayCount = tasks.count { it.isDueToday && it.status != "Completed" }
    val inReviewCount = tasks.count { it.status == "In Review" || it.status == "Rework" }
    val blockedCount = tasks.count { it.status.equals("Blocked", ignoreCase = true) }
    val completedCount = tasks.count { it.status == "Completed" }

    val filteredTasks = remember(tasks, filter, searchQuery) {
        val byFilter = when (filter) {
            TaskFilter.ALL -> tasks
            TaskFilter.DUE_TODAY -> tasks.filter { it.isDueToday && it.status != "Completed" }
            TaskFilter.IN_REVIEW -> tasks.filter { it.status == "In Review" || it.status == "Rework" }
            TaskFilter.BLOCKED -> tasks.filter { it.status.equals("Blocked", ignoreCase = true) }
            TaskFilter.COMPLETED -> tasks.filter { it.status == "Completed" }
        }
        val q = searchQuery.trim()
        if (q.isEmpty()) byFilter
        else byFilter.filter {
            it.title.contains(q, ignoreCase = true) ||
                it.itemNumber.contains(q, ignoreCase = true) ||
                it.stationArea.contains(q, ignoreCase = true) ||
                it.assignee.contains(q, ignoreCase = true)
        }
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
                            text = "My Tasks",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "$openCount open · $dueTodayCount due today",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (canManage) {
                            IconButton(
                                onClick = onOpenWorkload,
                                modifier = Modifier.testTag("team_workload_button")
                            ) {
                                Icon(Icons.Default.BarChart, contentDescription = "Team workload")
                            }
                            IconButton(
                                onClick = {
                                    bulkMode = !bulkMode
                                    if (!bulkMode) selectedIds = emptySet()
                                },
                                modifier = Modifier.testTag("bulk_mode_button")
                            ) {
                                Icon(
                                    if (bulkMode) Icons.Default.Close else Icons.Default.CheckBox,
                                    contentDescription = if (bulkMode) "Exit bulk select" else "Bulk select"
                                )
                            }
                        }
                        Button(
                            onClick = onOpenCreateTask,
                            shape = RoundedCornerShape(6.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            modifier = Modifier.testTag("new_task_button")
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Text(" New Task", style = MaterialTheme.typography.labelMedium)
                        }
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
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                item {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = { Text("Search tasks, ID, station, or assignee") },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                        trailingIcon = if (searchQuery.isNotBlank()) {
                            {
                                IconButton(onClick = { searchQuery = "" }) {
                                    Icon(Icons.Default.Close, contentDescription = "Clear search")
                                }
                            }
                        } else null,
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("task_search_input")
                    )
                }

                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = filter == TaskFilter.ALL,
                            onClick = { filter = TaskFilter.ALL },
                            label = { Text("All (${tasks.size})") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            ),
                            modifier = Modifier.testTag("filter_tasks_all")
                        )
                        FilterChip(
                            selected = filter == TaskFilter.DUE_TODAY,
                            onClick = { filter = TaskFilter.DUE_TODAY },
                            label = { Text("Due Today ($dueTodayCount)") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            ),
                            modifier = Modifier.testTag("filter_tasks_due")
                        )
                        FilterChip(
                            selected = filter == TaskFilter.IN_REVIEW,
                            onClick = { filter = TaskFilter.IN_REVIEW },
                            label = { Text("In Review ($inReviewCount)") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            ),
                            modifier = Modifier.testTag("filter_tasks_review")
                        )
                        FilterChip(
                            selected = filter == TaskFilter.BLOCKED,
                            onClick = { filter = TaskFilter.BLOCKED },
                            label = { Text("Blocked ($blockedCount)") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            ),
                            modifier = Modifier.testTag("filter_tasks_blocked")
                        )
                        FilterChip(
                            selected = filter == TaskFilter.COMPLETED,
                            onClick = { filter = TaskFilter.COMPLETED },
                            label = { Text("Completed ($completedCount)") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            ),
                            modifier = Modifier.testTag("filter_tasks_done")
                        )
                    }
                }

                if (bulkMode) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "${selectedIds.size} selected",
                                        style = MaterialTheme.typography.titleSmall
                                    )
                                    TextButton(onClick = {
                                        selectedIds = if (selectedIds.size == filteredTasks.size) {
                                            emptySet()
                                        } else {
                                            filteredTasks.map { it.id }.toSet()
                                        }
                                    }) {
                                        Text(if (selectedIds.size == filteredTasks.size && filteredTasks.isNotEmpty()) "Clear All" else "Select All")
                                    }
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedButton(
                                        enabled = selectedIds.isNotEmpty(),
                                        onClick = { showBulkAssignDialog = true },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("Assign", style = MaterialTheme.typography.labelMedium)
                                    }
                                    OutlinedButton(
                                        enabled = selectedIds.isNotEmpty(),
                                        onClick = {
                                            onBulkUpdateStatus(selectedIds.toList(), "IN_PROGRESS")
                                            selectedIds = emptySet()
                                            bulkMode = false
                                        },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("In Progress", style = MaterialTheme.typography.labelMedium)
                                    }
                                    Button(
                                        enabled = selectedIds.isNotEmpty(),
                                        onClick = {
                                            onBulkUpdateStatus(selectedIds.toList(), "COMPLETED")
                                            selectedIds = emptySet()
                                            bulkMode = false
                                        },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("Complete", style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }
                        }
                    }
                }

                if (filteredTasks.isEmpty()) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "No work items match the selected filter.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(16.dp)
                            )
                        }
                    }
                }

                items(filteredTasks, key = { it.id }) { task ->
                    val isDone = task.status == "Completed"
                    val isReviewOrRework = task.status == "In Review" || task.status == "Rework"
                    val pillTone = when {
                        isDone -> StatusTone.SUCCESS
                        task.status == "Rework" -> StatusTone.ERROR
                        task.status == "In Review" -> StatusTone.WARNING
                        task.priority == "High Priority" -> StatusTone.ERROR
                        task.priority == "Medium" -> StatusTone.WARNING
                        else -> StatusTone.INFO
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = if (isDone) MaterialTheme.colorScheme.surfaceContainer else MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(
                            1.dp,
                            if (bulkMode && task.id in selectedIds) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.outlineVariant
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                if (bulkMode) {
                                    selectedIds = if (task.id in selectedIds) selectedIds - task.id else selectedIds + task.id
                                } else {
                                    onOpenTaskDetail(task.id)
                                }
                            }
                            .testTag("task_card_${task.id}")
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Checkbox(
                                checked = if (bulkMode) task.id in selectedIds else isDone,
                                onCheckedChange = { checked ->
                                    if (bulkMode) {
                                        selectedIds = if (checked) selectedIds + task.id else selectedIds - task.id
                                    } else {
                                        onToggleTask(task, checked)
                                    }
                                },
                                modifier = Modifier.testTag("task_checkbox_${task.id}")
                            )
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .padding(top = 4.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        StatusPill(
                                            text = when {
                                                isDone -> "Completed"
                                                isReviewOrRework -> task.status
                                                else -> task.priority
                                            },
                                            tone = pillTone
                                        )
                                        if (task.runningTimerId != null) {
                                            StatusPill(text = "Timer Running", tone = StatusTone.INFO)
                                        }
                                    }
                                    Text(
                                        text = task.dueTime.ifBlank { task.itemNumber },
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Text(
                                    text = task.title,
                                    style = MaterialTheme.typography.titleMedium.copy(
                                        textDecoration = if (isDone) TextDecoration.LineThrough else TextDecoration.None
                                    ),
                                    color = if (isDone) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
                                )
                                if (!isDone) {
                                    val subParts = listOfNotNull(
                                        task.stationArea.takeIf { it.isNotBlank() },
                                        task.assignedBy.takeIf { it.isNotBlank() }?.let { "Assigned by $it" }
                                    )
                                    if (subParts.isNotEmpty()) {
                                        Text(
                                            text = subParts.joinToString(" · "),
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
        }
    }

    if (showBulkAssignDialog) {
        var pickedStaffId by remember { mutableStateOf<String?>(null) }
        AlertDialog(
            onDismissRequest = { showBulkAssignDialog = false },
            title = { Text("Assign ${selectedIds.size} task(s)") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = pickedStaffId == null,
                            onCheckedChange = { if (it) pickedStaffId = null }
                        )
                        Text("Unassigned", style = MaterialTheme.typography.bodySmall)
                    }
                    teamMembers.take(8).forEach { member ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = pickedStaffId == member.id,
                                onCheckedChange = { if (it) pickedStaffId = member.id }
                            )
                            Text(member.name, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    onBulkAssign(selectedIds.toList(), pickedStaffId)
                    selectedIds = emptySet()
                    bulkMode = false
                    showBulkAssignDialog = false
                }) { Text("Assign") }
            },
            dismissButton = {
                TextButton(onClick = { showBulkAssignDialog = false }) { Text("Cancel") }
            }
        )
    }
}
