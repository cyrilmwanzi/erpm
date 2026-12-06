package android.scace.io.ui.screens.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.BranchEntity
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrency
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun BranchesScreen(
    branches: List<BranchEntity>,
    onBack: () -> Unit,
    onOpenAllSales: () -> Unit,
    onOpenBranchSales: (String) -> Unit,
    onToggleBranchRegister: (BranchEntity) -> Unit,
    currency: String = "KES"
) {
    val ext = LocalScaceExtended.current
    val activeCount = branches.count { !it.isPaused && it.status != "Paused" }
    val totalSales = branches.sumOf { it.todaySalesAmount }
    val totalActiveStaff = branches.sumOf { it.activeStaffCount }
    val totalStaff = branches.sumOf { it.totalStaffCount }
    val currencyPrefix = if (currency.equals("KES", ignoreCase = true) || currency.isBlank()) "Ksh" else currency.uppercase()
    val salesShort = if (totalSales >= 1000) "$currencyPrefix ${totalSales / 1000}k" else formatCurrency(totalSales, currency)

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
                modifier = Modifier.adaptiveContentWidth(),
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
}
