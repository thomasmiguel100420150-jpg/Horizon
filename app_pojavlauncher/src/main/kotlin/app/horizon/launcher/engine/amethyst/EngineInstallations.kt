package app.horizon.launcher.engine.amethyst

import android.util.Log
import androidx.core.content.edit
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.InstallationRepository
import app.horizon.launcher.engine.InstallationsState
import app.horizon.launcher.engine.IsoDates
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.VersionIds
import app.horizon.launcher.engine.folderNameFor
import com.google.gson.JsonParseException
import java.io.File
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.value.launcherprofiles.LauncherProfiles
import net.kdt.pojavlaunch.value.launcherprofiles.MinecraftProfile

/** Where the game keeps the worlds, mods and settings of this installation. The demo has a shared folder of its own. */
internal val Installation.folder: File
    get() = gameFolder?.let { File(Tools.DIR_GAME_HOME, it) } ?: File(Tools.DIR_GAME_NEW)

/** Installations are the engine's "profiles", kept in Minecraft's own launcher_profiles.json. */
internal class EngineInstallations(
    private val scope: CoroutineScope,
    private val dispatcher: CoroutineDispatcher,
    /** While a game is being prepared, the engine holds on to its profile object. */
    private val isLaunching: () -> Boolean,
) : InstallationRepository {
    private val _state = MutableStateFlow(InstallationsState())
    override val state: StateFlow<InstallationsState> = _state.asStateFlow()

    override fun refresh() {
        scope.launch { reload() }
    }

    /** Reads the file again, and returns once [state] is up to date. */
    suspend fun reload() = withContext(dispatcher) {
        synchronized(LauncherProfiles::class.java) {
            if (LauncherProfiles.mainProfileJson == null || !isLaunching()) loadFile()
            publish()
        }
    }

    override fun select(id: String) = change { profiles ->
        if (id in profiles) currentId = id
        false
    }

    /** Like [select], but returns once it is done. */
    suspend fun selectNow(id: String) = withContext(dispatcher) {
        changeNow { profiles ->
            if (id in profiles) currentId = id
            false
        }
    }

    override fun update(id: String, change: (Installation) -> Installation) = change { profiles ->
        val profile = profiles[id] ?: return@change false
        val before = profile.toInstallation(id)
        val installation = change(before)
        if (installation == before) return@change false
        // The object is changed in place, because the engine can be using it to prepare a launch.
        profile.name = installation.name.trim()
        profile.gameDir = installation.gameFolder?.toEnginePath()
        profile.javaArgs = installation.javaArguments.replace(Regex("""\s+"""), " ").trim().ifEmpty { null }
        profile.pojavRendererName = installation.rendererId
        profile.lastVersionId = installation.versionId
        // The engine stores the Java version it picked for a game version. Another game version
        // needs a new choice, unless the player made one in the same change.
        val keptRuntime = installation.runtimeName
            .takeUnless { installation.versionId != before.versionId && it == before.runtimeName }
        profile.javaDir = keptRuntime?.let { Tools.LAUNCHERPROFILES_RTPREFIX + it }
        true
    }

    override suspend fun add(name: String, versionId: String, ownFolder: Boolean): String =
        withContext(dispatcher) {
            var id = ""
            changeNow { profiles ->
                id = LauncherProfiles.getFreeProfileKey()
                profiles[id] = MinecraftProfile.createTemplate().apply {
                    this.name = name.trim()
                    lastVersionId = versionId
                    created = IsoDates.format(System.currentTimeMillis())
                    gameDir = if (ownFolder) freeFolder(name.ifBlank { versionId }, profiles).toEnginePath() else null
                    icon = iconFor(versionId)
                }
                currentId = id
                true
            }
            id
        }

    override suspend fun duplicate(id: String, name: String): String? = withContext(dispatcher) {
        var copyId: String? = null
        changeNow { profiles ->
            val original = profiles[id] ?: return@changeNow false
            val newId = LauncherProfiles.getFreeProfileKey()
            profiles[newId] = MinecraftProfile(original).apply {
                this.name = name.trim()
                created = IsoDates.format(System.currentTimeMillis())
                lastUsed = null
            }
            copyId = newId
            true
        }
        copyId
    }

    override fun delete(id: String) = change { profiles ->
        if (profiles.size > 1) profiles.remove(id) != null else false
    }

    override fun markPlayed(id: String) = change { profiles ->
        profiles[id]?.lastUsed = IsoDates.format(System.currentTimeMillis())
        true
    }

    /** The ids that exist now, to recognise the ones that an installer adds later. */
    suspend fun ids(): Set<String> = withContext(dispatcher) {
        synchronized(LauncherProfiles::class.java) { LauncherProfiles.mainProfileJson.profiles.keys.toSet() }
    }

    /** Gives a profile that a mod loader's installer created the name and folder the player asked for. */
    suspend fun adopt(id: String, name: String, ownFolder: Boolean) = withContext(dispatcher) {
        changeNow { profiles ->
            val profile = profiles[id] ?: return@changeNow false
            profile.name = name.trim()
            if (ownFolder) profile.gameDir = freeFolder(name.ifBlank { profile.lastVersionId }, profiles).toEnginePath()
            currentId = id
            true
        }
    }

    private var currentId: String?
        get() = LauncherPreferences.DEFAULT_PREF.getString(LauncherPreferences.PREF_KEY_CURRENT_PROFILE, null)
        set(value) = LauncherPreferences.DEFAULT_PREF.edit(commit = true) {
            putString(LauncherPreferences.PREF_KEY_CURRENT_PROFILE, value)
        }

    private fun change(block: (MutableMap<String, MinecraftProfile>) -> Boolean) {
        scope.launch(dispatcher) { changeNow(block) }
    }

    /** Runs [block] on the profiles and saves them when it returns true. */
    private inline fun changeNow(block: (MutableMap<String, MinecraftProfile>) -> Boolean) {
        synchronized(LauncherProfiles::class.java) {
            if (LauncherProfiles.mainProfileJson == null) loadFile()
            if (block(LauncherProfiles.mainProfileJson.profiles)) LauncherProfiles.write()
            publish()
        }
    }

    private fun loadFile() {
        try {
            LauncherProfiles.load()
        } catch (e: JsonParseException) {
            // The file can be cut short when the phone turns off while it is written. Keep it, in
            // case someone wants to repair it, and start with a new one.
            Log.e(TAG, "launcher_profiles.json is damaged", e)
            val file = File(Tools.GAME_PROFILES_FILE)
            file.renameTo(File("${file.path}.damaged"))
            LauncherProfiles.mainProfileJson = null
            LauncherProfiles.load()
        }
    }

    private fun publish() {
        val installations = LauncherProfiles.mainProfileJson.profiles
            .map { (id, profile) -> profile.toInstallation(id) }
            .sortedWith(
                compareByDescending<Installation> { it.lastPlayedAt ?: 0L }
                    .thenBy { it.name.lowercase() }
                    .thenBy { it.versionId }
                    .thenBy { it.id },
            )
        if (installations.none { it.id == currentId }) currentId = installations.first().id
        _state.value = InstallationsState(loaded = true, installations = installations, currentId = currentId)
    }

    private fun MinecraftProfile.toInstallation(id: String) = Installation(
        id = id,
        // The engine used "New" for profiles without a name.
        name = name.orEmpty().takeUnless { it.equals("New", ignoreCase = true) }.orEmpty(),
        versionId = lastVersionId?.takeUnless { it.isEmpty() || it == "Unknown" } ?: VersionIds.LATEST_RELEASE,
        lastPlayedAt = IsoDates.parse(lastUsed),
        gameFolder = gameDir?.toFolderName(),
        runtimeName = Tools.getRuntimeName(javaDir),
        javaArguments = javaArgs.orEmpty(),
        rendererId = pojavRendererName,
    )

    private fun iconFor(versionId: String): String? = when (VersionIds.describe(versionId).loader) {
        ModLoader.Fabric -> "fabric"
        ModLoader.Quilt -> "quilt"
        else -> null
    }

    private fun freeFolder(name: String, profiles: Map<String, MinecraftProfile>): String {
        val used = profiles.values.mapNotNull { it.gameDir?.toFolderName()?.lowercase() }.toSet()
        val base = "$INSTANCES_FOLDER/${folderNameFor(name)}"
        return generateSequence(1) { it + 1 }
            .map { if (it == 1) base else "$base $it" }
            .first { it.lowercase() !in used && !File(Tools.DIR_GAME_HOME, it).exists() }
    }

    private companion object {
        const val TAG = "EngineInstallations"
        const val INSTANCES_FOLDER = "custom_instances"

        /** The engine writes folders as "./custom_instances/name" or "amethyst://custom_instances/name". */
        fun String.toFolderName(): String? =
            removePrefix(Tools.LAUNCHERPROFILES_RTPREFIX).removePrefix("./").trim('/').takeUnless { it.isEmpty() || it == "." }

        fun String.toEnginePath(): String = "./$this"
    }
}
