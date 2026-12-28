package app.horizon.launcher.engine.rust

import android.app.Activity
import android.app.Application
import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Looper
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.horizon.launcher.engine.RustApp
import app.horizon.launcher.engine.RustProblem
import app.horizon.launcher.engine.RustRelease
import app.horizon.launcher.engine.RustState
import app.horizon.launcher.engine.RustStep
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.engine.mods.modsHttpClient
import com.google.common.truth.Truth.assertThat
import com.google.common.truth.Truth.assertWithMessage
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.cancel
import mockwebserver3.MockResponse
import mockwebserver3.SocketEffect
import net.kdt.pojavlaunch.lifecycle.ContextExecutor
import net.kdt.pojavlaunch.progresskeeper.ProgressKeeper
import okio.Buffer
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowBuild

/** Installs Starling from a small version of its page, with a stand-in for the part of Android that installs apps. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35], shadows = [FakeInstallSession::class])
class StarlingTest {
    @get:Rule
    val page = FakeStarlingPage()

    private val context = RuntimeEnvironment.getApplication()
    private val packages = shadowOf(context.packageManager)
    private val activity = Robolectric.buildActivity(Activity::class.java).setup().get()

    /** One thread that everything takes turns on, like the main thread of the app. */
    private val main = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
    private val scope = CoroutineScope(SupervisorJob() + main)
    private var ownsGame = true
    private lateinit var starling: Starling
    private val apk = File(context.cacheDir, "starling/starling.apk")

    private fun newStarling() = modsHttpClient().let { Starling(context, scope, it, page.releases(it), ownsGame = { ownsGame }) }

    @Before
    fun setUp() {
        ShadowBuild.setSupportedAbis(arrayOf("arm64-v8a", "armeabi-v7a", "armeabi"))
        packages.setSystemFeature(PackageManager.FEATURE_VULKAN_HARDWARE_LEVEL, true)
        packages.setSystemFeature(PackageManager.FEATURE_VULKAN_HARDWARE_VERSION, true)
        FakeInstallSession.reset()
        ContextExecutor.setApplication(context)
        ContextExecutor.setActivity(activity)
        starling = newStarling()
    }

    @After
    fun tearDown() {
        scope.cancel()
        main.close()
        ContextExecutor.clearActivity()
        ContextExecutor.clearApplication()
    }

    private fun publish(version: String, vararg files: String = arrayOf("starling-$version-arm64-v8a.apk"), isTest: Boolean = false) {
        page.releases.add(0, PublishedRelease("v$version", files.associateWith { "$it from $version".toByteArray() }, isTest))
        packages.setPackageArchiveInfo(apk.path, packageInfo(version))
    }

    private fun packageInfo(version: String, file: File? = null) = PackageInfo().apply {
        packageName = NAME
        versionName = version
        applicationInfo = ApplicationInfo().also {
            it.packageName = NAME
            it.sourceDir = file?.path
        }
    }

    /** What Android does with the file that it got last. */
    private fun putOnDevice(version: String, content: String = FakeInstallSession.received.last()) {
        val file = File(context.filesDir, "installed-$version.apk").apply { writeText(content) }
        packages.installPackage(packageInfo(version, file))
        tellAbout(Intent.ACTION_PACKAGE_ADDED)
    }

    private fun tellAbout(change: String) = context.sendBroadcast(Intent(change, Uri.parse("package:$NAME")))

    private fun answer(status: Int, extras: Intent.() -> Unit = {}) = FakeInstallSession.answer(context, status, extras)

    private fun await(what: String, check: () -> Boolean) {
        val end = System.nanoTime() + TimeUnit.SECONDS.toNanos(20)
        while (!check()) {
            assertWithMessage("$what, but it is ${starling.state.value}").that(System.nanoTime()).isLessThan(end)
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(2)
        }
    }

    private fun awaitState(what: String, check: (RustState) -> Boolean): RustState {
        await(what) { check(starling.state.value) }
        return starling.state.value
    }

    private fun find() = starling.refresh().let { awaitState("found") { it.newest != null && it.step == RustStep.Idle } }

    /** Up to the moment at which Android has the file. */
    private fun download() {
        starling.install()
        awaitState("given to Android") { it.step == RustStep.Installing && FakeInstallSession.isWaiting }
    }

    private fun installFirst(version: String = "0.9.3") {
        publish(version)
        download()
        putOnDevice(version)
        answer(PackageInstaller.STATUS_SUCCESS)
        awaitState("installed") { it.step == RustStep.Idle && it.installed != null }
        FakeInstallSession.reset()
    }

    private fun awaitProblem() = awaitState("a problem") { it.problem != null }.problem

    @Test
    fun `finds the newest version for this device`() {
        publish("0.9.2")
        publish("0.9.3", "starling-0.9.3-x86.apk", "starling-0.9.3-armeabi-v7a.apk", "starling-0.9.3-arm64-v8a.apk", "notes.txt")
        publish("0.9.4") // Published a moment ago, and its files are still on their way
        page.releases[0] = PublishedRelease("v0.9.4", emptyMap())
        publish("1.0.0-beta.1", isTest = true)

        assertThat(find().newest).isEqualTo(
            RustRelease("0.9.3", size = "starling-0.9.3-arm64-v8a.apk from 0.9.3".length.toLong(), publishedAt = 1797760800000),
        )
    }

    @Test
    fun `versions for testing do when there are no others`() {
        publish("1.0.0-beta.1", isTest = true)
        assertThat(find().newest?.version).isEqualTo("1.0.0-beta.1")
    }

    @Test
    fun `takes the file that suits the device best`() {
        fun fileFor(vararg abis: String): String? {
            ShadowBuild.setSupportedAbis(abis)
            starling = newStarling()
            starling.refresh()
            val state = awaitState("an answer") { it.newest != null || it.problem != null }
            return state.newest?.size?.let { size -> page.releases[0].files.entries.single { it.value.size.toLong() == size }.key }
        }
        publish("1", "Starling-arm64-v8a.apk", "Starling-armeabi-v7a.apk", "Starling-x86_64.apk", "Starling-x86.apk", "Starling.apk")
        assertThat(fileFor("arm64-v8a", "armeabi-v7a")).isEqualTo("Starling-arm64-v8a.apk")
        assertThat(fileFor("armeabi-v7a", "armeabi")).isEqualTo("Starling-armeabi-v7a.apk")
        assertThat(fileFor("x86_64", "x86", "arm64-v8a")).isEqualTo("Starling-x86_64.apk")
        assertThat(fileFor("x86", "armeabi-v7a")).isEqualTo("Starling-x86.apk")
        assertThat(fileFor("riscv64")).isEqualTo("Starling.apk")

        page.releases.clear()
        publish("2", "starling-aarch64.apk", "starling-armv7.apk")
        assertThat(fileFor("arm64-v8a", "armeabi-v7a")).isEqualTo("starling-aarch64.apk")
        assertThat(fileFor("x86_64", "x86", "armeabi-v7a")).isEqualTo("starling-armv7.apk")
        assertThat(fileFor("x86_64", "x86")).isNull()
        assertThat(starling.state.value.problem).isEqualTo(RustProblem.NotForThisDevice)
    }

    @Test
    fun `devices without Vulkan can't run it`() {
        packages.setSystemFeature(PackageManager.FEATURE_VULKAN_HARDWARE_VERSION, false)
        publish("0.9.3")
        starling.refresh()
        assertThat(awaitProblem()).isEqualTo(RustProblem.NotForThisDevice)
        assertThat(page.paths).isEmpty()
    }

    @Test
    fun `a website that doesn't help is a problem until the next try`() {
        publish("0.9.3")
        page.broken = { MockResponse.Builder().onResponseStart(SocketEffect.CloseSocket()).build() }
        starling.refresh()
        assertThat(awaitProblem()).isEqualTo(RustProblem.NoConnection)

        for (answer in listOf(MockResponse(403, body = """{"message":"API rate limit exceeded"}"""), MockResponse(body = "<html>"))) {
            page.broken = { answer }
            starling.refresh()
            awaitState("the next answer") { it.problem == RustProblem.Unavailable && it.step == RustStep.Idle }
        }

        page.broken = { null }
        assertThat(find().problem).isNull()
    }

    @Test
    fun `doesn't ask the website again and again`() {
        publish("0.9.3")
        find()
        find()
        find()
        assertThat(page.paths).hasSize(1)
    }

    @Test
    fun `downloads the app and lets Android ask the player`() {
        publish("0.9.3")
        download()
        assertThat(FakeInstallSession.received).containsExactly("starling-0.9.3-arm64-v8a.apk from 0.9.3")
        assertThat(ProgressKeeper.hasOngoingTasks()).isFalse()
        assertThat(context.packageManager.packageInstaller.mySessions.single().appPackageName).isEqualTo(NAME)

        val question = Intent("confirm")
        answer(PackageInstaller.STATUS_PENDING_USER_ACTION) { putExtra(Intent.EXTRA_INTENT, question) }
        var asked: Intent? = null
        await("the question") { shadowOf(activity).nextStartedActivity?.also { asked = it } != null }
        assertThat(asked?.action).isEqualTo("confirm")
        assertThat(starling.state.value.step).isEqualTo(RustStep.Installing)

        putOnDevice("0.9.3")
        answer(PackageInstaller.STATUS_SUCCESS)
        val state = awaitState("installed") { it.step == RustStep.Idle }
        assertThat(state.installed).isEqualTo(RustApp("0.9.3", release = "0.9.3"))
        assertThat(state.canUpdate).isFalse()
        assertThat(state.problem).isNull()
        assertThat(apk.exists()).isFalse()
    }

    @Test
    fun `knows whether Android still asks for permission`() {
        publish("0.9.3")
        assertThat(find().asksForPermission).isTrue()
        packages.setCanRequestPackageInstalls(true)
        starling = newStarling()
        assertThat(find().asksForPermission).isFalse()
    }

    @Test
    fun `the question waits for the launcher`() {
        publish("0.9.3")
        download()
        ContextExecutor.clearActivity()
        answer(PackageInstaller.STATUS_PENDING_USER_ACTION) { putExtra(Intent.EXTRA_INTENT, Intent("confirm")) }
        repeat(50) {
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(2)
        }
        assertThat(shadowOf(activity).nextStartedActivity).isNull()

        starling.resume(activity)
        assertThat(shadowOf(activity).nextStartedActivity.action).isEqualTo("confirm")
        starling.resume(activity)
        assertThat(shadowOf(activity).nextStartedActivity).isNull()
    }

    @Test
    fun `asks again without another download when the player said no`() {
        publish("0.9.3")
        download()
        answer(PackageInstaller.STATUS_FAILURE_ABORTED)
        assertThat(awaitState("declined") { it.step == RustStep.Idle }.problem).isNull()

        FakeInstallSession.reset()
        download()
        assertThat(FakeInstallSession.received).containsExactly("starling-0.9.3-arm64-v8a.apk from 0.9.3")
        assertThat(page.downloads).hasSize(1)
    }

    @Test
    fun `knows what is installed when Android has closed the launcher in between`() {
        publish("0.9.3")
        download()
        putOnDevice("0.9.3")
        assertThat(apk.exists()).isTrue()
        starling = newStarling()
        awaitState("installed") { it.installed == RustApp("0.9.3", release = "0.9.3") }
        await("tidied up") { !apk.exists() }
        assertThat(find().canUpdate).isFalse()
    }

    @Test
    fun `keeps the file when Android has closed the launcher before it was installed`() {
        publish("0.9.3")
        download()
        FakeInstallSession.reset()
        starling = newStarling()
        download()
        assertThat(FakeInstallSession.received).hasSize(1)
        assertThat(page.downloads).hasSize(1)
        // Android would let the player answer the old question too.
        assertThat(context.packageManager.packageInstaller.mySessions).hasSize(1)
    }

    @Test
    fun `recognizes the app when the player has installed it without the launcher`() {
        publish("0.9.3")
        putOnDevice("0.9.3", content = "starling-0.9.3-arm64-v8a.apk from 0.9.3")
        find()
        assertThat(starling.state.value.installed).isNull()
        starling.install()
        awaitState("recognized") { it.installed == RustApp("0.9.3", release = "0.9.3") && it.step == RustStep.Idle }
        assertThat(FakeInstallSession.received).isEmpty()
        assertThat(apk.exists()).isFalse()
    }

    @Test
    fun `notices when the app is removed`() {
        installFirst()
        packages.deletePackage(NAME)
        tellAbout(Intent.ACTION_PACKAGE_REMOVED)
        assertThat(awaitState("gone") { it.installed == null }.canUpdate).isFalse()
    }

    @Test
    fun `puts a newer version over the old one`() {
        installFirst("0.9.3")
        publish("0.9.4")
        starling = newStarling()
        awaitState("read") { it.installed != null }
        assertThat(find().canUpdate).isTrue()

        download()
        // The player can still say no, and then the old version is there.
        answer(PackageInstaller.STATUS_FAILURE_ABORTED)
        val declined = awaitState("declined") { it.step == RustStep.Idle }
        assertThat(declined.installed?.version).isEqualTo("0.9.3")
        assertThat(declined.canUpdate).isTrue()

        FakeInstallSession.reset()
        download()
        putOnDevice("0.9.4")
        answer(PackageInstaller.STATUS_SUCCESS)
        val state = awaitState("updated") { it.step == RustStep.Idle }
        assertThat(state.installed).isEqualTo(RustApp("0.9.4", release = "0.9.4"))
        assertThat(state.canUpdate).isFalse()
    }

    @Test
    fun `says why Android didn't install it`() {
        publish("0.9.3")
        download()
        answer(PackageInstaller.STATUS_FAILURE_CONFLICT) { putExtra(PackageInstaller.EXTRA_STATUS_MESSAGE, "signatures do not match") }
        assertThat(awaitProblem()).isEqualTo(RustProblem.NotInstalled("signatures do not match"))
    }

    @Test
    fun `doesn't give damaged files to Android`() {
        publish("0.9.3")
        page.broken = { path -> MockResponse(body = "something else").takeIf { path.startsWith("/files/") } }
        starling.install()
        assertThat(awaitProblem()).isEqualTo(RustProblem.Damaged)

        page.broken = { null }
        packages.setPackageArchiveInfo(apk.path, null) // Arrives in one piece, but isn't an app
        starling.install()
        awaitState("both tries") { page.downloads.size == 2 && it.step == RustStep.Idle }
        assertThat(starling.state.value.problem).isEqualTo(RustProblem.Damaged)
        assertThat(FakeInstallSession.received).isEmpty()
    }

    @Test
    fun `without a digest the size has to do`() {
        publish("0.9.3")
        page.releases[0] = PublishedRelease("v0.9.3", page.releases[0].files, hasDigests = false)
        download()
        answer(PackageInstaller.STATUS_FAILURE_ABORTED)
        awaitState("declined") { it.step == RustStep.Idle }

        // A file that nobody can check isn't used again.
        FakeInstallSession.reset()
        download()
        assertThat(page.downloads).hasSize(2)
    }

    @Test
    fun `a download can be cancelled`() {
        publish("0.9.3")
        page.broken = { path ->
            if (!path.startsWith("/files/")) null else MockResponse.Builder().body(Buffer().write(ByteArray(20))).throttleBody(1, 1, TimeUnit.SECONDS).build()
        }
        starling.install()
        awaitState("downloading") { it.step is RustStep.Downloading && page.downloads.isNotEmpty() }
        assertThat(ProgressKeeper.hasOngoingTasks()).isTrue()
        starling.cancel()
        assertThat(awaitState("cancelled") { it.step == RustStep.Idle }.problem).isNull()
        assertThat(ProgressKeeper.hasOngoingTasks()).isFalse()
        assertThat(apk.parentFile!!.list()).isEmpty()
    }

    @Test
    fun `takes the file back from Android when the player cancels`() {
        publish("0.9.3")
        download()
        ContextExecutor.clearActivity()
        starling.cancel()
        awaitState("cancelled") { it.step == RustStep.Idle }
        assertThat(context.packageManager.packageInstaller.mySessions).isEmpty()
        starling.resume(activity)
        assertThat(shadowOf(activity).nextStartedActivity).isNull()
    }

    @Test
    fun `is only for players who own the game`() {
        ownsGame = false
        publish("0.9.3")
        starling.install()
        repeat(50) {
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(2)
        }
        assertThat(starling.state.value).isEqualTo(RustState())
        assertThat(page.paths).isEmpty()
    }

    @Test
    fun `starts the app`() {
        installFirst()
        val screen = ComponentName(NAME, "$NAME.Main")
        packages.addActivityIfNotPresent(screen)
        packages.addIntentFilterForActivity(screen, IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_LAUNCHER) })
        starling.open()
        assertThat(shadowOf(context).nextStartedActivity.component).isEqualTo(screen)
    }

    private companion object {
        const val NAME = "org.example.starling"
    }
}
