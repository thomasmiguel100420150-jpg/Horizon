package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.ModLoader
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.File
import java.io.IOException
import java.util.jar.Attributes
import java.util.jar.JarFile

/** What the file of a mod says about itself. */
internal data class ModJar(
    val name: String? = null,
    val version: String? = null,
    /** The names that mod loaders know it by. */
    val ids: Set<String> = emptySet(),
    /** The path of its picture inside of the file. */
    val icon: String? = null,
    /** The mod loaders that it is made for, or nothing when the file doesn't say. */
    val loaders: Set<ModLoader> = emptySet(),
) {
    companion object {
        /**
         * Reads [file], or returns null when it isn't a .jar file or a damaged one. Without a description that
         * makes sense, the result is empty.
         */
        fun read(file: File): ModJar? = try {
            JarFile(file, false).use { jar ->
                val mods = Description.entries.mapNotNull { it.readFrom(jar) }
                val first = mods.firstOrNull() ?: ModJar()
                first.copy(
                    // Many mods leave a placeholder for the version, and the mod loader looks it up here too.
                    version = first.version?.takeUnless { "\${" in it }
                        ?: jar.manifest?.mainAttributes?.getValue(Attributes.Name.IMPLEMENTATION_VERSION),
                    ids = mods.flatMap { it.ids }.toSet(),
                    icon = first.icon?.removePrefix("./")?.removePrefix("/")?.takeIf { jar.getEntry(it) != null },
                    loaders = mods.flatMap { it.loaders }.toSet(),
                )
            }
        } catch (_: IOException) {
            null
        }
    }
}

/** The files in which mods describe themselves. A mod for several mod loaders has more than one. */
private enum class Description(val path: String, val loaders: Set<ModLoader>, val read: (String) -> ModJar?) {
    Quilt("quilt.mod.json", setOf(ModLoader.Quilt), ::readQuilt),
    Fabric("fabric.mod.json", setOf(ModLoader.Fabric, ModLoader.Quilt), ::readFabric),
    NeoForge("META-INF/neoforge.mods.toml", setOf(ModLoader.NeoForge), ::readForge),

    /** NeoForge read this one as well, until Minecraft 1.20.4. */
    Forge("META-INF/mods.toml", setOf(ModLoader.Forge, ModLoader.NeoForge), ::readForge),

    /** Up to Minecraft 1.12.2. */
    OldForge("mcmod.info", setOf(ModLoader.Forge), ::readOldForge);

    fun readFrom(jar: JarFile): ModJar? {
        val entry = jar.getEntry(path)?.takeIf { it.size <= MAX_SIZE } ?: return null
        val text = jar.getInputStream(entry).use { it.readBytes() }.decodeToString().removePrefix("\uFEFF")
        return try {
            read(text)?.copy(loaders = loaders)
        } catch (_: RuntimeException) { // People write these by hand, so there can be anything in them
            null
        }
    }

    private companion object {
        const val MAX_SIZE = 1024 * 1024
    }
}

private fun readFabric(text: String): ModJar? {
    val mod = JsonParser.parseString(text).asJsonObject
    val id = mod.text("id") ?: return null
    return ModJar(mod.text("name") ?: id, mod.text("version"), setOf(id) + mod.texts("provides"), iconIn(mod))
}

private fun readQuilt(text: String): ModJar? {
    val mod = JsonParser.parseString(text).asJsonObject.child("quilt_loader") ?: return null
    val id = mod.text("id") ?: return null
    val provided = mod.texts("provides") + mod.children("provides").mapNotNull { it.text("id") }
    val about = mod.child("metadata") ?: JsonObject()
    return ModJar(about.text("name") ?: id, mod.text("version"), setOf(id) + provided, iconIn(about))
}

/** The icon is either one path, or one for each size. */
private fun iconIn(description: JsonObject): String? =
    description.text("icon") ?: description.child("icon")?.entrySet()?.maxByOrNull { it.key.toIntOrNull() ?: 0 }?.value?.asString

private fun readForge(text: String): ModJar? {
    val tables = readTables(text)
    val mods = tables.filter { it.name == "mods" }.map { it.values }
    val first = mods.firstOrNull { "modId" in it } ?: return null
    return ModJar(
        name = first["displayName"] ?: first["modId"],
        version = first["version"],
        ids = mods.mapNotNull { it["modId"] }.toSet(),
        icon = first["logoFile"] ?: tables.first().values["logoFile"],
    )
}

private fun readOldForge(text: String): ModJar? {
    val json: JsonElement = JsonParser.parseString(text)
    val mods = if (json.isJsonObject) json.asJsonObject.children("modList") else json.asJsonArray.map { it.asJsonObject }
    val first = mods.firstOrNull { it.text("modid") != null } ?: return null
    return ModJar(
        name = first.text("name") ?: first.text("modid"),
        version = first.text("version"),
        ids = mods.mapNotNull { it.text("modid") }.toSet(),
        icon = first.text("logoFile"),
    )
}

private class TomlTable(val name: String) {
    val values = mutableMapOf<String, String>()
}

private val tomlLine = Regex(
    """^[ \t]*(?:\[+[ \t]*([^\]\r\n]+?)[ \t]*\]+|([\w"'\-]+)[ \t]*=[ \t]*""" +
        """(?:'''(.*?)'''|"{3}(.*?)"{3}|'([^'\r\n]*)'|"([^"\\\r\n]*(?:\\.[^"\\\r\n]*)*)"|([^\r\n#]*)))""",
    setOf(RegexOption.MULTILINE, RegexOption.DOT_MATCHES_ALL),
)
private val tomlEscape = Regex("""\\(?:u([0-9a-fA-F]{4})|(.))""")

/** Reads the tables of a TOML file, as far as mods need it: there are no lists. The first table has no name. */
private fun readTables(toml: String): List<TomlTable> {
    val tables = mutableListOf(TomlTable(""))
    for (line in tomlLine.findAll(toml)) {
        val (name, key, longPlain, long, plain, escaped, other) = line.destructured
        if (name.isNotEmpty()) {
            tables += TomlTable(name)
        } else {
            tables.last().values[key.trim('"', '\'')] = longPlain.ifEmpty { plain }.ifEmpty { unescape(long.ifEmpty { escaped }) }
                .ifEmpty { other }.trim()
        }
    }
    return tables
}

private fun unescape(text: String) = tomlEscape.replace(text) { escape ->
    val (code, character) = escape.destructured
    when {
        code.isNotEmpty() -> code.toInt(16).toChar().toString()
        character == "n" || character == "t" || character == "r" -> " "
        else -> character
    }
}
