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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrency
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun BranchSalesScreen(
    initialBranchFilter: String,
    branches: List<BranchEntity>,
    sales: List<SaleEntity>,
    defaultCurrency: String = "KES",
    onBack: () -> Unit,
    onOpenSaleDetail: (String) -> Unit
) {
    val ext = LocalScaceExtended.current
    var selectedBranchCode by remember(initialBranchFilter) { mutableStateOf(initialBranchFilter) }

    val filteredBranches = remember(branches, selectedBranchCode) {
        if (selectedBranchCode == "ALL") branches else branches.filter { it.code == selectedBranchCode }
    }
    val filteredSales = remember(sales, selectedBranchCode) {
        if (selectedBranchCode == "ALL") sales else sales.filter { it.branchCode == selectedBranchCode }
    }
    val activeSales = remember(filteredSales) {
        filteredSales.filter { it.status != "Refunded" }
    }
    val grossSales = remember(filteredBranches, activeSales) {
        activeSales.sumOf { it.totalAmount }.takeIf { it > 0 }
            ?: filteredBranches.sumOf { it.todaySalesAmount }
    }
    val currency = remember(filteredSales, defaultCurrency) {
        filteredSales.firstOrNull()?.currency?.ifBlank { defaultCurrency } ?: defaultCurrency
    }
    val mpesaShare = remember(activeSales) {
        activeSales.filter {
            it.paymentMethod.contains("mpesa", ignoreCase = true) ||
                it.paymentMethod.contains("m-pesa", ignoreCase = true) ||
                it.paymentMethod.contains("mobile", ignoreCase = true)
        }.sumOf { it.totalAmount }
    }
    val cashShare = remember(activeSales) {
        activeSales.filter { it.paymentMethod.contains("cash", ignoreCase = true) }.sumOf { it.totalAmount }
    }
    val cardShare = remember(activeSales, mpesaShare, cashShare) {
        (activeSales.sumOf { it.totalAmount } - mpesaShare - cashShare).coerceAtLeast(0)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Branch Sales",
                subtitle = if (selectedBranchCode == "ALL") "All active locations" else filteredBranches.firstOrNull()?.name ?: selectedBranchCode,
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
                                    text = "GROSS SALES",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                                StatusPill(text = "${activeSales.size} Orders", tone = StatusTone.SUCCESS)
                            }
                            Text(
                                text = formatCurrency(grossSales, currency),
                                style = MaterialTheme.typography.headlineLarge,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                            HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.2f))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column {
                                    Text("Mobile / M-Pesa", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f))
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
                                                    text = "${sale.paymentMethod} · ${sale.posTerminal} · ${sale.timeShort}",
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
