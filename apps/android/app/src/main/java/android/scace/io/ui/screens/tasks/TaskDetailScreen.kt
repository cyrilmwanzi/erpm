package android.scace.io.ui.screens.tasks

import android.Manifest
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import android.scace.io.auth.WorkItemCommentDto
import android.scace.io.auth.WorkItemDependencyDto
import android.scace.io.data.local.TaskChecklistItemEntity
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.platform.CameraCaptureDialog
import android.scace.io.platform.CameraHelper
import android.scace.io.platform.CameraMode
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun TaskDetailScreen(
    task: TaskEntity?,
    checklistItems: List<TaskChecklistItemEntity>,
    onBack: () -> Unit,
    onToggleChecklistItem: (TaskChecklistItemEntity) -> Unit,
    onAttachPhotoProof: (TaskEntity, Uri?) -> Unit,
    onCompleteTask: (TaskEntity, Boolean) -> Unit,
    canManageApprovals: Boolean = false,
    onStartTimer: (TaskEntity) -> Unit = {},
    onStopTimer: (TaskEntity) -> Unit = {},
    onSubmitForReview: (TaskEntity, String?) -> Unit = { _, _ -> },
    onReviewWorkItem: (TaskEntity, Boolean, String?) -> Unit = { _, _, _ -> },
    allTasks: List<TaskEntity> = emptyList(),
    teamMembers: List<TeamMemberEntity> = emptyList(),
    dependencies: List<WorkItemDependencyDto> = emptyList(),
    comments: List<WorkItemCommentDto> = emptyList(),
    onLoadMeta: (String) -> Unit = {},
    onAssignTask: (String, String?) -> Unit = { _, _ -> },
    onAddDependency: (String, String) -> Unit = { _, _ -> },
    onRemoveDependency: (String, String) -> Unit = { _, _ -> },
    onLogManualTime: (String, Int, String?) -> Unit = { _, _, _ -> },
    onAddComment: (String, String) -> Unit = { _, _ -> }
) {
    val context = LocalContext.current
    val ext = LocalScaceExtended.current
    var showCameraDialog by remember { mutableStateOf(false) }
    var showAssignDialog by remember { mutableStateOf(false) }
    var showAddDepDialog by remember { mutableStateOf(false) }
    var showManualTimeDialog by remember { mutableStateOf(false) }
    var commentDraft by remember { mutableStateOf("") }

    LaunchedEffect(task?.id) {
        task?.id?.let(onLoadMeta)
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) showCameraDialog = true
    }

    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null && task != null) {
            onAttachPhotoProof(task, uri)
        }
    }

    if (task == null) {
        Scaffold(
            topBar = { ScaceContextualTopBar(title = "Task Detail", onBack = onBack) }
        ) { padding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center
            ) {
                Text("Task not found", style = MaterialTheme.typography.bodyMedium)
            }
        }
        return
    }

    val isCompleted = task.status == "Completed"
    val isInReview = task.status == "In Review"
    val doneCount = checklistItems.count { it.isDone }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Task Detail",
                subtitle = task.itemNumber.ifBlank { task.id },
                onBack = onBack,
                actions = {
                    StatusPill(
                        text = task.priority,
                        tone = when (task.priority) {
                            "High Priority" -> StatusTone.ERROR
                            "Medium" -> StatusTone.WARNING
                            else -> StatusTone.INFO
                        }
                    )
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
                        if (isInReview && canManageApprovals) {
                            Row(
                                modifier = Modifier.adaptiveContentWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                OutlinedButton(
                                    onClick = { onReviewWorkItem(task, false, "Rework requested on mobile") },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp)
                                ) {
                                    Text("Request Rework", style = MaterialTheme.typography.labelLarge)
                                }
                                Button(
                                    onClick = { onReviewWorkItem(task, true, null) },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp)
                                        .testTag("complete_task_button")
                                ) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text(" Approve", style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        } else {
                            Row(
                                modifier = Modifier.adaptiveContentWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                if (!isCompleted && !isInReview) {
                                    OutlinedButton(
                                        onClick = { onSubmitForReview(task, null) },
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(48.dp)
                                    ) {
                                        Text("Submit Review", style = MaterialTheme.typography.labelLarge)
                                    }
                                }
                                Button(
                                    onClick = { onCompleteTask(task, !isCompleted) },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp)
                                        .testTag("complete_task_button")
                                ) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text(
                                        text = if (isCompleted) " Reopen" else " Mark Complete",
                                        style = MaterialTheme.typography.labelLarge
                                    )
                                }
                            }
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
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            StatusPill(
                                text = task.status,
                                tone = when (task.status) {
                                    "Completed" -> StatusTone.SUCCESS
                                    "Rework" -> StatusTone.ERROR
                                    "In Review" -> StatusTone.WARNING
                                    else -> StatusTone.INFO
                                }
                            )
                            Text(
                                text = listOfNotNull(
                                    task.dueDate.takeIf { it.isNotBlank() },
                                    task.dueTime.takeIf { it.isNotBlank() }
                                ).joinToString(", ").let { if (it.isNotBlank()) "Due $it" else "No due date" },
                                style = ext.monoStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        Text(
                            text = task.title,
                            style = MaterialTheme.typography.headlineMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        if (task.description.isNotBlank()) {
                            Text(
                                text = task.description,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)

                        MetaRow("Station", task.stationArea.ifBlank { "—" })
                        MetaRow("Assignee", task.assignee.ifBlank { "Unassigned" })
                        MetaRow("Assigned By", task.assignedBy.ifBlank { "—" })
                        MetaRow("Linked Shift", task.linkedShiftId.ifBlank { "—" }, isMono = true)
                        if (task.reworkCount > 0) {
                            MetaRow("Rework Count", "${task.reworkCount}", isMono = true)
                        }
                        if (canManageApprovals && teamMembers.isNotEmpty()) {
                            OutlinedButton(
                                onClick = { showAssignDialog = true },
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Default.PersonAdd, contentDescription = null, modifier = Modifier.size(16.dp))
                                Text(" Assign / Reassign", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }

                // Live Work Timer Card
                item {
                    val isTimerRunning = !task.runningTimerId.isNullOrBlank()
                    ScaceCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text("Work Item Timer", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = if (isTimerRunning) {
                                        "Active timer running · ${task.actualMinutes}m logged"
                                    } else {
                                        "Total logged: ${task.actualMinutes}m"
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (isTimerRunning) {
                                Button(
                                    onClick = { onStopTimer(task) },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = MaterialTheme.colorScheme.error,
                                        contentColor = MaterialTheme.colorScheme.onError
                                    ),
                                    shape = RoundedCornerShape(6.dp)
                                ) {
                                    Icon(Icons.Default.Stop, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Text(" Stop Timer")
                                }
                            } else {
                                OutlinedButton(
                                    onClick = { onStartTimer(task) },
                                    enabled = !isCompleted,
                                    shape = RoundedCornerShape(6.dp)
                                ) {
                                    Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Text(" Start Timer")
                                }
                            }
                        }
                        OutlinedButton(
                            onClick = { showManualTimeDialog = true },
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Schedule, contentDescription = null, modifier = Modifier.size(16.dp))
                            Text(" Log Manual Time", style = MaterialTheme.typography.labelMedium)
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
                            Text("Checklist", style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = "$doneCount / ${checklistItems.size} done",
                                style = ext.monoStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                        if (checklistItems.isEmpty()) {
                            Text(
                                text = "No checklist steps attached.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            checklistItems.forEachIndexed { idx, item ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onToggleChecklistItem(item) }
                                        .padding(vertical = 4.dp)
                                        .testTag("checklist_item_$idx")
                                ) {
                                    Checkbox(
                                        checked = item.isDone,
                                        onCheckedChange = { onToggleChecklistItem(item) }
                                    )
                                    Text(
                                        text = item.label,
                                        style = MaterialTheme.typography.bodyMedium.copy(
                                            textDecoration = if (item.isDone) TextDecoration.LineThrough else TextDecoration.None
                                        ),
                                        color = if (item.isDone) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
                                    )
                                }
                                if (idx < checklistItems.lastIndex) {
                                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                }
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
                            Text("QA Photo Proof", style = MaterialTheme.typography.titleMedium)
                            StatusPill(
                                text = if (task.photoProofUri != null) "Attached" else "Optional",
                                tone = if (task.photoProofUri != null) StatusTone.SUCCESS else StatusTone.NEUTRAL
                            )
                        }
                        Text(
                            text = "Capture live seal / meter evidence with CameraX or select a photo via Photo Picker.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        if (task.photoProofUri != null && task.photoProofUri != "verified_camera_capture") {
                            AsyncImage(
                                model = task.photoProofUri,
                                contentDescription = "QA photo proof preview",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(160.dp)
                                    .clip(RoundedCornerShape(8.dp))
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    if (CameraHelper.hasCameraPermission(context)) {
                                        showCameraDialog = true
                                    } else {
                                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                                    }
                                },
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("capture_qa_photo_button")
                            ) {
                                Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                                Text(" Camera Proof", style = MaterialTheme.typography.labelMedium)
                            }
                            OutlinedButton(
                                onClick = {
                                    photoPickerLauncher.launch(
                                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                    )
                                },
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("pick_qa_photo_button")
                            ) {
                                Icon(Icons.Default.PhotoLibrary, contentDescription = null, modifier = Modifier.size(16.dp))
                                Text(" Photo Picker", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }

                if (task.supervisorNote.isNotBlank()) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainer,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = "SUPERVISOR NOTE",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = task.supervisorNote,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface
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
                            Text("Dependencies & Blockers", style = MaterialTheme.typography.titleMedium)
                            TextButton(onClick = { showAddDepDialog = true }) {
                                Icon(Icons.Default.Link, contentDescription = null, modifier = Modifier.size(16.dp))
                                Text(" Add")
                            }
                        }
                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                        if (dependencies.isEmpty()) {
                            Text(
                                text = "No prerequisite tasks linked.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            dependencies.forEachIndexed { idx, dep ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = dep.dependsOnTitle.ifBlank { dep.dependsOnItemNumber.ifBlank { dep.dependsOnWorkItemId } },
                                            style = MaterialTheme.typography.bodyMedium
                                        )
                                        Text(
                                            text = "${dep.type} · ${dep.dependsOnStatus}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    IconButton(onClick = { onRemoveDependency(task.id, dep.dependsOnWorkItemId) }) {
                                        Icon(Icons.Default.DeleteOutline, contentDescription = "Remove dependency")
                                    }
                                }
                                if (idx < dependencies.lastIndex) {
                                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                }
                            }
                        }
                    }
                }

                item {
                    ScaceCard {
                        Text("Comments (${comments.size})", style = MaterialTheme.typography.titleMedium)
                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                        if (comments.isEmpty()) {
                            Text(
                                text = "No comments yet.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            comments.forEachIndexed { idx, comment ->
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = comment.authorName.ifBlank { "Staff" },
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                        Text(
                                            text = comment.createdAt.take(16).replace("T", " "),
                                            style = ext.monoStyle,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Text(
                                        text = comment.body,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                                if (idx < comments.lastIndex) {
                                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                }
                            }
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            OutlinedTextField(
                                value = commentDraft,
                                onValueChange = { commentDraft = it },
                                placeholder = { Text("Add a note or update") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            IconButton(
                                enabled = commentDraft.isNotBlank(),
                                onClick = {
                                    onAddComment(task.id, commentDraft.trim())
                                    commentDraft = ""
                                }
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send comment")
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCameraDialog) {
        CameraCaptureDialog(
            mode = CameraMode.QA_PHOTO_PROOF,
            onDismiss = { showCameraDialog = false },
            onCaptured = { uri ->
                showCameraDialog = false
                onAttachPhotoProof(task, uri)
            }
        )
    }

    if (showAssignDialog) {
        var pickedStaffId by remember { mutableStateOf(task.assignedStaffId) }
        AlertDialog(
            onDismissRequest = { showAssignDialog = false },
            title = { Text("Assign Task") },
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
                    onAssignTask(task.id, pickedStaffId)
                    showAssignDialog = false
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showAssignDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showAddDepDialog) {
        val candidates = remember(allTasks, dependencies, task.id) {
            val linked = dependencies.map { it.dependsOnWorkItemId }.toSet()
            allTasks.filter { it.id != task.id && it.id !in linked }
        }
        var selectedId by remember { mutableStateOf(candidates.firstOrNull()?.id) }
        AlertDialog(
            onDismissRequest = { showAddDepDialog = false },
            title = { Text("Link Prerequisite Task") },
            text = {
                if (candidates.isEmpty()) {
                    Text("No other tasks available to link.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        candidates.take(8).forEach { candidate ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(
                                    checked = selectedId == candidate.id,
                                    onCheckedChange = { if (it) selectedId = candidate.id }
                                )
                                Text(candidate.title, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = selectedId != null,
                    onClick = {
                        selectedId?.let { onAddDependency(task.id, it) }
                        showAddDepDialog = false
                    }
                ) { Text("Link") }
            },
            dismissButton = {
                TextButton(onClick = { showAddDepDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showManualTimeDialog) {
        var mins by remember { mutableStateOf("15") }
        var notes by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showManualTimeDialog = false },
            title = { Text("Log Manual Time") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = mins,
                        onValueChange = { mins = it.filter(Char::isDigit) },
                        label = { Text("Duration (minutes)") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Notes (optional)") }
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = (mins.toIntOrNull() ?: 0) > 0,
                    onClick = {
                        val duration = (mins.toIntOrNull() ?: 0).coerceAtLeast(1)
                        onLogManualTime(task.id, duration, notes.ifBlank { null })
                        showManualTimeDialog = false
                    }
                ) { Text("Log Time") }
            },
            dismissButton = {
                TextButton(onClick = { showManualTimeDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun MetaRow(label: String, value: String, isMono: Boolean = false) {
    val ext = LocalScaceExtended.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            text = value,
            style = if (isMono) ext.monoStyle else MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}
