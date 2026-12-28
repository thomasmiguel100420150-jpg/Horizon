package app.horizon.launcher.engine.mods

import android.app.Application
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModOrigin
import com.google.common.truth.Truth.assertThat
import com.google.common.truth.Truth.assertWithMessage
import java.io.File
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class ModsFolderTest {
    @get:Rule
    val temporary = TemporaryFolder()
    private val gameFolder by lazy { temporary.newFolder("game") }
    private val files get() = File(gameFolder, "mods").list().orEmpty().sorted()
    private val folder by lazy { ModsFolder(gameFolder) }

    private fun add(fileName: String, content: ByteArray, origin: ModOrigin? = null, icon: String? = null) =
        folder.add(folder.newPart().apply { writeBytes(content) }, fileName, origin, icon)

    private fun read(content: ByteArray) = ModJar.read(temporary.newFile().apply { writeBytes(content) })

    // What the files say about themselves

    @Test
    fun `reads mods for Fabric`() {
        val mod = read(
            jar(
                "fabric.mod.json" to """
                    {
                      "schemaVersion": 1, "id": "trail_map", "version": "2.4.0", "name": "Trail Map",
                      "provides": ["old_trail_map"], "icon": {"16": "small.png", "128": "assets/large.png", "64": "medium.png"},
                      "description": "Two
                    lines"
                    }""",
                "assets/large.png" to "",
            ),
        )
        assertThat(mod).isEqualTo(
            ModJar(
                "Trail Map", "2.4.0", setOf("trail_map", "old_trail_map"), "assets/large.png",
                setOf(ModLoader.Fabric, ModLoader.Quilt),
            ),
        )
    }

    @Test
    fun `reads mods for Quilt`() {
        val mod = read(
            jar(
                "quilt.mod.json" to """
                    {"schema_version": 1, "quilt_loader": {
                        "group": "example", "id": "trail_map", "version": "2.4.0", "provides": [{"id": "old_trail_map"}, "older"],
                        "metadata": {"name": "Trail Map", "icon": "/icon.png"}}}""",
                "icon.png" to "",
            ),
        )
        assertThat(mod).isEqualTo(
            ModJar("Trail Map", "2.4.0", setOf("trail_map", "old_trail_map", "older"), "icon.png", setOf(ModLoader.Quilt)),
        )
    }

    @Test
    fun `reads mods for Forge and NeoForge`() {
        val description = """
            # A comment = with a sign
            modLoader="javafml" #mandatory
            loaderVersion="[52,)"
            license='All "rights" reserved'
            logoFile="logo.png"

            [[mods]] # the first one
                modId = "trail_map"
                version="${'$'}{file.jarVersion}"
                displayName="Trail \"Map\" \u00e9"
                description='''
            A map
            displayName="not this one"
            '''
            [[mods]]
                modId="trail_map_extras"
                version="1.0"
                displayName='Extras'

            [[dependencies.trail_map]]
                modId="neoforge"
                type="required"
                version="9"
        """.trimIndent()
        val manifest = "Manifest-Version: 1.0\nImplementation-Version: 2.4.0\n"
        val forNeoForge = read(jar("META-INF/neoforge.mods.toml" to description, "logo.png" to "", manifest = manifest))
        val ids = setOf("trail_map", "trail_map_extras")
        assertThat(forNeoForge).isEqualTo(ModJar("Trail \"Map\" é", "2.4.0", ids, "logo.png", setOf(ModLoader.NeoForge)))
        val forForge = read(jar("META-INF/mods.toml" to description))
        assertThat(forForge)
            .isEqualTo(ModJar("Trail \"Map\" é", null, ids, null, setOf(ModLoader.Forge, ModLoader.NeoForge)))
    }

    @Test
    fun `reads old mods for Forge`() {
        val mod = """{"modid": "trailmap", "name": "Trail Map", "version": "1.2", "logoFile": "assets/logo.png"}"""
        for (description in listOf("[$mod]", """{"modListVersion": 2, "modList": [$mod]}""")) {
            assertThat(read(jar("mcmod.info" to description, "assets/logo.png" to "")))
                .isEqualTo(ModJar("Trail Map", "1.2", setOf("trailmap"), "assets/logo.png", setOf(ModLoader.Forge)))
        }
    }

    @Test
    fun `a mod can be for several mod loaders`() {
        val mod = read(
            jar(
                "fabric.mod.json" to """{"id": "trail_map", "version": "1", "name": "Trail Map"}""",
                "META-INF/mods.toml" to "[[mods]]\nmodId=\"trail_map\"",
            ),
        )
        assertThat(mod?.loaders).containsExactly(ModLoader.Fabric, ModLoader.Quilt, ModLoader.Forge, ModLoader.NeoForge)
    }

    @Test
    fun `descriptions with mistakes don't keep a mod out`() {
        val broken = listOf(
            "fabric.mod.json" to "{",
            "fabric.mod.json" to "[]",
            "fabric.mod.json" to """{"name": "No id"}""",
            "quilt.mod.json" to """{"quilt_loader": 7}""",
            "META-INF/mods.toml" to "[[mods]",
            "META-INF/mods.toml" to "",
            "mcmod.info" to "null",
            "mcmod.info" to """{"modList": [7, null]}""",
            "something/else.txt" to "text",
        )
        for (entry in broken) assertWithMessage("$entry").that(read(jar(entry))).isEqualTo(ModJar())
        assertThat(read("<html>Not found</html>".toByteArray())).isNull()
        assertThat(read(ByteArray(0))).isNull()
    }

    @Test
    fun `a picture that isn't in the file doesn't count`() {
        val mod = read(jar("fabric.mod.json" to """{"id": "trail_map", "version": "1", "icon": "missing.png"}"""))
        assertThat(mod?.icon).isNull()
        assertThat(mod?.name).isEqualTo("trail_map")
    }

    @Test
    fun `without a picture of its own, a mod keeps the one from the website`() {
        val picture = "https://example.com/map.png"
        val description = "fabric.mod.json" to """{"id": "map", "version": "1", "icon": "icon.png"}"""
        add("map.jar", jar(description, "icon.png" to ""), Origin, picture)
        assertThat(folder.list().single().icon).startsWith("jar:file:")
        add("map.jar", jar(description), Origin, picture)
        assertThat(folder.list().single().icon).isEqualTo(picture)
        // The image library can't find anything in a file with such a name.
        add("map!.jar", jar(description, "icon.png" to ""), Origin, picture)
        assertThat(folder.list().single().icon).isEqualTo(picture)
    }

    // The folder

    @Test
    fun `lists nothing when there is no folder`() = assertThat(folder.list()).isEmpty()

    @Test
    fun `lists mods by name`() {
        add("z.jar", fabricMod("a", "a map"))
        add("y.jar", fabricMod("b", "Big Backpacks"))
        add("Unknown Thing-1.0.jar", jar("nothing" to ""))
        File(gameFolder, "mods/readme.txt").writeText("hello")
        File(gameFolder, "mods/1.21.4").mkdir()
        assertThat(folder.list().map { it.name }).containsExactly("a map", "Big Backpacks", "Unknown Thing-1.0").inOrder()
        assertThat(folder.list().last().loaders).isEmpty()
    }

    @Test
    fun `switches mods off and on without losing them`() {
        add("map.jar", fabricMod("map", "Trail Map"), Origin)
        folder.setEnabled("map.jar", false)
        assertThat(files).containsExactly("map.jar.disabled")
        with(folder.list().single()) {
            assertThat(enabled).isFalse()
            assertThat(fileName).isEqualTo("map.jar")
            assertThat(name).isEqualTo("Trail Map")
            assertThat(origin).isEqualTo(Origin)
        }
        folder.setEnabled("map.jar", false)
        folder.setEnabled("map.jar", true)
        assertThat(files).containsExactly("map.jar")
        folder.setEnabled("gone.jar", true)
    }

    @Test
    fun `removes mods, switched off or not`() {
        add("map.jar", fabricMod("map", "Trail Map"), Origin)
        add("core.jar", fabricMod("core", "Stone Core"))
        folder.setEnabled("core.jar", false)
        folder.remove("map.jar")
        folder.remove("core.jar")
        folder.remove("gone.jar")
        assertThat(files).isEmpty()
        // Another file with the same name isn't from the website.
        add("map.jar", fabricMod("map", "Trail Map"))
        assertThat(folder.list().single().origin).isNull()
    }

    @Test
    fun `a new version takes the place of the old one`() {
        add("map-1.jar", fabricMod("map", "Trail Map", "1"), Origin)
        add("map-2.jar", fabricMod("map", "Trail Map", "2"), Origin.copy(versionId = "v2"))
        assertThat(files).containsExactly("map-2.jar")
        assertThat(folder.list().single().origin?.versionId).isEqualTo("v2")

        // Also when the player added it by hand, or it is switched off, or comes from the other website
        add("Trail_Map.jar", fabricMod("map", "Trail Map", "3"))
        assertThat(files).containsExactly("Trail_Map.jar")
        assertThat(folder.list().single().origin).isNull()
        folder.setEnabled("Trail_Map.jar", false)
        add("map-4.jar", fabricMod("map", "Trail Map", "4"), ModOrigin(curseForge("7"), "8"))
        assertThat(files).containsExactly("map-4.jar")
        assertThat(folder.list().single().enabled).isTrue()

        // The mod changed its name
        add("trails.jar", fabricMod("trails", "Trails"), ModOrigin(curseForge("7"), "9"))
        assertThat(files).containsExactly("trails.jar")
    }

    @Test
    fun `remembers where mods are from, and forgets it when somebody changes them`() {
        add("map.jar", fabricMod("map", "Trail Map"), Origin, icon = "https://example.com/map.png")
        val saved = File(gameFolder, "launcher_mods.json").readText()
        with(ModsFolder(gameFolder).list().single()) {
            assertThat(origin).isEqualTo(Origin)
            assertThat(icon).isEqualTo("https://example.com/map.png")
        }
        File(gameFolder, "mods/map.jar").writeBytes(fabricMod("map", "Trail Map", "from somewhere else"))
        assertThat(folder.list().single().origin).isNull()

        for (broken in listOf("", "[]", "{\"map.jar\":7}", saved.replace("Modrinth", "Elsewhere"), saved.dropLast(1))) {
            File(gameFolder, "launcher_mods.json").writeText(broken)
            assertWithMessage(broken).that(folder.list().single().origin).isNull()
        }
    }

    @Test
    fun `names from a website stay in the folder`() {
        val names = mapOf(
            "../../escape.jar" to "_.._escape.jar",
            "/etc/passwd" to "_etc_passwd.jar",
            "..\\up.jar" to "_up.jar",
            "a:b*c?\"d\"<e>|\n.jar" to "a_b_c__d__e___.jar",
            "Ünïcode 地図 [1.21] + more.jar" to "Ünïcode 地図 [1.21] + more.jar",
            "" to "mod.jar",
            "..." to "mod.jar",
            "MAP.JAR" to "MAP.JAR",
        )
        for ((name, safe) in names) assertWithMessage(name).that(ModsFolder.safeName(name)).isEqualTo(safe)
        add("../../escape.jar", fabricMod("map", "Trail Map"))
        assertThat(files).containsExactly("_.._escape.jar")
    }

    @Test
    fun `forgets files that never became complete`() {
        folder.newPart().writeText("half")
        add("map.jar", fabricMod("map", "Trail Map"))
        folder.newPart()
        assertThat(files).hasSize(3)
        assertThat(folder.list()).hasSize(1)
        folder.deleteParts()
        assertThat(files).containsExactly("map.jar")
    }

    @Test
    fun `notices when a file changes`() {
        add("map.jar", fabricMod("map", "Trail Map", "1"))
        assertThat(folder.list().map(InstalledMod::version)).containsExactly("1")
        File(gameFolder, "mods/map.jar").writeBytes(fabricMod("map", "Trail Map", "10.0"))
        assertThat(folder.list().map(InstalledMod::version)).containsExactly("10.0")
    }

    private companion object {
        val Origin = ModOrigin(modrinth("map"), "v1")
    }
}
