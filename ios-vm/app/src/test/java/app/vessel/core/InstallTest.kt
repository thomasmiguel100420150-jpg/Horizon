package app.vessel.core

import java.io.File
import java.io.InputStream
import java.io.RandomAccessFile
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test

/**
 * Installs the real iOS onto a disk image with the app's own installer. Needs VESSEL_LZFSE (a folder with the decoder built for
 * this computer), VESSEL_INSTALL (a folder with 9 GB free) and VESSEL_RECIPE. VESSEL_IPSW may name an already downloaded copy of Apple's file; without
 * it the test downloads 5 GB from Apple.
 */
class InstallTest {
    class FileSource(file: File) : RangeSource {
        private val f = RandomAccessFile(file, "r")
        override val size = file.length()
        override fun open(start: Long, length: Long): InputStream = object : InputStream() {
            var at = start
            override fun read(): Int = ByteArray(1).let { if (read(it, 0, 1) < 0) -1 else it[0].toInt() and 255 }
            override fun read(b: ByteArray, off: Int, len: Int): Int {
                val n = minOf(len.toLong(), start + length - at).toInt(); if (n <= 0) return -1
                return f.channel.read(java.nio.ByteBuffer.wrap(b, off, n), at).also { if (it > 0) at += it }
            }
        }
    }

    @Test fun installsIos() {
        val dir = System.getenv("VESSEL_INSTALL"); assumeTrue(dir != null)
        val began = System.currentTimeMillis()
        val recipe = Recipe(File(System.getenv("VESSEL_RECIPE")).inputStream())
        println("recipe read in ${System.currentTimeMillis() - began} ms, ${recipe.info}")
        val source = System.getenv("VESSEL_IPSW")?.let { FileSource(File(it)) } ?: HttpRangeSource(Firmware.requireApple(recipe.info.url))
        var last: Installer.Step? = null; var shown = -1L
        val out = File(dir!!)
        Installer(recipe, source, out, progress = { step, at, of ->
            synchronized(this) {
                val tenth = at * 10 / of
                if (step != last || tenth != shown) { last = step; shown = tenth; println("${(System.currentTimeMillis() - began) / 1000} s $step $at of $of") }
            }
        }).run()
        val sys = SystemImage(out)
        assertTrue(sys.isInstalled)
        assertEquals("18A5351d", sys.info.build)
        assertEquals(emptyList<String>(), out.list()!!.filter { it.endsWith(".part") })
        println("done in ${(System.currentTimeMillis() - began) / 1000} s")
    }
}
