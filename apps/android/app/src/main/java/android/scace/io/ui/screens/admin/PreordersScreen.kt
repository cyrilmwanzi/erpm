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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import android.scace.io.auth.PreorderSummaryDto
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrencyDecimal
import android.scace.io.ui.theme.LocalScaceExtended
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private enum class PreorderFilterTab(val label: String) {
    ALL("All"),
    PENDING("Pending"),
    IN_PRODUCTION("In Production"),
    READY("Ready"),
    COMPLETED("Completed")
}

internal fun resolvePreorderStageLabel(
    status: String,
    planningStatus: String,
    fulfillmentStatus: String?
): String {
    val st = status.uppercase(Locale.US)
    val pl = planningStatus.uppercase(Locale.US)
    val fu = fulfillmentStatus?.uppercase(Locale.US).orEmpty()
    return when {
        st == "CANCELLED" || fu == "CANCELLED" -> "Cancelled"
        st == "COMPLETED" || st == "FULFILLED" || fu == "COMPLETED" || fu == "DELIVERED" || fu == "PICKED_UP" -> "Completed"
        pl == "READY" || fu == "READY" || fu == "READY_FOR_PICKUP" -> "Ready"
        pl == "IN_PRODUCTION" || pl == "SCHEDULED" || pl == "PLANNED" || fu == "PREPARING" || fu == "IN_PRODUCTION" -> "In Production"
        else -> "Pending"
    }
}

internal fun formatPreorderShortDate(iso: String?): String {
    if (iso.isNullOrBlank()) return "—"
    return runCatching {
        val instant = Instant.parse(iso)
        DateTimeFormatter.ofPattern("MMM d, HH:mm", Locale.US)
            .withZone(ZoneId.systemDefault())
            .format(instant)
    }.getOrElse {
        iso.take(16).replace('T', ' ')
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PreordersScreen(
    preorders: List<PreorderSummaryDto>,
    isLoading: Boolean,
    errorMessage: String?,
    defaultCurrency: String = "KES",
    onRefresh: () -> Unit,
    onBack: () -> Unit,
    onOpenPreorderDetail: (String) -> Unit
) {
    val ext = LocalScaceExtended.current
    var selectedTab by remember { mutableStateOf(PreorderFilterTab.ALL) }
    var searchQuery by remember { mutableStateOf("") }

    val filtered = remember(preorders, selectedTab, searchQuery) {
        val q = searchQuery.trim().lowercase(Locale.US)
        preorders.filter { order ->
            val stage = resolvePreorderStageLabel(order.status, order.planningStatus, order.fulfillmentStatus)
            val tabMatch = when (selectedTab) {
                PreorderFilterTab.ALL -> true
                PreorderFilterTab.PENDING -> stage == "Pending"
                PreorderFilterTab.IN_PRODUCTION -> stage == "In Production"
                PreorderFilterTab.READY -> stage == "Ready"
                PreorderFilterTab.COMPLETED -> stage == "Completed"
            }
            if (!tabMatch) return@filter false
            if (q.isEmpty()) return@filter true
            order.orderNumber.lowercase(Locale.US).contains(q) ||
                order.customerName.lowercase(Locale.US).contains(q) ||
                order.orderType.lowercase(Locale.US).contains(q) ||
                (order.locationName?.lowercase(Locale.US)?.contains(q) == true)
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Preorders & Custom",
                subtitle = "${preorders.size} orders · Read-only view",
                onBack = onBack,
                actions = {
                    IconButton(
                        onClick = onRefresh,
                        modifier = Modifier.testTag("preorders_refresh_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Refresh,
                            contentDescription = "Refresh preorders"
                        )
                    }
                }
            )
        }
    ) { innerPadding ->
        PullToRefreshBox(
            isRefreshing = isLoading && preorders.isNotEmpty(),
            onRefresh = onRefresh,
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .adaptiveContentWidth()
            ) {
                // Search field
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = {
                        Text(
                            "Search order #, customer, or branch",
                            style = MaterialTheme.typography.bodyMedium
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Default.Search,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                    },
                    trailingIcon = {
                        if (searchQuery.isNotEmpty()) {
                            IconButton(onClick = { searchQuery = "" }) {
                                Icon(
                                    imageVector = Icons.Default.Close,
                                    contentDescription = "Clear search",
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                        .testTag("preorders_search_input")
                )

                // Interactive filter tabs
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    PreorderFilterTab.entries.forEach { tab ->
                        FilterChip(
                            selected = selectedTab == tab,
                            onClick = { selectedTab = tab },
                            label = {
                                Text(tab.label, style = MaterialTheme.typography.labelMedium)
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary
                            ),
                            modifier = Modifier
                                .heightIn(min = 44.dp)
                                .testTag("preorders_tab_${tab.name.lowercase(Locale.US)}")
                        )
                    }
                }

                when {
                    isLoading && preorders.isEmpty() -> {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(32.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                CircularProgressIndicator(modifier = Modifier.size(28.dp), strokeWidth = 2.5.dp)
                                Text(
                                    "Loading preorders...",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    errorMessage != null && preorders.isEmpty() -> {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(24.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Text(
                                    "Unable to load preorders",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    errorMessage,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Button(
                                    onClick = onRefresh,
                                    modifier = Modifier.heightIn(min = 48.dp)
                                ) {
                                    Text("Retry")
                                }
                            }
                        }
                    }

                    filtered.isEmpty() -> {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(24.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = if (preorders.isEmpty()) "No preorders yet" else "No matching orders",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = if (preorders.isEmpty()) {
                                        "Custom and preorder requests placed at POS will appear here."
                                    } else {
                                        "Try adjusting your search or status filter."
                                    },
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    else -> {
                        LazyColumn(
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.fillMaxSize()
                        ) {
                            if (errorMessage != null) {
                                item {
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = MaterialTheme.colorScheme.errorContainer,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = errorMessage,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onErrorContainer,
                                            modifier = Modifier.padding(12.dp)
                                        )
                                    }
                                }
                            }
                            items(filtered, key = { it.id }) { order ->
                                val stage = resolvePreorderStageLabel(
                                    order.status,
                                    order.planningStatus,
                                    order.fulfillmentStatus
                                )
                                val stageColor = when (stage) {
                                    "Ready" -> ext.success
                                    "Completed" -> MaterialTheme.colorScheme.primary
                                    "In Production" -> ext.warning
                                    "Cancelled" -> MaterialTheme.colorScheme.error
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                }
                                val typeLabel = if (order.orderType.equals("CUSTOM", ignoreCase = true)) {
                                    "Custom"
                                } else {
                                    "Preorder"
                                }
                                val currency = order.currency.ifBlank { defaultCurrency }
                                val balanceLabel = if (order.balanceDueCents <= 0) {
                                    "Paid in full"
                                } else {
                                    "Bal ${formatCurrencyDecimal(order.balanceDueCents / 100.0, currency)}"
                                }
                                val metaParts = buildList {
                                    add(typeLabel)
                                    add("${order.itemCount} ${if (order.itemCount == 1) "item" else "items"}")
                                    if (order.addonCount > 0) {
                                        add("${order.addonCount} ${if (order.addonCount == 1) "add-on" else "add-ons"}")
                                    }
                                    if (order.batches.isNotEmpty()) {
                                        val doneCount = order.batches.count {
                                            it.status.equals("COMPLETED", true) || it.status.equals("CLOSED", true)
                                        }
                                        add("$doneCount/${order.batches.size} batches done")
                                    }
                                }

                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(min = 72.dp)
                                        .clickable { onOpenPreorderDetail(order.id) }
                                        .testTag("preorder_row_${order.id}")
                                ) {
                                    Column(modifier = Modifier.padding(14.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = order.orderNumber,
                                                style = ext.monoStyle,
                                                color = MaterialTheme.colorScheme.primary,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.weight(1f)
                                            )
                                            Text(
                                                text = stage,
                                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                                color = stageColor
                                            )
                                        }
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(top = 6.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(
                                                modifier = Modifier.weight(1f),
                                                verticalArrangement = Arrangement.spacedBy(2.dp)
                                            ) {
                                                Text(
                                                    text = order.customerName,
                                                    style = MaterialTheme.typography.titleMedium,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = metaParts.joinToString(" · "),
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                Column(horizontalAlignment = Alignment.End) {
                                                    Text(
                                                        text = formatCurrencyDecimal(order.totalCents / 100.0, currency),
                                                        style = ext.monoStyle.copy(fontWeight = FontWeight.SemiBold),
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Text(
                                                        text = balanceLabel,
                                                        style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                                                        color = if (order.balanceDueCents <= 0) {
                                                            ext.success
                                                        } else {
                                                            MaterialTheme.colorScheme.onSurfaceVariant
                                                        }
                                                    )
                                                }
                                                Icon(
                                                    imageVector = Icons.Default.ChevronRight,
                                                    contentDescription = "Open order details",
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                            }
                                        }
                                        HorizontalDivider(
                                            thickness = 1.dp,
                                            color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f),
                                            modifier = Modifier.padding(top = 8.dp, bottom = 6.dp)
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(
                                                text = order.locationName ?: "Branch unassigned",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.weight(1f)
                                            )
                                            Text(
                                                text = if (!order.scheduledTargetAt.isNullOrBlank()) {
                                                    "Due ${formatPreorderShortDate(order.scheduledTargetAt)}"
                                                } else {
                                                    "Placed ${formatPreorderShortDate(order.createdAt)}"
                                                },
                                                style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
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
        }
    }
}
