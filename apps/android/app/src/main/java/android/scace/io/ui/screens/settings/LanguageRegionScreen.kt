package android.scace.io.ui.screens.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.components.formatCurrencyDecimal
import android.scace.io.ui.theme.LocalScaceExtended
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private data class LanguageChoice(val code: String, val label: String, val region: String)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LanguageRegionScreen(
    preferences: UserPreferences,
    onBack: () -> Unit,
    onSaveLanguageRegion: (language: String, timeZone: String, weekStart: String, use24Hour: Boolean) -> Unit
) {
    val ext = LocalScaceExtended.current
    var selectedLang by remember(preferences.appLanguage) { mutableStateOf(preferences.appLanguage) }
    var timeZone by remember(preferences.timeZone) { mutableStateOf(preferences.timeZone) }
    var weekStart by remember(preferences.weekStart) { mutableStateOf(preferences.weekStart) }
    var use24Hour by remember(preferences.use24HourClock) { mutableStateOf(preferences.use24HourClock) }
    var tzExpanded by remember { mutableStateOf(false) }
    var weekExpanded by remember { mutableStateOf(false) }
    var savedBanner by remember { mutableStateOf(false) }

    val currencyPrefix = remember(preferences.defaultCurrency) {
        if (preferences.defaultCurrency.equals("KES", ignoreCase = true) || preferences.defaultCurrency.isBlank()) {
            "Ksh"
        } else {
            preferences.defaultCurrency.uppercase(Locale.US)
        }
    }
    val languages = remember(currencyPrefix) {
        listOf(
            LanguageChoice("en-KE", "English (Kenya)", "$currencyPrefix · EAT UTC+3"),
            LanguageChoice("sw-KE", "Kiswahili", "$currencyPrefix · Saa za Afrika Mashariki"),
            LanguageChoice("en-GB", "English (UK)", "$currencyPrefix · International")
        )
    }
    val timeZones = remember {
        listOf(
            "EAT · UTC+3 (Africa/Nairobi)",
            "EAT · UTC+3 (Africa/Kampala)",
            "UTC · Coordinated Universal Time"
        )
    }
    val weekStarts = remember { listOf("Monday", "Sunday", "Saturday") }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Language & Region",
                subtitle = "Locale, clock & currency format",
                onBack = onBack,
                actions = {
                    Button(
                        onClick = {
                            onSaveLanguageRegion(selectedLang, timeZone, weekStart, use24Hour)
                            savedBanner = true
                        },
                        shape = RoundedCornerShape(6.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                        modifier = Modifier.testTag("save_language_button")
                    ) {
                        Text("Save", style = MaterialTheme.typography.labelMedium)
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
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                item {
                    ScaceFeedbackBanner(
                        visible = savedBanner,
                        message = "Language & region preferences saved."
                    )
                }

                // App Language Radio List
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "App Language")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                languages.forEachIndexed { idx, lang ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { selectedLang = lang.code }
                                            .padding(horizontal = 12.dp, vertical = 10.dp)
                                            .testTag("lang_option_${lang.code}"),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            RadioButton(
                                                selected = selectedLang == lang.code,
                                                onClick = { selectedLang = lang.code }
                                            )
                                            Column {
                                                Text(lang.label, style = MaterialTheme.typography.titleMedium)
                                                Text(lang.region, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                        if (selectedLang == lang.code) {
                                            StatusPill(text = "Active", tone = StatusTone.INFO)
                                        }
                                    }
                                    if (idx < languages.lastIndex) {
                                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                    }
                                }
                            }
                        }
                    }
                }

                // Time Zone & Week Start
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Time & Schedule")
                        ScaceCard {
                            Text("Time Zone", style = MaterialTheme.typography.labelMedium)
                            ExposedDropdownMenuBox(
                                expanded = tzExpanded,
                                onExpandedChange = { tzExpanded = !tzExpanded }
                            ) {
                                OutlinedTextField(
                                    value = timeZone,
                                    onValueChange = {},
                                    readOnly = true,
                                    singleLine = true,
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = tzExpanded) },
                                    modifier = Modifier
                                        .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                                        .fillMaxWidth()
                                )
                                ExposedDropdownMenu(
                                    expanded = tzExpanded,
                                    onDismissRequest = { tzExpanded = false }
                                ) {
                                    timeZones.forEach { tz ->
                                        DropdownMenuItem(
                                            text = { Text(tz) },
                                            onClick = {
                                                timeZone = tz
                                                tzExpanded = false
                                            }
                                        )
                                    }
                                }
                            }

                            Text("Schedule Week Starts On", style = MaterialTheme.typography.labelMedium)
                            ExposedDropdownMenuBox(
                                expanded = weekExpanded,
                                onExpandedChange = { weekExpanded = !weekExpanded }
                            ) {
                                OutlinedTextField(
                                    value = weekStart,
                                    onValueChange = {},
                                    readOnly = true,
                                    singleLine = true,
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = weekExpanded) },
                                    modifier = Modifier
                                        .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                                        .fillMaxWidth()
                                )
                                ExposedDropdownMenu(
                                    expanded = weekExpanded,
                                    onDismissRequest = { weekExpanded = false }
                                ) {
                                    weekStarts.forEach { ws ->
                                        DropdownMenuItem(
                                            text = { Text(ws) },
                                            onClick = {
                                                weekStart = ws
                                                weekExpanded = false
                                            }
                                        )
                                    }
                                }
                            }

                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { use24Hour = !use24Hour },
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("24-Hour Clock", style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        "Display shift rosters as 08:00 – 16:30",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Switch(
                                    checked = use24Hour,
                                    onCheckedChange = { use24Hour = it },
                                    modifier = Modifier.testTag("use_24h_switch")
                                )
                            }
                        }
                    }
                }

                // Currency & Format Preview
                item {
                    val sampleCurrency = remember(preferences.defaultCurrency) {
                        formatCurrencyDecimal(1250.0, preferences.defaultCurrency)
                    }
                    val tzId = remember(timeZone) {
                        when {
                            timeZone.contains("Africa/Kampala") -> "Africa/Kampala"
                            timeZone.contains("Africa/Nairobi") -> "Africa/Nairobi"
                            timeZone.startsWith("UTC") -> "UTC"
                            else -> TimeZone.getDefault().id
                        }
                    }
                    val previewLocale = remember(selectedLang) {
                        Locale.forLanguageTag(selectedLang.ifBlank { "en-KE" })
                    }
                    val nowSample = remember { Date() }
                    val dateSample = remember(previewLocale, tzId) {
                        SimpleDateFormat("MMM dd, yyyy", previewLocale).apply {
                            this.timeZone = TimeZone.getTimeZone(tzId)
                        }.format(nowSample)
                    }
                    val timeSample = remember(use24Hour, previewLocale, tzId) {
                        val pattern = if (use24Hour) "HH:mm z" else "hh:mm a z"
                        SimpleDateFormat(pattern, previewLocale).apply {
                            this.timeZone = TimeZone.getTimeZone(tzId)
                        }.format(nowSample)
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Currency & Format Preview")
                        ScaceCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text("Currency Sample", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(sampleCurrency, style = ext.monoStyle, color = MaterialTheme.colorScheme.onSurface)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text("Date Sample", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(dateSample, style = ext.monoStyle, color = MaterialTheme.colorScheme.onSurface)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text("Shift Time Sample", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    text = timeSample,
                                    style = ext.monoStyle,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
