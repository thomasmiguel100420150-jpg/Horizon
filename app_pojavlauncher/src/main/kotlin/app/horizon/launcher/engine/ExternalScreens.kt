package app.horizon.launcher.engine

import android.net.Uri

/** Things that open on top of the launcher's own screens. */
interface ExternalScreens {
    /** Shows the files of [installation] in a file manager. */
    fun openGameFolder(installation: Installation?)

    /** Opens the editor for the on-screen buttons. */
    fun editControls()

    /** Returns false when there is no log, because the game never ran. */
    fun shareLog(): Boolean

    /** Runs a .jar installer, for mods that come with one. */
    fun runInstaller(jar: Uri)

    /** Opens the engine's older screens, which can do a few things that the new ones can't yet. */
    fun openClassicLauncher()

    fun openWebsite(url: String)
}
