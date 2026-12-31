package app.vessel.core

import java.io.ByteArrayOutputStream
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.security.MessageDigest
import java.util.Base64
import java.util.zip.CRC32
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import org.junit.Assert.*
import org.junit.Test

class CoreTest {
    private val tmp: File = Files.createTempDirectory("vessel").toFile().apply { deleteOnExit() }

    private fun zip(vararg files: Pair<String, ByteArray>, stored: Boolean = false) = ByteArrayOutputStream().also { o ->
        ZipOutputStream(o).use { z -> for ((n, b) in files) {
            val e = ZipEntry(n)
            if (stored) { e.method = ZipEntry.STORED; e.size = b.size.toLong(); e.crc = CRC32().apply { update(b) }.value }
            z.putNextEntry(e); z.write(b); z.closeEntry() } }
    }.toByteArray()

    private fun fails(title: String, block: () -> Unit) {
        try { block() } catch (e: UserError) { assertEquals(title, e.title); return }
        fail("expected: $title")
    }

    // --- firmware ---
    private fun manifest(parts: Map<String, ByteArray>, board: String = "n104ap", build: String = "18A373") = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>ProductBuildVersion</key><string>$build</string><key>BuildIdentities</key><array>
<dict><key>Info</key><dict><key>DeviceClass</key><string>n841ap</string><key>RestoreBehavior</key><string>Erase</string></dict><key>Manifest</key><dict/></dict>
<dict><key>Info</key><dict><key>DeviceClass</key><string>$board</string><key>RestoreBehavior</key><string>Erase</string></dict><key>Manifest</key><dict>
${parts.entries.joinToString("") { (k, v) -> "<key>$k</key><dict><key>Digest</key><data>${Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-384").digest(v))}</data><key>Info</key><dict><key>Path</key><string>f/$k</string></dict></dict>" }}
</dict></dict></array></dict></plist>""".toByteArray()

    private val parts = mapOf("KernelCache" to ByteArray(300_000) { (it * 7).toByte() }, "DeviceTree" to ByteArray(5000) { it.toByte() }, "StaticTrustCache" to ByteArray(9) { 3 })

    private fun serve(body: ByteArray, block: (URL) -> Unit): Long {
        val sent = java.util.concurrent.atomic.AtomicLong()
        val server = ServerSocket(0, 50, InetAddress.getLoopbackAddress())
        Thread {
            while (true) {
                val c = try { server.accept() } catch (e: java.io.IOException) { break }
                Thread {
                    runCatching { c.use {
                        val head = generateSequence { it.getInputStream().let { i -> buildString { while (true) { val ch = i.read(); if (ch < 0 || ch == 10) break; append(ch.toChar()) } } } }.takeWhile { l -> l.isNotBlank() }.toList()
                        val (x, y) = Regex("bytes=(\\d+)-(\\d+)").find(head.joinToString("\n"))!!.destructured
                        val from = x.toInt(); val end = minOf(y.toInt(), body.size - 1); sent.addAndGet(end - from + 1L)
                        it.getOutputStream().apply {
                            write("HTTP/1.1 206 Partial Content\r\nContent-Range: bytes $from-$end/${body.size}\r\nContent-Length: ${end - from + 1}\r\nConnection: close\r\n\r\n".toByteArray())
                            write(body, from, end - from + 1); flush()
                        }
                    } }
                }.start()
            }
        }.apply { isDaemon = true }.start()
        server.use { block(URL("http://127.0.0.1:${it.localPort}/fw.ipsw")) }
        return sent.get()
    }

    @Test fun downloadsOnlyBootFiles() {
        val filler = ByteArray(8_000_000).also { java.util.Random(1).nextBytes(it) }
        for (stored in listOf(true, false)) {
            val dest = File(tmp, "fw$stored"); var last = 0L to 1L
            val body = zip("rootfs.dmg" to filler, "BuildManifest.plist" to manifest(parts), *parts.map { "f/${it.key}" to it.value }.toTypedArray(), stored = stored)
            val sent = serve(body) { Firmware.download(HttpRangeSource(it), dest, "18A373", { d, t -> last = d to t }) }
            assertArrayEquals(parts["KernelCache"], File(dest, Firmware.KERNEL).readBytes())
            assertArrayEquals(parts["StaticTrustCache"], File(dest, Firmware.TRUST_CACHE).readBytes())
            assertEquals(last.second, last.first)
            assertTrue("sent $sent bytes", sent < 1_000_000)
        }
    }

    @Test fun rejectsTamperedFirmware() {
        val bad = zip("BuildManifest.plist" to manifest(parts), "f/KernelCache" to ByteArray(10), "f/DeviceTree" to parts["DeviceTree"]!!, "f/StaticTrustCache" to parts["StaticTrustCache"]!!)
        val dest = File(tmp, "bad")
        serve(bad) { u -> fails("Download is damaged") { Firmware.download(HttpRangeSource(u), dest, null, { _, _ -> }) } }
        assertFalse(File(dest, Firmware.KERNEL).exists())
    }

    @Test fun rejectsOtherDevicesAndBuilds() {
        fails("Wrong firmware") { Firmware.partsFrom(Plist.dict(manifest(parts, board = "d331ap"))) }
        serve(zip("BuildManifest.plist" to manifest(parts))) { u -> fails("Wrong firmware") { Firmware.download(HttpRangeSource(u), File(tmp, "x"), "18B92", { _, _ -> }) } }
    }

    @Test fun onlyAppleHosts() {
        assertEquals("updates.cdn-apple.com", Firmware.requireApple("https://updates.cdn-apple.com/a.ipsw").host)
        for (u in listOf("http://updates.cdn-apple.com/a", "https://updates.cdn-apple.com.evil.example/a", "https://x@updates.cdn-apple.com/a", "https://updates.cdn-apple.com:8443/a", "nonsense"))
            fails("Untrusted download") { Firmware.requireApple(u) }
    }

    @Test fun readsZip64() {
        // Same archive, with the entry's real numbers moved into a Zip64 extra field and Zip64 end records, as in >4 GB IPSWs.
        val data = "hello zip64".toByteArray(); val name = "a.bin".toByteArray()
        val b = ByteBuffer.allocate(1000).order(ByteOrder.LITTLE_ENDIAN)
        b.putInt(0x04034b50).putShort(45).putShort(0).putShort(0).putInt(0).putInt(0).putInt(-1).putInt(-1).putShort(name.size.toShort()).putShort(0).put(name).put(data)
        val dir = b.position()
        b.putInt(0x02014b50).putShort(45).putShort(45).putShort(0).putShort(0).putInt(0).putInt(0).putInt(-1).putInt(-1).putShort(name.size.toShort()).putShort(28).putShort(0).putShort(0).putShort(0).putInt(0).putInt(-1).put(name)
        b.putShort(1).putShort(24).putLong(data.size.toLong()).putLong(data.size.toLong()).putLong(0)
        val end = b.position(); val size = end - dir
        b.putInt(0x06064b50).putLong(44).putShort(45).putShort(45).putInt(0).putInt(0).putLong(1).putLong(1).putLong(size.toLong()).putLong(dir.toLong())
        b.putInt(0x07064b50).putInt(0).putLong(end.toLong()).putInt(1)
        b.putInt(0x06054b50).putShort(0).putShort(0).putShort(-1).putShort(-1).putInt(-1).putInt(-1).putShort(0)
        val all = b.array().copyOf(b.position())
        val src = object : RangeSource { override val size = all.size.toLong(); override fun open(start: Long, length: Long) = all.copyOfRange(start.toInt(), (start + length).toInt()).inputStream() }
        assertArrayEquals(data, RemoteZip(src).read("a.bin"))
    }

    // --- IPA ---
    private fun macho(cpu: Int = 0x0100000C, crypt: Int = 0, platform: Int = 2) = ByteBuffer.allocate(4096).order(ByteOrder.LITTLE_ENDIAN).apply {
        putInt(0xFEEDFACF.toInt()).putInt(cpu).putInt(0).putInt(2).putInt(2).putInt(48).putInt(0).putInt(0)
        putInt(0x32).putInt(24).putInt(platform).putInt(0).putInt(0).putInt(0)
        putInt(0x2C).putInt(24).putInt(0).putInt(0).putInt(crypt).putInt(0)
    }.array()

    private fun ipa(exe: ByteArray, plist: ByteArray = """<plist><dict><key>CFBundleExecutable</key><string>Demo</string><key>CFBundleIdentifier</key><string>com.example.demo</string><key>CFBundleDisplayName</key><string>Demo App</string><key>MinimumOSVersion</key><string>13.0</string></dict></plist>""".toByteArray()) =
        File.createTempFile("app", ".ipa", tmp).apply { writeBytes(zip("Payload/Demo.app/Info.plist" to plist, "Payload/Demo.app/Demo" to exe)) }

    @Test fun acceptsUnencryptedApp() {
        val i = Ipa.inspect(ipa(macho()))
        assertEquals("Demo App", i.name); assertEquals("com.example.demo", i.bundleId)
        Ipa.requireSupports(i, "14.0")
        fails("Demo App needs iOS 13.0") { Ipa.requireSupports(i, "12.4") }
    }

    @Test fun explainsUnusableApps() {
        fails("This app is encrypted") { Ipa.inspect(ipa(macho(crypt = 1))) }
        fails("This is a simulator build") { Ipa.inspect(ipa(macho(platform = 7))) }
        fails("This app is too old") { Ipa.inspect(ipa(ByteBuffer.allocate(64).order(ByteOrder.LITTLE_ENDIAN).putInt(0xFEEDFACE.toInt()).array())) }
        fails("Not an iOS app") { Ipa.inspect(File(tmp, "x.ipa").apply { writeText("hello") }) }
        fails("Not an iOS app") { Ipa.inspect(File(tmp, "y.ipa").apply { writeBytes(zip("readme" to ByteArray(3))) }) }
    }

    @Test fun findsEncryptedSliceInFatBinary() {
        val fat = ByteBuffer.allocate(4096 + 4096).apply { putInt(0xCAFEBABE.toInt()).putInt(1).putInt(0x0100000C).putInt(0).putInt(4096).putInt(4096).putInt(12); position(4096); put(macho(crypt = 1)) }.array()
        assertEquals(Ipa.Slice.ENCRYPTED, Ipa.check(fat))
    }

    @Test fun readsBinaryPlist() {
        // {"a": "hi", "n": 513} written by hand
        val b = "bplist00".toByteArray() + byteArrayOf(0xD2.toByte(), 1, 2, 3, 4, 0x51, 'a'.code.toByte(), 0x51, 'n'.code.toByte(), 0x52, 'h'.code.toByte(), 'i'.code.toByte(), 0x11, 2, 1) +
            byteArrayOf(8, 13, 15, 17, 20) + ByteArray(6) + byteArrayOf(1, 1) + ByteBuffer.allocate(24).putLong(5).putLong(0).putLong(23).array()
        assertEquals(mapOf("a" to "hi", "n" to 513L), Plist.dict(b))
    }

    // --- system file ---
    private fun system(vararg extra: Pair<String, ByteArray>, skip: String? = null, version: String = "14.0") = zip(
        *(listOf("vessel.json" to """{"version":"$version","build":"18A373"}""".toByteArray(), "root.raw" to ByteArray(3 shl 20).also { it[2 shl 20] = 5 }) +
            SystemImage.DISKS.map { it to ByteArray(4096) } + extra).filter { it.first != skip }.toTypedArray())

    private fun import(b: ByteArray, name: String = "iphone", free: Long = 100L shl 30) = SystemImage.import(b.inputStream(), File(tmp, name), { free }, {})

    @Test fun importsSystem() {
        val s = import(system("../../evil" to ByteArray(1)))
        assertTrue(s.isInstalled); assertFalse(s.hasBootFiles)
        assertEquals(3L shl 20, s.root!!.length()); assertEquals(5, s.root!!.readBytes()[2 shl 20].toInt())
        assertFalse(File(tmp.parentFile, "evil").exists())
    }

    @Test fun badImportKeepsTheOldSystem() {
        val s = import(system(), "keep")
        fails("System file is incomplete") { import(system(skip = "nvram"), "keep") }
        fails("System file is incomplete") { import(system("sep-rom" to ByteArray(1)), "keep") }
        fails("iOS 17.0 isn't supported") { import(system(version = "17.0"), "keep") }
        fails("Not enough storage") { import(system(), "keep", free = 1) }
        assertTrue(s.isInstalled)
    }

    // --- device ---
    private val good = DeviceFacts(listOf("arm64-v8a"), 36, 12L shl 30, 100L shl 30, 8, true, null, "Adreno (TM) 750")
    @Test fun judgesDevices() {
        assertTrue(DeviceCheck.evaluate(good).supported)
        assertTrue(DeviceCheck.evaluate(good.copy(glRenderer = null)).supported) // software drawing is a fallback, not a blocker
        for (bad in listOf(good.copy(abis = listOf("x86_64")), good.copy(ramBytes = 3L shl 30), good.copy(freeBytes = 1L shl 30), good.copy(engineRuns = false)))
            assertFalse(DeviceCheck.evaluate(bad).supported)
        // A big installed system must not lock its owner out at the next launch.
        assertTrue(DeviceCheck.evaluate(good.copy(freeBytes = 5L shl 30, installed = true)).supported)
        assertFalse(DeviceCheck.isHardwareGl("Android Emulator OpenGL ES Translator (Google SwiftShader)"))
        assertEquals(4096, DeviceCheck.guestRamMb(12L shl 30))
    }
}
