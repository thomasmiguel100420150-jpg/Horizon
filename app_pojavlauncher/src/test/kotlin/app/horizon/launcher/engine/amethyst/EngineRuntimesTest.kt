package app.horizon.launcher.engine.amethyst

import android.app.Application
import android.content.Context
import android.content.ContextWrapper
import android.content.res.AssetManager
import android.net.ConnectivityManager
import androidx.preference.PreferenceManager
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.horizon.launcher.engine.AvailableJava
import app.horizon.launcher.engine.JavaRuntime
import app.horizon.launcher.engine.RuntimeProblem
import app.horizon.launcher.engine.RuntimesState
import com.google.common.truth.Truth.assertThat
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import net.kdt.pojavlaunch.Architecture
import net.kdt.pojavlaunch.NewJREUtil
import net.kdt.pojavlaunch.NewJREUtil.InternalRuntime
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.multirt.MultiRTUtils
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import net.kdt.pojavlaunch.tasks.AsyncAssetManager
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.xz.XZCompressorOutputStream
import org.junit.After
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The engine with small made-up runtimes, on an arm64 phone without a connection. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class EngineRuntimesTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val application: Context = RuntimeEnvironment.getApplication()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    /** The engine keeps this path for as long as it runs, so all tests share the folder. */
    private lateinit var runtimeFolder: File

    @Before
    fun setUp() {
        Tools.initEarlyConstants(application)
        Tools.DEVICE_ARCHITECTURE = Architecture.ARCH_ARM64
        Tools.NATIVE_LIB_DIR = folder.newFolder("lib").path
        File(Tools.NATIVE_LIB_DIR, "libawt_xawt.so").writeText("from the app")
        LauncherPreferences.DEFAULT_PREF = PreferenceManager.getDefaultSharedPreferences(application)
        LauncherPreferences.PREF_DEFAULT_RUNTIME = ""
        runtimeFolder = MultiRTUtils::class.java.getDeclaredField("RUNTIME_FOLDER").apply { isAccessible = true }.get(null) as File
        removeRuntimes()
        val connection = application.getSystemService(ConnectivityManager::class.java)
        shadowOf(connection).setDefaultNetworkActive(false)
        shadowOf(connection).setActiveNetworkInfo(null)
    }

    @After
    fun tearDown() {
        scope.cancel()
        removeRuntimes()
    }

    private fun removeRuntimes() = runtimeFolder.list().orEmpty().forEach(MultiRTUtils::removeRuntimeNamed)

    /** The same kind of archive that the engine downloads. */
    private fun java(version: String): ByteArray {
        val bytes = ByteArrayOutputStream()
        TarArchiveOutputStream(XZCompressorOutputStream(bytes)).use { tar ->
            mapOf(
                "release" to "JAVA_VERSION=\"$version\"\nOS_ARCH=\"aarch64\"\n",
                "lib/libjvm.so" to "Java $version",
                "lib/libfreetype.so.6" to "fonts",
            ).forEach { (name, text) ->
                tar.putArchiveEntry(TarArchiveEntry("./$name").apply { size = text.length.toLong() })
                tar.write(text.toByteArray())
                tar.closeArchiveEntry()
            }
        }
        return bytes.toByteArray()
    }

    /** The app as if it had been built with these files, see PackJava in build.gradle. */
    private fun appWith(vararg files: Pair<String, ByteArray>): Context {
        val apk = File.createTempFile("app", ".apk", folder.root)
        ZipOutputStream(apk.outputStream()).use { zip ->
            files.forEach { (name, content) ->
                zip.putNextEntry(ZipEntry("assets/components/$name"))
                zip.write(content)
                zip.closeEntry()
            }
        }
        val assets = AssetManager::class.java.getDeclaredConstructor().apply { isAccessible = true }.newInstance()
        AssetManager::class.java.getMethod("addAssetPath", String::class.java).invoke(assets, apk.path)
        return object : ContextWrapper(application) {
            override fun getAssets(): AssetManager = assets
        }
    }

    private val appWithJava by lazy {
        appWith(
            "jre/arm64.tar.xz" to java("1.8.0_432"),
            "jre/version" to "first 8".toByteArray(),
            "jre-new/arm64.tar.xz" to java("17.0.13").copyOf(100), // damaged
            "jre-new/version" to "first 17".toByteArray(),
            "jre-21/arm64.tar.xz" to java("21.0.5"),
            "jre-21/version" to "first 21".toByteArray(),
        )
    }

    private fun EngineRuntimes.waitFor(condition: (RuntimesState) -> Boolean): RuntimesState =
        runBlocking { withTimeout(10_000) { state.first { it.loaded && condition(it) } } }

    private fun runtimesOf(app: Context) = EngineRuntimes(app, scope, EngineTasks())

    @Test
    fun `Java 8 from the app is there after the first start`() {
        val runtimes = runtimesOf(appWithJava)
        AsyncAssetManager.unpackRuntime(appWithJava.assets)

        val state = runtimes.waitFor { it.installed.isNotEmpty() }
        assertThat(state.installed).containsExactly(JavaRuntime("Internal", "1.8.0_432", 8))
        assertThat(state.defaultName).isEqualTo("Internal")
        assertThat(state.available).containsExactly(
            AvailableJava(17, included = true),
            AvailableJava(21, included = true),
            AvailableJava(25, included = false),
        ).inOrder()
        assertThat(ProgressKeeper.hasOngoingTasks()).isFalse()
    }

    @Test
    fun `the other versions from the app don't need a connection`() {
        val runtimes = runtimesOf(appWithJava)
        runtimes.add(21)

        val state = runtimes.waitFor { it.installed.isNotEmpty() }
        assertThat(state.installed).containsExactly(JavaRuntime("Internal-21", "21.0.5", 21))
        assertThat(state.available.map { it.major }).containsExactly(8, 17, 25)
        assertThat(state.problem).isNull()
        val lib = File(runtimeFolder, "Internal-21/lib")
        assertThat(File(lib, "libfreetype.so").readText()).isEqualTo("fonts")
        assertThat(File(lib, "libawt_xawt.so").readText()).isEqualTo("from the app")
    }

    @Test
    fun `what doesn't come with the app has to be downloaded`() {
        val runtimes = runtimesOf(appWithJava)
        runtimes.add(25)
        val problem = runtimes.waitFor { it.problem != null }.problem
        assertThat(problem).isEqualTo(RuntimeProblem.Failed(application.getString(R.string.multirt_no_internet)))
    }

    @Test
    fun `another processor doesn't get the wrong files`() {
        Tools.DEVICE_ARCHITECTURE = Architecture.ARCH_ARM
        val runtimes = runtimesOf(appWithJava)
        runtimes.refresh()
        assertThat(runtimes.waitFor { true }.available.filter { it.included }).isEmpty()
        assertThat(NewJREUtil.checkInternalRuntime(appWithJava.assets, InternalRuntime.JRE_8)).isFalse()
    }

    @Test
    fun `a damaged file leaves nothing behind`() {
        val runtimes = runtimesOf(appWithJava)
        runtimes.add(17)
        val state = runtimes.waitFor { it.problem != null && !ProgressKeeper.hasOngoingTasks() }
        assertThat(state.installed).isEmpty()
        assertThat(runtimeFolder.list()).isEmpty()
    }

    @Test
    fun `an update of the app updates its Java`() {
        assertThat(NewJREUtil.checkInternalRuntime(appWithJava.assets, InternalRuntime.JRE_21)).isTrue()
        val own = File(runtimeFolder, "Internal-21/lib/libjvm.so").apply { writeText("still the same files") }
        assertThat(NewJREUtil.checkInternalRuntime(appWithJava.assets, InternalRuntime.JRE_21)).isTrue()
        assertThat(own.readText()).isEqualTo("still the same files")

        val updated = appWith("jre-21/arm64.tar.xz" to java("21.0.9"), "jre-21/version" to "second 21".toByteArray())
        assertThat(NewJREUtil.checkInternalRuntime(updated.assets, InternalRuntime.JRE_21)).isTrue()
        assertThat(MultiRTUtils.read("Internal-21").versionString).isEqualTo("21.0.9")
        assertThat(own.readText()).isEqualTo("Java 21.0.9")

        // An app without Java keeps what is installed.
        assertThat(NewJREUtil.checkInternalRuntime(appWith().assets, InternalRuntime.JRE_21)).isTrue()
    }

    @Test
    fun `an installer gets the Java it was made for`() {
        NewJREUtil.installJreFor(appWithJava, 21)
        assertThat(runtimeFolder.list()).asList().containsExactly("Internal-21")
        // A newer one would do, but old installers may not work with it.
        NewJREUtil.installJreFor(appWithJava, 8)
        assertThat(MultiRTUtils.getNearestJreName(8)).isEqualTo("Internal")
        // There is no Java 6 for Android, and 8 is the closest.
        NewJREUtil.installJreFor(appWithJava, 6)
        assertThat(runtimeFolder.list()).asList().containsExactly("Internal", "Internal-21")
        // The next one can't be unpacked or downloaded, but there is a newer one.
        NewJREUtil.installJreFor(appWithJava, 17)
        assertThat(MultiRTUtils.getNearestJreName(17)).isEqualTo("Internal-21")
        val problem = assertThrows(RuntimeException::class.java) { NewJREUtil.installJreFor(appWithJava, 25) }
        assertThat(problem).hasMessageThat().isEqualTo(application.getString(R.string.multirt_no_internet))
    }
}
