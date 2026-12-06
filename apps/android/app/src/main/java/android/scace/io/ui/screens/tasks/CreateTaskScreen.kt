package android.scace.io.ui.screens.tasks

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AddTask
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.adaptiveContentWidth
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreateTaskScreen(
    onBack: () -> Unit,
    onCreateTask: (
        title: String,
        priority: String,
        instructions: String,
        assignee: String,
        stationArea: String,
        linkedShiftId: String,
        dueDate: String,
        dueTime: String,
        steps: List<String>
    ) -> Unit,
    teamMembers: List<TeamMemberEntity> = emptyList(),
    shifts: List<ShiftEntity> = emptyList(),
    branches: List<BranchEntity> = emptyList(),
    preferences: UserPreferences = UserPreferences()
) {
    val todayDefault = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }
    val assignees = remember(teamMembers, preferences.fullName) {
        teamMembers.map { "${it.name} (${it.stationAndTime})" }
            .ifEmpty { listOf(preferences.fullName.ifBlank { "Unassigned" }) }
    }
    val areas = remember(branches) {
        branches.map { it.name }.ifEmpty { listOf("Operations Floor", "Inventory", "POS", "Maintenance") }
    }
    val shiftOptions = remember(shifts) {
        shifts.map { "${it.id} (${it.dateLabel})" } + "No linked shift"
    }

    var title by remember { mutableStateOf("") }
    var priority by remember { mutableStateOf("High Priority") }
    var instructions by remember { mutableStateOf("") }
    var assignee by remember(assignees) { mutableStateOf(assignees.first()) }
    var stationArea by remember(areas) { mutableStateOf(areas.first()) }
    var linkedShift by remember(shiftOptions) { mutableStateOf(shiftOptions.first()) }
    var dueDate by remember { mutableStateOf(todayDefault) }
    var dueTime by remember { mutableStateOf("17:00") }
    val steps = remember { mutableStateListOf("Verify calibration tag on station", "") }
    var titleError by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "New Task",
                subtitle = "Assign to shift or teammate",
                onBack = onBack,
                actions = {
                    TextButton(onClick = onBack) {
                        Text("Cancel", style = MaterialTheme.typography.labelMedium)
                    }
                }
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
                                if (title.isBlank()) {
                                    titleError = true
                                } else {
                                    val cleanShift = if (linkedShift.startsWith("No ")) "" else linkedShift.substringBefore(" ")
                                    onCreateTask(
                                        title.trim(),
                                        priority,
                                        instructions.trim(),
                                        assignee.substringBefore(" ("),
                                        stationArea,
                                        cleanShift,
                                        dueDate,
                                        dueTime,
                                        steps.toList()
                                    )
                                    onBack()
                                }
                            },
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .adaptiveContentWidth()
                                .height(48.dp)
                                .testTag("create_task_submit_button")
                        ) {
                            Icon(Icons.Default.AddTask, contentDescription = null, modifier = Modifier.size(18.dp))
                            Text("  Create Task", style = MaterialTheme.typography.labelLarge)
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
                    ScaceCard {
                        Text("Task Title", style = MaterialTheme.typography.labelMedium)
                        OutlinedTextField(
                            value = title,
                            onValueChange = {
                                title = it
                                titleError = false
                            },
                            isError = titleError,
                            placeholder = { Text("e.g. Inspect Packaging Line Seals") },
                            singleLine = true,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("create_task_title_input")
                        )
                        if (titleError) {
                            Text("Task title is required.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                        }

                        Text("Priority", style = MaterialTheme.typography.labelMedium)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf("High Priority" to "High", "Medium" to "Medium", "Normal" to "Normal").forEach { (value, label) ->
                                val selected = priority == value
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = if (selected) {
                                        if (value == "High Priority") MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer
                                    } else {
                                        MaterialTheme.colorScheme.surfaceContainerLowest
                                    },
                                    border = BorderStroke(
                                        1.dp,
                                        if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant
                                    ),
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { priority = value }
                                        .testTag("priority_${label.lowercase()}")
                                ) {
                                    Box(
                                        modifier = Modifier.padding(vertical = 10.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = label,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = if (selected) {
                                                if (value == "High Priority") MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onPrimaryContainer
                                            } else {
                                                MaterialTheme.colorScheme.onSurfaceVariant
                                            }
                                        )
                                    }
                                }
                            }
                        }

                        Text("Instructions", style = MaterialTheme.typography.labelMedium)
                        OutlinedTextField(
                            value = instructions,
                            onValueChange = { instructions = it },
                            placeholder = { Text("Add acceptance criteria or station notes...") },
                            minLines = 3,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                item {
                    ScaceCard {
                        DropdownSelector(
                            label = "Assignee",
                            selected = assignee,
                            options = assignees,
                            onSelected = { assignee = it }
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(modifier = Modifier.weight(1f)) {
                                DropdownSelector("Location / Area", stationArea, areas) { stationArea = it }
                            }
                            Box(modifier = Modifier.weight(1f)) {
                                DropdownSelector("Linked Shift", linkedShift, shiftOptions) { linkedShift = it }
                            }
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Due Date", style = MaterialTheme.typography.labelMedium)
                                OutlinedTextField(
                                    value = dueDate,
                                    onValueChange = { dueDate = it },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Due Time", style = MaterialTheme.typography.labelMedium)
                                OutlinedTextField(
                                    value = dueTime,
                                    onValueChange = { dueTime = it },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                }

                item {
                    ScaceCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Checklist Steps", style = MaterialTheme.typography.titleMedium)
                            TextButton(
                                onClick = { steps.add("") },
                                modifier = Modifier.testTag("add_checklist_step_button")
                            ) {
                                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                Text(" Add Step", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                        steps.forEachIndexed { index, stepValue ->
                            OutlinedTextField(
                                value = stepValue,
                                onValueChange = { steps[index] = it },
                                placeholder = { Text("Step ${index + 1}...") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DropdownSelector(
    label: String,
    selected: String,
    options: List<String>,
    onSelected: (String) -> Unit
) {
    var expanded by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium)
        ExposedDropdownMenuBox(
            expanded = expanded,
            onExpandedChange = { expanded = !expanded }
        ) {
            OutlinedTextField(
                value = selected,
                onValueChange = {},
                readOnly = true,
                singleLine = true,
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                modifier = Modifier
                    .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                    .fillMaxWidth()
            )
            ExposedDropdownMenu(
                expanded = expanded,
                onDismissRequest = { expanded = false }
            ) {
                options.forEach { option ->
                    DropdownMenuItem(
                        text = { Text(option) },
                        onClick = {
                            onSelected(option)
                            expanded = false
                        }
                    )
                }
            }
        }
    }
}
