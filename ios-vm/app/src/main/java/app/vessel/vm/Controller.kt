package app.vessel.vm

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.net.LocalSocket
import android.net.Uri
import android.provider.OpenableColumns
import android.system.Os
import app.vessel.core.Compatibility
import app.vessel.core.DeviceCheck
import app.vessel.core.Firmware
import app.vessel.core.HttpRangeSource
import app.vessel.core.Installer
import app.vessel.core.Ipa
import app.vessel.core.IpaInfo
import app.vessel.core.Recipe
import app.vessel.core.SystemImage
import app.vessel.core.UserError
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject

/** A failure in words for the user. */
data class Problem(val title: String, val detail: String)

sealed interface Stage {
    data object Checking : Stage
    data class Welcome(val report: Compatibility) : Stage
    /** Compatible, but no virtual iPhone yet. */
    data object NeedsSystem : Stage
    /** [fraction] is null when the total isn't known. */
    data class Working(val title: String, val detail: String, val fraction: Float?) : Stage
    data object Ready : Stage
    data class Running(val hasPicture: Boolean, val startedAt: Long) : Stage
    data class Tested(val result: IosTest) : Stage
}

sealed interface AppInstall {
    val name: String
    data class Waiting(override val name: String) : AppInstall
    data class Running(override val name: String, val fraction: Float?) : AppInstall
    data class Done(override val name: String) : AppInstall
    data class Failed(override val name: String, val problem: Problem) : AppInstall
}

/** Owns everything that outlives a screen: setup work, both virtual machines, and app installs. */
class Controller(private val app: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val prefs = app.getSharedPreferences("vessel", Context.MODE_PRIVATE)
    private val system = SystemImage(File(app.filesDir, "iphone"))
    private val ipaDir = File(app.filesDir, "ipa")
    val logs = File(app.filesDir, "logs")

    private val _stage = MutableStateFlow<Stage>(Stage.Checking)
    val stage: StateFlow<Stage> = _stage
    private val _problem = MutableStateFlow<Problem?>(null)
    val problem: StateFlow<Problem?> = _problem
    private val _install = MutableStateFlow<AppInstall?>(null)
    val install: StateFlow<AppInstall?> = _install
    private val _link = MutableStateFlow(PhoneLink.NONE)
    val link: StateFlow<PhoneLink> = _link
    private val _frame = MutableStateFlow<Frame?>(null)
    val frame: StateFlow<Frame?> = _frame
    private val testDir = File(app.filesDir, "ios-test")
    private val _test = MutableStateFlow<IosTest?>(null)
    /** Set while a test run is on. */
    val test: StateFlow<IosTest?> = _test
    @Volatile var onFrame: (() -> Unit)? = null

    var network: Boolean get() = prefs.getBoolean("network", true); set(v) { prefs.edit().putBoolean("network", v).apply() }
    var softwareOnly: Boolean get() = prefs.getBoolean("software", false); set(v) { prefs.edit().putBoolean("software", v).apply() }
    /** Until the owner says they've seen that the first start of a new iPhone is a long one. */
    var firstStart: Boolean get() = prefs.getBoolean("first", false); set(v) { prefs.edit().putBoolean("first", v).apply() }
    val iosVersion: String? get() = if (system.isInstalled) system.info.version else null

    private var work: Job? = null
    private val sessionLock = Any()
    private var session: Session? = null
    private var pending: Pair<File, IpaInfo>? = null

    init { ipaDir.deleteRecursively(); check() }

    fun dismissProblem() { _problem.value = null }
    fun dismissInstall() { _install.value = null }

    fun check() = scope.launch {
        _stage.value = Stage.Checking
        val report = DeviceCheck.evaluate(DeviceProbe.read(app).copy(installed = system.isInstalled, writtenBytes = written))
        // A test still on record means Android killed the whole app in the middle of it.
        val cut = prefs.getString(TEST, null)?.let { runCatching { IosTest.fromJson(it) }.getOrNull() }
        prefs.edit().remove(TEST).commit()
        if (cut != null) {
            _stage.value = Stage.Tested(if (cut.passed) cut else cut.copy(problem = whyClosed(cut.startedAt), log = recentLog()))
            return@launch
        }
        _stage.value = if (report.supported && prefs.getBoolean("welcomed", false)) next() else Stage.Welcome(report)
    }

    fun acceptWelcome() { prefs.edit().putBoolean("welcomed", true).apply(); _stage.value = next() }

    private fun next(): Stage = if (system.isInstalled) Stage.Ready else Stage.NeedsSystem

    // --- setup ---------------------------------------------------------------

    private val unfinished = File(app.filesDir, "iphone.new")
    /** An installation was stopped part-way. Installing again carries on from there. */
    val canContinueInstall get() = File(unfinished, Installer.PROGRESS).exists()
    private val written get() = unfinished.listFiles().orEmpty().sumOf { f -> runCatching { Os.stat(f.path).st_blocks * 512 }.getOrDefault(0L) }
    fun discardInstall() { if (work == null) unfinished.deleteRecursively() }

    /** Downloads iOS from Apple and puts the virtual iPhone together, all on this device. */
    fun installSystem() = work {
        _stage.value = Stage.Working("Downloading iOS", "Connecting to Apple.", null)
        val recipe = app.assets.open("ios.recipe").use(::Recipe)
        val needed = DeviceCheck.toInstall(written)
        if (app.filesDir.usableSpace < needed)
            throw UserError("Not enough storage", "Installing iOS needs ${DeviceCheck.gb(needed)} free, and this phone has ${DeviceCheck.gb(app.filesDir.usableSpace)}. Free up some space and try again.")
        val source = try { HttpRangeSource(Firmware.requireApple(recipe.info.url)) } catch (e: IOException) {
            throw UserError("Can't reach Apple", "Check your internet connection, then try again.", e)
        }
        val shown = InstallProgress()
        Installer(recipe, source, unfinished, cancelled = { !isActive() }) { step, done, total -> shown.update(step, done, total)?.let { _stage.value = it } }.run()
        system.dir.deleteRecursively()
        if (!unfinished.renameTo(system.dir)) throw UserError("Couldn't finish", "Vessel couldn't save the finished iPhone. Try again.")
        firstStart = true
        _stage.value = next()
    }

    // --- "Test iOS" ----------------------------------------------------------

    /** Boots Apple's restore environment, to see whether real iOS code runs here at all. */
    fun startTest() = work {
        val ref = Firmware.TEST_BUILD
        val disk = File(testDir, Firmware.RESTORE_DISK)
        if (!disk.exists() || Firmware.FILES.any { !File(testDir, it).exists() }) {
            val title = "Downloading from Apple"
            _stage.value = Stage.Working(title, "Finding the iOS ${ref.version} test files", null)
            try {
                var shown = -1
                Firmware.download(HttpRangeSource(Firmware.requireApple(ref.url)), testDir, ref.build, { done, total ->
                    val pct = (done * 100 / total).toInt()
                    if (pct != shown) { shown = pct; _stage.value = Stage.Working(title, "iOS ${ref.version} test files: ${done shr 20} of ${total shr 20} MB", pct / 100f) }
                }, { !isActive() }, restoreDisk = true)
            } catch (e: IOException) {
                throw UserError("Download failed", "Check your internet connection, then try again.", e)
            }
        }
        val sys = SystemImage.blank(testDir, ref)
        if (!isActive()) throw InterruptedException()
        File(logs, "iphone.log").delete() // so a failure never shows an older run's log
        _test.value = IosTest(System.currentTimeMillis())
        saveTest()
        power(sys, disk)
    }

    fun leaveTest() { _stage.value = next() }
    fun deleteTestFiles() { if (session == null) testDir.deleteRecursively(); leaveTest() }

    /** What Android recorded about the end of the app's previous run. */
    private fun whyClosed(since: Long): Problem {
        val last = app.getSystemService(ActivityManager::class.java).getHistoricalProcessExitReasons(null, 0, 1).firstOrNull()?.takeIf { it.timestamp >= since }
        return when (last?.reason) {
            ApplicationExitInfo.REASON_LOW_MEMORY -> Problem("Android closed Vessel during the test", "The phone ran out of memory. Close other apps and try again.")
            ApplicationExitInfo.REASON_CRASH, ApplicationExitInfo.REASON_CRASH_NATIVE, ApplicationExitInfo.REASON_ANR ->
                Problem("Vessel crashed during the test", last.description?.take(300) ?: "Android didn't record any details.")
            ApplicationExitInfo.REASON_USER_REQUESTED, ApplicationExitInfo.REASON_USER_STOPPED ->
                Problem("The test was cut short", "Vessel was closed before iOS finished starting.")
            else -> Problem("Android closed Vessel during the test", "Android didn't give a clear reason (code ${last?.reason ?: "none"}). Low memory is the usual cause. Close other apps and try again.")
        }
    }

    private fun recentLog(name: String = "iphone.log", keep: Int = 8): List<String> = runCatching {
        File(logs, name).useLines { lines ->
            ArrayDeque<String>().apply { lines.filter(String::isNotBlank).forEach { add(it.trim().take(160)); if (size > keep) removeFirst() } }.toList()
        }
    }.getOrDefault(emptyList())

    /** The end of iOS's own log, for the on-screen "Log" view, so a stuck boot can be read without a computer. */
    fun tailIosLog(): List<String> = recentLog("iphone.log", 24)

    private fun updateTest(change: (IosTest) -> IosTest) {
        val before = _test.value ?: return
        _test.update { it?.let(change) }
        val now = _test.value
        if (now != before) saveTest()
    }
    /** Written to disk at once, because Android may kill the app without warning. */
    private fun saveTest() { _test.value?.let { prefs.edit().putString(TEST, it.toJson()).commit() } }

    fun cancelWork() { work?.cancel() }

    fun erase() { if (session == null) { system.dir.deleteRecursively(); scratch.delete(); _stage.value = Stage.NeedsSystem } }

    private class WorkScope(val isActive: () -> Boolean)

    private fun work(block: WorkScope.() -> Unit) {
        if (work?.isActive == true) return
        _problem.value = null
        VmService.start(app)
        work = scope.launch {
            try { WorkScope { isActive }.block() } catch (e: Exception) {
                if (e !is InterruptedException) _problem.value = describe(e)
                _stage.value = next()
            }
        }.also { job -> job.invokeOnCompletion { work = null; VmService.refresh(app) } }
    }

    private fun describe(e: Throwable) = if (e is UserError) Problem(e.title, e.detail) else {
        android.util.Log.e("Vessel", "unexpected", e)
        Problem("Something went wrong", e.message ?: e.javaClass.simpleName)
    }

    // --- running -------------------------------------------------------------

    private val scratch = File(app.filesDir, "helper-disk.img")
    val isBusy get() = session != null || work?.isActive == true

    fun power() = power(system, null)

    private fun power(sys: SystemImage, restoreDisk: File?) {
        synchronized(sessionLock) { if (session != null) return; session = Session(sys, restoreDisk) }
        _problem.value = null
        _stage.value = Stage.Running(false, System.currentTimeMillis())
        if (restoreDisk == null) VmService.start(app) // a test's download already started it
        session!!.start()
    }

    fun shutDown() { scope.launch { session?.end(null) } }

    fun touch(x: Int, y: Int, down: Boolean) { session?.input { it.touch(x, y, down) } }
    fun button(b: PhoneButton, down: Boolean) { session?.input { it.button(b, down) } }

    private fun prepareAssets(): Pair<File, File> {
        val share = File(app.filesDir, "share"); val helper = File(app.filesDir, "helper")
        val stamp = File(helper, "version"); val now = app.packageManager.getPackageInfo(app.packageName, 0).lastUpdateTime.toString()
        if (!stamp.exists() || stamp.readText() != now) {
            fun copy(asset: String, to: File) { to.parentFile!!.mkdirs(); app.assets.open(asset).use { i -> to.outputStream().use { i.copyTo(it) } } }
            copy("share/keymaps/en-us", File(share, "keymaps/en-us"))
            copy("helper/kernel", File(helper, "kernel")); copy("helper/initrd.img", File(helper, "initrd.img"))
            stamp.writeText(now)
        }
        return share to helper
    }

    /** One power-on, from launching both machines to cleaning up after them. */
    private inner class Session(private val sys: SystemImage, private val restoreDisk: File?) : Rfb.Listener {
        private val inputThread = java.util.concurrent.Executors.newSingleThreadExecutor()
        private val ended = java.util.concurrent.atomic.AtomicBoolean()
        private val speaker = Speaker()
        private var phone: Machine? = null
        private var helper: Machine? = null
        private var rfb: Rfb? = null
        private var helperQmp: Qmp? = null
        private var phoneQmp: Qmp? = null
        var control: HelperLink? = null; private set

        fun start() = scope.launch {
            try {
                val (share, helperDir) = prepareAssets()
                val run = File(app.cacheDir, "r").apply { mkdirs() }
                logs.mkdirs()
                if (!scratch.exists()) RandomAccessFile(scratch, "rw").use { it.setLength(16L shl 30) } // sparse
                val paths = VmPaths(run, scratch, share, File(helperDir, "kernel"), File(helperDir, "initrd.img"))
                paths.sockets.forEach { it.delete() }
                val engine = DeviceProbe.engine(app)

                // The helper owns the USB socket, so it must be up before the phone looks for it. Give it a second
                // multi-threaded core on devices that have cores to spare, so usbmuxd is ready before the iPhone appears.
                val helperCpus = if (Runtime.getRuntime().availableProcessors() >= 6) 2 else 1
                val h = Machine(engine, EngineArgs.helper(paths, network && restoreDisk == null, helperCpus), run, File(logs, "helper.log")).also { helper = it }
                helperQmp = h.connect(paths.helperQmp).let { s -> Qmp(s.inputStream, s.outputStream) { s.close() } }
                val ctl = h.connect(paths.control).let { s -> HelperLink(s.inputStream, s.outputStream) { s.close() } }.also { control = it }
                Thread({ runCatching { ctl.run(::onHelper) } }, "helper-link").start()

                val mem = ActivityManager.MemoryInfo().also { app.getSystemService(ActivityManager::class.java).getMemoryInfo(it) }
                // Give the iPhone as many cores as the device can spare (the helper and Android need some too). More
                // cores let the multi-threaded engine translate and run iOS's startup in parallel, so it boots faster.
                val cores = (Runtime.getRuntime().availableProcessors() - helperCpus - 1).coerceIn(2, 4)
                if (ended.get()) return@launch
                val p = Machine(engine, EngineArgs.phone(sys, paths, DeviceCheck.guestRamMb(mem.totalMem), cores, restoreDisk), run, File(logs, "iphone.log")) { line ->
                    if (restoreDisk != null) updateTest { it.read(line, System.currentTimeMillis()) }
                }.also { phone = it }
                p.onExit { code -> scope.launch { end(if (code == 0) null else if (code == 137) Problem("Android stopped the iPhone", "This usually means the phone ran out of memory. Close other apps and try again.")
                    else Problem("The iPhone stopped", p.lastError ?: "The engine closed unexpectedly (code $code).")) } }
                phoneQmp = p.connect(paths.phoneQmp).let { s -> Qmp(s.inputStream, s.outputStream) { s.close() } }
                val view = p.connect(paths.display).let { s: LocalSocket -> Rfb(s.inputStream, s.outputStream, this@Session) { s.close() } }.also { rfb = it }
                view.run()
            } catch (e: Exception) {
                // A dying engine also breaks its sockets; let the exit handler explain first.
                Thread.sleep(500)
                end(Problem("The iPhone couldn't start", phone?.lastError ?: e.message ?: "Unknown error."))
            }
        }

        fun input(block: (Rfb) -> Unit) { val r = rfb ?: return; if (!inputThread.isShutdown) runCatching { inputThread.execute { runCatching { block(r) } } } }

        fun end(problem: Problem?) {
            if (!ended.compareAndSet(false, true)) return
            runCatching { control?.send("shutdown") }
            // "quit" makes the engine flush its disks before it exits.
            phoneQmp?.let { q -> scope.launch { runCatching { q.run("quit") } } }
            phone?.stop(10_000); helper?.stop(5_000)
            listOf(rfb, control, phoneQmp, helperQmp).forEach { runCatching { it?.close() } }
            inputThread.shutdownNow(); speaker.release()
            _link.value = PhoneLink.NONE; _frame.value = null
            // An app still waiting stays queued for the next time the iPhone is on.
            (_install.value as? AppInstall.Running)?.let {
                synchronized(this@Controller) { pending?.first?.delete(); pending = null }
                _install.value = AppInstall.Failed(it.name, Problem("Install interrupted", "The iPhone turned off. Share the app again."))
            }
            val tested = _test.value.takeIf { restoreDisk != null }
            if (tested == null) _problem.value = problem
            synchronized(sessionLock) { session = null }
            // Once everything worked, how the test ended doesn't matter. When the cable never came up, keep both logs
            // so the result can show why (the helper runs the cable; the iPhone's own log shows if it stopped early).
            _stage.value = if (tested == null) next() else Stage.Tested(
                (if (tested.passed) tested else tested.copy(problem = tested.problem ?: problem, log = recentLog()))
                    .let { if (it.usb == null) it.copy(helperLog = recentLog("helper.log", 10), log = it.log.ifEmpty { recentLog() }) else it })
            _test.value = null; prefs.edit().remove(TEST).apply()
            VmService.refresh(app)
        }

        private fun onHelper(e: HelperEvent) {
            when (e) {
                is HelperEvent.Link -> { _link.value = e.state; if (e.state == PhoneLink.VISIBLE) updateTest { it.copy(usb = it.usb ?: (System.currentTimeMillis() - it.startedAt)) }; if (e.state == PhoneLink.PAIRED) installPending() }
                is HelperEvent.Progress -> _install.update { (it as? AppInstall.Running)?.copy(fraction = if (e.stage == "install") e.percent / 100f else null) ?: it }
                is HelperEvent.Done -> if (e.what == "install") finish(null)
                is HelperEvent.Failed -> if (_install.value is AppInstall.Running) finish(installProblem(e))
                else -> Unit
            }
        }

        fun installPending() {
            val (file, info) = synchronized(this@Controller) { pending ?: return }
            if (_link.value != PhoneLink.PAIRED || _install.value is AppInstall.Running) return
            _install.value = AppInstall.Running(info.name, null)
            scope.launch {
                try {
                    val q = helperQmp!!
                    q.run("blockdev-add", JSONObject().put("driver", "raw").put("node-name", "transfer").put("read-only", true)
                        .put("file", JSONObject().put("driver", "file").put("filename", file.path)))
                    q.run("device_add", JSONObject().put("driver", "virtio-blk-pci").put("drive", "transfer").put("id", "transfer").put("serial", "transfer").put("bus", "hp0"))
                    control!!.send("install ${file.length()}")
                } catch (e: Exception) { finish(describe(e)) }
            }
        }

        private fun finish(problem: Problem?) {
            val name = _install.value?.name ?: return
            _install.value = if (problem == null) AppInstall.Done(name) else AppInstall.Failed(name, problem)
            synchronized(this@Controller) { pending?.first?.delete(); pending = null }
            scope.launch {
                // Unplug the transfer disk; the guest needs a moment before its backing file can go.
                runCatching { helperQmp?.run("device_del", JSONObject().put("id", "transfer")) }
                repeat(20) { Thread.sleep(500); if (runCatching { helperQmp?.run("blockdev-del", JSONObject().put("node-name", "transfer")) }.isSuccess) return@launch }
            }
        }

        override fun onResize(frame: Frame) { _frame.value = frame }
        override fun onFrame() {
            (_stage.value as? Stage.Running)?.takeIf { !it.hasPicture && anythingDrawn() }?.let {
                _stage.value = it.copy(hasPicture = true)
                updateTest { t -> t.copy(picture = t.picture ?: (System.currentTimeMillis() - t.startedAt)) }
            }
            onFrame?.invoke()
        }
        private fun anythingDrawn(): Boolean {
            val f = _frame.value ?: return false
            var i = 0; val end = f.pixels.capacity()
            while (i < end) { if (f.pixels.getInt(i) and 0x00ffffff != 0) return true; i += 404 }
            return false
        }
        override fun onAudioStart() = speaker.start()
        override fun onAudio(pcm: ByteArray, size: Int) = speaker.play(pcm, size)
        override fun onAudioStop() = speaker.pause()
    }

    // --- app installs --------------------------------------------------------

    fun installShared(uri: Uri) {
        if (_install.value.let { it is AppInstall.Running || it is AppInstall.Waiting }) {
            _problem.value = Problem("One app at a time", "Wait for the current install to finish, then share the next one."); return
        }
        val label = displayName(uri) ?: "App"
        _install.value = AppInstall.Waiting(label)
        scope.launch {
            ipaDir.mkdirs()
            val file = File(ipaDir, "app-${System.currentTimeMillis()}.ipa")
            try {
                val version = iosVersion ?: throw UserError("Set up your iPhone first", "Finish setup in Vessel, then share the app again.")
                val bytes = size(uri)
                if (bytes > app.filesDir.usableSpace - (1L shl 30)) throw UserError("Not enough storage", "Free up some space and share the app again.")
                (app.contentResolver.openInputStream(uri) ?: throw IOException("can't open")).use { i -> file.outputStream().use { i.copyTo(it, 1 shl 20) } }
                val info = Ipa.inspect(file)
                Ipa.requireSupports(info, version)
                synchronized(this@Controller) { pending = file to info }
                _install.value = AppInstall.Waiting(info.name)
                session?.installPending()
            } catch (e: Exception) {
                file.delete()
                _install.value = AppInstall.Failed(label, if (e is IOException) Problem("Can't read the file", "Save it to your phone first, then share it again.") else describe(e))
            }
        }
    }

    private fun installProblem(e: HelperEvent.Failed) = when (e.code) {
        "not-paired" -> Problem("The iPhone isn't connected", "Unlock it, tap Trust if it asks, then try again.")
        "copy-failed" -> Problem("Couldn't copy the app", "Restart the virtual iPhone and try again.")
        else -> Problem("iOS refused the app", when {
            "Verification" in e.detail || "Signature" in e.detail -> "iOS couldn't verify the app's signature. Re-sign it with a development certificate and try again."
            "DeviceNotSupported" in e.detail || "MinimumOSVersion" in e.detail -> "The app doesn't support this iPhone or iOS version."
            else -> e.detail.ifBlank { "It didn't say why." }
        })
    }

    private fun size(uri: Uri) = query(uri, OpenableColumns.SIZE) { getLong(it) } ?: -1L
    private fun displayName(uri: Uri) = query(uri, OpenableColumns.DISPLAY_NAME) { getString(it) }
    private fun <T> query(uri: Uri, column: String, get: android.database.Cursor.(Int) -> T): T? = runCatching {
        app.contentResolver.query(uri, arrayOf(column), null, null, null)?.use { if (it.moveToFirst() && !it.isNull(0)) it.get(0) else null }
    }.getOrNull()

    private companion object { const val TEST = "test" }
}
