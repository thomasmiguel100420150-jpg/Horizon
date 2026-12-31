package app.vessel.core

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.file.Files
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicInteger
import java.util.zip.Deflater
import java.util.zip.GZIPOutputStream
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

/** The installer's bookkeeping, on a made-up firmware file of a few blocks. InstallTest does the same with the real iOS. */
class InstallerTest {
    private val tmp = Files.createTempDirectory("install").toFile()
    private val block = 4096
    private val region = 1 shl 20
    private fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b)
    private fun noise(seed: Long, size: Int) = ByteArray(size).also { java.util.Random(seed).nextBytes(it) }
    private fun deflate(b: ByteArray, raw: Boolean) = Deflater(9, raw).run { setInput(b); finish(); val o = ByteArray(b.size + 100); val n = deflate(o); o.copyOf(n) }

    private class Writer {
        val o = ByteArrayOutputStream()
        fun int(n: Int) = o.write(ByteBuffer.allocate(4).putInt(n).array())
        fun blob(b: ByteArray) { int(b.size); o.write(b) }
        fun column(vararg v: Long) { int(v.size); var last = 0L; for (x in v) { var z = (x - last shl 1) xor (x - last shr 63); last = x; while (z and 127L.inv() != 0L) { o.write((z and 127 or 128).toInt()); z = z ushr 7 }; o.write(z.toInt()) } }
    }

    // Apple's file: 40 blocks of image in four runs, then a compressed boot file. The runs are "packed" by not changing them.
    private val image = noise(1, 40 * block).also { deflate("preinstalled app ".repeat(300).toByteArray(), false).copyInto(it, 35 * block + 100) }
    private val app = "preinstalled app ".repeat(300).toByteArray(); private val appPacked = deflate(app, false).size
    private val kernel = noise(2, 10_000); private val kernelPacked = deflate(kernel, true)
    private val archive = noise(3, 500) + image + kernelPacked

    private val finished = ByteArray(3 * region).also { d ->
        image.copyInto(d, 10 * block, 0, 30 * block); image.copyInto(d, 300 * block, 32 * block, 34 * block)
        app.copyInto(d, 400 * block)
        (byteArrayOf(9, 8, 7) + kernel + image.copyOfRange(35 * block, 35 * block + 50)).copyInto(d, 500 * block)
        d[12 * block + 5] = 42
    }
    private fun recipe(): Recipe {
        val w = Writer(); w.o.write("VRC1".toByteArray())
        w.blob(JSONObject().put("version", "14.0").put("build", "X").put("url", "https://updates.cdn-apple.com/x").put("ipsw", archive.size).put("disk", finished.size).put("region", region)
            .put("shift", 0).put("xid", 1).put("type", 3).put("subtype", 14)
            .put("members", JSONArray().put(JSONObject().put("name", "kernel").put("at", 500 + image.size).put("packed", kernelPacked.size).put("deflated", true).put("size", kernel.size)
                .put("sha256", sha(kernel).joinToString("") { "%02x".format(it) }).put("pos", 0).put("save", "kernelcache")))
            .put("small", JSONArray().put(JSONObject().put("name", "nvram").put("size", 8192))).toString().toByteArray())
        w.blob(byteArrayOf(1, 2, 3))
        w.column(0, 10, 20, 30); w.column(500, 500L + 10 * block, 500L + 20 * block, 500L + 30 * block); w.column(10L * block, 10L * block, 10L * block, 10L * block); w.column(0, 2)
        w.blob(sha(image.copyOfRange(0, 20 * block)) + sha(image.copyOfRange(20 * block, 40 * block)))
        w.column(1, 1, 1, 1); w.column(0, 10, 20, 32); w.column(10, 20, 30, 300); w.column(10, 10, 10, 2) // copies
        w.column(0, 0, 0, 1); w.column(35); w.column(1) // keeps
        repeat(5) { w.column() } // no file system tree
        w.column(35L * block + 100); w.column(appPacked.toLong()); w.column(1); w.column(app.size.toLong()); w.column(0); w.column(app.size.toLong()); w.column(400L * block)
        w.column(500, 501, 502); w.column(3, 0, 3L * block - 3 - 10_000 - 50); w.column(10_000, 50, 0); w.column(1L shl 40, 35L * block, 0); w.blob(byteArrayOf(9, 8, 7) + ByteArray(3 * block - 3 - 10_000 - 50))
        w.column(12L * block + 5); w.column(1); w.blob(byteArrayOf(42))
        w.blob(byteArrayOf(5, 5))
        w.blob((0 until 3).map { sha(finished.copyOfRange(it * region, (it + 1) * region)) }.reduce(ByteArray::plus))
        return Recipe(ByteArrayOutputStream().also { GZIPOutputStream(it).use { z -> z.write(w.o.toByteArray()) } }.toByteArray().inputStream())
    }

    private inner class Server(val change: (Int, ByteArray) -> ByteArray = { _, b -> b }) : RangeSource {
        val requests = AtomicInteger()
        override val size = archive.size.toLong()
        override fun open(start: Long, length: Long): InputStream = change(requests.incrementAndGet(), archive.copyOfRange(start.toInt(), (start + length).toInt())).inputStream()
    }
    private val dir = File(tmp, "iphone.new")
    private fun installer(s: RangeSource, cancelled: () -> Boolean = { false }) =
        Installer(recipe(), s, dir, { src, at, n, dst -> dst.clear(); dst.put(src, at, n); n }, 2, listOf(1, 1), cancelled)
    private fun assertInstalled() {
        val sys = SystemImage(dir)
        assertArrayEquals(finished, sys.root.readBytes()); assertArrayEquals(kernel, sys.file("kernelcache").readBytes())
        assertArrayEquals(byteArrayOf(5, 5) + ByteArray(8190), sys.file("nvram").readBytes()); assertArrayEquals(byteArrayOf(1, 2, 3), sys.file(SystemImage.TICKET).readBytes())
        assertEquals("14.0", sys.info.version)
        assertEquals("nothing temporary is left", emptyList<String>(), dir.list()!!.filter { it.endsWith(".part") })
    }

    @Test fun putsEverythingInItsPlace() { installer(Server()).run(); assertInstalled() }

    @Test fun retriesDamagedAndBrokenDownloads() {
        val s = Server { n, b -> when (n) { 1 -> b.copyOf().also { it[3]++ }; 2 -> throw IOException("connection lost"); 3 -> b.copyOf(b.size / 2); else -> b } }
        installer(s).run(); assertInstalled(); assertEquals(6, s.requests.get())
    }

    @Test fun carriesOnAfterBeingStopped() {
        // The connection dies for good after the first two of three downloads.
        try { installer(Server { n, b -> if (n > 2) throw IOException("offline") else b }).run(); fail("should stop") } catch (e: UserError) { assertEquals("Download stopped", e.title) }
        assertTrue(File(dir, Installer.PROGRESS).exists()); assertFalse(SystemImage(dir).isInstalled)
        val s = Server(); installer(s).run(); assertInstalled(); assertEquals(1, s.requests.get())
    }

    @Test fun canBeCancelled() {
        try { installer(Server(), { true }).run(); fail("should stop") } catch (e: InterruptedException) {}
        assertFalse(SystemImage(dir).isInstalled)
        installer(Server()).run(); assertInstalled()
    }

    @Test fun repairsADiskThatWentBad() {
        try { installer(Server { n, b -> if (n > 2) throw IOException("offline") else b }).run() } catch (e: UserError) {}
        java.io.RandomAccessFile(File(dir, SystemImage.ROOT), "rw").use { it.seek(11L * block); it.write(77) } // storage loses a block that was already written
        installer(Server()).run(); assertInstalled()
    }

    @Test fun refusesADifferentFile() {
        val other = object : RangeSource { override val size = 5L; override fun open(start: Long, length: Long) = throw AssertionError() }
        try { installer(other).run(); fail("should refuse") } catch (e: UserError) { assertEquals("Apple's file has changed", e.title) }
    }
}
