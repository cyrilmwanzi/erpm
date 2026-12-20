package android.scace.io.ui.screens.schedule

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Publish
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import android.scace.io.auth.AttendanceExceptionDto
import android.scace.io.auth.HolidayDto
import android.scace.io.auth.ShiftTemplateDto
import android.scace.io.auth.TimesheetPeriodDto
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.ShiftSwapRequestEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun ScheduleManageSection(
    shifts: List<ShiftEntity>,
    shiftSwaps: List<ShiftSwapRequestEntity>,
    templates: List<ShiftTemplateDto>,
    teamMembers: List<TeamMemberEntity>,
    onCreateShift: (title: String, staffId: String?, startAtIso: String, endAtIso: String, breakMinutes: Int, publish: Boolean) -> Unit,
    onGenerateRoster: (from: String, to: String, templateId: String?, openSlotsPerDay: Int, publishImmediately: Boolean) -> Unit,
    onPublishDrafts: () -> Unit,
    onReassignShift: (shiftId: String, targetStaffId: String?, allowOverride: Boolean) -> Unit,
    onCancelShift: (shiftId: String, reason: String?) -> Unit,
    onReviewSwap: (swapId: String, approve: Boolean, note: String?) -> Unit
) {
    var showCreateShift by remember { mutableStateOf(false) }
    var showGenerateRoster by remember { mutableStateOf(false) }
    var reassignTarget by remember { mutableStateOf<ShiftEntity?>(null) }
    var cancelTarget by remember { mutableStateOf<ShiftEntity?>(null) }

    val draftCount = shifts.count { it.status.equals("Draft", true) }
    val pendingManagerSwaps = shiftSwaps.filter {
        it.status.equals("Pending", true) || it.status.equals("PENDING_APPROVAL", true)
    }

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        ScaceSectionHeader(title = "Roster Controls")
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Button(
                onClick = { showCreateShift = true },
                shape = RoundedCornerShape(6.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Text(" New Shift", style = MaterialTheme.typography.labelMedium)
            }
            OutlinedButton(
                onClick = { showGenerateRoster = true },
                shape = RoundedCornerShape(6.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp))
                Text(" Generate", style = MaterialTheme.typography.labelMedium)
            }
        }

        if (draftCount > 0) {
            ScaceCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("$draftCount draft shift(s) ready", style = MaterialTheme.typography.titleSmall)
                        Text("Publish to notify assigned staff.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Button(onClick = onPublishDrafts, shape = RoundedCornerShape(6.dp)) {
                        Icon(Icons.Default.Publish, contentDescription = null, modifier = Modifier.size(16.dp))
                        Text(" Publish")
                    }
                }
            }
        }

        if (pendingManagerSwaps.isNotEmpty()) {
            ScaceSectionHeader(title = "Swaps Pending Approval (${pendingManagerSwaps.size})")
            ScaceCard {
                pendingManagerSwaps.forEachIndexed { idx, swap ->
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(swap.shiftNumber.ifBlank { swap.shiftId }, style = MaterialTheme.typography.titleSmall)
                            StatusPill(text = "Pending", tone = StatusTone.WARNING)
                        }
                        Text(
                            "${swap.requesterName} → ${swap.targetTeammate.ifBlank { "Open Offer" }}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onReviewSwap(swap.serverId.ifBlank { swap.id.toString() }, true, null) },
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text("Approve")
                            }
                            OutlinedButton(
                                onClick = { onReviewSwap(swap.serverId.ifBlank { swap.id.toString() }, false, "Declined by manager") },
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text("Decline")
                            }
                        }
                    }
                    if (idx < pendingManagerSwaps.lastIndex) {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    }
                }
            }
        }

        ScaceSectionHeader(title = "Upcoming Roster (${shifts.size})")
        ScaceCard {
            if (shifts.isEmpty()) {
                Text("No shifts scheduled yet.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                shifts.take(12).forEachIndexed { idx, shift ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(shift.roleLabel.ifBlank { shift.station }, style = MaterialTheme.typography.titleSmall)
                            Text(
                                "${shift.dayShort} ${shift.dayNumber} · ${shift.timeRange} · ${shift.status}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            TextButton(onClick = { reassignTarget = shift }) { Text("Reassign") }
                            TextButton(onClick = { cancelTarget = shift }) { Text("Cancel") }
                        }
                    }
                    if (idx < shifts.take(12).lastIndex) {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    }
                }
            }
        }
    }

    if (showCreateShift) {
        CreateShiftDialog(
            teamMembers = teamMembers,
            onDismiss = { showCreateShift = false },
            onSubmit = { title, staffId, date, start, end, breakMins, publish ->
                val startIso = "${date}T${start}:00.000Z"
                val endIso = "${date}T${end}:00.000Z"
                onCreateShift(title, staffId, startIso, endIso, breakMins, publish)
                showCreateShift = false
            }
        )
    }

    if (showGenerateRoster) {
        GenerateRosterDialog(
            templates = templates,
            onDismiss = { showGenerateRoster = false },
            onSubmit = { from, to, templateId, slots, publish ->
                onGenerateRoster(from, to, templateId, slots, publish)
                showGenerateRoster = false
            }
        )
    }

    reassignTarget?.let { shift ->
        ReassignShiftDialog(
            shift = shift,
            teamMembers = teamMembers,
            onDismiss = { reassignTarget = null },
            onConfirm = { staffId, override ->
                onReassignShift(shift.id, staffId, override)
                reassignTarget = null
            }
        )
    }

    cancelTarget?.let { shift ->
        var reason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { cancelTarget = null },
            title = { Text("Cancel shift?") },
            text = {
                OutlinedTextField(
                    value = reason,
                    onValueChange = { reason = it },
                    label = { Text("Cancellation reason (optional)") },
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(onClick = {
                    onCancelShift(shift.id, reason.ifBlank { null })
                    cancelTarget = null
                }) { Text("Confirm Cancel") }
            },
            dismissButton = {
                TextButton(onClick = { cancelTarget = null }) { Text("Keep Shift") }
            }
        )
    }
}

@Composable
fun ScheduleConfigSection(
    templates: List<ShiftTemplateDto>,
    holidays: List<HolidayDto>,
    timesheetPeriods: List<TimesheetPeriodDto>,
    exceptions: List<AttendanceExceptionDto>,
    onCreateTemplate: (name: String, startTime: String, endTime: String, breakMinutes: Int) -> Unit,
    onCreateHoliday: (name: String, date: String, recurring: Boolean, halfDay: Boolean) -> Unit,
    onDeleteHoliday: (String) -> Unit,
    onCreateTimesheetPeriod: (name: String, fromDate: String, toDate: String) -> Unit,
    onTransitionTimesheet: (periodId: String, action: String) -> Unit
) {
    var showAddTemplate by remember { mutableStateOf(false) }
    var showAddHoliday by remember { mutableStateOf(false) }
    var showAddPeriod by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        if (exceptions.isNotEmpty()) {
            ScaceSectionHeader(title = "Attendance Exceptions (${exceptions.size})")
            ScaceCard {
                exceptions.forEachIndexed { idx, ex ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.WarningAmber, contentDescription = null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(ex.staffName.ifBlank { ex.type }, style = MaterialTheme.typography.titleSmall)
                            Text(ex.message.ifBlank { ex.type }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    if (idx < exceptions.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            ScaceSectionHeader(title = "Shift Templates (${templates.size})")
            TextButton(onClick = { showAddTemplate = true }) { Text("+ Add") }
        }
        ScaceCard {
            if (templates.isEmpty()) {
                Text("No templates defined yet.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                templates.forEachIndexed { idx, t ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(t.name, style = MaterialTheme.typography.titleSmall)
                            Text("${t.startTime}–${t.endTime} · ${t.breakMinutes}m break", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        StatusPill(text = if (t.isActive) "Active" else "Inactive", tone = if (t.isActive) StatusTone.SUCCESS else StatusTone.NEUTRAL)
                    }
                    if (idx < templates.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            ScaceSectionHeader(title = "Holidays (${holidays.size})")
            TextButton(onClick = { showAddHoliday = true }) { Text("+ Add") }
        }
        ScaceCard {
            if (holidays.isEmpty()) {
                Text("No holidays configured.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                holidays.forEachIndexed { idx, h ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(h.name, style = MaterialTheme.typography.titleSmall)
                            Text(
                                "${h.date}${if (h.isRecurringAnnual) " · Annual" else ""}${if (h.isHalfDay) " · Half-day" else ""}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        IconButton(onClick = { onDeleteHoliday(h.id) }) {
                            Icon(Icons.Default.DeleteOutline, contentDescription = "Delete holiday")
                        }
                    }
                    if (idx < holidays.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            ScaceSectionHeader(title = "Timesheet Periods (${timesheetPeriods.size})")
            TextButton(onClick = { showAddPeriod = true }) { Text("+ New") }
        }
        ScaceCard {
            if (timesheetPeriods.isEmpty()) {
                Text("No timesheet periods yet.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                timesheetPeriods.forEachIndexed { idx, p ->
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(p.name, style = MaterialTheme.typography.titleSmall)
                                Text("${p.startDate.take(10)} → ${p.endDate.take(10)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            StatusPill(
                                text = p.status,
                                tone = when (p.status.uppercase()) {
                                    "LOCKED", "APPROVED" -> StatusTone.SUCCESS
                                    "SUBMITTED" -> StatusTone.WARNING
                                    else -> StatusTone.INFO
                                }
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            when (p.status.uppercase()) {
                                "OPEN" -> OutlinedButton(onClick = { onTransitionTimesheet(p.id, "submit") }) { Text("Submit") }
                                "SUBMITTED" -> Button(onClick = { onTransitionTimesheet(p.id, "approve") }) { Text("Approve") }
                                "APPROVED" -> Button(onClick = { onTransitionTimesheet(p.id, "lock") }) { Text("Lock") }
                                "LOCKED" -> OutlinedButton(onClick = { onTransitionTimesheet(p.id, "unlock") }) { Text("Unlock") }
                            }
                        }
                    }
                    if (idx < timesheetPeriods.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        }
    }

    if (showAddTemplate) {
        var name by remember { mutableStateOf("Morning Shift") }
        var start by remember { mutableStateOf("08:00") }
        var end by remember { mutableStateOf("16:00") }
        var breakMins by remember { mutableStateOf("30") }
        AlertDialog(
            onDismissRequest = { showAddTemplate = false },
            title = { Text("New Shift Template") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name") }, singleLine = true)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = start, onValueChange = { start = it }, label = { Text("Start HH:mm") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = end, onValueChange = { end = it }, label = { Text("End HH:mm") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    OutlinedTextField(value = breakMins, onValueChange = { breakMins = it.filter(Char::isDigit) }, label = { Text("Break (min)") }, singleLine = true)
                }
            },
            confirmButton = {
                Button(onClick = {
                    if (name.isNotBlank()) onCreateTemplate(name.trim(), start.trim(), end.trim(), breakMins.toIntOrNull() ?: 30)
                    showAddTemplate = false
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showAddTemplate = false }) { Text("Cancel") } }
        )
    }

    if (showAddHoliday) {
        val today = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }
        var name by remember { mutableStateOf("") }
        var date by remember { mutableStateOf(today) }
        var recurring by remember { mutableStateOf(true) }
        var halfDay by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { showAddHoliday = false },
            title = { Text("Add Holiday") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Holiday Name") }, singleLine = true)
                    OutlinedTextField(value = date, onValueChange = { date = it }, label = { Text("Date (YYYY-MM-DD)") }, singleLine = true)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = recurring, onCheckedChange = { recurring = it })
                        Text("Repeats annually")
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = halfDay, onCheckedChange = { halfDay = it })
                        Text("Half-day holiday")
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    if (name.isNotBlank() && date.isNotBlank()) onCreateHoliday(name.trim(), date.trim(), recurring, halfDay)
                    showAddHoliday = false
                }) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showAddHoliday = false }) { Text("Cancel") } }
        )
    }

    if (showAddPeriod) {
        val today = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }
        var name by remember { mutableStateOf("Pay Period") }
        var fromDate by remember { mutableStateOf(today) }
        var toDate by remember { mutableStateOf(today) }
        AlertDialog(
            onDismissRequest = { showAddPeriod = false },
            title = { Text("New Timesheet Period") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Period Name") }, singleLine = true)
                    OutlinedTextField(value = fromDate, onValueChange = { fromDate = it }, label = { Text("From (YYYY-MM-DD)") }, singleLine = true)
                    OutlinedTextField(value = toDate, onValueChange = { toDate = it }, label = { Text("To (YYYY-MM-DD)") }, singleLine = true)
                }
            },
            confirmButton = {
                Button(onClick = {
                    if (name.isNotBlank()) onCreateTimesheetPeriod(name.trim(), fromDate.trim(), toDate.trim())
                    showAddPeriod = false
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showAddPeriod = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun CreateShiftDialog(
    teamMembers: List<TeamMemberEntity>,
    onDismiss: () -> Unit,
    onSubmit: (title: String, staffId: String?, date: String, start: String, end: String, breakMins: Int, publish: Boolean) -> Unit
) {
    val today = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }
    var title by remember { mutableStateOf("Floor Shift") }
    var date by remember { mutableStateOf(today) }
    var start by remember { mutableStateOf("08:00") }
    var end by remember { mutableStateOf("16:00") }
    var breakMins by remember { mutableStateOf("30") }
    var publish by remember { mutableStateOf(true) }
    var selectedStaffId by remember { mutableStateOf<String?>(teamMembers.firstOrNull()?.id) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create Shift") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title") }, singleLine = true)
                OutlinedTextField(value = date, onValueChange = { date = it }, label = { Text("Date (YYYY-MM-DD)") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = start, onValueChange = { start = it }, label = { Text("Start") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = end, onValueChange = { end = it }, label = { Text("End") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                OutlinedTextField(value = breakMins, onValueChange = { breakMins = it.filter(Char::isDigit) }, label = { Text("Break (min)") }, singleLine = true)
                if (teamMembers.isNotEmpty()) {
                    Text("Assign to:", style = MaterialTheme.typography.labelSmall)
                    Column {
                        teamMembers.take(4).forEach { member ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)
                            ) {
                                Checkbox(
                                    checked = selectedStaffId == member.id,
                                    onCheckedChange = { checked -> selectedStaffId = if (checked) member.id else null }
                                )
                                Text(member.name, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = publish, onCheckedChange = { publish = it })
                    Text("Publish immediately")
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                onSubmit(title.trim(), selectedStaffId, date.trim(), start.trim(), end.trim(), breakMins.toIntOrNull() ?: 30, publish)
            }) { Text("Create") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}

@Composable
private fun GenerateRosterDialog(
    templates: List<ShiftTemplateDto>,
    onDismiss: () -> Unit,
    onSubmit: (from: String, to: String, templateId: String?, slots: Int, publish: Boolean) -> Unit
) {
    val today = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }
    var from by remember { mutableStateOf(today) }
    var to by remember { mutableStateOf(today) }
    var slots by remember { mutableStateOf("1") }
    var publish by remember { mutableStateOf(false) }
    var templateId by remember { mutableStateOf(templates.firstOrNull()?.id) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Generate Roster") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = from, onValueChange = { from = it }, label = { Text("From (YYYY-MM-DD)") }, singleLine = true)
                OutlinedTextField(value = to, onValueChange = { to = it }, label = { Text("To (YYYY-MM-DD)") }, singleLine = true)
                OutlinedTextField(value = slots, onValueChange = { slots = it.filter(Char::isDigit) }, label = { Text("Open slots/day") }, singleLine = true)
                if (templates.isNotEmpty()) {
                    Text("Template:", style = MaterialTheme.typography.labelSmall)
                    templates.take(4).forEach { tpl ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = templateId == tpl.id,
                                onCheckedChange = { checked -> templateId = if (checked) tpl.id else null }
                            )
                            Text("${tpl.name} (${tpl.startTime}-${tpl.endTime})", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = publish, onCheckedChange = { publish = it })
                    Text("Publish immediately")
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                onSubmit(from.trim(), to.trim(), templateId, (slots.toIntOrNull() ?: 1).coerceAtLeast(1), publish)
            }) { Text("Generate") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}

@Composable
private fun ReassignShiftDialog(
    shift: ShiftEntity,
    teamMembers: List<TeamMemberEntity>,
    onDismiss: () -> Unit,
    onConfirm: (staffId: String?, allowOverride: Boolean) -> Unit
) {
    var selectedStaffId by remember { mutableStateOf<String?>(null) }
    var allowOverride by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Reassign Shift") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("${shift.roleLabel.ifBlank { shift.title }} · ${shift.timeRange}", style = MaterialTheme.typography.bodySmall)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = selectedStaffId == null, onCheckedChange = { if (it) selectedStaffId = null })
                    Text("Make Open Shift", style = MaterialTheme.typography.bodySmall)
                }
                teamMembers.take(6).forEach { member ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = selectedStaffId == member.id,
                            onCheckedChange = { if (it) selectedStaffId = member.id }
                        )
                        Text(member.name, style = MaterialTheme.typography.bodySmall)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = allowOverride, onCheckedChange = { allowOverride = it })
                    Text("Override leave/holiday/skill conflicts", style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            Button(onClick = { onConfirm(selectedStaffId, allowOverride) }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}
