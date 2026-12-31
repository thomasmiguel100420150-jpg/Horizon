package app.vessel.core

import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.ZipException
import java.util.zip.ZipFile

data class IpaInfo(val name: String, val bundleId: String, val version: String, val minimumOs: String?)

/** Checks a shared file before the VM ever sees it, so mistakes get a clear message. */
object Ipa {
    fun inspect(file: File): IpaInfo {
        val zip = try { ZipFile(file) } catch (e: ZipException) {
            throw UserError("Not an iOS app", "This file isn't an IPA. Share a file that ends in .ipa.", e)
        }
        zip.use { z ->
            val root = Regex("^Payload/[^/]+\\.app/Info\\.plist$")
            val plistEntry = z.entries().asSequence().firstOrNull { root.matches(it.name) }
                ?: throw UserError("Not an iOS app", "This archive doesn't contain an iOS app.")
            if (plistEntry.size > 8 shl 20) throw UserError("Damaged app", "Its Info.plist is unreasonably large.")
            val info = try { Plist.dict(z.getInputStream(plistEntry).use { it.readBytes() }) } catch (e: RuntimeException) {
                throw UserError("Damaged app", "Its Info.plist can't be read.", e)
            }
            val exe = info["CFBundleExecutable"] as? String ?: throw UserError("Damaged app", "It doesn't name an executable.")
            val bin = z.getEntry(plistEntry.name.removeSuffix("Info.plist") + exe) ?: throw UserError("Damaged app", "Its executable is missing.")
            val head = z.getInputStream(bin).use { s -> readSome(s, 4 shl 20) }
            when (check(head)) {
                Slice.ENCRYPTED -> throw UserError("This app is encrypted", "It came from the App Store and is locked to the account that bought it. Vessel can only install unencrypted IPAs, such as ones you build yourself.")
                Slice.NOT_64BIT -> throw UserError("This app is too old", "It only contains 32-bit code, which iOS 11 and later can't run.")
                Slice.SIMULATOR -> throw UserError("This is a simulator build", "Build it for a real device (arm64 iOS) instead of the Simulator.")
                Slice.OK -> Unit
            }
            return IpaInfo(
                (info["CFBundleDisplayName"] ?: info["CFBundleName"] ?: exe).toString(),
                info["CFBundleIdentifier"]?.toString() ?: throw UserError("Damaged app", "It has no bundle identifier."),
                (info["CFBundleShortVersionString"] ?: info["CFBundleVersion"] ?: "?").toString(),
                info["MinimumOSVersion"]?.toString(),
            )
        }
    }

    fun requireSupports(info: IpaInfo, ios: String) {
        val need = info.minimumOs ?: return
        if (compareVersions(need, ios) > 0) throw UserError("${info.name} needs iOS $need", "Your virtual iPhone runs iOS $ios, so this app won't open.")
    }

    fun compareVersions(a: String, b: String): Int {
        val x = a.split('.').map { it.toIntOrNull() ?: 0 }; val y = b.split('.').map { it.toIntOrNull() ?: 0 }
        for (i in 0 until maxOf(x.size, y.size)) { val c = x.getOrElse(i) { 0 }.compareTo(y.getOrElse(i) { 0 }); if (c != 0) return c }
        return 0
    }

    private fun readSome(s: java.io.InputStream, max: Int): ByteArray {
        val buf = ByteArray(max); var n = 0
        while (n < max) { val r = s.read(buf, n, max - n); if (r < 0) break; n += r }
        return buf.copyOf(n)
    }

    enum class Slice { OK, ENCRYPTED, NOT_64BIT, SIMULATOR }

    /** Looks at the arm64 slice of a Mach-O file. A slice beyond the bytes we read is let through; iOS checks it again. */
    fun check(b: ByteArray): Slice {
        if (b.size < 32) throw UserError("Damaged app", "Its executable is empty.")
        val be = ByteBuffer.wrap(b)
        if (be.getInt(0) == 0xCAFEBABE.toInt()) {
            for (i in 0 until be.getInt(4).coerceIn(0, 16)) {
                val at = 8 + i * 20
                if (at + 20 > b.size) break
                if (be.getInt(at) == ARM64) { val off = be.getInt(at + 8); return if (off < 0 || off + 32 > b.size) Slice.OK else thin(b, off) }
            }
            return Slice.NOT_64BIT
        }
        return thin(b, 0)
    }

    private const val ARM64 = 0x0100000C

    private fun thin(b: ByteArray, base: Int): Slice {
        val m = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN)
        when (m.getInt(base)) {
            0xFEEDFACF.toInt() -> Unit
            0xFEEDFACE.toInt() -> return Slice.NOT_64BIT
            else -> throw UserError("Damaged app", "Its executable isn't in a format iOS can run.")
        }
        if (m.getInt(base + 4) != ARM64) return Slice.SIMULATOR
        var p = base + 32
        repeat(m.getInt(base + 16).coerceIn(0, 4096)) {
            if (p + 24 > b.size) return Slice.OK
            val size = m.getInt(p + 4)
            if (size < 8) throw UserError("Damaged app", "Its executable has invalid load commands.")
            when (m.getInt(p)) {
                0x2C -> if (m.getInt(p + 16) != 0) return Slice.ENCRYPTED // LC_ENCRYPTION_INFO_64.cryptid
                0x32 -> if (m.getInt(p + 8) == 7) return Slice.SIMULATOR // LC_BUILD_VERSION platform
            }
            p += size
        }
        return Slice.OK
    }
}
