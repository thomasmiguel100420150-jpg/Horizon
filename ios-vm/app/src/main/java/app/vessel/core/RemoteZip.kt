package app.vessel.core

import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.Inflater
import java.util.zip.InflaterInputStream

/** Random access to a file on a web server. */
interface RangeSource {
    val size: Long
    fun open(start: Long, length: Long): InputStream
    fun bytes(start: Long, length: Int): ByteArray = open(start, length.toLong()).use { s ->
        ByteArray(length).also { buf ->
            var n = 0
            while (n < length) { val r = s.read(buf, n, length - n); if (r < 0) throw IOException("short read"); n += r }
        }
    }
}

class HttpRangeSource(private val url: URL) : RangeSource {
    override val size: Long

    init {
        val c = connect("bytes=0-0")
        try {
            if (c.responseCode != 206) throw IOException("server answered ${c.responseCode} to a range request")
            size = c.getHeaderField("Content-Range")?.substringAfter('/')?.toLongOrNull() ?: throw IOException("no file size")
        } finally { c.disconnect() }
    }

    private fun connect(range: String) = (url.openConnection() as HttpURLConnection).apply {
        connectTimeout = 20_000; readTimeout = 30_000
        instanceFollowRedirects = false // never leave the host the caller approved
        setRequestProperty("Range", range); setRequestProperty("Accept-Encoding", "identity")
    }

    override fun open(start: Long, length: Long): InputStream {
        val c = connect("bytes=$start-${start + length - 1}")
        if (c.responseCode != 206) { c.disconnect(); throw IOException("server answered ${c.responseCode}") }
        return c.inputStream
    }
}

/** Reads single files out of a (possibly multi-gigabyte, Zip64) archive without fetching the rest. */
class RemoteZip(private val src: RangeSource) {
    data class Entry(val name: String, val method: Int, val packed: Long, val size: Long, val headerAt: Long)

    val entries: Map<String, Entry> by lazy(::readDirectory)

    private fun le(b: ByteArray) = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN)

    private fun readDirectory(): Map<String, Entry> {
        val tailLen = minOf(src.size, 65_557L + 20).toInt()
        val tail = src.bytes(src.size - tailLen, tailLen)
        val t = le(tail)
        val eocd = (tailLen - 22 downTo 0).firstOrNull { t.getInt(it) == 0x06054b50 } ?: throw IOException("not a zip archive")
        var dirSize = t.getInt(eocd + 12).toLong() and 0xffffffffL
        var dirAt = t.getInt(eocd + 16).toLong() and 0xffffffffL
        if (eocd >= 20 && t.getInt(eocd - 20) == 0x07064b50) {
            val e = le(src.bytes(t.getLong(eocd - 12), 56))
            if (e.getInt(0) != 0x06064b50) throw IOException("damaged zip64 directory")
            dirSize = e.getLong(40); dirAt = e.getLong(48)
        }
        if (dirSize !in 0..64_000_000) throw IOException("unreasonable zip directory")
        val d = le(src.bytes(dirAt, dirSize.toInt()))
        val out = LinkedHashMap<String, Entry>()
        var p = 0
        while (p + 46 <= dirSize && d.getInt(p) == 0x02014b50) {
            val nameLen = d.getShort(p + 28).toInt() and 0xffff
            val extraLen = d.getShort(p + 30).toInt() and 0xffff
            val commentLen = d.getShort(p + 32).toInt() and 0xffff
            var packed = d.getInt(p + 20).toLong() and 0xffffffffL
            var size = d.getInt(p + 24).toLong() and 0xffffffffL
            var at = d.getInt(p + 42).toLong() and 0xffffffffL
            val name = String(d.array(), p + 46, nameLen, Charsets.UTF_8)
            var x = p + 46 + nameLen
            val xEnd = x + extraLen
            while (x + 4 <= xEnd) {
                val id = d.getShort(x).toInt() and 0xffff
                val len = d.getShort(x + 2).toInt() and 0xffff
                if (id == 1) {
                    var q = x + 4
                    if (size == 0xffffffffL) { size = d.getLong(q); q += 8 }
                    if (packed == 0xffffffffL) { packed = d.getLong(q); q += 8 }
                    if (at == 0xffffffffL) at = d.getLong(q)
                }
                x += 4 + len
            }
            out[name] = Entry(name, d.getShort(p + 10).toInt(), packed, size, at)
            p = xEnd + commentLen
        }
        return out
    }

    fun open(e: Entry): InputStream {
        val h = le(src.bytes(e.headerAt, 30))
        if (h.getInt(0) != 0x04034b50) throw IOException("damaged zip entry ${e.name}")
        val data = e.headerAt + 30 + (h.getShort(26).toInt() and 0xffff) + (h.getShort(28).toInt() and 0xffff)
        if (e.packed == 0L) return ByteArray(0).inputStream()
        val raw = src.open(data, e.packed)
        return when (e.method) {
            0 -> raw
            8 -> InflaterInputStream(raw, Inflater(true), 64 * 1024)
            else -> { raw.close(); throw IOException("unsupported compression in ${e.name}") }
        }
    }

    fun read(name: String, limit: Int = 32 shl 20): ByteArray {
        val e = entries[name] ?: throw IOException("$name is missing from the archive")
        if (e.size > limit) throw IOException("$name is unexpectedly large")
        return open(e).use { it.readBytes() }
    }
}
