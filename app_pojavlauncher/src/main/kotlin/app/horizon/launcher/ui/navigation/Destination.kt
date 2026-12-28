package app.horizon.launcher.ui.navigation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.navigation3.runtime.NavKey
import app.horizon.launcher.engine.Edition
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.SignInPurpose
import kotlinx.serialization.Serializable
import net.kdt.pojavlaunch.R

/** Every place in the launcher. They are saved, so they only hold ids and never whole objects. */
sealed interface Destination : NavKey {
    @Serializable
    data object Home : Destination

    @Serializable
    data object Installations : Destination

    @Serializable
    data class InstallationDetails(val installationId: String) : Destination

    /** Picks the version of an installation, or of a new one when there is no [installationId]. Only that has [edition]s. */
    @Serializable
    data class VersionPicker(val installationId: String? = null, val edition: Edition = Edition.Java) : Destination

    /** The [loader] is picked already when the player wants mods. */
    @Serializable
    data class NewInstallation(val versionId: String, val loader: ModLoader = ModLoader.Vanilla) : Destination

    @Serializable
    data class Mods(val installationId: String) : Destination

    @Serializable
    data class ModDetails(val installationId: String, val mod: ModId) : Destination

    @Serializable
    data object Accounts : Destination

    @Serializable
    data class MicrosoftSignIn(val purpose: SignInPurpose) : Destination

    @Serializable
    data object Settings : Destination

    @Serializable
    data class SettingsSection(val page: SettingsPage) : Destination
}

/** Screens for one task, such as signing in. They hide the navigation bar on phones. */
val Destination.isFocusedTask: Boolean
    get() = when (this) {
        is Destination.VersionPicker, is Destination.NewInstallation, is Destination.MicrosoftSignIn -> true
        else -> false
    }

/** The destinations in the navigation bar or rail. */
enum class TopLevel(
    val destination: Destination,
    @param:StringRes val label: Int,
    @param:DrawableRes val icon: Int,
    @param:DrawableRes val selectedIcon: Int,
) {
    Home(Destination.Home, R.string.ui_nav_home, R.drawable.sym_sports_esports, R.drawable.sym_sports_esports_fill),
    Installations(
        Destination.Installations,
        R.string.ui_nav_installations,
        R.drawable.sym_deployed_code,
        R.drawable.sym_deployed_code_fill,
    ),
    Accounts(
        Destination.Accounts,
        R.string.ui_nav_accounts,
        R.drawable.sym_account_circle,
        R.drawable.sym_account_circle_fill,
    ),
    Settings(Destination.Settings, R.string.ui_nav_settings, R.drawable.sym_settings, R.drawable.sym_settings_fill),
}

enum class SettingsPage(@param:StringRes val title: Int, @param:StringRes val text: Int, @param:DrawableRes val icon: Int) {
    Appearance(R.string.ui_settings_appearance, R.string.ui_settings_appearance_text, R.drawable.sym_palette),
    Language(R.string.ui_settings_language, R.string.ui_settings_language_text, R.drawable.sym_language),
    Performance(R.string.ui_settings_performance, R.string.ui_settings_performance_text, R.drawable.sym_speed),
    Controls(R.string.ui_settings_controls, R.string.ui_settings_controls_text, R.drawable.sym_touch_app),
    Java(R.string.ui_settings_java, R.string.ui_settings_java_text, R.drawable.sym_coffee),
    Files(R.string.ui_settings_files, R.string.ui_settings_files_text, R.drawable.sym_folder_open),
    About(R.string.ui_settings_about, R.string.ui_settings_about_text, R.drawable.sym_info),
}
