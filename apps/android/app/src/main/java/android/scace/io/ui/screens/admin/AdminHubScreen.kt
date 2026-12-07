package android.scace.io.ui.screens.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddTask
import androidx.compose.material.icons.filled.Approval
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.data.local.TeamMemberEntity
import android.scace.io.ui.components.KpiTile
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrency
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun AdminHubScreen(
    approvals: List<ApprovalRequestEntity>,
    branches: List<BranchEntity>,
    sales: List<SaleEntity>,
    teamMembers: List<TeamMemberEntity>,
    canManageApprovals: Boolean = true,
    activeOrganizationName: String = "",
    defaultCurrency: String = "KES",
    onBack: () -> Unit,
    onOpenCreateTask: () -> Unit,
    onOpenApprovals: () -> Unit,
    onOpenSchedule: () -> Unit,
    onOpenBranches: () -> Unit,
    onOpenBranchSales: () -> Unit
) {
    val ext = LocalScaceExtended.current
    val pendingApprovals = approvals.count { it.status == "Pending" }
    val branchActiveStaff = branches.sumOf { it.activeStaffCount }
    val branchTotalStaff = branches.sumOf { it.totalStaffCount }
    val onShiftCount = maxOf(
        teamMembers.count { it.status == "On Duty" || it.status == "On Break" || it.status == "Active" },
        branchActiveStaff
    )
    val totalStaffCount = maxOf(teamMembers.size, branchTotalStaff)
    val openBranchesCount = branches.count { !it.isPaused && it.status != "Paused" }
    val totalSalesToday = branches.sumOf { it.todaySalesAmount }.takeIf { it > 0 }
        ?: sales.filter { it.status != "Refunded" }.sumOf { it.totalAmount }
    val activeCurrency = sales.firstOrNull()?.currency?.ifBlank { defaultCurrency } ?: defaultCurrency
    val currencyPrefix = if (activeCurrency.equals("KES", ignoreCase = true) || activeCurrency.isBlank()) "Ksh" else activeCurrency.uppercase()
    val salesShort = if (totalSalesToday >= 1000) "$currencyPrefix ${totalSalesToday / 1000}k" else formatCurrency(totalSalesToday, activeCurrency)
    val hubLabel = activeOrganizationName.ifBlank { branches.firstOrNull()?.name ?: "Workspace" }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Admin Hub",
                subtitle = if (canManageApprovals) "$hubLabel · Supervisor" else "$hubLabel · Read Only",
                onBack = onBack,
                actions = {
                    StatusPill(
                        text = if (canManageApprovals) "Supervisor" else "Staff View",
                        tone = if (canManageApprovals) StatusTone.PRIMARY else StatusTone.WARNING
                    )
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
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                if (!canManageApprovals) {
                    item {
                        ScaceCard(modifier = Modifier.testTag("admin_hub_restricted_card")) {
                            Text(
                                text = "Read-Only Workspace Access",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.error
                            )
                            Text(
                                text = "Your active role does not allow approving or rejecting team requests. Switch to a Supervisor/Admin workspace to review the queue.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                // 3 KPI Summary Tiles
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiTile(
                            label = "Approvals",
                            value = "$pendingApprovals",
                            valueColor = if (pendingApprovals > 0) ext.warning else ext.success,
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "On Shift",
                            value = "$onShiftCount/$totalStaffCount",
                            valueColor = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.weight(1f)
                        )
                        KpiTile(
                            label = "Today Sales",
                            value = salesShort,
                            valueColor = ext.success,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                // Workforce & Tasks
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Workforce & Tasks")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                AdminMenuRow(
                                    icon = Icons.Default.AddTask,
                                    title = "Create Task",
                                    subtitle = "Assign checklist, due time & station",
                                    badgeText = null,
                                    badgeTone = StatusTone.NEUTRAL,
                                    onClick = onOpenCreateTask,
                                    testTag = "admin_create_task_card"
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                AdminMenuRow(
                                    icon = Icons.Default.Approval,
                                    title = "Team Approvals",
                                    subtitle = "Shift swaps, annual leave & shift claims",
                                    badgeText = if (pendingApprovals > 0) "$pendingApprovals Pending" else "Clear",
                                    badgeTone = if (pendingApprovals > 0) StatusTone.WARNING else StatusTone.SUCCESS,
                                    onClick = onOpenApprovals,
                                    testTag = "admin_approvals_card"
                                )
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                AdminMenuRow(
                                    icon = Icons.Default.CalendarMonth,
                                    title = "Shift Schedule",
                                    subtitle = "Review weekly roster & coverage",
                                    badgeText = null,
                                    badgeTone = StatusTone.NEUTRAL,
                                    onClick = onOpenSchedule,
                                    testTag = "admin_schedule_card"
                                )
                            }
                        }
                    }
                }

                // Branch & Sales 2-column Grid
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Branch & Sales")
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            ScaceCard(
                                onClick = onOpenBranches,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("admin_branches_card")
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(36.dp)
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(MaterialTheme.colorScheme.primaryContainer),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Storefront,
                                            contentDescription = "Branches",
                                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                    StatusPill(
                                        text = "$openBranchesCount Open",
                                        tone = StatusTone.SUCCESS
                                    )
                                }
                                Text(
                                    text = "Branches",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "${branches.size} locations & registers",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }

                            ScaceCard(
                                onClick = onOpenBranchSales,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("admin_branch_sales_card")
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(36.dp)
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(ext.successContainer),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.PointOfSale,
                                            contentDescription = "Branch Sales",
                                            tint = ext.onSuccessContainer,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                    StatusPill(
                                        text = "${sales.size} Orders",
                                        tone = StatusTone.INFO
                                    )
                                }
                                Text(
                                    text = "Branch Sales",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Live POS totals & receipts",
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

@Composable
private fun AdminMenuRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    badgeText: String?,
    badgeTone: StatusTone,
    onClick: () -> Unit,
    testTag: String
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(14.dp)
            .testTag(testTag),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.weight(1f)
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(MaterialTheme.colorScheme.surfaceContainerHigh),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(20.dp)
                )
            }
            Column {
                Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (badgeText != null) {
                StatusPill(text = badgeText, tone = badgeTone)
            }
            Icon(
                imageVector = Icons.Default.ChevronRight,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
