package app.horizon.launcher.engine.amethyst

import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import androidx.preference.PreferenceManager
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.cash.turbine.test
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModDownload
import app.horizon.launcher.engine.ModResult
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.mods.FakeModSites
import app.horizon.launcher.engine.mods.Project
import app.horizon.launcher.engine.mods.ProjectVersion
import app.horizon.launcher.engine.mods.fabricMod
import app.horizon.launcher.engine.mods.jarOf
import app.horizon.launcher.engine.mods.modrinth
import app.horizon.launcher.engine.mods.modsHttpClient
import coil3.ImageLoader
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import com.google.common.truth.Truth.assertThat
import com.google.common.truth.Truth.assertWithMessage
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import mockwebserver3.MockResponse
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import okio.Buffer
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The mods of real folders, with small versions of the websites. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class EngineModsTest {
    @get:Rule
    val temporary = TemporaryFolder()

    @get:Rule
    val sites = FakeModSites()

    private val context: Context = RuntimeEnvironment.getApplication()

    /** One thread that everything takes turns on, like the main thread of the app. */
    private val main = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
    private val scope = CoroutineScope(SupervisorJob() + main)
    private val mods by lazy { EngineMods(context, scope, sites.websites(), modsHttpClient()) }
    private val modded = Installation("modded", "Modded", "fabric-loader-0.16.10-1.21.4", gameFolder = "modded")
    private val folder by lazy { File(Tools.DIR_GAME_HOME, "modded/mods") }

    @Before
    fun setUp() {
        Tools.DIR_GAME_HOME = temporary.newFolder("games").path
        Tools.DIR_GAME_NEW = "${Tools.DIR_GAME_HOME}/.minecraft"
        LauncherPreferences.DEFAULT_PREF = PreferenceManager.getDefaultSharedPreferences(context)
    }

    @After
    fun tearDown() {
        scope.cancel()
        main.close()
    }

    private fun mod(project: Project) = Mod(modrinth(project.id), project.name, "", "https://example.com/${project.id}")

    private suspend fun installed(installation: Installation = modded, check: (List<InstalledMod>) -> Boolean): List<InstalledMod> =
        mods.state.first { state -> state.installed[installation.gameFolder]?.let(check) == true }
            .installed.getValue(installation.gameFolder)

    private fun test(work: suspend CoroutineScope.() -> Unit) = runBlocking(main) { withTimeout(20_000, work) }

    @Test
    fun `adds a mod, switches it off and removes it`() = test {
        val map = Project("map", "Trail Map", ProjectVersion("v1", fabricMod("map", "Trail Map"), "map.jar"))
        sites.modrinth += map
        mods.refresh(modded)
        assertThat(installed { true }).isEmpty()

        mods.results.test {
            mods.add(modded, mod(map))
            assertThat(awaitItem()).isEqualTo(ModResult.Added("Trail Map"))
            val added = installed { it.isNotEmpty() }.single()
            assertThat(added.origin?.versionId).isEqualTo("v1")
            mods.state.first { it.downloads.isEmpty() }
            assertThat(ProgressKeeper.hasOngoingTasks()).isFalse()

            mods.setEnabled(modded, added, false)
            assertThat(installed { !it.single().enabled }).hasSize(1)
            assertThat(folder.list()).asList().containsExactly("map.jar.disabled")
            mods.remove(modded, added)
            assertThat(installed { it.isEmpty() }).isEmpty()
            assertThat(folder.list()).isEmpty()
        }
    }

    @Test
    fun `downloads one mod after the other, and tells the engine about it`() = test {
        val one = Project("one", "One", ProjectVersion("1", fabricMod("one", "One"), "one.jar"))
        val two = Project("two", "Two", ProjectVersion("2", fabricMod("two", "Two"), "two.jar"))
        sites.modrinth += listOf(one, two)
        sites.broken = { if (it == "/files/1") slowly() else null }

        mods.results.test {
            mods.add(modded, mod(one))
            mods.add(modded, mod(two))
            mods.add(modded, mod(two)) // Tapped twice
            mods.state.first { state -> state.downloads.any { it.progress != null } }
            assertThat(mods.state.value.downloads.map { it.mod }).containsExactly(modrinth("one"), modrinth("two")).inOrder()
            assertThat(mods.state.value.downloads.last()).isEqualTo(ModDownload("modded", modrinth("two")))
            assertThat(ProgressKeeper.hasOngoingTasks()).isTrue()

            // Taking the second one back doesn't end the first one.
            mods.cancel(modded, modrinth("two"))
            mods.state.first { it.downloads.size == 1 }
            assertThat(ProgressKeeper.hasOngoingTasks()).isTrue()
            mods.cancel(modded, modrinth("one"))
            mods.state.first { it.downloads.isEmpty() }
            assertThat(ProgressKeeper.hasOngoingTasks()).isFalse()
            expectNoEvents()
            assertThat(folder.list()).isEmpty()

            sites.broken = { null }
            mods.add(modded, mod(two))
            assertThat(awaitItem()).isEqualTo(ModResult.Added("Two"))
        }
    }

    @Test
    fun `adds files from the device, and refuses the ones that aren't mods`() = test {
        val files = listOf(
            file("Trail Map (1).jar", fabricMod("map", "Trail Map")),
            file("no-description.jar", jarOf(mapOf("a.txt" to ByteArray(1)))),
            file("holiday.png", fabricMod("map", "A picture")),
            file("half.jar", fabricMod("map", "Trail Map").copyOf(40)),
        )
        mods.results.test {
            mods.addFiles(modded, files)
            assertThat(awaitItem()).isEqualTo(
                ModResult.FilesAdded(listOf("Trail Map", "no-description"), refused = listOf("holiday.png", "half.jar")),
            )
            assertThat(installed { it.isNotEmpty() }.map { it.fileName })
                .containsExactly("no-description.jar", "Trail Map (1).jar").inOrder()
            assertThat(folder.list()).hasLength(2)

            val gone = Uri.parse("content://files/gone.jar")
            shadowOf(context.contentResolver).registerInputStreamSupplier(gone) { throw FileNotFoundException("It is gone") }
            mods.addFiles(modded, listOf(gone))
            assertThat((awaitItem() as ModResult.Failed).name).isEqualTo("gone.jar")
        }
    }

    @Test
    fun `cleans up after a download that was interrupted the last time`() = test {
        folder.mkdirs()
        File(folder, "new123.part").writeText("half")
        File(folder, "map.jar").writeBytes(fabricMod("map", "Trail Map"))
        mods.refresh(modded)
        assertThat(installed { true }).hasSize(1)
        assertThat(folder.list()).asList().containsExactly("map.jar")
    }

    @Test
    fun `installations with the same folder have the same mods`() = test {
        val shared = Installation("shared", "", "fabric-loader-0.16.10-1.21.4")
        File(Tools.DIR_GAME_NEW, "mods").mkdirs()
        File(Tools.DIR_GAME_NEW, "mods/map.jar").writeBytes(fabricMod("map", "Trail Map"))
        mods.refresh(shared)
        assertThat(installed(shared) { true }.map { it.name }).containsExactly("Trail Map")
        assertThat(mods.state.value.installed.keys).containsExactly(null as String?)
    }

    @Test
    fun `an installation without a mod loader gets nothing`() = test {
        val map = Project("map", "Trail Map", ProjectVersion("v1", fabricMod("map", "Trail Map"), "map.jar"))
        sites.modrinth += map
        mods.add(Installation("plain", "", "1.21.4"), mod(map))
        assertThat(mods.state.value.downloads).isEmpty()
        assertThat(sites.requests).isEmpty()
    }

    @Test
    fun `the image library finds the pictures inside of the files`() = test {
        val picture = ByteArrayOutputStream().also { bytes ->
            Bitmap.createBitmap(16, 16, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.GREEN) }
                .compress(Bitmap.CompressFormat.PNG, 100, bytes)
        }.toByteArray()
        folder.mkdirs()
        val names = listOf("plain.jar", "Map [1.21] + 100% & more.jar", "地図 #1?.jar")
        for (name in names) {
            for ((index, icon) in listOf("icon.png", "assets/odd name! + 50%/icon #1.png").withIndex()) {
                val description = """{"id": "mod$index", "version": "1", "icon": "$icon"}""".toByteArray()
                File(folder, "$index $name").writeBytes(jarOf(mapOf("fabric.mod.json" to description, icon to picture)))
            }
        }
        mods.refresh(modded)
        val images = ImageLoader(context)
        for (mod in installed { it.size == 6 }) {
            val result = images.execute(ImageRequest.Builder(context).data(mod.icon).allowHardware(false).build())
            assertWithMessage("${mod.icon} $result").that(result).isInstanceOf(SuccessResult::class.java)
            assertThat((result as SuccessResult).image.toBitmap().getPixel(3, 3)).isEqualTo(Color.GREEN)
        }
    }

    @Test
    fun `keeps the key for CurseForge`() {
        val key = CurseForgeKey(context)
        assertThat(key.value).isNull()
        key.value = "my-key"
        assertThat(CurseForgeKey(context).value).isEqualTo("my-key")
    }

    @Test
    fun `mods that download keep the game from starting`() {
        assertThat(TaskKind.InstallMod.record).isNotEmpty()
        assertThat(TaskKind.entries.map { it.record }).containsNoDuplicates()
    }

    private fun slowly() = MockResponse.Builder().body(Buffer().write(ByteArray(300_000))).throttleBody(1_000, 1, TimeUnit.SECONDS).build()

    private fun file(name: String, content: ByteArray): Uri {
        val address = Uri.Builder().scheme("content").authority("files").appendPath(name).build()
        shadowOf(context.contentResolver).registerInputStreamSupplier(address) { content.inputStream() }
        return address
    }
}
