package app.vessel.core

import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference
import java.util.zip.Inflater
import java.util.zip.InflaterInputStream

/**
 * Installs iOS on this device. Downloads Apple's system image in pieces, checks each one, and writes its blocks straight to
 * their final place, so the download never needs its own space. Then it adds the structures that Apple's installer would, and
 * checks the finished disk. Stopping at any point is fine: the next run carries on.
 */
class Installer(
    private val recipe: Recipe, private val source: RangeSource, private val dir: File,
    private val decode: (ByteArray, Int, Int, ByteBuffer) -> Int = Lzfse::decode,
    private val workers: Int = 4, private val retryDelays: List<Long> = listOf(1, 2, 4, 8, 15, 30, 30, 30).map { it * 1000L },
    private val cancelled: () -> Boolean = { false }, private val progress: (Step, Long, Long) -> Unit = { _, _, _ -> },
) {
    enum class Step { DOWNLOAD, UNPACK, CHECK }

    private val done = File(dir, PROGRESS)
    private val pieces = recipe.pieceFirst.size
    private val total = recipe.runSize.sum() + recipe.members.sumOf { it.packed }
    private lateinit var disk: FileChannel
    /** Blocks of Apple's image that later steps read, at their original positions; and files from the archive, one after the other. */
    private lateinit var kept: FileChannel
    private lateinit var files: FileChannel
    private lateinit var marks: RandomAccessFile

    fun run() {
        if (source.size != recipe.archiveSize) throw UserError("Apple's file has changed", "The iOS download isn't the one Vessel was made for. Look for a newer version of Vessel.")
        dir.mkdirs()
        val id = sha256().digest(recipe.regionSums + recipe.pieceSums)
        if (!done.exists() || done.length() < 32 || done.inputStream().use { it.readNBytesCompat(32) }.contentEquals(id).not()) {
            dir.listFiles()?.forEach { it.delete() }
            done.writeBytes(id + ByteArray(pieces + recipe.members.size))
        }
        val open = listOf(SystemImage.ROOT, KEPT, FILES).map { RandomAccessFile(File(dir, it), "rw") }
        try {
            open[0].setLength(recipe.diskSize) // sparse: takes only the space it uses
            disk = open[0].channel; kept = open[1].channel; files = open[2].channel; marks = RandomAccessFile(done, "rw")
            for (attempt in 1..3) {
                download(); unpack()
                val bad = check()
                if (bad.isEmpty()) { finish(); return }
                redo(bad)
            }
            throw UserError("iOS didn't install correctly", "The finished copy doesn't match its checksums. Your phone's storage may be failing. Restart the phone and try again.")
        } finally { open.forEach { it.close() }; if (::marks.isInitialized) marks.close() }
    }

    private fun stopIfCancelled() { if (cancelled()) throw InterruptedException() }
    private fun sha256() = MessageDigest.getInstance("SHA-256")
    private fun java.io.InputStream.readNBytesCompat(n: Int) = ByteArray(n).also { b -> var at = 0; while (at < n) { val r = read(b, at, n - at); if (r < 0) break; at += r } }

    // --- download --------------------------------------------------------------

    private fun marked(i: Int) = synchronized(marks) { marks.seek(32L + i); marks.read() == 1 }
    private fun mark(i: Int, yes: Boolean) = synchronized(marks) { marks.seek(32L + i); marks.write(if (yes) 1 else 0) }
    private fun pieceRuns(i: Int) = recipe.pieceFirst[i].toInt() until (if (i + 1 < pieces) recipe.pieceFirst[i + 1].toInt() else recipe.runAt.size)
    private fun pieceSize(i: Int) = pieceRuns(i).sumOf { recipe.runSize[it] }

    private fun download() {
        val todo = (recipe.members.indices.map { pieces + it } + (0 until pieces)).filterNot(::marked)
        val got = AtomicLong(total - todo.sumOf { if (it < pieces) pieceSize(it) else recipe.members[it - pieces].packed })
        progress(Step.DOWNLOAD, got.get(), total)
        parallel(todo) { worker, i ->
            val before = AtomicLong()
            retrying(undo = { got.addAndGet(-before.getAndSet(0)) }) {
                val count = { n: Int -> before.addAndGet(n.toLong()); progress(Step.DOWNLOAD, got.addAndGet(n.toLong()), total) }
                if (i < pieces) piece(i, worker, count) else member(recipe.members[i - pieces], worker, count)
            }
            mark(i, true)
        }
    }

    private class Worker(largest: Int) { val packed = ByteArray(largest); val block: ByteBuffer = ByteBuffer.allocateDirect(1 shl 20) }

    /** Runs [task] for every item on several threads. The first failure stops them all. */
    private fun parallel(items: List<Int>, task: (Worker, Int) -> Unit) {
        val next = AtomicInteger(); val failure = AtomicReference<Throwable>()
        val largest = maxOf((0 until pieces).maxOfOrNull(::pieceSize) ?: 0, 1L shl 20).toInt()
        (1..minOf(workers, items.size)).map {
            Thread({
                try {
                    val w = Worker(largest)
                    while (failure.get() == null) { val n = next.getAndIncrement(); if (n >= items.size) break; stopIfCancelled(); task(w, items[n]) }
                } catch (e: Throwable) { failure.compareAndSet(null, e) }
            }, "install-$it").apply { start() }
        }.forEach { it.join() }
        failure.get()?.let { throw it }
    }

    private fun retrying(undo: () -> Unit, block: () -> Unit) {
        for (wait in retryDelays + 0L) try { return block() } catch (e: IOException) {
            undo(); stopIfCancelled()
            if (dir.usableSpace < 64L shl 20) throw UserError("Not enough storage", "Free up some space, then continue. Vessel keeps what it has already downloaded.", e)
            if (wait == 0L) throw UserError("Download stopped", "Check your internet connection, then continue. Vessel keeps what it has already downloaded.", e)
            val until = System.currentTimeMillis() + wait
            while (System.currentTimeMillis() < until) { stopIfCancelled(); Thread.sleep(100) }
        }
    }

    private fun piece(i: Int, w: Worker, count: (Int) -> Unit) {
        val runs = pieceRuns(i); val at = recipe.runAt[runs.first]; val size = pieceSize(i).toInt(); val sha = sha256()
        source.open(at, size.toLong()).use { s ->
            var n = 0
            while (n < size) { stopIfCancelled(); val r = s.read(w.packed, n, minOf(size - n, 256 shl 10)); if (r < 0) throw IOException("download ended early"); sha.update(w.packed, n, r); n += r; count(r) }
        }
        if (!sha.digest().contentEquals(recipe.pieceSums.copyOfRange(i * 32, i * 32 + 32))) throw IOException("piece $i is damaged")
        for (run in runs) {
            val n = decode(w.packed, (recipe.runAt[run] - at).toInt(), recipe.runSize[run].toInt(), w.block)
            if (n <= 0 || n % BLOCK != 0) throw IOException("run $run doesn't unpack")
            place(recipe.copies, run, w.block, disk); place(recipe.keeps, run, w.block, kept)
        }
    }

    private fun place(list: Recipe.Placement, run: Int, block: ByteBuffer, to: FileChannel) {
        for (c in list.of(run)) {
            val from = ((list.from[c] - recipe.runStart[run]) * BLOCK).toInt()
            block.clear(); block.position(from); block.limit(from + (list.size[c] * BLOCK).toInt())
            to.writeAll(block, list.to[c] * BLOCK)
        }
    }

    private fun member(m: Recipe.Member, w: Worker, count: (Int) -> Unit) {
        val sha = sha256(); val buf = w.packed; var at = 0L
        val counted = object : java.io.FilterInputStream(source.open(m.at, m.packed)) {
            override fun read(b: ByteArray, off: Int, len: Int) = super.read(b, off, len).also { if (it > 0) count(it) }
        }
        (if (m.deflated) InflaterInputStream(counted, Inflater(true), 64 shl 10) else counted).use { s ->
            while (at < m.size) {
                stopIfCancelled()
                val n = s.read(buf, 0, minOf(m.size - at, 256L shl 10).toInt()); if (n < 0) throw IOException("download ended early")
                sha.update(buf, 0, n); files.writeAll(ByteBuffer.wrap(buf, 0, n), m.pos + at); at += n
            }
        }
        if (sha.digest().joinToString("") { "%02x".format(it) } != m.sha256) throw IOException("${m.name} is damaged")
    }

    // --- unpack ----------------------------------------------------------------

    private fun unpack() {
        val steps = (recipe.nodeBlock.size + recipe.chunkAt.size + recipe.newBytes.size).toLong(); var at = 0L
        val step = { at++; if (at % 512 == 0L) { stopIfCancelled(); progress(Step.UNPACK, at, steps) } }
        progress(Step.UNPACK, 0, steps)
        tree(step); chunks(step); others(step)
        var p = 0
        for (i in recipe.editAt.indices) { val n = recipe.editSize[i].toInt(); disk.writeAll(ByteBuffer.wrap(recipe.editNew, p, n), recipe.editAt[i]); p += n }
        for (d in recipe.smallDisks) RandomAccessFile(File(dir, d.name), "rw").use { it.setLength(0); it.write(d.start); it.setLength(d.size) }
        File(dir, SystemImage.TICKET).writeBytes(recipe.ticket)
        for (m in recipe.members) if (m.save != null) File(dir, m.save).outputStream().channel.use { out -> var n = 0L; while (n < m.size) n += files.transferTo(m.pos + n, m.size - n, out) }
        progress(Step.UNPACK, steps, steps)
    }

    /** Packs Apple's own file system records, in order, into the nodes the installed volume uses. */
    private fun tree(step: () -> Unit) {
        val src = ByteBuffer.allocate(BLOCK).order(ByteOrder.LITTLE_ENDIAN); val out = ByteBuffer.allocate(BLOCK).order(ByteOrder.LITTLE_ENDIAN)
        val a = src.array(); val b = out.array()
        var node = -1; var records = 0; var record = 0; var toc = 0; var keys = 0
        fun next() { // steps to the next record, opening the next node when this one is finished
            record++
            while (record >= records) {
                src.clear(); kept.readAll(src, recipe.sourceNodes[++node] * BLOCK)
                records = src.getInt(36); record = 0; toc = 56 + u16(src, 40); keys = toc + u16(src, 42)
            }
        }
        for (i in recipe.nodeBlock.indices) {
            repeat(recipe.nodeSkip[i].toInt()) { next() }
            val n = recipe.nodeCount[i].toInt(); val table = (n + 7) / 8 * 64; val start = HEADER + table; var k = 0; var v = 0
            b.fill(0)
            for (r in 0 until n) {
                next()
                val e = toc + 8 * record; val kl = u16(src, e + 2); val vl = u16(src, e + 6); val ka = keys + u16(src, e); val va = BLOCK - u16(src, e + 4)
                v += vl
                System.arraycopy(a, ka, b, start + k, kl); System.arraycopy(a, va, b, BLOCK - v, vl)
                // A file's data moved together with everything else, by the same distance.
                if (a[ka + 7].toInt() and 0xf0 == 0x80) { val p = out.getLong(BLOCK - v + 8); if (p != 0L) out.putLong(BLOCK - v + 8, p + recipe.extentShift) }
                val t = HEADER + 8 * r; out.putShort(t, k.toShort()); out.putShort(t + 2, kl.toShort()); out.putShort(t + 4, v.toShort()); out.putShort(t + 6, vl.toShort())
                k += kl
            }
            out.putLong(8, recipe.nodeId[i]); out.putLong(16, recipe.treeXid); out.putInt(24, recipe.nodeType); out.putInt(28, recipe.nodeSubtype)
            out.putShort(32, 2); out.putInt(36, n); out.putShort(42, table.toShort()); out.putShort(44, k.toShort()); out.putShort(46, (BLOCK - start - k - v).toShort())
            out.putInt(48, 0xffff); out.putInt(52, 0xffff)
            out.putLong(0, checksum(out))
            out.clear(); disk.writeAll(out, recipe.nodeBlock[i] * BLOCK); step()
        }
    }

    /** The preinstalled apps, which Apple ships with each file compressed. */
    private fun chunks(step: () -> Unit) {
        var pending = ByteArray(0); var plain = ByteArray(1 shl 16); val inflater = Inflater()
        for (i in recipe.chunkAt.indices) {
            val packed = ByteArray(recipe.chunkSize[i].toInt()); kept.readAll(ByteBuffer.wrap(packed), recipe.chunkAt[i])
            pending = if (pending.isEmpty()) packed else pending + packed
            step()
            if (recipe.chunkKind[i] == 2L) continue // the rest of it is stored somewhere else
            val size = recipe.chunkLength[i].toInt()
            if (recipe.chunkKind[i] == 0L) plain = pending else {
                if (plain.size < size) plain = ByteArray(size)
                inflater.reset(); inflater.setInput(pending); var n = 0
                while (n < size) { val r = inflater.inflate(plain, n, size - n); if (r == 0) throw IOException("a packed file is damaged"); n += r }
            }
            disk.writeAll(ByteBuffer.wrap(plain, recipe.chunkFrom[i].toInt(), recipe.chunkTake[i].toInt()), recipe.chunkTo[i])
            pending = ByteArray(0)
        }
        inflater.end()
    }

    private fun others(step: () -> Unit) {
        val out = ByteBuffer.allocate(BLOCK); val buf = ByteArray(BLOCK); var block = 0; var fresh = 0
        fun put(b: ByteArray, from: Int, size: Int) {
            var p = from; val end = from + size
            while (p < end) {
                val n = minOf(end - p, out.remaining()); out.put(b, p, n); p += n
                if (!out.hasRemaining()) { out.flip(); disk.writeAll(out, recipe.otherBlocks[block++] * BLOCK); out.clear() }
            }
        }
        for (i in recipe.newBytes.indices) {
            val n = recipe.newBytes[i].toInt(); put(recipe.fresh, fresh, n); fresh += n
            var at = recipe.copyAt[i]; var left = recipe.copyBytes[i]
            val from = if (at >= ARCHIVE) files.also { at -= ARCHIVE } else kept
            while (left > 0) { val c = minOf(left, BLOCK.toLong()).toInt(); from.readAll(ByteBuffer.wrap(buf, 0, c), at); put(buf, 0, c); at += c; left -= c }
            step()
        }
    }

    // --- check -----------------------------------------------------------------

    private fun expected(region: Int) = recipe.regionSums.copyOfRange(region * 32, region * 32 + 32)

    /** Reads the finished disk back. Returns the regions that aren't as they should be. */
    private fun check(): List<Int> {
        val empty = sha256().run { val z = ByteArray(1 shl 20); repeat(recipe.region shr 20) { update(z) }; digest() }
        val used = (0 until recipe.regionSums.size / 32).filterNot { expected(it).contentEquals(empty) } // nothing was ever written to the rest
        val bad = java.util.Collections.synchronizedList(mutableListOf<Int>()); val read = AtomicLong(); val all = used.size.toLong() * recipe.region
        progress(Step.CHECK, 0, all)
        parallel(used) { w, region ->
            val sha = sha256(); var at = region.toLong() * recipe.region; val end = at + recipe.region
            while (at < end) { stopIfCancelled(); w.block.clear(); disk.readAll(w.block, at); w.block.flip(); at += w.block.remaining(); sha.update(w.block); progress(Step.CHECK, read.addAndGet(1L shl 20), all) }
            if (!sha.digest().contentEquals(expected(region))) bad += region
        }
        return bad
    }

    /** Marks everything that writes to these regions for another download. */
    private fun redo(bad: List<Int>) {
        val regions = bad.toHashSet(); val perRegion = recipe.region / BLOCK
        for (i in 0 until pieces) if (pieceRuns(i).any { run -> recipe.copies.of(run).any { c -> (recipe.copies.to[c] / perRegion).toInt() in regions || ((recipe.copies.to[c] + recipe.copies.size[c] - 1) / perRegion).toInt() in regions } || !recipe.keeps.of(run).isEmpty() }) mark(i, false)
        for (i in recipe.members.indices) mark(pieces + i, false)
    }

    private fun finish() {
        listOf(kept, files).forEach { it.close() }
        listOf(KEPT, FILES).forEach { File(dir, it).delete() }
        disk.force(true)
        SystemImage(dir).describe(recipe.info)
        done.delete()
    }

    private fun u16(b: ByteBuffer, at: Int) = b.getShort(at).toInt() and 0xffff

    /** Apple File System's block checksum: Fletcher's, over 32-bit words. */
    private fun checksum(b: ByteBuffer): Long {
        val m = 0xffffffffL; var x = 0L; var y = 0L
        for (i in 8 until BLOCK step 4) { x += b.getInt(i).toLong() and m; y += x }
        x %= m; y %= m
        val c1 = m - (x + y) % m; val c2 = m - (x + c1) % m
        return (c2 shl 32) or c1
    }

    private fun FileChannel.writeAll(b: ByteBuffer, at: Long) { var p = at; while (b.hasRemaining()) p += write(b, p) }
    private fun FileChannel.readAll(b: ByteBuffer, at: Long) { var p = at; while (b.hasRemaining()) { val n = read(b, p); if (n < 0) throw IOException("installer file is too short"); p += n } }

    companion object {
        /** Exists in the folder for as long as an installation is unfinished. */
        const val PROGRESS = "done.part"
        private const val KEPT = "kept.part"
        private const val FILES = "files.part"
        private const val BLOCK = 4096
        private const val HEADER = 56
        private const val ARCHIVE = 1L shl 40
    }
}
