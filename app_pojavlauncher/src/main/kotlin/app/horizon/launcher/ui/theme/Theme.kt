package app.horizon.launcher.ui.theme

import android.content.res.Configuration
import android.content.res.Resources
import android.os.Build
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.MotionScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext

/** True when the launcher is drawn with a dark theme, whatever the system uses. */
val LocalDarkTheme = staticCompositionLocalOf { false }

@Composable
fun LauncherTheme(
    appearance: Appearance = Appearance(),
    content: @Composable () -> Unit,
) {
    val dark = appearance.themeMode.isDark()
    MaterialExpressiveTheme(
        colorScheme = appearance.palette.colorScheme(dark),
        motionScheme = MotionScheme.expressive(),
        typography = LauncherTypography,
    ) {
        CompositionLocalProvider(LocalDarkTheme provides dark, content = content)
    }
}

@Composable
fun ThemeMode.isDark(): Boolean = when (this) {
    ThemeMode.Light -> false
    ThemeMode.Dark -> true
    ThemeMode.System -> {
        // Reading the configuration makes this run again when the system setting changes. Its own
        // night flag can't be used: AppCompat overrides it with the mode picked in the launcher.
        LocalConfiguration.current
        val uiMode = Resources.getSystem().configuration.uiMode
        uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    }
}

@Composable
fun Palette.colorScheme(dark: Boolean): ColorScheme {
    if (this == Palette.Wallpaper && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val context = LocalContext.current
        return wallpaperColorScheme(dynamicLightColorScheme(context), dynamicDarkColorScheme(context), dark)
    }
    return mineralColorScheme(dark)
}

/**
 * Not every device has proper "fixed" colours, the ones that are the same in light and dark. The
 * tones they should have also appear in the two schemes, so they are taken from there.
 */
internal fun wallpaperColorScheme(light: ColorScheme, night: ColorScheme, dark: Boolean): ColorScheme =
    (if (dark) night else light).copy(
        primaryFixed = light.primaryContainer,
        primaryFixedDim = night.primary,
        onPrimaryFixed = lerp(night.primaryContainer, Color.Black, 0.6f),
        onPrimaryFixedVariant = night.primaryContainer,
        tertiaryFixed = light.tertiaryContainer,
        tertiaryFixedDim = night.tertiary,
        onTertiaryFixed = lerp(night.tertiaryContainer, Color.Black, 0.6f),
        onTertiaryFixedVariant = night.tertiaryContainer,
    )

/** What every page is drawn on. */
val ColorScheme.pageColor: Color get() = if (isDark) surface else surfaceContainer

/** Rows, cards and fields on a page. Lighter than the page, in the dark theme too. */
val ColorScheme.rowColor: Color get() = if (isDark) surfaceContainerHigh else surfaceBright

/** The navigation bar at the bottom of phones. */
val ColorScheme.barColor: Color get() = if (isDark) surfaceContainer else surfaceContainerHigh

private val ColorScheme.isDark: Boolean get() = surface.luminance() < 0.5f

/** The fixed colours of a palette. [Palette.Wallpaper] has none, so it gets the default ones. */
internal fun Palette.mineralColorScheme(dark: Boolean): ColorScheme = when (this) {
    Palette.Patina, Palette.Wallpaper -> if (dark) PatinaDark else PatinaLight
    Palette.Lapis -> if (dark) LapisDark else LapisLight
    Palette.Amethyst -> if (dark) AmethystDark else AmethystLight
    Palette.Amber -> if (dark) AmberDark else AmberLight
    Palette.Moss -> if (dark) MossDark else MossLight
}
