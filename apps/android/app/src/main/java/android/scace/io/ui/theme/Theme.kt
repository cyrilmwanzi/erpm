package android.scace.io.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat

enum class ThemeMode(val label: String) {
    SYSTEM("System"),
    LIGHT("Light"),
    DARK("Dark")
}

enum class DisplayDensity(val label: String) {
    COMFORTABLE("Comfortable"),
    COMPACT("Compact")
}

@Immutable
data class ScaceExtendedColors(
    val success: Color,
    val successContainer: Color,
    val onSuccessContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val onWarningContainer: Color,
    val info: Color,
    val infoContainer: Color,
    val onInfoContainer: Color,
    val accent: Color,
    val accentContainer: Color,
    val onAccentContainer: Color,
    val monoStyle: TextStyle,
    val isDark: Boolean,
    val isCompact: Boolean,
    val reduceMotion: Boolean
)

val LocalScaceExtended = staticCompositionLocalOf {
    ScaceExtendedColors(
        success = LightSuccess,
        successContainer = LightSuccessContainer,
        onSuccessContainer = LightOnSuccessContainer,
        warning = LightWarning,
        warningContainer = LightWarningContainer,
        onWarningContainer = LightOnWarningContainer,
        info = LightInfo,
        infoContainer = LightInfoContainer,
        onInfoContainer = LightOnInfoContainer,
        accent = LightAccent,
        accentContainer = LightAccentContainer,
        onAccentContainer = LightOnAccentContainer,
        monoStyle = monoTextStyle(),
        isDark = false,
        isCompact = false,
        reduceMotion = false
    )
}

private val DiscordDarkColorScheme = darkColorScheme(
    primary = DiscordBlurple,
    onPrimary = Color.White,
    primaryContainer = DiscordBlurpleContainer,
    onPrimaryContainer = DiscordOnBlurpleContainer,
    secondary = DiscordDarkSecondary,
    onSecondary = Color(0xFF1E1F22),
    secondaryContainer = DiscordDarkSecondaryContainer,
    onSecondaryContainer = DiscordDarkOnSurface,
    tertiary = DiscordYellow,
    onTertiary = Color(0xFF1E1F22),
    tertiaryContainer = DiscordYellowContainer,
    onTertiaryContainer = DiscordOnYellowContainer,
    error = DiscordRed,
    onError = Color.White,
    errorContainer = DiscordRedContainer,
    onErrorContainer = DiscordOnRedContainer,
    background = DiscordDarkSurface,
    onBackground = DiscordDarkOnSurface,
    surface = DiscordDarkSurface,
    onSurface = DiscordDarkOnSurface,
    surfaceVariant = DiscordDarkSurfaceHigh,
    onSurfaceVariant = DiscordDarkOnSurfaceVariant,
    surfaceContainerLowest = DiscordDarkSurfaceLowest,
    surfaceContainerLow = DiscordDarkSurfaceLow,
    surfaceContainer = DiscordDarkSurface,
    surfaceContainerHigh = DiscordDarkSurfaceHigh,
    surfaceContainerHighest = DiscordDarkSurfaceHighest,
    outline = DiscordDarkOutline,
    outlineVariant = DiscordDarkOutlineVariant
)

private val ScaceLightColorScheme = lightColorScheme(
    primary = LightPrimary,
    onPrimary = LightOnPrimary,
    primaryContainer = LightPrimaryContainer,
    onPrimaryContainer = LightOnPrimaryContainer,
    secondary = LightSecondary,
    onSecondary = LightOnSecondary,
    secondaryContainer = LightSecondaryContainer,
    onSecondaryContainer = LightOnSecondaryContainer,
    tertiary = LightWarning,
    onTertiary = LightOnWarning,
    tertiaryContainer = LightWarningContainer,
    onTertiaryContainer = LightOnWarningContainer,
    error = LightError,
    onError = LightOnError,
    errorContainer = LightErrorContainer,
    onErrorContainer = LightOnErrorContainer,
    background = LightSurface,
    onBackground = LightOnSurface,
    surface = LightSurface,
    onSurface = LightOnSurface,
    surfaceVariant = LightSurfaceHigh,
    onSurfaceVariant = LightOnSurfaceVariant,
    surfaceContainerLowest = LightSurfaceLowest,
    surfaceContainerLow = LightSurfaceLow,
    surfaceContainer = LightSurfaceContainer,
    surfaceContainerHigh = LightSurfaceHigh,
    surfaceContainerHighest = LightSurfaceHighest,
    outline = LightOutline,
    outlineVariant = LightOutlineVariant
)

val ScaceShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(6.dp),
    medium = RoundedCornerShape(8.dp),
    large = RoundedCornerShape(12.dp),
    extraLarge = RoundedCornerShape(16.dp)
)

@Composable
fun ScaceTheme(
    themeMode: ThemeMode = ThemeMode.SYSTEM,
    textSize: TextSizeOption = TextSizeOption.DEFAULT,
    displayDensity: DisplayDensity = DisplayDensity.COMFORTABLE,
    highContrastBadges: Boolean = true,
    reduceMotion: Boolean = false,
    content: @Composable () -> Unit
) {
    val systemDark = isSystemInDarkTheme()
    val useDark = when (themeMode) {
        ThemeMode.SYSTEM -> systemDark
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
    }

    val colorScheme = if (useDark) DiscordDarkColorScheme else ScaceLightColorScheme

    val extended = if (useDark) {
        ScaceExtendedColors(
            success = DiscordGreen,
            successContainer = if (highContrastBadges) DiscordGreenContainer else DiscordDarkSurfaceHigh,
            onSuccessContainer = DiscordOnGreenContainer,
            warning = DiscordYellow,
            warningContainer = if (highContrastBadges) DiscordYellowContainer else DiscordDarkSurfaceHigh,
            onWarningContainer = DiscordOnYellowContainer,
            info = DiscordInfo,
            infoContainer = if (highContrastBadges) DiscordInfoContainer else DiscordDarkSurfaceHigh,
            onInfoContainer = DiscordOnInfoContainer,
            accent = DiscordBlurple,
            accentContainer = DiscordInfoContainer,
            onAccentContainer = DiscordOnInfoContainer,
            monoStyle = monoTextStyle(textSize),
            isDark = true,
            isCompact = displayDensity == DisplayDensity.COMPACT,
            reduceMotion = reduceMotion
        )
    } else {
        ScaceExtendedColors(
            success = LightSuccess,
            successContainer = if (highContrastBadges) LightSuccessContainer else LightSurfaceLow,
            onSuccessContainer = LightOnSuccessContainer,
            warning = LightWarning,
            warningContainer = if (highContrastBadges) LightWarningContainer else LightSurfaceLow,
            onWarningContainer = LightOnWarningContainer,
            info = LightInfo,
            infoContainer = if (highContrastBadges) LightInfoContainer else LightSurfaceLow,
            onInfoContainer = LightOnInfoContainer,
            accent = LightAccent,
            accentContainer = LightAccentContainer,
            onAccentContainer = LightOnAccentContainer,
            monoStyle = monoTextStyle(textSize),
            isDark = false,
            isCompact = displayDensity == DisplayDensity.COMPACT,
            reduceMotion = reduceMotion
        )
    }

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window
            if (window != null) {
                WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = !useDark
                WindowCompat.getInsetsController(window, view).isAppearanceLightNavigationBars = !useDark
            }
        }
    }

    CompositionLocalProvider(LocalScaceExtended provides extended) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = buildScaceTypography(textSize),
            shapes = ScaceShapes,
            content = content
        )
    }
}
