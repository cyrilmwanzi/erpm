package android.scace.io.ui.screens.admin

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import android.scace.io.data.local.SaleEntity
import android.scace.io.data.local.SaleLineItemEntity
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatKsh
import android.scace.io.ui.components.formatKshDecimal
import android.scace.io.ui.theme.LocalScaceExtended

@Composable
fun SaleDetailScreen(
    sale: SaleEntity?,
    lineItems: List<SaleLineItemEntity>,
    onBack: () -> Unit,
    onIssueRefund: (SaleEntity) -> Unit
) {
    val context = LocalContext.current
    val ext = LocalScaceExtended.current
    var refundBanner by remember { mutableStateOf(false) }

    if (sale == null) {
        Scaffold(topBar = { ScaceContextualTopBar(title = "Sale Receipt", onBack = onBack) }) { padding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center
            ) {
                Text("Receipt not found.", style = MaterialTheme.typography.bodyMedium)
            }
        }
        return
    }

    val isRefunded = sale.status == "Refunded"
    val subtotal = sale.totalAmount / 1.16
    val vat = sale.totalAmount - subtotal

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = sale.id,
                subtitle = sale.timestampLabel,
                onBack = onBack,
                actions = {
                    StatusPill(
                        text = sale.status,
                        tone = if (isRefunded) StatusTone.ERROR else StatusTone.SUCCESS
                    )
                }
            )
        },
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surfaceContainerLowest,
                tonalElevation = 4.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.windowInsetsPadding(WindowInsets.navigationBars)) {
                    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedButton(
                            onClick = {
                                if (!isRefunded) {
                                    onIssueRefund(sale)
                                    refundBanner = true
                                }
                            },
                            enabled = !isRefunded,
                            border = BorderStroke(
                                1.dp,
                                if (isRefunded) MaterialTheme.colorScheme.outlineVariant else MaterialTheme.colorScheme.error
                            ),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("issue_refund_button")
                        ) {
                            Icon(Icons.Default.Replay, contentDescription = null, modifier = Modifier.size(18.dp))
                            Text(if (isRefunded) " Refunded" else " Issue Refund", style = MaterialTheme.typography.labelMedium)
                        }
                        Button(
                            onClick = {
                                val receiptText = buildString {
                                    appendLine("Scace Workforce POS Receipt — ${sale.id}")
                                    appendLine("Branch: ${sale.branchName} (${sale.posTerminal})")
                                    appendLine("Customer: ${sale.customer}")
                                    appendLine("Payment: ${sale.paymentMethod} · Ref ${sale.paymentRef}")
                                    appendLine("Total Paid: ${formatKshDecimal(sale.totalAmount.toDouble())}")
                                    appendLine("Status: ${sale.status}")
                                }
                                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_SUBJECT, "Scace Receipt ${sale.id}")
                                    putExtra(Intent.EXTRA_TEXT, receiptText)
                                }
                                context.startActivity(Intent.createChooser(sendIntent, "Share Receipt"))
                            },
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("share_receipt_button")
                        ) {
                            Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(18.dp))
                            Text(" Share Receipt", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            }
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
                item {
                    ScaceFeedbackBanner(
                        visible = refundBanner || isRefunded,
                        message = "Receipt ${sale.id} marked as Refunded."
                    )
                }

                // Total Paid Card
                item {
                    ScaceCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("TOTAL PAID", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            StatusPill(text = sale.paymentMethod, tone = StatusTone.INFO)
                        }
                        Text(
                            text = formatKshDecimal(sale.totalAmount.toDouble()),
                            style = MaterialTheme.typography.headlineLarge,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                        SaleMetaRow("Branch / POS", "${sale.branchName} · ${sale.posTerminal}")
                        SaleMetaRow("Cashier", sale.cashier)
                        SaleMetaRow("Customer", sale.customer)
                        SaleMetaRow("Payment Ref", sale.paymentRef, mono = true)
                    }
                }

                // Line Items Breakdown
                item {
                    ScaceCard {
                        Text("Line Items (${lineItems.size})", style = MaterialTheme.typography.titleMedium)
                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                        lineItems.forEachIndexed { idx, li ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 4.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.Top
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(li.productName, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                                    Text(
                                        text = "${li.quantity} × ${formatKsh(li.unitPrice)}",
                                        style = ext.monoStyle,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Text(
                                    text = formatKsh(li.quantity * li.unitPrice),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            if (idx < lineItems.lastIndex) {
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                            }
                        }
                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                        SaleMetaRow("Subtotal", formatKshDecimal(subtotal), mono = true)
                        SaleMetaRow("VAT (16%)", formatKshDecimal(vat), mono = true)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Total", style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = formatKshDecimal(sale.totalAmount.toDouble()),
                                style = MaterialTheme.typography.titleLarge,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SaleMetaRow(label: String, value: String, mono: Boolean = false) {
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
