package android.scace.io.ui.screens.admin

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.GpsFixed
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.BranchEntity
import android.scace.io.platform.LocationHelper
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrency
import android.scace.io.ui.theme.LocalScaceExtended
import kotlinx.coroutines.launch
import java.util.Locale

private val GEOFENCE_RADIUS_PRESETS = listOf(50, 100, 150, 300, 500)
private val GEOFENCE_MODES = listOf("OFF", "WARN", "STRICT")

@Composable
fun BranchesScreen(
    branches: List<BranchEntity>,
    onBack: () -> Unit,
    onOpenAllSales: () -> Unit,
    onOpenBranchSales: (String) -> Unit,
    onToggleBranchRegister: (BranchEntity) -> Unit,
    currency: String = "KES",
    geofenceEnforcementMode: String = "OFF",
    defaultGeofenceRadiusMeters: Int = 150,
    canManageShiftPolicy: Boolean = false,
    onUpdateGeofencePolicy: (String) -> Unit = {},
    onSaveBranchGeofence: (BranchEntity, Double?, Double?, Int) -> Unit = { _, _, _, _ -> }
) {
    val ext = LocalScaceExtended.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val activeCount = branches.count { !it.isPaused && it.status != "Paused" }
    val totalSales = branches.sumOf { it.todaySalesAmount }
    val totalActiveStaff = branches.sumOf { it.activeStaffCount }
    val totalStaff = branches.sumOf { it.totalStaffCount }
    val currencyPrefix = if (currency.equals("KES", ignoreCase = true) || currency.isBlank()) "Ksh" else currency.uppercase()
    val salesShort = if (totalSales >= 1000) "$currencyPrefix ${totalSales / 1000}k" else formatCurrency(totalSales, currency)

    var editingBranch by remember { mutableStateOf<BranchEntity?>(null) }
    var latInput by remember { mutableStateOf("") }
    var lngInput by remember { mutableStateOf("") }
    var radiusInput by remember { mutableStateOf("150") }
    var editorError by remember { mutableStateOf<String?>(null) }
    var isCapturingGps by remember { mutableStateOf(false) }

    val captureCurrentDeviceLocation: () -> Unit = {
        scope.launch {
            isCapturingGps = true
            editorError = null
            try {
                val coords = LocationHelper.getCurrentCoordinates(context)
                if (coords != null) {
                    latInput = String.format(Locale.US, "%.6f", coords.first)
                    lngInput = String.format(Locale.US, "%.6f", coords.second)
                } else {
                    editorError = "Unable to read GPS signal on this device. Enter coordinates manually."
                }
            } finally {
                isCapturingGps = false
            }
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val granted = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            result[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            captureCurrentDeviceLocation()
        } else {
            editorError = "Location permission is required to capture device GPS coordinates."
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Branches",
                subtitle = "$activeCount active locations",
                onBack = onBack,
                actions = {
                    TextButton(
                        onClick = onOpenAllSales,
                        modifier = Modifier.testTag("branches_all_sales_button")
                    ) {
                        Text("All Sales", style = MaterialTheme.typography.labelMedium)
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
                    .testTag("branches_list"),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiTile(label = "Branches", value = "${branches.size}", modifier = Modifier.weight(1f))
                        KpiTile(label = "Sales Today", value = salesShort, valueColor = ext.success, modifier = Modifier.weight(1f))
                        KpiTile(label = "Staff Duty", value = "$totalActiveStaff/$totalStaff", modifier = Modifier.weight(1f))
                    }
                }

                item {
                    val policyTone = when (geofenceEnforcementMode) {
                        "STRICT" -> StatusTone.ERROR
                        "WARN" -> StatusTone.WARNING
                        else -> StatusTone.NEUTRAL
                    }
                    val policyDescription = when (geofenceEnforcementMode) {
                        "STRICT" -> "Staff must be within each branch geofence radius to clock in or out."
                        "WARN" -> "Out-of-geofence clock-ins succeed and queue in Manager Approvals."
                        else -> "GPS coordinates are recorded passively without flagging check-ins."
                    }
                    ScaceCard(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
                        modifier = Modifier.testTag("branches_geofence_policy_card")
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Geofence Check-In Policy",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = policyDescription,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            StatusPill(
                                text = geofenceEnforcementMode,
                                tone = policyTone,
                                modifier = Modifier.testTag("geofence_policy_badge")
                            )
                        }
                        if (canManageShiftPolicy) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                GEOFENCE_MODES.forEach { mode ->
                                    val selected = geofenceEnforcementMode == mode
                                    FilterChip(
                                        selected = selected,
                                        onClick = {
                                            if (!selected) onUpdateGeofencePolicy(mode)
                                        },
                                        label = { Text(mode, style = MaterialTheme.typography.labelMedium) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = MaterialTheme.colorScheme.primary,
                                            selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                                        ),
                                        modifier = Modifier.testTag("policy_mode_${mode.lowercase()}")
                                    )
                                }
                            }
                        } else {
                            Text(
                                text = "Default radius: ${defaultGeofenceRadiusMeters}m · Managed by organization Admin/Owner.",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                if (branches.isEmpty()) {
                    item {
                        ScaceCard {
                            Text(
                                text = "No Locations Synced",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "Locations assigned to your active organization will appear here after workspace sync.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                items(branches, key = { it.code }) { branch ->
                    val statusTone = when {
                        branch.isPaused || branch.status == "Paused" -> StatusTone.ERROR
                        branch.status == "Closing Soon" -> StatusTone.WARNING
                        else -> StatusTone.SUCCESS
                    }
                    ScaceCard(modifier = Modifier.testTag("branch_card_${branch.code}")) {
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
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                                        .padding(horizontal = 8.dp, vertical = 6.dp)
                                ) {
                                    Text(
                                        text = branch.shortCode,
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                }
                                Column {
                                    Text(
                                        text = branch.name,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = listOfNotNull(
                                            branch.address.takeIf { it.isNotBlank() },
                                            branch.organizationType.takeIf { it.isNotBlank() }?.replace('_', ' ')
                                        ).joinToString(" · ").ifBlank { branch.code },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            StatusPill(text = branch.status, tone = statusTone)
                        }

                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text("Today Sales", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(formatCurrency(branch.todaySalesAmount, currency), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                                }
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("Staff Duty", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("${branch.activeStaffCount}/${branch.totalStaffCount}", style = ext.monoStyle, color = MaterialTheme.colorScheme.onSurface)
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text("Registers", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(branch.terminalsSummary, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurface)
                                }
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.LocationOn,
                                            contentDescription = null,
                                            tint = if (branch.hasCoordinates) MaterialTheme.colorScheme.primary else ext.warning,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        StatusPill(
                                            text = if (branch.hasCoordinates) {
                                                "${branch.geofenceRadiusMeters}m Geofence"
                                            } else {
                                                "Needs GPS Setup"
                                            },
                                            tone = if (branch.hasCoordinates) StatusTone.INFO else StatusTone.WARNING,
                                            modifier = Modifier.testTag("branch_geofence_pill_${branch.code}")
                                        )
                                    }
                                    Text(
                                        text = if (branch.hasCoordinates) {
                                            String.format(Locale.US, "%.5f, %.5f", branch.latitude, branch.longitude)
                                        } else {
                                            "Set branch GPS coordinates for staff check-ins"
                                        },
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                OutlinedButton(
                                    onClick = {
                                        editingBranch = branch
                                        latInput = if (branch.hasCoordinates) {
                                            String.format(Locale.US, "%.6f", branch.latitude)
                                        } else {
                                            ""
                                        }
                                        lngInput = if (branch.hasCoordinates) {
                                            String.format(Locale.US, "%.6f", branch.longitude)
                                        } else {
                                            ""
                                        }
                                        radiusInput = (branch.geofenceRadiusMeters.takeIf { it > 0 } ?: defaultGeofenceRadiusMeters).toString()
                                        editorError = null
                                    },
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier.testTag("edit_geofence_${branch.code}")
                                ) {
                                    Text(if (branch.hasCoordinates) "Edit GPS" else "Set GPS", style = MaterialTheme.typography.labelMedium)
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = { onToggleBranchRegister(branch) },
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("toggle_register_${branch.code}")
                            ) {
                                Text(
                                    text = if (branch.isPaused) "Resume Register" else "Pause Register",
                                    style = MaterialTheme.typography.labelMedium
                                )
                            }
                            Button(
                                onClick = { onOpenBranchSales(branch.code) },
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("view_sales_${branch.code}")
                            ) {
                                Text("View Sales", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }
            }
        }
    }

    editingBranch?.let { targetBranch ->
        AlertDialog(
            onDismissRequest = { editingBranch = null },
            modifier = Modifier.testTag("branch_geofence_dialog"),
            title = { Text("Branch GPS Geofence") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "${targetBranch.name} (${targetBranch.shortCode})",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )

                    OutlinedButton(
                        onClick = {
                            if (LocationHelper.hasLocationPermission(context)) {
                                captureCurrentDeviceLocation()
                            } else {
                                locationPermissionLauncher.launch(
                                    arrayOf(
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                    )
                                )
                            }
                        },
                        enabled = !isCapturingGps,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("use_current_gps_button")
                    ) {
                        if (isCapturingGps) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Default.GpsFixed, contentDescription = null, modifier = Modifier.size(16.dp))
                        }
                        Text(
                            text = if (isCapturingGps) " Capturing GPS..." else " Use Current Device GPS",
                            style = MaterialTheme.typography.labelMedium
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = latInput,
                            onValueChange = { latInput = it; editorError = null },
                            label = { Text("Latitude") },
                            placeholder = { Text("-1.292100") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("geofence_lat_input")
                        )
                        OutlinedTextField(
                            value = lngInput,
                            onValueChange = { lngInput = it; editorError = null },
                            label = { Text("Longitude") },
                            placeholder = { Text("36.821900") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("geofence_lng_input")
                        )
                    }

                    Text(
                        text = "Allowed Geofence Radius (meters)",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        GEOFENCE_RADIUS_PRESETS.forEach { preset ->
                            FilterChip(
                                selected = radiusInput.toIntOrNull() == preset,
                                onClick = { radiusInput = preset.toString(); editorError = null },
                                label = { Text("${preset}m", style = MaterialTheme.typography.labelSmall) }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = radiusInput,
                        onValueChange = { radiusInput = it.filter { ch -> ch.isDigit() }; editorError = null },
                        label = { Text("Custom Radius (10–5000m)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("geofence_radius_input")
                    )

                    if (!editorError.isNullOrBlank()) {
                        Text(
                            text = editorError!!,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val parsedLat = latInput.trim().toDoubleOrNull()
                        val parsedLng = lngInput.trim().toDoubleOrNull()
                        val parsedRadius = radiusInput.trim().toIntOrNull()
                        when {
                            parsedLat == null || parsedLat < -90.0 || parsedLat > 90.0 -> {
                                editorError = "Enter a valid latitude between -90 and 90."
                            }
                            parsedLng == null || parsedLng < -180.0 || parsedLng > 180.0 -> {
                                editorError = "Enter a valid longitude between -180 and 180."
                            }
                            parsedRadius == null || parsedRadius < 10 || parsedRadius > 5000 -> {
                                editorError = "Radius must be between 10 and 5000 meters."
                            }
                            else -> {
                                onSaveBranchGeofence(targetBranch, parsedLat, parsedLng, parsedRadius)
                                editingBranch = null
                            }
                        }
                    },
                    modifier = Modifier.testTag("save_geofence_button")
                ) {
                    Text("Save Geofence")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingBranch = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}
