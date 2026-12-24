package android.scace.io.ui.screens.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddTask
import androidx.compose.material.icons.filled.Approval
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.auth.SalesSummaryResponseDto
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

private val SALES_PERIOD_OPTIONS = listOf(
    "today" to "Today",
    "7d" to "7 Days",
    "30d" to "30 Days"
)

@Composable
fun AdminHubScreen(
    approvals: List<ApprovalRequestEntity>,
    branches: List<BranchEntity>,
    sales: List<SaleEntity>,
    teamMembers: List<TeamMemberEntity>,
    canManageApprovals: Boolean = true,
    activeOrganizationName: String = "",
    defaultCurrency: String = "KES",
    salesSummary: SalesSummaryResponseDto? = null,
    selectedSalesPeriod: String = "today",
    isSalesSummaryLoading: Boolean = false,
    onSelectSalesPeriod: (String) -> Unit = {},
    onBack: () -> Unit,
    onOpenCreateTask: () -> Unit,
    onOpenApprovals: () -> Unit,
    onOpenSchedule: () -> Unit,
    onOpenBranches: () -> Unit,
    onOpenBranchSales: () -> Unit,
    onOpenBranchSalesForBranch: (String) -> Unit = { _ -> onOpenBranchSales() },
    onOpenPreorders: () -> Unit = {}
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

    val activeSales = remember(sales) { sales.filter { it.status != "Refunded" } }
    val activeCurrency = salesSummary?.currency?.ifBlank { defaultCurrency }
        ?: sales.firstOrNull()?.currency?.ifBlank { defaultCurrency }
        ?: defaultCurrency

    val orgTotals = salesSummary?.organizationTotals
    val orgTotalSales = orgTotals?.totalSalesCents?.div(100)
        ?: branches.sumOf { it.todaySalesAmount }.takeIf { it > 0 }
        ?: activeSales.sumOf { it.totalAmount }
    val orgOrderCount = orgTotals?.orderCount ?: activeSales.size
    val orgAverageOrder = orgTotals?.averageOrderCents?.div(100)
        ?: if (orgOrderCount > 0) orgTotalSales / orgOrderCount else 0

    val mpesaAmount = orgTotals?.channelSplit?.mpesaCents?.div(100) ?: activeSales.filter {
        it.paymentMethod.contains("mpesa", ignoreCase = true) ||
            it.paymentMethod.contains("m-pesa", ignoreCase = true) ||
            it.paymentMethod.contains("mobile", ignoreCase = true)
    }.sumOf { it.totalAmount }
    val cashAmount = orgTotals?.channelSplit?.cashCents?.div(100) ?: activeSales.filter {
        it.paymentMethod.contains("cash", ignoreCase = true)
    }.sumOf { it.totalAmount }
    val cardOtherAmount = if (orgTotals != null) {
        (orgTotals.channelSplit.cardCents + orgTotals.channelSplit.otherCents) / 100
    } else {
        (activeSales.sumOf { it.totalAmount } - mpesaAmount - cashAmount).coerceAtLeast(0)
    }

    val mpesaOrders = orgTotals?.channelSplit?.mpesaOrderCount
    val cashOrders = orgTotals?.channelSplit?.cashOrderCount
    val cardOrders = orgTotals?.channelSplit?.cardOrderCount

    val periodLabel = remember(selectedSalesPeriod, salesSummary) {
        salesSummary?.periodLabel?.takeIf { it.isNotBlank() } ?: when (selectedSalesPeriod) {
            "7d" -> "7 Days"
            "30d" -> "30 Days"
            else -> "Today"
        }
    }

    val currencyPrefix = if (activeCurrency.equals("KES", ignoreCase = true) || activeCurrency.isBlank()) "Ksh" else activeCurrency.uppercase()
    val salesShort = if (orgTotalSales >= 1000) "$currencyPrefix ${orgTotalSales / 1000}k" else formatCurrency(orgTotalSales, activeCurrency)
    val hubLabel = activeOrganizationName.ifBlank { branches.firstOrNull()?.name ?: "Workspace" }

    val sortedSummaryBranches = remember(salesSummary) {
        salesSummary?.branches?.sortedByDescending { it.totalSalesCents }.orEmpty()
    }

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
                modifier = Modifier
                    .adaptiveContentWidth()
                    .testTag("admin_hub_list"),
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
                            label = "$periodLabel Sales",
                            value = salesShort,
                            valueColor = ext.success,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                // Organization Sales Analytics
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ScaceSectionHeader(
                                title = "Organization Sales",
                                actionLabel = "All Receipts",
                                onActionClick = onOpenBranchSales,
                                modifier = Modifier.weight(1f)
                            )
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            SALES_PERIOD_OPTIONS.forEach { (periodKey, label) ->
                                FilterChip(
                                    selected = selectedSalesPeriod == periodKey,
                                    onClick = { onSelectSalesPeriod(periodKey) },
                                    label = { Text(label, style = MaterialTheme.typography.labelMedium) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                                    ),
                                    modifier = Modifier.testTag("admin_sales_period_$periodKey")
                                )
                            }
                            if (isSalesSummaryLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp
                                )
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.primaryContainer,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("admin_org_sales_card")
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "ORG GROSS SALES · ${periodLabel.uppercase()}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                    StatusPill(
                                        text = "$orgOrderCount Orders",
                                        tone = StatusTone.SUCCESS
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.Bottom
                                ) {
                                    Text(
                                        text = formatCurrency(orgTotalSales, activeCurrency),
                                        style = MaterialTheme.typography.headlineLarge,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = "Avg Basket",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f)
                                        )
                                        Text(
                                            text = formatCurrency(orgAverageOrder, activeCurrency),
                                            style = ext.monoStyle,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                    }
                                }

                                val splitSum = (mpesaAmount + cashAmount + cardOtherAmount).coerceAtLeast(1)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(3.dp))
                                        .background(MaterialTheme.colorScheme.surfaceContainerLowest.copy(alpha = 0.4f)),
                                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                                    if (mpesaAmount > 0) {
                                        Box(
                                            modifier = Modifier
                                                .weight(mpesaAmount.toFloat() / splitSum.toFloat())
                                                .height(6.dp)
                                                .background(ext.success)
                                        )
                                    }
                                    if (cashAmount > 0) {
                                        Box(
                                            modifier = Modifier
                                                .weight(cashAmount.toFloat() / splitSum.toFloat())
                                                .height(6.dp)
                                                .background(MaterialTheme.colorScheme.primary)
                                        )
                                    }
                                    if (cardOtherAmount > 0) {
                                        Box(
                                            modifier = Modifier
                                                .weight(cardOtherAmount.toFloat() / splitSum.toFloat())
                                                .height(6.dp)
                                                .background(ext.warning)
                                        )
                                    }
                                }

                                HorizontalDivider(
                                    thickness = 1.dp,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.2f)
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column {
                                        Text(
                                            text = if (mpesaOrders != null) "M-Pesa ($mpesaOrders)" else "M-Pesa",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f)
                                        )
                                        Text(
                                            text = formatCurrency(mpesaAmount, activeCurrency),
                                            style = ext.monoStyle,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                    }
                                    Column {
                                        Text(
                                            text = if (cashOrders != null) "Cash ($cashOrders)" else "Cash",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f)
                                        )
                                        Text(
                                            text = formatCurrency(cashAmount, activeCurrency),
                                            style = ext.monoStyle,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = if (cardOrders != null) "Card ($cardOrders)" else "Card",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f)
                                        )
                                        Text(
                                            text = formatCurrency(cardOtherAmount, activeCurrency),
                                            style = ext.monoStyle,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Sales By Branch Breakdown
                if (sortedSummaryBranches.isNotEmpty() || branches.isNotEmpty()) {
                    item {
                        Column(
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.testTag("admin_sales_by_branch_section")
                        ) {
                            ScaceSectionHeader(
                                title = "Sales by Branch ($periodLabel)",
                                actionLabel = "Compare",
                                onActionClick = onOpenBranchSales
                            )
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column {
                                    if (sortedSummaryBranches.isNotEmpty()) {
                                        sortedSummaryBranches.forEachIndexed { idx, branch ->
                                            val branchGross = branch.totalSalesCents / 100
                                            val bMpesa = branch.channelSplit.mpesaCents / 100
                                            val bCash = branch.channelSplit.cashCents / 100
                                            val bCard = (branch.channelSplit.cardCents + branch.channelSplit.otherCents) / 100
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clickable { onOpenBranchSalesForBranch(branch.code) }
                                                    .padding(14.dp)
                                                    .testTag("admin_branch_sales_row_${branch.code}"),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(
                                                    modifier = Modifier.weight(1f),
                                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                                ) {
                                                    Row(
                                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Text(
                                                            text = branch.name,
                                                            style = MaterialTheme.typography.titleMedium,
                                                            color = MaterialTheme.colorScheme.onSurface
                                                        )
                                                        if (branch.code.isNotBlank()) {
                                                            StatusPill(
                                                                text = branch.code,
                                                                tone = StatusTone.NEUTRAL
                                                            )
                                                        }
                                                    }
                                                    Text(
                                                        text = "${branch.orderCount} orders · M-Pesa ${formatCurrency(bMpesa, activeCurrency)} · Cash ${formatCurrency(bCash, activeCurrency)} · Card ${formatCurrency(bCard, activeCurrency)}",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                                ) {
                                                    Text(
                                                        text = formatCurrency(branchGross, activeCurrency),
                                                        style = ext.monoStyle,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Icon(
                                                        imageVector = Icons.Default.ChevronRight,
                                                        contentDescription = null,
                                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                            if (idx < sortedSummaryBranches.lastIndex) {
                                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                            }
                                        }
                                    } else {
                                        branches.forEachIndexed { idx, branch ->
                                            val branchSales = activeSales.filter {
                                                it.branchCode == branch.code ||
                                                    (branch.id.isNotBlank() && it.locationId == branch.id)
                                            }
                                            val branchGross = branchSales.sumOf { it.totalAmount }.takeIf { it > 0 }
                                                ?: branch.todaySalesAmount
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clickable { onOpenBranchSalesForBranch(branch.code) }
                                                    .padding(14.dp)
                                                    .testTag("admin_branch_sales_row_${branch.code}"),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(
                                                        text = branch.name,
                                                        style = MaterialTheme.typography.titleMedium,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Text(
                                                        text = "${branchSales.size} orders · ${branch.status}",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                                ) {
                                                    Text(
                                                        text = formatCurrency(branchGross, activeCurrency),
                                                        style = ext.monoStyle,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Icon(
                                                        imageVector = Icons.Default.ChevronRight,
                                                        contentDescription = null,
                                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                            if (idx < branches.lastIndex) {
                                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                            }
                                        }
                                    }
                                }
                            }
                        }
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
                                    subtitle = "Check-ins, geofence exceptions, swaps & leave",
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
                                    text = "${branches.size} locations & GPS geofencing",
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
                                        text = "$orgOrderCount Orders",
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
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            AdminMenuRow(
                                icon = Icons.Default.Inventory2,
                                title = "Preorders & Custom Orders",
                                subtitle = "Read-only queue, specs & status timeline",
                                badgeText = null,
                                badgeTone = StatusTone.INFO,
                                onClick = onOpenPreorders,
                                testTag = "admin_preorders_row"
                            )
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
