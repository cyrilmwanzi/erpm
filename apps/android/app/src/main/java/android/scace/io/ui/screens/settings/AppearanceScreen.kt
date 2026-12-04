package android.scace.io.ui.screens.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.ui.components.ScaceCard
import android.scace.io.ui.components.ScaceContextualTopBar
import android.scace.io.ui.components.ScaceFeedbackBanner
import android.scace.io.ui.components.ScaceSectionHeader
import android.scace.io.ui.components.StatusPill
import android.scace.io.ui.components.StatusTone
import android.scace.io.ui.components.adaptiveContentWidth
import android.scace.io.ui.theme.DiscordBlurple
import android.scace.io.ui.theme.DiscordDarkSurface
import android.scace.io.ui.theme.DiscordDarkSurfaceLow
import android.scace.io.ui.theme.DisplayDensity
import android.scace.io.ui.theme.LightPrimary
import android.scace.io.ui.theme.LightSurface
import android.scace.io.ui.theme.LightSurfaceLow
import android.scace.io.ui.theme.TextSizeOption
import android.scace.io.ui.theme.ThemeMode

@Composable
fun AppearanceScreen(
    preferences: UserPreferences,
    onBack: () -> Unit,
    onSaveAppearance: (
        themeMode: ThemeMode,
        density: DisplayDensity,
        textSize: TextSizeOption,
        highContrast: Boolean,
        reduceMotion: Boolean
    ) -> Unit
) {
    var selectedTheme by remember(preferences.themeMode) { mutableStateOf(preferences.themeMode) }
    var selectedDensity by remember(preferences.displayDensity) { mutableStateOf(preferences.displayDensity) }
    var selectedTextSize by remember(preferences.textSize) { mutableStateOf(preferences.textSize) }
    var highContrast by remember(preferences.highContrastBadges) { mutableStateOf(preferences.highContrastBadges) }
    var reduceMotion by remember(preferences.reduceMotion) { mutableStateOf(preferences.reduceMotion) }
    var savedBanner by remember { mutableStateOf(false) }

    val systemDark = isSystemInDarkTheme()

    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            ScaceContextualTopBar(
                title = "Appearance",
                subtitle = "Theme, layout density & type scale",
                onBack = onBack,
                actions = {
                    Button(
                        onClick = {
                            onSaveAppearance(selectedTheme, selectedDensity, selectedTextSize, highContrast, reduceMotion)
                            savedBanner = true
                        },
                        shape = RoundedCornerShape(6.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                        modifier = Modifier.testTag("save_appearance_button")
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
                        message = "Appearance settings applied."
                    )
                }

                // 3 Visual Theme Mode Preview Cards
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Theme Mode")
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ThemePreviewCard(
                                title = "System",
                                subtitle = if (systemDark) "Dark now" else "Light now",
                                selected = selectedTheme == ThemeMode.SYSTEM,
                                topColor = if (systemDark) DiscordDarkSurface else LightSurface,
                                cardColor = if (systemDark) DiscordDarkSurfaceLow else LightSurfaceLow,
                                accentColor = if (systemDark) DiscordBlurple else LightPrimary,
                                onClick = { selectedTheme = ThemeMode.SYSTEM },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("theme_card_system")
                            )
                            ThemePreviewCard(
                                title = "Light",
                                subtitle = "Clean Crisp",
                                selected = selectedTheme == ThemeMode.LIGHT,
                                topColor = LightSurface,
                                cardColor = LightSurfaceLow,
                                accentColor = LightPrimary,
                                onClick = { selectedTheme = ThemeMode.LIGHT },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("theme_card_light")
                            )
                            ThemePreviewCard(
                                title = "Discord Dark",
                                subtitle = "Ash & Blurple",
                                selected = selectedTheme == ThemeMode.DARK,
                                topColor = DiscordDarkSurface,
                                cardColor = DiscordDarkSurfaceLow,
                                accentColor = DiscordBlurple,
                                onClick = { selectedTheme = ThemeMode.DARK },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("theme_card_dark")
                            )
                        }
                    }
                }

                // Display Density Radio List
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Display Density")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                DisplayDensity.entries.forEachIndexed { idx, density ->
                                    val desc = if (density == DisplayDensity.COMFORTABLE) {
                                        "Standard spacing for shift cards & forms"
                                    } else {
                                        "Tighter row padding to fit more items"
                                    }
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { selectedDensity = density }
                                            .padding(horizontal = 12.dp, vertical = 10.dp)
                                            .testTag("density_${density.name.lowercase()}"),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        RadioButton(
                                            selected = selectedDensity == density,
                                            onClick = { selectedDensity = density }
                                        )
                                        Column {
                                            Text(density.label, style = MaterialTheme.typography.titleMedium)
                                            Text(desc, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                    }
                                    if (idx == 0) {
                                        HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                    }
                                }
                            }
                        }
                    }
                }

                // Text Size Segmented Selector + Live Preview Card
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Text Size & Live Preview")
                        ScaceCard {
                            SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                                val options = TextSizeOption.entries
                                options.forEachIndexed { idx, option ->
                                    SegmentedButton(
                                        selected = selectedTextSize == option,
                                        onClick = { selectedTextSize = option },
                                        shape = SegmentedButtonDefaults.itemShape(index = idx, count = options.size),
                                        modifier = Modifier.testTag("text_size_${option.name.lowercase()}")
                                    ) {
                                        Text(option.label, style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }

                            val previewTitleSize = (15f * selectedTextSize.scaleFactor).sp
                            val previewSubSize = (12f * selectedTextSize.scaleFactor).sp
                            val previewPad = if (selectedDensity == DisplayDensity.COMPACT) 10.dp else 14.dp

                            Surface(
                                shape = RoundedCornerShape(6.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 4.dp)
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(previewPad),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Morning Production QA",
                                            style = MaterialTheme.typography.titleMedium.copy(fontSize = previewTitleSize),
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = "08:00 – 16:30 EAT · Line B",
                                            style = MaterialTheme.typography.bodySmall.copy(fontSize = previewSubSize),
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    StatusPill(text = "On Duty", tone = StatusTone.SUCCESS)
                                }
                            }
                        }
                    }
                }

                // Visibility Toggles
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScaceSectionHeader(title = "Visibility & Motion")
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { highContrast = !highContrast }
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("High-Contrast Badges", style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            "Stronger status pill backgrounds for bright floors",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Switch(
                                        checked = highContrast,
                                        onCheckedChange = { highContrast = it },
                                        modifier = Modifier.testTag("high_contrast_switch")
                                    )
                                }
                                HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { reduceMotion = !reduceMotion }
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Reduce Motion", style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            "Minimize screen slide transitions",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Switch(
                                        checked = reduceMotion,
                                        onCheckedChange = { reduceMotion = it },
                                        modifier = Modifier.testTag("reduce_motion_switch")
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

@Composable
private fun ThemePreviewCard(
    title: String,
    subtitle: String,
    selected: Boolean,
    topColor: Color,
    cardColor: Color,
    accentColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(8.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = if (selected) 2.dp else 1.dp,
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant
        )
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(topColor)
                    .padding(6.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(0.6f)
                            .height(6.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(accentColor)
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(18.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(cardColor)
                    )
                }
            }
            Column {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelLarge,
                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
