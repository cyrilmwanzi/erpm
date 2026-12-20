package android.scace.io.ui.screens.schedule

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.TaskAlt
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.auth.AttendanceExceptionDto
import android.scace.io.auth.HolidayDto
import android.scace.io.auth.ShiftTemplateDto
import android.scace.io.auth.TimesheetPeriodDto
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.ShiftSwapRequestEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.roundToInt

private data class WeekDayItem(
    val shortName: String,
    val dayNumber: Int,
    val isoDate: String,
    val fullTitle: String,
    val dotTone: StatusTone?
)

@Composable
fun ScheduleScreen(
    shifts: List<ShiftEntity>,
    openTasksCount: Int,
    onRequestSwap: (String) -> Unit,
    onOpenShiftTasks: () -> Unit,
    onClaimShift: (ShiftEntity) -> Unit = {},
    shiftSwaps: List<ShiftSwapRequestEntity> = emptyList(),
    currentStaffId: String = "",
    onRespondToShiftSwap: (swapId: String, accept: Boolean) -> Unit = { _, _ -> },
    canManage: Boolean = false,
    templates: List<ShiftTemplateDto> = emptyList(),
    holidays: List<HolidayDto> = emptyList(),
    timesheetPeriods: List<TimesheetPeriodDto> = emptyList(),
    exceptions: List<AttendanceExceptionDto> = emptyList(),
    teamMembers: List<TeamMemberEntity> = emptyList(),
    onLoadExtras: () -> Unit = {},
    onCreateShift: (title: String, staffId: String?, startAtIso: String, endAtIso: String, breakMinutes: Int, publish: Boolean) -> Unit = { _, _, _, _, _, _ -> },
    onCreateTemplate: (name: String, startTime: String, endTime: String, breakMinutes: Int) -> Unit = { _, _, _, _ -> },
    onGenerateRoster: (from: String, to: String, templateId: String?, openSlotsPerDay: Int, publishImmediately: Boolean) -> Unit = { _, _, _, _, _ -> },
    onPublishDrafts: () -> Unit = {},
    onReassignShift: (shiftId: String, targetStaffId: String?, allowOverride: Boolean) -> Unit = { _, _, _ -> },
    onCancelShift: (shiftId: String, reason: String?) -> Unit = { _, _ -> },
    onReviewSwap: (swapId: String, approve: Boolean, note: String?) -> Unit = { _, _, _ -> },
    onCreateHoliday: (name: String, date: String, recurring: Boolean, halfDay: Boolean) -> Unit = { _, _, _, _ -> },
    onDeleteHoliday: (String) -> Unit = {},
    onCreateTimesheetPeriod: (name: String, fromDate: String, toDate: String) -> Unit = { _, _, _ -> },
    onTransitionTimesheet: (periodId: String, action: String) -> Unit = { _, _ -> }
) {
    val ext = LocalScaceExtended.current
    var weekOffset by remember { mutableIntStateOf(0) }
    var activeTab by remember { mutableIntStateOf(0) }

    LaunchedEffect(canManage) {
        if (canManage) onLoadExtras()
    }

    val weekBundle = remember(weekOffset, shifts) {
        val cal = Calendar.getInstance()
        cal.firstDayOfWeek = Calendar.MONDAY
        cal.set(Calendar.DAY_OF_WEEK, Calendar.MONDAY)
        cal.add(Calendar.WEEK_OF_YEAR, weekOffset)

        val shortFmt = SimpleDateFormat("EEE", Locale.US)
        val fullFmt = SimpleDateFormat("EEEE, MMM dd", Locale.US)
        val isoFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val headerFmt = SimpleDateFormat("MMM dd", Locale.US)
        val yearFmt = SimpleDateFormat("yyyy", Locale.US)

        val mondayStr = headerFmt.format(cal.time)
        val days = buildList {
            for (i in 0 until 7) {
                val iso = isoFmt.format(cal.time)
                val dayNum = cal.get(Calendar.DAY_OF_MONTH)
                val dayShift = shifts.firstOrNull {
                    it.startAtIso.startsWith(iso) || (it.startAtIso.isBlank() && it.dayNumber == dayNum)
                }
                val tone = when (dayShift?.status) {
                    "On Duty", "On Break", "Completed" -> StatusTone.SUCCESS
                    "Confirmed", "Open", "Scheduled" -> StatusTone.INFO
                    null -> null
                    else -> StatusTone.NEUTRAL
                }
                add(
                    WeekDayItem(
                        shortName = shortFmt.format(cal.time),
                        dayNumber = dayNum,
                        isoDate = iso,
                        fullTitle = fullFmt.format(cal.time),
                        dotTone = tone
                    )
                )
                cal.add(Calendar.DAY_OF_MONTH, 1)
            }
        }
        cal.add(Calendar.DAY_OF_MONTH, -1)
        val sundayStr = "${headerFmt.format(cal.time)}, ${yearFmt.format(cal.time)}"
        Triple("$mondayStr – $sundayStr", days, Unit)
    }

    val weekLabel = weekBundle.first
    val weekDays = weekBundle.second

    val initialSelectedIndex = remember(weekDays, shifts) {
        val todayIso = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().time)
        weekDays.indexOfFirst { it.isoDate == todayIso }.takeIf { it >= 0 }
            ?: weekDays.indexOfFirst { d -> shifts.any { it.startAtIso.startsWith(d.isoDate) || it.dayNumber == d.dayNumber } }
                .takeIf { it >= 0 }
            ?: 0
    }
    var selectedIndex by remember(weekOffset) { mutableIntStateOf(initialSelectedIndex) }
    val selectedDay = weekDays.getOrElse(selectedIndex) { weekDays.first() }
    val selectedShift = shifts.firstOrNull {
        it.startAtIso.startsWith(selectedDay.isoDate) || (it.startAtIso.isBlank() && it.dayNumber == selectedDay.dayNumber)
    }

    val weekShifts = remember(weekDays, shifts) {
        val isoSet = weekDays.map { it.isoDate }.toSet()
        val dayNums = weekDays.map { it.dayNumber }.toSet()
        shifts.filter {
            (it.startAtIso.isNotBlank() && it.startAtIso.take(10) in isoSet) ||
                (it.startAtIso.isBlank() && it.dayNumber in dayNums)
        }
    }
    val scheduledHours = remember(weekShifts) {
        val mins = weekShifts.sumOf { it.plannedWorkMinutes }
        ((mins / 60.0) * 10.0).roundToInt() / 10.0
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
                            text = "Weekly Schedule",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = weekLabel,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        IconButton(
                            onClick = { if (weekOffset > -4) weekOffset-- },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .size(36.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(6.dp))
                                .background(MaterialTheme.colorScheme.surfaceContainerLow)
                                .testTag("prev_week_button")
                        ) {
                            Icon(Icons.Default.ChevronLeft, contentDescription = "Previous week", modifier = Modifier.size(18.dp))
                        }
                        IconButton(
                            onClick = { if (weekOffset < 4) weekOffset++ },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .size(36.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(6.dp))
                                .background(MaterialTheme.colorScheme.surfaceContainerLow)
                                .testTag("next_week_button")
                        ) {
                            Icon(Icons.Default.ChevronRight, contentDescription = "Next week", modifier = Modifier.size(18.dp))
                        }
                    }
                }
                if (canManage) {
                    TabRow(
                        selectedTabIndex = activeTab,
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLowest
                    ) {
                        Tab(
                            selected = activeTab == 0,
                            onClick = { activeTab = 0 },
                            text = { Text("My Schedule") }
                        )
                        Tab(
                            selected = activeTab == 1,
                            onClick = { activeTab = 1 },
                            text = { Text("Manage") }
                        )
                        Tab(
                            selected = activeTab == 2,
                            onClick = { activeTab = 2 },
                            text = { Text("Config") }
                        )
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
                modifier = Modifier
                    .adaptiveContentWidth()
                    .testTag("schedule_list"),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                if (canManage && activeTab == 1) {
                    item {
                        ScheduleManageSection(
                            shifts = shifts,
                            shiftSwaps = shiftSwaps,
                            templates = templates,
                            teamMembers = teamMembers,
                            onCreateShift = onCreateShift,
                            onGenerateRoster = onGenerateRoster,
                            onPublishDrafts = onPublishDrafts,
                            onReassignShift = onReassignShift,
                            onCancelShift = onCancelShift,
                            onReviewSwap = onReviewSwap
                        )
                    }
                } else if (canManage && activeTab == 2) {
                    item {
                        ScheduleConfigSection(
                            templates = templates,
                            holidays = holidays,
                            timesheetPeriods = timesheetPeriods,
                            exceptions = exceptions,
                            onCreateTemplate = onCreateTemplate,
                            onCreateHoliday = onCreateHoliday,
                            onDeleteHoliday = onDeleteHoliday,
                            onCreateTimesheetPeriod = onCreateTimesheetPeriod,
                            onTransitionTimesheet = onTransitionTimesheet
                        )
                    }
                } else {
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
                                .padding(6.dp),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            weekDays.forEachIndexed { idx, day ->
                                val isSelected = idx == selectedIndex
                                val bg = if (isSelected) MaterialTheme.colorScheme.primary else Color.Transparent
                                val fg = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant
                                val dotColor = when (day.dotTone) {
                                    StatusTone.SUCCESS -> ext.success
                                    StatusTone.INFO -> ext.info
                                    StatusTone.NEUTRAL -> MaterialTheme.colorScheme.outlineVariant
                                    else -> Color.Transparent
                                }
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(bg)
                                        .clickable { selectedIndex = idx }
                                        .padding(vertical = 8.dp)
                                        .testTag("day_strip_${day.shortName.lowercase()}")
                                ) {
                                    Text(
                                        text = day.shortName,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = fg
                                    )
                                    Text(
                                        text = "${day.dayNumber}",
                                        style = MaterialTheme.typography.titleMedium,
                                        color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                                    )
                                    Box(
                                        modifier = Modifier
                                            .size(6.dp)
                                            .clip(CircleShape)
                                            .background(dotColor)
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    val shiftCount = weekShifts.size
                    val daysOff = (7 - shiftCount).coerceAtLeast(0)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiTile(label = "Scheduled", value = "${scheduledHours}h", modifier = Modifier.weight(1f))
                        KpiTile(label = "Shifts", value = "$shiftCount", modifier = Modifier.weight(1f))
                        KpiTile(label = "Days Off", value = "$daysOff", modifier = Modifier.weight(1f))
                    }
                }

                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = selectedDay.fullTitle,
                            style = MaterialTheme.typography.headlineSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )

                        if (selectedShift != null) {
                            ScaceCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.Top
                                ) {
                                    Column(
                                        verticalArrangement = Arrangement.spacedBy(4.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        val pillTone = when (selectedShift.status) {
                                            "On Duty", "In Progress", "Completed" -> StatusTone.SUCCESS
                                            "Confirmed", "Open" -> StatusTone.INFO
                                            else -> StatusTone.NEUTRAL
                                        }
                                        StatusPill(
                                            text = if (selectedShift.status == "On Duty") "In Progress" else selectedShift.status,
                                            tone = pillTone
                                        )
                                        Text(
                                            text = selectedShift.title,
                                            style = MaterialTheme.typography.titleMedium,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = "${selectedShift.timeRange} (${selectedShift.hoursLabel})".trim(),
                                            style = ext.monoStyle,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Text(
                                        text = selectedShift.id,
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }

                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("Station", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(selectedShift.station, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                                }
                                if (selectedShift.supervisor.isNotBlank()) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text("Supervisor", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text(selectedShift.supervisor, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                                    }
                                }

                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 4.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    if (selectedShift.status == "Open") {
                                        Button(
                                            onClick = { onClaimShift(selectedShift) },
                                            shape = RoundedCornerShape(6.dp),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Text("Claim Open Shift", style = MaterialTheme.typography.labelMedium)
                                        }
                                    } else {
                                        OutlinedButton(
                                            onClick = { onRequestSwap(selectedShift.id) },
                                            shape = RoundedCornerShape(6.dp),
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("request_swap_button")
                                        ) {
                                            Icon(Icons.Default.SwapHoriz, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Text(" Request Swap", style = MaterialTheme.typography.labelMedium)
                                        }
                                    }
                                    Button(
                                        onClick = onOpenShiftTasks,
                                        shape = RoundedCornerShape(6.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .testTag("shift_tasks_button")
                                    ) {
                                        Icon(Icons.Default.TaskAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Text(" Shift Tasks ($openTasksCount)", style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }
                        } else {
                            ScaceCard {
                                Text(
                                    text = "Scheduled Day Off",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "No shifts assigned for ${selectedDay.fullTitle}.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }

                item {
                    val upcoming = shifts.filter { it.status == "Confirmed" || it.status == "Scheduled" || it.status == "Open" }
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Upcoming & Open Shifts",
                            style = MaterialTheme.typography.headlineSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (upcoming.isEmpty()) {
                                Text(
                                    text = "No upcoming shifts on roster.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(14.dp)
                                )
                            } else {
                                Column {
                                    upcoming.forEachIndexed { index, shift ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable {
                                                    if (shift.status == "Open") onClaimShift(shift)
                                                    else onRequestSwap(shift.id)
                                                }
                                                .padding(14.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "${shift.dateLabel} · ${shift.timeRange}",
                                                    style = MaterialTheme.typography.titleMedium,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                                Text(
                                                    text = "${shift.station} · ${shift.roleLabel}",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            StatusPill(
                                                text = shift.status,
                                                tone = if (shift.status == "Confirmed" || shift.status == "Open") StatusTone.INFO else StatusTone.NEUTRAL
                                            )
                                        }
                                        if (index < upcoming.lastIndex) {
                                            HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (shiftSwaps.isNotEmpty()) {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = "Shift Swap Requests",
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
                                    shiftSwaps.forEachIndexed { index, swap ->
                                        val isRequester = currentStaffId.isNotBlank() &&
                                            swap.requesterStaffId.equals(currentStaffId, ignoreCase = true)
                                        val canRespond = swap.serverId.isNotBlank() &&
                                            (swap.status.equals("Pending", ignoreCase = true) ||
                                                swap.status.equals("Pending Peer", ignoreCase = true)) &&
                                            !isRequester
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(14.dp)
                                                .testTag("swap_item_${swap.serverId.ifBlank { swap.id.toString() }}"),
                                            verticalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(
                                                        text = listOfNotNull(
                                                            swap.shiftNumber.ifBlank { swap.shiftId },
                                                            swap.requesterName.takeIf { it.isNotBlank() }
                                                        ).joinToString(" · "),
                                                        style = MaterialTheme.typography.titleMedium,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Text(
                                                        text = "${swap.mode} · ${swap.targetTeammate.ifBlank { "Open Offer" }}",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    if (swap.reason.isNotBlank()) {
                                                        Text(
                                                            text = swap.reason,
                                                            style = MaterialTheme.typography.bodySmall,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                                        )
                                                    }
                                                }
                                                StatusPill(
                                                    text = swap.status,
                                                    tone = when (swap.status) {
                                                        "Approved" -> StatusTone.SUCCESS
                                                        "Declined" -> StatusTone.ERROR
                                                        else -> StatusTone.WARNING
                                                    }
                                                )
                                            }
                                            if (canRespond) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    OutlinedButton(
                                                        onClick = { onRespondToShiftSwap(swap.serverId, false) },
                                                        shape = RoundedCornerShape(6.dp),
                                                        modifier = Modifier
                                                            .weight(1f)
                                                            .testTag("decline_swap_${swap.serverId}")
                                                    ) {
                                                        Text("Decline", style = MaterialTheme.typography.labelMedium)
                                                    }
                                                    Button(
                                                        onClick = { onRespondToShiftSwap(swap.serverId, true) },
                                                        shape = RoundedCornerShape(6.dp),
                                                        modifier = Modifier
                                                            .weight(1f)
                                                            .testTag("accept_swap_${swap.serverId}")
                                                    ) {
                                                        Text("Accept Swap", style = MaterialTheme.typography.labelMedium)
                                                    }
                                                }
                                            }
                                        }
                                        if (index < shiftSwaps.lastIndex) {
                                            HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                }
            }
        }
    }
}
