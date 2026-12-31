package app.vessel.vm

import app.vessel.core.SystemImage
import java.io.File
import java.io.IOException
import java.net.ProtocolFamily
import java.net.SocketAddress
import java.net.StandardProtocolFamily
import java.nio.channels.Channels
import java.nio.channels.SocketChannel
import java.nio.file.Files
import java.util.concurrent.CountDownLatch
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test

/** Runs the app's own code against a Linux build of the engine. Set VESSEL_ENGINE to its path to enable. */
class EngineTest {
    private val engine = System.getenv("VESSEL_ENGINE")
    private val dir = Files.createTempDirectory("v").toFile()
    private val main = File("src/main/assets")
    private val procs = mutableListOf<Process>()

    @After fun stop() { procs.forEach { it.destroyForcibly().waitFor() }; dir.deleteRecursively() }

    private fun launch(args: List<String>): Process {
        assumeTrue("VESSEL_ENGINE not set", engine != null)
        return ProcessBuilder(listOf(engine) + args).redirectErrorStream(true).redirectOutput(File(dir, "out${procs.size}")).start().also { procs += it }
    }

    // Unix sockets exist in desktop Java 16+ but not in android.jar, which tests compile against.
    private fun unixSocket() = SocketChannel::class.java.getMethod("open", ProtocolFamily::class.java)
        .invoke(null, StandardProtocolFamily::class.java.getField("UNIX").get(null)) as SocketChannel
    private fun unixAddress(f: File) = Class.forName("java.net.UnixDomainSocketAddress").getMethod("of", String::class.java).invoke(null, f.path) as SocketAddress

    private fun connect(f: File): SocketChannel {
        repeat(100) {
            val c = unixSocket()
            try { c.connect(unixAddress(f)); return c } catch (e: IOException) { c.close(); Thread.sleep(100) }
        }
        throw AssertionError("no ${f.name}: " + dir.listFiles()!!.filter { it.name.startsWith("out") }.joinToString { it.readText() })
    }

    private fun qmp(f: File) = connect(f).let { Qmp(Channels.newInputStream(it), Channels.newOutputStream(it)) { it.close() } }
    private fun paths() = VmPaths(dir, File(dir, "scratch.img").apply { java.io.RandomAccessFile(this, "rw").use { it.setLength(64 shl 20) } },
        File(main, "share"), File(main, "helper/kernel"), File(main, "helper/initrd.img"))

    /** A well-formed Apple image container of a made-up type. */
    private fun im4p(type: String): ByteArray {
        fun der(tag: Int, b: ByteArray) = byteArrayOf(tag.toByte(), b.size.toByte()) + b
        return der(0x30, der(0x16, "IM4P".toByteArray()) + der(0x16, type.toByteArray()) + der(0x16, "0".toByteArray()) + der(0x04, ByteArray(16)))
    }

    @Test fun helperBootsAndReceivesAFile() {
        val p = paths(); launch(EngineArgs.helper(p, network = true))
        val events = LinkedBlockingQueue<HelperEvent>()
        val link = connect(p.control).let { HelperLink(Channels.newInputStream(it), Channels.newOutputStream(it)) { it.close() } }
        Thread { runCatching { link.run(events::put) } }.apply { isDaemon = true }.start()
        assertEquals(HelperEvent.Ready, events.poll(60, TimeUnit.SECONDS))
        assertTrue("USB port for the iPhone is listening", p.usb.exists())
        val blob = File(dir, "blob").apply { writeBytes(ByteArray(2_000_003) { (it * 31).toByte() }) }
        qmp(p.helperQmp).use { q ->
            q.run("blockdev-add", JSONObject().put("driver", "raw").put("node-name", "transfer").put("read-only", true).put("file", JSONObject().put("driver", "file").put("filename", blob.path)))
            q.run("device_add", JSONObject().put("driver", "virtio-blk-pci").put("drive", "transfer").put("id", "transfer").put("serial", "transfer").put("bus", "hp0"))
            link.send("checksum ${blob.length()}")
            assertEquals(HelperEvent.Done("checksum"), events.poll(30, TimeUnit.SECONDS))
            link.send("install ${blob.length()}")
            assertEquals(HelperEvent.Failed("not-paired", ""), events.poll(10, TimeUnit.SECONDS))
        }
        link.send("shutdown")
        assertTrue("powers off", procs[0].waitFor(20, TimeUnit.SECONDS))
    }

    @Test fun displayClientSpeaksTheEnginesProtocol() {
        val vnc = File(dir, "d")
        launch(listOf("-M", "virt", "-cpu", "cortex-a53", "-nodefaults", "-display", "none", "-L", File(main, "share").path, "-device", "bochs-display,romfile=", "-S",
            "-audio", "driver=none", "-vnc", "unix:$vnc,share=force-shared", "-device", "qemu-xhci", "-device", "usb-tablet", "-device", "usb-kbd"))
        val drawn = CountDownLatch(1); var size = 0 to 0; val lost = LinkedBlockingQueue<Throwable>()
        val rfb = connect(vnc).let { c -> Rfb(Channels.newInputStream(c), Channels.newOutputStream(c), object : Rfb.Listener {
            @Volatile var latest: Frame? = null
            override fun onResize(frame: Frame) { size = frame.width to frame.height; latest = frame }
            override fun onFrame() { if (latest!!.take { _, _ -> }) drawn.countDown() } // some updates carry no pixels
            override fun onAudioStart() {}
            override fun onAudio(pcm: ByteArray, size: Int) {}
            override fun onAudioStop() {}
        }) { c.close() } }
        Thread { runCatching { rfb.run() }.onFailure(lost::put) }.apply { isDaemon = true }.start()
        assertTrue("a frame arrives", drawn.await(10, TimeUnit.SECONDS))
        assertTrue(size.first > 0 && size.second > 0)
        // Input and the audio negotiation must not make the engine drop us.
        rfb.touch(5, 5, true); rfb.touch(9, 9, true); rfb.touch(9, 9, false)
        for (b in PhoneButton.entries) { rfb.button(b, true); rfb.button(b, false) }
        assertNull("connection dropped", lost.poll(2, TimeUnit.SECONDS))
        assertTrue(procs[0].isAlive)
    }

    /** No Apple files here, so the boot stops at the first one. Getting that far proves the engine accepts every option. */
    @Test fun engineAcceptsTheIphoneCommandLine() {
        for (sep in listOf(false, true)) {
            val sys = File(dir, "iphone$sep").apply { mkdirs() }
            File(sys, SystemImage.META).writeText("""{"version":"14.0","build":"18A373"}""")
            (SystemImage.DISKS + "root.raw" + "ticket" + if (sep) listOf("sep-rom", "sep-fw", "sep_nvram", "sep_ssc") else emptyList()).forEach { File(sys, it).writeBytes(ByteArray(1 shl 17)) }
            listOf("kernelcache", "devicetree", "trustcache").forEach { File(sys, it).writeBytes(im4p("test")) }
            val p = launch(EngineArgs.phone(SystemImage(sys), paths(), 2048, 3))
            assertTrue(p.waitFor(20, TimeUnit.SECONDS))
            val out = File(dir, "out${procs.size - 1}").readText()
            println("engine said: $out")
            assertTrue(out, "is a `test` object (expected `dtre`)" in out)
        }
    }
}
