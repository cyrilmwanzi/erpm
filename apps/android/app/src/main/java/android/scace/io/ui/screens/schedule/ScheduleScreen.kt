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
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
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
import android.scace.io.data.local.ShiftEntity
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.LocalScaceExtended

private data class WeekDayItem(
    val shortName: String,
    val dayNumber: Int,
    val fullTitle: String,
    val dotTone: StatusTone?
)

@Composable
fun ScheduleScreen(
    shifts: List<ShiftEntity>,
    openTasksCount: Int,
    onRequestSwap: (String) -> Unit,
    onOpenShiftTasks: () -> Unit
) {
    val ext = LocalScaceExtended.current
    var weekOffset by remember { mutableIntStateOf(0) }
    val weekDays = remember(weekOffset) {
        listOf(
            WeekDayItem("Mon", 24 + weekOffset * 7, "Monday, Nov ${24 + weekOffset * 7}", StatusTone.NEUTRAL),
            WeekDayItem("Tue", 25 + weekOffset * 7, "Tuesday, Nov ${25 + weekOffset * 7}", StatusTone.NEUTRAL),
            WeekDayItem("Wed", 26 + weekOffset * 7, "Wednesday, Nov ${26 + weekOffset * 7}", StatusTone.NEUTRAL),
            WeekDayItem("Thu", 27 + weekOffset * 7, "Thursday, Nov ${27 + weekOffset * 7}", StatusTone.SUCCESS),
            WeekDayItem("Fri", 28 + weekOffset * 7, "Fri, Nov ${28 + weekOffset * 7}", StatusTone.INFO),
            WeekDayItem("Sat", 29 + weekOffset * 7, "Saturday, Nov ${29 + weekOffset * 7}", null),
            WeekDayItem("Sun", 30 + weekOffset * 7, "Sunday, Nov ${30 + weekOffset * 7}", null)
        )
    }

    var selectedIndex by remember { mutableIntStateOf(3) } // Thu 27 selected by default
    val selectedDay = weekDays[selectedIndex]
    val selectedShift = shifts.firstOrNull { it.dayNumber == selectedDay.dayNumber }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface)
    ) {
        // Top Bar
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
                            text = if (weekOffset == 0) "Nov 24 – Nov 30, 2026" else "Dec 1 – Dec 7, 2026",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        IconButton(
                            onClick = { if (weekOffset > 0) weekOffset-- },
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
                            onClick = { if (weekOffset < 1) weekOffset++ },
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
                // 7-Day Horizontal Strip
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

                // Weekly Hours Summary
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiTile(label = "Scheduled", value = "40.0h", modifier = Modifier.weight(1f))
                        KpiTile(label = "Shifts", value = "5", modifier = Modifier.weight(1f))
                        KpiTile(label = "Days Off", value = "2", modifier = Modifier.weight(1f))
                    }
                }

                // Selected Day Shift Card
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
                                            "Confirmed" -> StatusTone.INFO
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
                                            text = "${selectedShift.timeRange} (${selectedShift.hoursLabel})",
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
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("Supervisor", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(selectedShift.supervisor, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                                }

                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 4.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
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

                // Upcoming Shifts
                item {
                    val upcoming = shifts.filter { it.status == "Confirmed" || it.status == "Scheduled" }
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Upcoming Shifts",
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
                                upcoming.forEachIndexed { index, shift ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { onRequestSwap(shift.id) }
                                            .padding(14.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = "${shift.dateLabel} · ${shift.timeRange.removeSuffix(" EAT")}",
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
                                            tone = if (shift.status == "Confirmed") StatusTone.INFO else StatusTone.NEUTRAL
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
        }
    }
}
