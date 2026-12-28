package app.horizon.launcher.engine.mods

import android.app.Application
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModOrigin
import app.horizon.launcher.engine.ModProblem
import app.horizon.launcher.engine.ModResult
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.ModTarget
import com.google.common.truth.Truth.assertThat
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import mockwebserver3.MockResponse
import mockwebserver3.SocketEffect
import okio.Buffer
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class ModInstallerTest {
    @get:Rule
    val temporary = TemporaryFolder()

    @get:Rule
    val sites = FakeModSites()

    private val gameFolder by lazy { temporary.newFolder("game") }
    private val folder by lazy { ModsFolder(gameFolder) }
    private val installer by lazy { ModInstaller(sites.websites(), modsHttpClient(), Dispatchers.IO) }
    private val files get() = File(gameFolder, "mods").list().orEmpty().sorted()

    private val api = Project("api", "Tin API", ProjectVersion("api-1", fabricMod("tin_api", "Tin API"), "tin-api.jar"))
    private val core = Project(
        "core", "Stone Core",
        ProjectVersion("core-2", fabricMod("core", "Stone Core", "2"), "core-2.jar", needs = listOf("api")),
        ProjectVersion("core-1", fabricMod("core", "Stone Core", "1"), "core-1.jar", date = "2024-01-01T00:00:00Z"),
    )
    private val map = Project(
        "map", "Trail Map",
        ProjectVersion("map-2", fabricMod("map", "Trail Map", "2"), "map-2.jar", needs = listOf("core")),
        ProjectVersion("map-1", fabricMod("map", "Trail Map", "1"), "map-1.jar", date = "2024-01-01T00:00:00Z"),
    )

    private fun install(
        project: Project,
        version: String? = null,
        target: ModTarget = Fabric,
        site: ModSite = ModSite.Modrinth,
        onProgress: (Int) -> Unit = {},
    ): ModResult = runBlocking {
        val mod = Mod(ModId(site, project.id), project.name, "", "https://example.com/${project.id}")
        withTimeout(20_000) { installer.install(folder, target, mod, version, onProgress) }
    }

    @Test
    fun `adds a mod with everything it needs`() {
        sites.modrinth += listOf(map, core, api)
        val progress = mutableListOf<Int>()
        assertThat(install(map) { progress += it }).isEqualTo(ModResult.Added("Trail Map", listOf("Stone Core", "Tin API")))
        assertThat(files).containsExactly("core-2.jar", "map-2.jar", "tin-api.jar")
        assertThat(folder.list().map { it.origin }).containsExactly(
            ModOrigin(modrinth("map"), "map-2"), ModOrigin(modrinth("core"), "core-2"), ModOrigin(modrinth("api"), "api-1"),
        )
        assertThat(progress).isInStrictOrder()
        assertThat(progress.last()).isEqualTo(100)
    }

    @Test
    fun `adds mods from CurseForge`() {
        val needed = Project("20", "Copper Library", ProjectVersion("200", fabricMod("copper", "Copper Library"), "copper.jar"))
        val mod = Project("10", "Trail Map", ProjectVersion("100", fabricMod("map", "Trail Map"), "map.jar", needs = listOf("20")))
        sites.curseForge += listOf(needed, mod)
        assertThat(install(mod, site = ModSite.CurseForge)).isEqualTo(ModResult.Added("Trail Map", listOf("Copper Library")))
        assertThat(folder.list().map { it.origin?.mod }).containsExactly(curseForge("10"), curseForge("20"))
    }

    @Test
    fun `leaves needed mods alone when they are there, but not when they are switched off`() {
        sites.modrinth += listOf(map, core, api)
        install(core, version = "core-1")
        assertThat(install(map)).isEqualTo(ModResult.Added("Trail Map"))
        assertThat(files).containsExactly("core-1.jar", "map-2.jar")

        folder.setEnabled("core-1.jar", false)
        assertThat(install(map)).isEqualTo(ModResult.Added("Trail Map", listOf("Stone Core", "Tin API")))
        assertThat(files).containsExactly("core-2.jar", "map-2.jar", "tin-api.jar")
    }

    @Test
    fun `takes the version that the player picked`() {
        sites.modrinth += listOf(map, core, api)
        assertThat(install(map, version = "map-1")).isEqualTo(ModResult.Added("Trail Map"))
        assertThat(files).containsExactly("map-1.jar")
        install(map)
        assertThat(files).containsExactly("core-2.jar", "map-2.jar", "tin-api.jar")
    }

    @Test
    fun `takes the version that another mod asks for`() {
        val picky = Project("picky", "Picky", ProjectVersion("p", fabricMod("picky", "Picky"), "picky.jar", needsVersions = listOf("core-1")))
        sites.modrinth += listOf(picky, core, api)
        assertThat(install(picky)).isEqualTo(ModResult.Added("Picky", listOf("Stone Core")))
        assertThat(files).containsExactly("core-1.jar", "picky.jar")
    }

    @Test
    fun `two mods can need each other`() {
        val one = Project("one", "One", ProjectVersion("1", fabricMod("one", "One"), "one.jar", needs = listOf("two")))
        val two = Project("two", "Two", ProjectVersion("2", fabricMod("two", "Two"), "two.jar", needs = listOf("one")))
        sites.modrinth += listOf(one, two)
        assertThat(install(one)).isEqualTo(ModResult.Added("One", listOf("Two")))
    }

    @Test
    fun `changes nothing when a file is damaged`() {
        val damaged = Project("api", "Tin API", ProjectVersion("api-2", fabricMod("tin_api", "Tin API"), sha1 = "0".repeat(40)))
        install(map.also { sites.modrinth += it }, version = "map-1")
        sites.modrinth += listOf(core, damaged)
        assertThat(install(map)).isEqualTo(ModResult.Failed("Trail Map", ModProblem.Damaged))
        assertThat(files).containsExactly("map-1.jar")
    }

    @Test
    fun `without a checksum the size has to fit`() {
        val file = fabricMod("map", "Trail Map")
        val mod = Project("map", "Trail Map", ProjectVersion("map-1", file, "map.jar", sha1 = null))
        sites.modrinth += mod
        assertThat(install(mod)).isInstanceOf(ModResult.Added::class.java)
        sites.broken = { if (it.startsWith("/files")) MockResponse(200, body = "<html>") else null }
        assertThat(install(mod)).isEqualTo(ModResult.Failed("Trail Map", ModProblem.Damaged))
        assertThat(files).containsExactly("map.jar")
    }

    @Test
    fun `respects authors who only allow downloads from the website`() {
        val needed =
            Project("20", "Copper Library", ProjectVersion("200", fabricMod("copper", "Copper Library"), downloadAllowed = false))
        val mod = Project("10", "Trail Map", ProjectVersion("100", fabricMod("map", "Trail Map"), "map.jar", needs = listOf("20")))
        sites.curseForge += listOf(needed, mod)
        val page = "https://www.curseforge.com/minecraft/mc-mods/copper-library/files/200"
        assertThat(install(mod, site = ModSite.CurseForge))
            .isEqualTo(ModResult.Failed("Trail Map", ModProblem.OnlyOnWebsite("Copper Library", page)))
        assertThat(sites.downloads).isEmpty()
        assertThat(files).isEmpty()

        // Once the player added it by hand, nothing is in the way anymore.
        folder.add(folder.newPart().apply { writeBytes(needed.versions.single().file) }, "copper-library (1).jar")
        assertThat(install(mod, site = ModSite.CurseForge)).isEqualTo(ModResult.Added("Trail Map"))
        assertThat(files).containsExactly("copper-library (1).jar", "map.jar")
    }

    @Test
    fun `says which mod has no version for this installation`() {
        val old = Project("core", "Stone Core", ProjectVersion("old", gameVersion = "1.20.1"))
        sites.modrinth += listOf(map, old)
        assertThat(install(map)).isEqualTo(ModResult.Failed("Trail Map", ModProblem.NoVersion("Stone Core", Fabric)))
        assertThat(install(old)).isEqualTo(ModResult.Failed("Stone Core", ModProblem.NoVersion("Stone Core", Fabric)))
        assertThat(files).isEmpty()
    }

    @Test
    fun `a lost connection leaves nothing behind`() {
        sites.modrinth += listOf(map, core, api)
        sites.broken = { path ->
            if (path != "/files/core-2") null
            else MockResponse.Builder().body(Buffer().write(ByteArray(300_000))).onResponseBody(SocketEffect.ShutdownConnection).build()
        }
        val lost = ModProblem.Site(ModSite.Modrinth, ModSiteProblem.NoConnection)
        assertThat(install(map)).isEqualTo(ModResult.Failed("Trail Map", lost))
        assertThat(files).isEmpty()
        sites.broken = { MockResponse(503) }
        val unavailable = ModProblem.Site(ModSite.Modrinth, ModSiteProblem.Unavailable)
        assertThat(install(map)).isEqualTo(ModResult.Failed("Trail Map", unavailable))
        assertThat(files).isEmpty()
    }

    @Test
    fun `stopping it leaves nothing behind`() = runBlocking {
        sites.modrinth += listOf(map, core, api)
        sites.broken = { path ->
            if (path != "/files/core-2") null
            else MockResponse.Builder().body(Buffer().write(ByteArray(300_000))).throttleBody(1_000, 1, TimeUnit.SECONDS).build()
        }
        val mod = Mod(modrinth("map"), "Trail Map", "", "https://example.com/map")
        val work = async(Dispatchers.Default) { installer.install(folder, Fabric, mod, null) {} }
        while ("core-2" !in sites.downloads) delay(10)
        assertThat(files).isNotEmpty()
        withTimeout(2_000) { work.cancelAndJoin() }
        assertThat(files).isEmpty()
    }

    @Test
    fun `Quilt gets its own version of what mods for Fabric need, when there is one`() {
        val fabricApi = Project("P7dR8mSH", "Fabric API", ProjectVersion("f", fabricMod("fabric-api", "Fabric API"), "fabric-api.jar"))
        val quilted =
            Project("qvIfYCYJ", "Quilted Fabric API", ProjectVersion("q", fabricMod("qfapi", "QFAPI"), "qfapi.jar", loader = "quilt"))
        val mod = Project("map", "Trail Map", ProjectVersion("map-1", fabricMod("map", "Trail Map"), "map.jar", needs = listOf("P7dR8mSH")))
        sites.modrinth += listOf(fabricApi, mod)
        val quilt = ModTarget("1.21.4", ModLoader.Quilt)
        assertThat(install(mod, target = quilt)).isEqualTo(ModResult.Added("Trail Map", listOf("Fabric API")))
        folder.remove("fabric-api.jar")

        sites.modrinth += quilted
        assertThat(install(mod, target = quilt)).isEqualTo(ModResult.Added("Trail Map", listOf("Quilted Fabric API")))
        assertThat(install(mod, target = quilt)).isEqualTo(ModResult.Added("Trail Map"))
        assertThat(files).containsExactly("map.jar", "qfapi.jar")

        folder.remove("qfapi.jar")
        assertThat(install(mod)).isEqualTo(ModResult.Added("Trail Map", listOf("Fabric API")))
    }

    private companion object {
        val Fabric = ModTarget("1.21.4", ModLoader.Fabric)
    }
}
