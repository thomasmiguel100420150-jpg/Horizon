package app.horizon.launcher.engine.amethyst

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.util.Log
import app.horizon.launcher.engine.ExternalScreens
import app.horizon.launcher.engine.Installation
import net.kdt.pojavlaunch.CustomControlsActivity
import net.kdt.pojavlaunch.LauncherActivity
import net.kdt.pojavlaunch.Tools
import java.io.File

internal class EngineScreens(private val activity: Activity) : ExternalScreens {
    override fun openGameFolder(installation: Installation?) {
        val folder = installation?.gameFolder?.let { File(Tools.DIR_GAME_HOME, it) } ?: File(Tools.DIR_GAME_NEW)
        // The game makes its folder when it starts, and players want to add mods before that.
        folder.mkdirs()
        open { Tools.openPath(activity, folder, false) }
    }

    override fun editControls() = activity.startActivity(Intent(activity, CustomControlsActivity::class.java))

    override fun shareLog(): Boolean {
        if (File(Tools.DIR_GAME_HOME, "latestlog.txt").length() == 0L) return false
        open { Tools.shareLog(activity) }
        return true
    }

    override fun runInstaller(jar: Uri) = Tools.launchModInstaller(activity, jar)

    override fun openClassicLauncher() = activity.startActivity(Intent(activity, LauncherActivity::class.java))

    override fun openWebsite(url: String) = open { Tools.openURL(activity, url) }

    private inline fun open(start: () -> Unit) {
        try {
            start()
        } catch (e: ActivityNotFoundException) {
            Log.w("EngineScreens", "No app can open this", e)
        }
    }
}
