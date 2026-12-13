package android.scace.io.ui.screens.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.auth.SalesSummaryResponseDto
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrency
import android.scace.io.ui.theme.LocalScaceExtended

private val BRANCH_SALES_PERIOD_OPTIONS = listOf(
    "today" to "Today",
    "7d" to "7 Days",
    "30d" to "30 Days"
)

@Composable
fun BranchSalesScreen(
    initialBranchFilter: String,
    branches: List<BranchEntity>,
    sales: List<SaleEntity>,
    defaultCurrency: String = "KES",
    salesSummary: SalesSummaryResponseDto? = null,
    selectedSalesPeriod: String = "today",
    isSalesSummaryLoading: Boolean = false,
    onSelectSalesPeriod: (String) -> Unit = {},
    onBack: () -> Unit,
    onOpenSaleDetail: (String) -> Unit
) {
    val ext = LocalScaceExtended.current
    var selectedBranchCode by remember(initialBranchFilter) { mutableStateOf(initialBranchFilter) }

    val filteredBranches = remember(branches, selectedBranchCode) {
        if (selectedBranchCode == "ALL") branches else branches.filter { it.code == selectedBranchCode || it.id == selectedBranchCode }
    }
    val selectedBranchIds = remember(filteredBranches) {
        filteredBranches.mapNotNull { it.id.takeIf { id -> id.isNotBlank() } }.toSet()
    }
    val filteredSales = remember(sales, selectedBranchCode, selectedBranchIds) {
        if (selectedBranchCode == "ALL") {
            sales
        } else {
            sales.filter {
                it.branchCode == selectedBranchCode ||
                    it.locationId == selectedBranchCode ||
                    (it.locationId.isNotBlank() && it.locationId in selectedBranchIds)
            }
        }
    }
    val activeSales = remember(filteredSales) {
        filteredSales.filter { it.status != "Refunded" }
    }

    val matchedSummaryBranch = remember(salesSummary, selectedBranchCode, filteredBranches) {
        if (selectedBranchCode == "ALL") {
            null
        } else {
            val targetLocId = filteredBranches.firstOrNull()?.id
            salesSummary?.branches?.firstOrNull {
                it.code == selectedBranchCode || (!targetLocId.isNullOrBlank() && it.locationId == targetLocId)
            }
        }
    }

    val summaryOrgTotals = if (selectedBranchCode == "ALL") salesSummary?.organizationTotals else null

    val grossSales = remember(summaryOrgTotals, matchedSummaryBranch, filteredBranches, activeSales) {
        when {
            summaryOrgTotals != null -> summaryOrgTotals.totalSalesCents / 100
            matchedSummaryBranch != null -> matchedSummaryBranch.totalSalesCents / 100
            else -> activeSales.sumOf { it.totalAmount }.takeIf { it > 0 }
                ?: filteredBranches.sumOf { it.todaySalesAmount }
        }
    }
    val orderCount = remember(summaryOrgTotals, matchedSummaryBranch, activeSales) {
        summaryOrgTotals?.orderCount
            ?: matchedSummaryBranch?.orderCount
            ?: activeSales.size
    }
    val averageOrderAmount = remember(summaryOrgTotals, matchedSummaryBranch, grossSales, orderCount) {
        summaryOrgTotals?.averageOrderCents?.div(100)
            ?: matchedSummaryBranch?.averageOrderCents?.div(100)
            ?: if (orderCount > 0) grossSales / orderCount else 0
    }
    val currency = remember(salesSummary, filteredSales, defaultCurrency) {
        salesSummary?.currency?.ifBlank { defaultCurrency }
            ?: filteredSales.firstOrNull()?.currency?.ifBlank { defaultCurrency }
            ?: defaultCurrency
    }
    val channelSplit = summaryOrgTotals?.channelSplit ?: matchedSummaryBranch?.channelSplit
    val mpesaShare = remember(channelSplit, activeSales) {
        channelSplit?.mpesaCents?.div(100) ?: activeSales.filter {
            it.paymentMethod.contains("mpesa", ignoreCase = true) ||
                it.paymentMethod.contains("m-pesa", ignoreCase = true) ||
                it.paymentMethod.contains("mobile", ignoreCase = true)
        }.sumOf { it.totalAmount }
    }
    val cashShare = remember(channelSplit, activeSales) {
        channelSplit?.cashCents?.div(100)
            ?: activeSales.filter { it.paymentMethod.contains("cash", ignoreCase = true) }.sumOf { it.totalAmount }
    }
    val cardShare = remember(channelSplit, activeSales, mpesaShare, cashShare) {
        if (channelSplit != null) {
            (channelSplit.cardCents + channelSplit.otherCents) / 100
        } else {
            (activeSales.sumOf { it.totalAmount } - mpesaShare - cashShare).coerceAtLeast(0)
        }
    }
    val periodLabel = remember(selectedSalesPeriod, salesSummary) {
        salesSummary?.periodLabel?.takeIf { it.isNotBlank() } ?: when (selectedSalesPeriod) {
            "7d" -> "7 Days"
            "30d" -> "30 Days"
            else -> "Today"
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Branch Sales",
                subtitle = if (selectedBranchCode == "ALL") {
                    "All active locations · $periodLabel"
                } else {
                    "${filteredBranches.firstOrNull()?.name ?: selectedBranchCode} · $periodLabel"
                },
                onBack = onBack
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
                // Period Filter Chips
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        BRANCH_SALES_PERIOD_OPTIONS.forEach { (periodKey, label) ->
                            FilterChip(
                                selected = selectedSalesPeriod == periodKey,
                                onClick = { onSelectSalesPeriod(periodKey) },
                                label = { Text(label, style = MaterialTheme.typography.labelMedium) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                                ),
                                modifier = Modifier.testTag("branch_sales_period_$periodKey")
                            )
                        }
                        if (isSalesSummaryLoading) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp
                            )
                        }
                    }
                }

                // Branch Filter Chips
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        val chipOptions = listOf("ALL" to "All") + branches.map {
                            it.code to it.name.substringBefore(" ·")
                        }
                        chipOptions.forEach { (code, label) ->
                            FilterChip(
                                selected = selectedBranchCode == code,
                                onClick = { selectedBranchCode = code },
                                label = { Text(label, style = MaterialTheme.typography.labelMedium) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primary,
                                    selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                                ),
                                modifier = Modifier.testTag("sales_filter_$code")
                            )
                        }
                    }
                }

                // Gross Sales Hero Card
                item {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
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
                                    text = "GROSS SALES · ${periodLabel.uppercase()}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                                StatusPill(text = "$orderCount Orders", tone = StatusTone.SUCCESS)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.Bottom
                            ) {
                                Text(
                                    text = formatCurrency(grossSales, currency),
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
                                        text = formatCurrency(averageOrderAmount, currency),
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                }
                            }
                            HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.2f))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column {
                                    Text("M-Pesa", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f))
                                    Text(formatCurrency(mpesaShare, currency), style = ext.monoStyle, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                }
                                Column {
                                    Text("Cash", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f))
                                    Text(formatCurrency(cashShare, currency), style = ext.monoStyle, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text("Card / Other", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f))
                                    Text(formatCurrency(cardShare, currency), style = ext.monoStyle, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                }
                            }
                        }
                    }
                }

                // Recent Receipts
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Recent Receipts (${filteredSales.size})")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (filteredSales.isEmpty()) {
                                Text(
                                    text = "No receipts recorded for this branch yet.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(16.dp)
                                )
                            } else {
                                Column {
                                    filteredSales.forEachIndexed { idx, sale ->
                                        val tone = if (sale.status == "Refunded") StatusTone.ERROR else StatusTone.SUCCESS
                                        val methodLabel = when {
                                            sale.paymentMethod.contains("mpesa", ignoreCase = true) ||
                                                sale.paymentMethod.contains("m-pesa", ignoreCase = true) ||
                                                sale.paymentMethod.contains("mobile", ignoreCase = true) -> "M-Pesa"
                                            sale.paymentMethod.contains("card", ignoreCase = true) -> "Card"
                                            sale.paymentMethod.contains("cash", ignoreCase = true) -> "Cash"
                                            else -> sale.paymentMethod.ifBlank { "Cash" }
                                        }
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable { onOpenSaleDetail(sale.id) }
                                                .padding(14.dp)
                                                .testTag("sale_row_${sale.id}"),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                                Row(
                                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Text(sale.orderNumber.ifBlank { sale.id }, style = ext.monoStyle, color = MaterialTheme.colorScheme.primary)
                                                    StatusPill(text = sale.status, tone = tone)
                                                }
                                                Text(
                                                    text = "${sale.customer} · ${sale.branchName}",
                                                    style = MaterialTheme.typography.titleMedium,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                                Text(
                                                    text = "$methodLabel · ${sale.posTerminal} · ${sale.timeShort}",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Column(horizontalAlignment = Alignment.End) {
                                                    Text(
                                                        text = formatCurrency(sale.totalAmount, sale.currency),
                                                        style = MaterialTheme.typography.titleMedium,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Text(
                                                        text = "${sale.itemCount} items",
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                                Icon(
                                                    imageVector = Icons.Default.ChevronRight,
                                                    contentDescription = "View Receipt",
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                        if (idx < filteredSales.lastIndex) {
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
