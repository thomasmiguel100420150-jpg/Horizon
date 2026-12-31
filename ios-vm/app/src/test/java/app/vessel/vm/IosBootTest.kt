package app.vessel.vm

import app.vessel.core.Firmware
import app.vessel.core.HttpRangeSource
import app.vessel.core.Plist
import app.vessel.core.RemoteZip
import app.vessel.core.SystemImage
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.net.ProtocolFamily
import java.net.SocketAddress
import java.net.StandardProtocolFamily
import java.nio.channels.Channels
import java.nio.channels.SocketChannel
import java.nio.file.Files
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test

/**
 * Boots Apple's own iOS 14 restore environment: the real kernel and real iOS programs, but not the Home Screen,
 * because that needs an installed system. Checks the picture and the virtual USB cable.
 *
 * Needs VESSEL_ENGINE (a Linux build of the engine) and VESSEL_LIVE (a folder for about 120 MB from Apple).
 */
class IosBootTest {
    private val dir = Files.createTempDirectory("v").toFile()
    private val assets = File("src/main/assets")
    private val procs = mutableListOf<Process>()

    @After fun stop() { procs.forEach { it.destroyForcibly().waitFor() }; dir.deleteRecursively() }

    private fun launch(name: String, args: List<String>) =
        ProcessBuilder(listOf(System.getenv("VESSEL_ENGINE")) + args).redirectErrorStream(true).redirectOutput(File(dir, name)).start().also { procs += it }

    private fun connect(f: File): SocketChannel {
        val address = Class.forName("java.net.UnixDomainSocketAddress").getMethod("of", String::class.java).invoke(null, f.path) as SocketAddress
        repeat(300) {
            val c = SocketChannel::class.java.getMethod("open", ProtocolFamily::class.java)
                .invoke(null, StandardProtocolFamily::class.java.getField("UNIX").get(null)) as SocketChannel
            try { c.connect(address); return c } catch (e: IOException) { c.close(); Thread.sleep(100) }
        }
        throw AssertionError("no ${f.name}")
    }

    /** The restore disk isn't part of the app's own download, so the test fetches it. */
    private fun restoreDisk(live: File): File = File(live, "ramdisk").also { f ->
        if (f.exists()) return@also
        val zip = RemoteZip(HttpRangeSource(Firmware.requireApple(Firmware.findBuild(BUILD).url)))
        @Suppress("UNCHECKED_CAST") val ids = Plist.dict(zip.read("BuildManifest.plist"))["BuildIdentities"] as List<Map<String, Map<String, Any>>>
        val id = ids.first { it["Info"]!!["DeviceClass"] == "n104ap" && it["Info"]!!["RestoreBehavior"] == "Erase" }
        @Suppress("UNCHECKED_CAST") val part = id["Manifest"]!!["RestoreRamDisk"] as Map<String, Any>
        val data = zip.read((part["Info"] as Map<*, *>)["Path"] as String, 256 shl 20)
        assertArrayEquals(part["Digest"] as ByteArray, MessageDigest.getInstance("SHA-384").digest(data))
        f.writeBytes(data)
    }

    @Test fun iosStartsDrawsAndAnswersOverUsb() {
        val live = System.getenv("VESSEL_LIVE")?.let(::File)
        assumeTrue("VESSEL_LIVE or VESSEL_ENGINE not set", live != null && System.getenv("VESSEL_ENGINE") != null)
        val sys = File(dir, "iphone").apply { mkdirs() }
        if (Firmware.FILES.any { !File(live!!, it).exists() })
            Firmware.download(HttpRangeSource(Firmware.requireApple(Firmware.findBuild(BUILD).url)), live!!, BUILD, { _, _ -> })
        Firmware.FILES.forEach { File(live!!, it).copyTo(File(sys, it)) }
        File(sys, SystemImage.META).writeText("""{"version":"14.0","build":"$BUILD"}""")
        mapOf("root.raw" to (8L shl 30), "firmware" to (8L shl 20), "syscfg" to (128L shl 10), "ctrl_bits" to 8192L, "nvram" to 8192L, "effaceable" to 4096L, "panic_log" to (1L shl 20))
            .forEach { (name, size) -> RandomAccessFile(File(sys, name), "rw").use { it.setLength(size) } }
        val p = VmPaths(dir, File(dir, "scratch.img").apply { RandomAccessFile(this, "rw").use { it.setLength(64 shl 20) } },
            File(assets, "share"), File(assets, "helper/kernel"), File(assets, "helper/initrd.img"))

        launch("helper", EngineArgs.helper(p, network = true))
        val seen = java.util.Collections.synchronizedList(mutableListOf<HelperEvent>())
        val link = connect(p.control).let { HelperLink(Channels.newInputStream(it), Channels.newOutputStream(it)) { it.close() } }
        Thread { runCatching { link.run { seen += it } } }.apply { isDaemon = true }.start()
        fun waitFor(what: String, seconds: Long, ok: () -> Boolean) {
            val end = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds)
            while (!ok()) {
                if (System.nanoTime() > end) throw AssertionError("$what. Helper said $seen. iOS said:\n" + File(dir, "phone").takeIf { it.exists() }?.readText()?.takeLast(3000))
                Thread.sleep(200)
            }
        }
        waitFor("helper not ready", 60) { HelperEvent.Ready in seen }

        // The app's own command line, plus the two options that select the restore environment.
        val args = EngineArgs.phone(SystemImage(sys), p, 2048, 2).map { if (it.startsWith("t8030,")) it.replaceFirst("t8030,", "t8030,boot-mode=enter_recovery,") else it }
        val phone = launch("phone", args + listOf("-initrd", restoreDisk(live!!).path))
        var frame: Frame? = null
        val rfb = connect(p.display).let { c -> Rfb(Channels.newInputStream(c), Channels.newOutputStream(c), object : Rfb.Listener {
            override fun onResize(f: Frame) { frame = f }
            override fun onFrame() {}
            override fun onAudioStart() {}
            override fun onAudio(pcm: ByteArray, size: Int) {}
            override fun onAudioStop() {}
        }) { c.close() } }
        Thread { runCatching { rfb.run() } }.apply { isDaemon = true }.start()

        waitFor("iOS programs never started", 90) { "waiting for host to trigger start of restore" in File(dir, "phone").readText() }
        waitFor("the helper never saw the iPhone", 60) { HelperEvent.Link(PhoneLink.VISIBLE) in seen }
        val f = frame!!
        val rgb = ByteArray(f.width * f.height * 3)
        for (i in 0 until f.width * f.height) for (c in 0..2) rgb[i * 3 + c] = f.pixels.get(i * 4 + c)
        File("build/screens").apply { mkdirs() }.resolve("ios-restore.ppm").writeBytes("P6 ${f.width} ${f.height} 255\n".toByteArray() + rgb)
        val lit = (0 until f.width * f.height).count { rgb[it * 3].toInt() and 255 > 128 }
        assertTrue("the logo is on screen ($lit bright pixels)", lit > 5000)
        assertTrue(phone.isAlive)
        println("iOS booted at ${f.width}x${f.height}; helper saw $seen")
    }

    private companion object { const val BUILD = "18A373" }
}
