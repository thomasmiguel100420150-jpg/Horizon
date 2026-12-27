package app.horizon.launcher.ui.theme

import android.app.UiModeManager
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.content.edit
import androidx.core.content.getSystemService
import androidx.preference.PreferenceManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import net.kdt.pojavlaunch.R

enum class ThemeMode(@param:StringRes val label: Int) {
    System(R.string.ui_theme_system),
    Light(R.string.ui_theme_light),
    Dark(R.string.ui_theme_dark),
}

/** The colours the player can pick. Each one is named after a mineral, except [Wallpaper]. */
enum class Palette(@param:StringRes val label: Int) {
    Patina(R.string.ui_palette_patina),
    Lapis(R.string.ui_palette_lapis),
    Amethyst(R.string.ui_palette_amethyst),
    Amber(R.string.ui_palette_amber),
    Moss(R.string.ui_palette_moss),

    /** Material You colours taken from the wallpaper. Only on Android 12 and newer. */
    Wallpaper(R.string.ui_palette_wallpaper);

    companion object {
        val minerals: List<Palette> = listOf(Patina, Lapis, Amethyst, Amber, Moss)

        /** The palettes this device can show. */
        val available: List<Palette> =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) minerals + Wallpaper else minerals
    }
}

data class Appearance(
    val themeMode: ThemeMode = ThemeMode.System,
    val palette: Palette = Palette.Patina,
)

/** Remembers the player's [Appearance]. Works before the game's storage is ready. */
class AppearanceStore(private val context: Context) {
    private val preferences: SharedPreferences =
        PreferenceManager.getDefaultSharedPreferences(context.applicationContext)

    private val _appearance = MutableStateFlow(
        Appearance(
            themeMode = readEnum(KEY_THEME_MODE, ThemeMode.System),
            palette = readEnum(KEY_PALETTE, Palette.Patina).takeIf { it in Palette.available } ?: Palette.Patina,
        ),
    )
    val appearance: StateFlow<Appearance> = _appearance.asStateFlow()

    fun setThemeMode(themeMode: ThemeMode) {
        _appearance.value = _appearance.value.copy(themeMode = themeMode)
        preferences.edit { putString(KEY_THEME_MODE, themeMode.name) }
        applyNightMode()
    }

    fun setPalette(palette: Palette) {
        _appearance.value = _appearance.value.copy(palette = palette)
        preferences.edit { putString(KEY_PALETTE, palette.name) }
    }

    /** Gives the engine's own (View based) dialogs and the splash screen the same light or dark look. */
    fun applyNightMode() {
        val themeMode = _appearance.value.themeMode
        AppCompatDelegate.setDefaultNightMode(
            when (themeMode) {
                ThemeMode.System -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM
                ThemeMode.Light -> AppCompatDelegate.MODE_NIGHT_NO
                ThemeMode.Dark -> AppCompatDelegate.MODE_NIGHT_YES
            },
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Android draws the splash screen before the launcher runs, so it has to remember this.
            context.getSystemService<UiModeManager>()?.setApplicationNightMode(
                when (themeMode) {
                    ThemeMode.System -> UiModeManager.MODE_NIGHT_AUTO
                    ThemeMode.Light -> UiModeManager.MODE_NIGHT_NO
                    ThemeMode.Dark -> UiModeManager.MODE_NIGHT_YES
                },
            )
        }
    }

    private inline fun <reified T : Enum<T>> readEnum(key: String, default: T): T {
        val name = preferences.getString(key, null) ?: return default
        return enumValues<T>().firstOrNull { it.name == name } ?: default
    }

    private companion object {
        const val KEY_THEME_MODE = "launcher_theme_mode"
        const val KEY_PALETTE = "launcher_palette"
    }
}
