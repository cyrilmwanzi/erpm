package android.scace.io.ui.screens.admin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import android.scace.io.auth.PreorderTrackingBatchDto
import android.scace.io.auth.PreorderTrackingResponseDto
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrencyDecimal
import android.scace.io.ui.theme.LocalScaceExtended
import java.util.Locale

private data class TimelineStep(
    val title: String,
    val detail: String,
    val timestamp: String?,
    val completed: Boolean,
    val current: Boolean
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PreorderDetailScreen(
    tracking: PreorderTrackingResponseDto?,
    isLoading: Boolean,
    errorMessage: String?,
    defaultCurrency: String = "KES",
    onRefresh: () -> Unit,
    onBack: () -> Unit
) {
    val ext = LocalScaceExtended.current

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = tracking?.orderNumber ?: "Preorder Details",
                subtitle = tracking?.let {
                    val typeLabel = if (it.orderType.equals("CUSTOM", true)) "Custom Order" else "Preorder"
                    "$typeLabel · Read-only"
                } ?: "Read-only tracking",
                onBack = onBack,
                actions = {
                    IconButton(
                        onClick = onRefresh,
                        modifier = Modifier.testTag("preorder_detail_refresh_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Refresh,
                            contentDescription = "Refresh order tracking"
                        )
                    }
                }
            )
        }
    ) { innerPadding ->
        PullToRefreshBox(
            isRefreshing = isLoading && tracking != null,
            onRefresh = onRefresh,
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            when {
                isLoading && tracking == null -> {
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
                                "Loading order tracking...",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                errorMessage != null && tracking == null -> {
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
                                "Unable to load order",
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

                tracking == null -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            "Order tracking details are unavailable.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                else -> {
                    val currency = tracking.currency.ifBlank { defaultCurrency }
                    val stage = resolvePreorderStageLabel(
                        tracking.status,
                        tracking.planningStatus,
                        tracking.fulfillment?.status
                    )
                    val timelineSteps = remember(tracking) { buildTimelineSteps(tracking) }

                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .adaptiveContentWidth(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        // Summary card
                        item {
                            ScaceCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = tracking.customerName,
                                        style = MaterialTheme.typography.titleLarge,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Text(
                                        text = stage,
                                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                                        color = when (stage) {
                                            "Ready" -> ext.success
                                            "Completed" -> MaterialTheme.colorScheme.primary
                                            "In Production" -> ext.warning
                                            "Cancelled" -> MaterialTheme.colorScheme.error
                                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                                        }
                                    )
                                }
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                DetailMetaRow("Order #", tracking.orderNumber, mono = true)
                                DetailMetaRow("Branch", tracking.locationName ?: "Unassigned")
                                DetailMetaRow(
                                    "Target / Due",
                                    formatPreorderShortDate(
                                        tracking.scheduledTargetAt
                                            ?: tracking.fulfillment?.scheduledFulfillmentAt
                                    ),
                                    mono = true
                                )
                                tracking.fulfillment?.trackingCode?.takeIf { it.isNotBlank() }?.let { code ->
                                    DetailMetaRow("Tracking Code", code, mono = true)
                                }
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                DetailMetaRow(
                                    "Order Total",
                                    formatCurrencyDecimal(tracking.totalCents / 100.0, currency),
                                    mono = true
                                )
                                DetailMetaRow(
                                    "Paid",
                                    formatCurrencyDecimal(tracking.paidAmountCents / 100.0, currency),
                                    mono = true
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        "Balance Due",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = if (tracking.balanceDueCents <= 0) {
                                            "Paid in full"
                                        } else {
                                            formatCurrencyDecimal(tracking.balanceDueCents / 100.0, currency)
                                        },
                                        style = ext.monoStyle.copy(fontWeight = FontWeight.SemiBold),
                                        color = if (tracking.balanceDueCents <= 0) {
                                            ext.success
                                        } else {
                                            MaterialTheme.colorScheme.error
                                        }
                                    )
                                }
                            }
                        }

                        // Status Timeline
                        item {
                            ScaceSectionHeader(title = "Status Timeline")
                            ScaceCard {
                                timelineSteps.forEachIndexed { idx, step ->
                                    TimelineRow(
                                        step = step,
                                        showConnector = idx < timelineSteps.lastIndex
                                    )
                                }
                            }
                        }

                        // Line items & customizations
                        item {
                            ScaceSectionHeader(title = "Items & Customizations (${tracking.lines.size})")
                            ScaceCard {
                                if (tracking.lines.isEmpty()) {
                                    Text(
                                        "No line items recorded for this order.",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                } else {
                                    tracking.lines.forEachIndexed { idx, line ->
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(vertical = 4.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.Top
                                            ) {
                                                Text(
                                                    text = line.name,
                                                    style = MaterialTheme.typography.titleMedium,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                    modifier = Modifier.weight(1f)
                                                )
                                                Text(
                                                    text = "Qty ${line.quantity}",
                                                    style = ext.monoStyle,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                            }
                                            val meta = buildList {
                                                if (line.sku.isNotBlank()) add(line.sku)
                                                if (line.isCustom) add("Custom")
                                                line.estimatedProductionMinutes?.let { add("~${it}m prep") }
                                            }
                                            if (meta.isNotEmpty()) {
                                                Text(
                                                    text = meta.joinToString(" · "),
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            if (line.addons.isNotEmpty()) {
                                                Column(
                                                    modifier = Modifier.padding(top = 4.dp),
                                                    verticalArrangement = Arrangement.spacedBy(3.dp)
                                                ) {
                                                    line.addons.forEach { addon ->
                                                        val deltaLabel = if (addon.totalPriceDeltaCents != 0) {
                                                            " (+${formatCurrencyDecimal(addon.totalPriceDeltaCents / 100.0, currency)})"
                                                        } else ""
                                                        Text(
                                                            text = "${addon.groupName}: ${addon.optionName}${if (addon.quantity > 1) " ×${addon.quantity}" else ""}$deltaLabel",
                                                            style = MaterialTheme.typography.bodySmall,
                                                            color = MaterialTheme.colorScheme.onSurface
                                                        )
                                                        addon.productionInstructions?.takeIf { it.isNotBlank() }?.let { instr ->
                                                            Text(
                                                                text = "Note: $instr",
                                                                style = MaterialTheme.typography.labelSmall,
                                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                                            )
                                                        }
                                                    }
                                                }
                                            }
                                            line.customizationSpecs?.takeIf { it.isNotBlank() }?.let { specs ->
                                                Text(
                                                    text = "Specs: $specs",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            line.customNotes?.takeIf { it.isNotBlank() }?.let { notes ->
                                                Text(
                                                    text = "Customer notes: $notes",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                        if (idx < tracking.lines.lastIndex) {
                                            HorizontalDivider(
                                                thickness = 1.dp,
                                                color = MaterialTheme.colorScheme.outlineVariant,
                                                modifier = Modifier.padding(vertical = 6.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Linked production batches
                        item {
                            ScaceSectionHeader(title = "Production Batches (${tracking.totalBatches})")
                            ScaceCard {
                                if (tracking.batches.isEmpty()) {
                                    Text(
                                        "No production batches scheduled yet.",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                } else {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "Overall Progress · ${tracking.completedBatches}/${tracking.totalBatches} completed",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Text(
                                            text = "${tracking.overallProgressPct}%",
                                            style = ext.monoStyle,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                    LinearProgressIndicator(
                                        progress = { (tracking.overallProgressPct / 100f).coerceIn(0f, 1f) },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(6.dp)
                                            .clip(MaterialTheme.shapes.small)
                                    )
                                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                    tracking.batches.forEachIndexed { idx, batch ->
                                        BatchRow(batch)
                                        if (idx < tracking.batches.lastIndex) {
                                            HorizontalDivider(
                                                thickness = 1.dp,
                                                color = MaterialTheme.colorScheme.outlineVariant,
                                                modifier = Modifier.padding(vertical = 4.dp)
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

@Composable
private fun BatchRow(batch: PreorderTrackingBatchDto) {
    val ext = LocalScaceExtended.current
    val statusLabel = batch.status.replace('_', ' ').lowercase(Locale.US)
        .replaceFirstChar { it.uppercase() }
    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = batch.batchNumber.ifBlank { batch.id },
                style = ext.monoStyle,
                color = MaterialTheme.colorScheme.primary
            )
            Text(
                text = "$statusLabel · ${batch.progressPct}%",
                style = MaterialTheme.typography.labelMedium.copy(fontFeatureSettings = "tnum"),
                color = MaterialTheme.colorScheme.onSurface
            )
        }
        val details = buildList {
            add("Qty ${batch.actualOutputQty}/${batch.plannedOutputQty}")
            if (batch.operationsCount > 0) {
                add("${batch.completedOperationsCount}/${batch.operationsCount} ops")
            }
            if (batch.qcStatus != "NOT_REQUIRED") {
                add("QC ${batch.qcStatus.replace('_', ' ').lowercase(Locale.US)}")
            }
        }
        Text(
            text = details.joinToString(" · "),
            style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        if (!batch.completedAt.isNullOrBlank()) {
            Text(
                text = "Completed ${formatPreorderShortDate(batch.completedAt)}",
                style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        } else if (!batch.scheduledStartAt.isNullOrBlank()) {
            Text(
                text = "Scheduled ${formatPreorderShortDate(batch.scheduledStartAt)}",
                style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun TimelineRow(step: TimelineStep, showConnector: Boolean) {
    val ext = LocalScaceExtended.current
    val markerColor = when {
        step.completed -> ext.success
        step.current -> MaterialTheme.colorScheme.primary
        else -> MaterialTheme.colorScheme.outlineVariant
    }
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                modifier = Modifier
                    .padding(top = 4.dp)
                    .size(10.dp)
                    .clip(CircleShape)
                    .background(markerColor)
            )
            if (showConnector) {
                Box(
                    modifier = Modifier
                        .width(2.dp)
                        .height(34.dp)
                        .background(
                            if (step.completed) ext.success.copy(alpha = 0.5f)
                            else MaterialTheme.colorScheme.outlineVariant
                        )
                )
            }
        }
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(bottom = if (showConnector) 10.dp else 0.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = step.title,
                    style = MaterialTheme.typography.titleSmall,
                    color = if (step.completed || step.current) {
                        MaterialTheme.colorScheme.onSurface
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    }
                )
                step.timestamp?.takeIf { it.isNotBlank() }?.let { ts ->
                    Text(
                        text = formatPreorderShortDate(ts),
                        style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            Text(
                text = step.detail,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun DetailMetaRow(label: String, value: String, mono: Boolean = false) {
    val ext = LocalScaceExtended.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            text = value,
            style = if (mono) ext.monoStyle else MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}

private fun buildTimelineSteps(tracking: PreorderTrackingResponseDto): List<TimelineStep> {
    val stage = resolvePreorderStageLabel(
        tracking.status,
        tracking.planningStatus,
        tracking.fulfillment?.status
    )
    val ful = tracking.fulfillment
    val depositDone = tracking.depositRequiredCents <= 0 ||
        tracking.paidAmountCents >= tracking.depositRequiredCents ||
        ful?.depositStatus?.equals("PAID", true) == true
    val hasBatches = tracking.batches.isNotEmpty()
    val inProdDone = stage == "Ready" || stage == "Completed"
    val inProdCurrent = stage == "In Production"
    val readyDone = stage == "Completed"
    val readyCurrent = stage == "Ready"
    val completedDone = stage == "Completed"

    val firstBatchStart = tracking.batches.mapNotNull { it.scheduledStartAt }.minOrNull()
    val lastBatchDone = tracking.batches.mapNotNull { it.completedAt }.maxOrNull()

    return listOf(
        TimelineStep(
            title = "Order Placed",
            detail = "${tracking.lines.size} item(s) · ${if (tracking.orderType.equals("CUSTOM", true)) "Custom" else "Preorder"} via ${tracking.channel}",
            timestamp = null,
            completed = true,
            current = false
        ),
        TimelineStep(
            title = "Deposit & Payment",
            detail = when {
                tracking.balanceDueCents <= 0 -> "Paid in full"
                depositDone -> "Deposit met · balance remaining"
                else -> "Awaiting required deposit"
            },
            timestamp = null,
            completed = depositDone,
            current = !depositDone && stage == "Pending"
        ),
        TimelineStep(
            title = "Production",
            detail = when {
                inProdDone -> "${tracking.completedBatches}/${tracking.totalBatches.coerceAtLeast(1)} batch(es) complete"
                hasBatches -> "${tracking.overallProgressPct}% complete · ${tracking.batches.size} batch(es)"
                else -> "Pending scheduling"
            },
            timestamp = if (inProdDone) lastBatchDone else firstBatchStart,
            completed = inProdDone,
            current = inProdCurrent
        ),
        TimelineStep(
            title = "Ready for Pickup",
            detail = when {
                readyDone -> "Dispatched and handed over"
                readyCurrent -> "Dispatched from production · awaiting customer pickup"
                else -> "Not yet dispatched"
            },
            timestamp = ful?.readyAt,
            completed = readyDone,
            current = readyCurrent
        ),
        TimelineStep(
            title = "Completed",
            detail = if (completedDone) "Customer pickup confirmed" else "Awaiting handoff",
            timestamp = ful?.completedAt ?: ful?.deliveredAt,
            completed = completedDone,
            current = false
        )
    )
}
