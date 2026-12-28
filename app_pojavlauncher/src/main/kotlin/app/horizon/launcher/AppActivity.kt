package app.horizon.launcher

import android.app.NotificationManager
import android.os.Bundle
import android.view.KeyEvent
import android.view.KeyboardShortcutGroup
import android.view.KeyboardShortcutInfo
import android.view.Menu
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.getSystemService
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import app.horizon.launcher.engine.BootState
import app.horizon.launcher.engine.amethyst.EngineScreens
import app.horizon.launcher.ui.LauncherApp
import app.horizon.launcher.ui.navigation.Shortcut
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.lifecycle.ContextExecutor
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import net.kdt.pojavlaunch.progresskeeper.TaskCountListener
import net.kdt.pojavlaunch.services.ProgressServiceKeeper
import net.kdt.pojavlaunch.utils.NotificationUtils

/** The launcher's window. The screens in it start at [LauncherApp]. */
class AppActivity : AppCompatActivity() {
    private val services by lazy { EngineServices.get(this) }
    private val shortcuts =
        MutableSharedFlow<Shortcut>(extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)

    /** Keeps the launcher alive while it downloads something in the background. */
    private val backgroundWork by lazy { ProgressServiceKeeper(this) }

    /** "Your game is ready" has to go when the player starts something else. */
    private val startNotification = TaskCountListener { count ->
        if (count > 0) getSystemService<NotificationManager>()?.cancel(NotificationUtils.NOTIFICATION_ID_GAME_START)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen().setKeepOnScreenCondition { services.boot.state.value == BootState.Starting }
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        services.appearance.applyNightMode()
        services.boot.start()
        ProgressKeeper.addTaskCountListener(startNotification)
        lifecycleScope.launch {
            // Unpacking files at the start is quick, that needs no notification.
            services.boot.state.first { it == BootState.Ready }
            ProgressKeeper.addTaskCountListener(backgroundWork)
        }
        val screens = EngineScreens(this)
        setContent { LauncherApp(services, screens, shortcuts) }
    }

    override fun onResume() {
        super.onResume()
        // The engine starts the game from whatever activity is on screen.
        ContextExecutor.setActivity(this)
    }

    override fun onPause() {
        super.onPause()
        ContextExecutor.clearActivity()
    }

    override fun onDestroy() {
        super.onDestroy()
        ProgressKeeper.removeTaskCountListener(startNotification)
        ProgressKeeper.removeTaskCountListener(backgroundWork)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        LauncherPreferences.computeNotchSize(this)
        services.settings.refreshNotch()
    }

    override fun onKeyShortcut(keyCode: Int, event: KeyEvent): Boolean {
        val shortcut = Shortcut.entries.firstOrNull { it.keyCode == keyCode && event.hasModifiers(KeyEvent.META_CTRL_ON) }
        return if (shortcut != null) shortcuts.tryEmit(shortcut) else super.onKeyShortcut(keyCode, event)
    }

    /** What Android lists when the player asks for the shortcuts of the app, usually with Meta and "/". */
    override fun onProvideKeyboardShortcuts(data: MutableList<KeyboardShortcutGroup>, menu: Menu?, deviceId: Int) {
        super.onProvideKeyboardShortcuts(data, menu, deviceId)
        data += KeyboardShortcutGroup(
            getString(R.string.ui_shortcuts_title),
            Shortcut.entries.map { KeyboardShortcutInfo(getString(it.label), it.keyCode, KeyEvent.META_CTRL_ON) },
        )
    }
}
