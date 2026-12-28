package app.horizon.launcher.engine.mods

import android.net.Uri
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModOrigin
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModVersion
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.File
import java.io.IOException
import java.security.DigestInputStream
import java.security.MessageDigest
import java.util.Locale

/**
 * The mods in one game folder.
 *
 * A mod that is switched off keeps its file, with [OFF] at the end of its name, as in other launchers. Where the
 * launcher got a mod is kept in a file of its own next to the "mods" folder.
 */
internal class ModsFolder(private val gameFolder: File) {
    private val folder = File(gameFolder, "mods")
    private val originsFile = File(gameFolder, "launcher_mods.json")

    /** Sorted by name. */
    fun list(): List<InstalledMod> {
        val origins = readOrigins()
        return files().map { file ->
            val jar = descriptionOf(file)
            val fileName = file.name.removeSuffix(OFF)
            val origin = origins[fileName]?.takeIf { it.size == file.length() }
            InstalledMod(
                fileName = fileName,
                name = jar.name ?: fileName.dropLast(JAR.length),
                version = jar.version,
                ids = jar.ids,
                loaders = jar.loaders,
                enabled = !file.name.endsWith(OFF),
                size = file.length(),
                icon = jar.icon?.let { addressOf(file, it) } ?: origin?.icon,
                origin = origin?.origin,
            )
        }.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.name })
    }

    /** True when the file of [version] is there and switched on, no matter who added it and what it is called. */
    fun has(version: ModVersion): Boolean {
        val sha1 = version.file.sha1 ?: return false
        return files().any { file ->
            !file.name.endsWith(OFF) && file.length() == version.file.size && sha1(file).equals(sha1, ignoreCase = true)
        }
    }

    @Throws(IOException::class)
    fun setEnabled(fileName: String, enabled: Boolean) {
        val file = find(fileName) ?: return
        val wanted = File(folder, if (enabled) fileName else fileName + OFF)
        if (file != wanted && !file.renameTo(wanted)) throw IOException("Can't rename ${file.name}")
    }

    @Throws(IOException::class)
    fun remove(fileName: String) {
        val file = find(fileName) ?: return
        if (!file.delete()) throw IOException("Can't delete ${file.name}")
        writeOrigins(readOrigins() - fileName)
    }

    /** A place for a new file that isn't complete yet. */
    @Throws(IOException::class)
    fun newPart(): File {
        if (!folder.isDirectory && !folder.mkdirs()) throw IOException("Can't make the folder $folder")
        return File.createTempFile("new", PART, folder)
    }

    /** What an interrupted download left behind. */
    fun deleteParts() {
        folder.listFiles { file -> file.name.endsWith(PART) }?.forEach { it.delete() }
    }

    /** Makes a mod out of the complete file [part]. It takes the place of other versions of the same mod. */
    @Throws(IOException::class)
    fun add(part: File, fileName: String, origin: ModOrigin? = null, icon: String? = null) {
        val name = safeName(fileName)
        val origins = readOrigins().toMutableMap()
        val ids = ModJar.read(part)?.ids.orEmpty()
        for (old in list()) {
            val isSameMod = (origin != null && old.origin?.mod == origin.mod) || old.ids.any { it in ids }
            if (!isSameMod && !old.fileName.equals(name, ignoreCase = true)) continue
            find(old.fileName)?.delete()
            origins -= old.fileName
        }
        val size = part.length()
        if (!part.renameTo(File(folder, name))) throw IOException("Can't rename ${part.name} to $name")
        if (origin != null) origins[name] = SavedOrigin(origin, size, icon)
        writeOrigins(origins)
    }

    /** Where the image library finds the file [entry] inside of [file]. Its name ends at the first "!" for the library. */
    private fun addressOf(file: File, entry: String): String? =
        if ('!' in file.path) null else "jar:file:${Uri.encode(file.path, "/")}!/${Uri.encode(entry, "/")}"

    private fun files(): List<File> = folder.listFiles { file ->
        file.isFile && file.name.removeSuffix(OFF).endsWith(JAR, ignoreCase = true)
    }.orEmpty().toList()

    private fun find(fileName: String): File? = files().firstOrNull { it.name.removeSuffix(OFF) == fileName }

    private class SavedOrigin(val origin: ModOrigin, val size: Long, val icon: String?)

    /** By file name. */
    private fun readOrigins(): Map<String, SavedOrigin> = try {
        val saved = JsonParser.parseString(originsFile.readText()).asJsonObject
        saved.entrySet().mapNotNull { (fileName, entry) ->
            val mod = entry.asJsonObject
            val site = ModSite.entries.firstOrNull { it.name == mod.text("site") } ?: return@mapNotNull null
            val origin = ModOrigin(ModId(site, mod.text("id").orEmpty()), mod.text("version").orEmpty())
            fileName to SavedOrigin(origin, mod.number("size") ?: 0, mod.text("icon"))
        }.toMap()
    } catch (_: IOException) { // There is none yet
        emptyMap()
    } catch (_: RuntimeException) { // Somebody changed it
        emptyMap()
    }

    private fun writeOrigins(origins: Map<String, SavedOrigin>) {
        val existing = files().map { it.name.removeSuffix(OFF) }.toSet()
        val json = JsonObject()
        origins.filterKeys { it in existing }.forEach { (fileName, saved) ->
            json.add(fileName, JsonObject().apply {
                addProperty("site", saved.origin.mod.site.name)
                addProperty("id", saved.origin.mod.value)
                addProperty("version", saved.origin.versionId)
                addProperty("size", saved.size)
                saved.icon?.let { addProperty("icon", it) }
            })
        }
        val part = File(gameFolder, originsFile.name + PART)
        part.writeText(json.toString())
        if (!part.renameTo(originsFile)) throw IOException("Can't write $originsFile")
    }

    companion object {
        private const val JAR = ".jar"
        private const val OFF = ".disabled"
        private const val PART = ".part"

        private fun sha1(file: File): String {
            val digest = MessageDigest.getInstance("SHA-1")
            DigestInputStream(file.inputStream(), digest).use { input ->
                val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                while (input.read(buffer) >= 0) Unit
            }
            return digest.digest().toHex()
        }

        internal fun ByteArray.toHex(): String = joinToString("") { "%02x".format(Locale.ROOT, it) }

        /** A name from a website, without anything that could lead to another folder. */
        internal fun safeName(name: String): String {
            val safe = name.replace(Regex("""[\\/:*?"<>|\x00-\x1f]"""), "_").trimStart('.', ' ').ifEmpty { "mod" }
            return if (safe.endsWith(JAR, ignoreCase = true)) safe else safe + JAR
        }

        /** The descriptions of the files that were read before, so that a long list opens quickly. */
        private val descriptions = HashMap<String, Pair<String, ModJar>>()

        private fun descriptionOf(file: File): ModJar {
            val state = "${file.length()} ${file.lastModified()}"
            val key = file.path.removeSuffix(OFF)
            synchronized(descriptions) { descriptions[key] }?.let { (known, jar) -> if (known == state) return jar }
            val jar = ModJar.read(file) ?: ModJar()
            synchronized(descriptions) { descriptions[key] = state to jar }
            return jar
        }
    }
}
