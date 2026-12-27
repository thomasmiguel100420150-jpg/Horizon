package app.horizon.launcher.ui.navigation

import android.view.KeyEvent
import androidx.annotation.StringRes
import net.kdt.pojavlaunch.R

/** What the launcher does when Ctrl and [keyCode] are pressed together on a keyboard. */
enum class Shortcut(val keyCode: Int, @param:StringRes val label: Int) {
    Home(KeyEvent.KEYCODE_1, R.string.ui_nav_home),
    Installations(KeyEvent.KEYCODE_2, R.string.ui_nav_installations),
    Accounts(KeyEvent.KEYCODE_3, R.string.ui_nav_accounts),
    Settings(KeyEvent.KEYCODE_4, R.string.ui_nav_settings),
    NewInstallation(KeyEvent.KEYCODE_N, R.string.ui_new_installation),
}
