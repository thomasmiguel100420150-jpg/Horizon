package app.vessel.core

import java.io.ByteArrayInputStream
import java.math.BigInteger
import java.util.Base64
import javax.xml.parsers.DocumentBuilderFactory
import org.w3c.dom.Element
import org.w3c.dom.Node

/** Reads XML and binary property lists into Map / List / String / Long / Double / Boolean / ByteArray. */
object Plist {
    fun parse(bytes: ByteArray): Any =
        if (bytes.size > 40 && String(bytes, 0, 8, Charsets.US_ASCII) == "bplist00") Binary(bytes).read() else xml(bytes)

    @Suppress("UNCHECKED_CAST")
    fun dict(bytes: ByteArray): Map<String, Any> =
        parse(bytes) as? Map<String, Any> ?: throw IllegalArgumentException("plist root is not a dictionary")

    private fun xml(bytes: ByteArray): Any {
        // Drop the DOCTYPE: it only names Apple's DTD, and parsing it would mean a network fetch.
        val text = String(bytes, Charsets.UTF_8).replace(Regex("<!DOCTYPE[^>\\[]*>"), "")
        require("<!DOCTYPE" !in text && "<!ENTITY" !in text) { "plist with custom DTD" }
        val doc = DocumentBuilderFactory.newInstance().newDocumentBuilder()
            .parse(ByteArrayInputStream(text.trimStart('\uFEFF').toByteArray()))
        return node(doc.documentElement.elements().first())
    }

    private fun Element.elements(): List<Element> =
        (0 until childNodes.length).map { childNodes.item(it) }.filter { it.nodeType == Node.ELEMENT_NODE }.map { it as Element }

    private fun node(e: Element): Any = when (e.tagName) {
        "dict" -> e.elements().chunked(2).associate { (k, v) -> k.textContent to node(v) }
        "array" -> e.elements().map(::node)
        "true" -> true
        "false" -> false
        "integer" -> e.textContent.trim().let { if (it.startsWith("0x")) it.drop(2).toLong(16) else it.toLong() }
        "real" -> e.textContent.trim().toDouble()
        "data" -> Base64.getMimeDecoder().decode(e.textContent.trim())
        else -> e.textContent
    }

    private class Binary(val b: ByteArray) {
        private val offSize = b[b.size - 26].toInt()
        private val refSize = b[b.size - 25].toInt()
        private val top = num(b.size - 16, 8).toInt()
        private val table = num(b.size - 8, 8).toInt()

        fun read() = obj(top, 0)

        private fun num(at: Int, n: Int): Long {
            var v = 0L
            for (i in 0 until n) v = (v shl 8) or (b[at + i].toLong() and 0xff)
            return v
        }

        private fun obj(index: Int, depth: Int): Any {
            require(depth < 64) { "plist nested too deeply" }
            val at = num(table + index * offSize, offSize).toInt()
            val tag = b[at].toInt() and 0xff
            val low = tag and 0xf
            var len = low
            var p = at + 1
            if (tag shr 4 >= 4 && tag shr 4 != 8 && low == 0xf) {
                val n = 1 shl (b[p].toInt() and 0xf)
                len = num(p + 1, n).toInt(); p += 1 + n
            }
            fun ref(i: Int) = obj(num(p + i * refSize, refSize).toInt(), depth + 1)
            return when (tag shr 4) {
                0 -> tag == 9
                1 -> if (low > 3) BigInteger(b.copyOfRange(p, p + (1 shl low))) else num(p, 1 shl low)
                2, 3 -> num(p, 1 shl low).let { if (low == 2) Float.fromBits(it.toInt()).toDouble() else Double.fromBits(it) }
                4 -> b.copyOfRange(p, p + len)
                5 -> String(b, p, len, Charsets.US_ASCII)
                6 -> String(b, p, len * 2, Charsets.UTF_16BE)
                8 -> num(p, low + 1)
                0xA, 0xC -> List(len) { ref(it) }
                0xD -> (0 until len).associate { ref(it).toString() to ref(it + len) }
                else -> throw IllegalArgumentException("unknown plist tag $tag")
            }
        }
    }
}
