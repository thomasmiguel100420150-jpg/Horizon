package app.vessel.core

import java.io.InputStream
import java.util.zip.GZIPInputStream
import org.json.JSONObject

/**
 * How to build the installed iPhone out of the files Apple publishes: where each block of the download goes, the small file
 * system structures that tie them together, and checksums of the finished disk. It holds no part of iOS.
 * Made by tools/recipe/make_recipe.py, which also documents the format.
 */
class Recipe(input: InputStream) {
    /** A file inside Apple's firmware archive. [pos] is where it's kept while installing; [save] is its name as a boot file. */
    class Member(val name: String, val at: Long, val packed: Long, val deflated: Boolean, val size: Long, val sha256: String, val pos: Long, val save: String?)
    class SmallDisk(val name: String, val size: Long, val start: ByteArray)

    val info: FirmwareRef
    val archiveSize: Long
    val diskSize: Long
    /** The finished disk is checked in regions of this many bytes. */
    val region: Int
    val ticket: ByteArray
    val members: List<Member>
    val smallDisks: List<SmallDisk>
    val regionSums: ByteArray

    // The system image is a list of separately packed runs of blocks. Pieces are neighbouring runs, downloaded together.
    val runStart: LongArray; val runAt: LongArray; val runSize: LongArray
    val pieceFirst: LongArray; val pieceSums: ByteArray
    /** Blocks that go to the disk as they are, and blocks to keep for later steps, both listed run by run. */
    val copies: Placement; val keeps: Placement

    // The file system tree: Apple's records in their original order, packed into new nodes.
    val sourceNodes: LongArray; val nodeBlock: LongArray; val nodeId: LongArray; val nodeSkip: LongArray; val nodeCount: LongArray
    val extentShift: Long; val treeXid: Long; val nodeType: Int; val nodeSubtype: Int

    // Files Apple stores compressed: where the packed data is, how it's packed, and where the unpacked bytes go.
    val chunkAt: LongArray; val chunkSize: LongArray; val chunkKind: LongArray; val chunkLength: LongArray
    val chunkFrom: LongArray; val chunkTake: LongArray; val chunkTo: LongArray

    // Every other block: new bytes mixed with copies from what was kept.
    val otherBlocks: LongArray; val newBytes: LongArray; val copyBytes: LongArray; val copyAt: LongArray; val fresh: ByteArray
    val editAt: LongArray; val editSize: LongArray; val editNew: ByteArray

    class Placement(count: LongArray, val from: LongArray, val to: LongArray, val size: LongArray) {
        private val first = IntArray(count.size + 1).also { for (i in count.indices) it[i + 1] = it[i] + count[i].toInt() }
        fun of(run: Int) = first[run] until first[run + 1]
    }

    init {
        val r = Reader(GZIPInputStream(input, 1 shl 16).use { it.readBytes() })
        if (r.magic() != "VRC1") throw IllegalArgumentException("not a recipe")
        val j = JSONObject(r.blob().decodeToString())
        info = FirmwareRef(j.getString("version"), j.getString("build"), j.getString("url"))
        archiveSize = j.getLong("ipsw"); diskSize = j.getLong("disk"); region = j.getInt("region")
        extentShift = j.getLong("shift"); treeXid = j.getLong("xid"); nodeType = j.getInt("type"); nodeSubtype = j.getInt("subtype")
        members = j.getJSONArray("members").let { a -> (0 until a.length()).map { a.getJSONObject(it) } }.map {
            Member(it.getString("name"), it.getLong("at"), it.getLong("packed"), it.getBoolean("deflated"), it.getLong("size"), it.getString("sha256"), it.getLong("pos"), it.optString("save").ifEmpty { null })
        }
        ticket = r.blob()
        runStart = r.column(); runAt = r.column(); runSize = r.column(); pieceFirst = r.column(); pieceSums = r.blob()
        copies = Placement(r.column(), r.column(), r.column(), r.column())
        keeps = r.column().let { count -> val from = r.column(); Placement(count, from, from, r.column()) }
        sourceNodes = r.column(); nodeBlock = r.column(); nodeId = r.column(); nodeSkip = r.column(); nodeCount = r.column()
        chunkAt = r.column(); chunkSize = r.column(); chunkKind = r.column(); chunkLength = r.column(); chunkFrom = r.column(); chunkTake = r.column(); chunkTo = r.column()
        otherBlocks = r.column(); newBytes = r.column(); copyBytes = r.column(); copyAt = r.column(); fresh = r.blob()
        editAt = r.column(); editSize = r.column(); editNew = r.blob()
        smallDisks = j.getJSONArray("small").let { a -> (0 until a.length()).map { a.getJSONObject(it) } }.map { SmallDisk(it.getString("name"), it.getLong("size"), r.blob()) }
        regionSums = r.blob()
    }

    private class Reader(private val b: ByteArray) {
        private var p = 0
        fun magic() = String(b, 0, 4, Charsets.US_ASCII).also { p = 4 }
        private fun int(): Int { val v = (b[p].toInt() and 255 shl 24) or (b[p + 1].toInt() and 255 shl 16) or (b[p + 2].toInt() and 255 shl 8) or (b[p + 3].toInt() and 255); p += 4; return v }
        fun blob(): ByteArray { val n = int(); p += n; return b.copyOfRange(p - n, p) }
        /** Numbers stored as the difference from the previous one, seven bits at a time. */
        fun column(): LongArray {
            var last = 0L
            return LongArray(int()) {
                var v = 0L; var shift = 0
                while (true) { val c = b[p++].toLong(); v = v or (c and 127 shl shift); shift += 7; if (c >= 0) break }
                last += (v ushr 1) xor -(v and 1)
                last
            }
        }
    }
}
