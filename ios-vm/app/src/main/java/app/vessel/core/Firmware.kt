package app.vessel.core

import java.io.File
import java.io.IOException
import java.net.URL
import java.security.MessageDigest
import org.json.JSONObject

/** Where one iOS build can be downloaded from. */
data class FirmwareRef(val version: String, val build: String, val url: String)

object Firmware {
    const val DEVICE = "iPhone12,1"
    private const val BOARD = "n104ap"
    private const val CATALOG = "https://api.ipsw.me/v4/device/$DEVICE?type=ipsw"
    private val APPLE_HOSTS = setOf("updates.cdn-apple.com", "secure-appldnld.apple.com")

    /** Boot files, by the key Apple's BuildManifest uses, and the names we store them under. */
    private val PARTS = linkedMapOf("KernelCache" to KERNEL, "DeviceTree" to DEVICE_TREE, "StaticTrustCache" to TRUST_CACHE)
    const val KERNEL = "kernelcache"
    const val DEVICE_TREE = "devicetree"
    const val TRUST_CACHE = "trustcache"
    val FILES get() = PARTS.values.toList()

    /** Apple's restore environment: a small iOS that starts from memory. Only the "Test iOS" run uses it. */
    const val RESTORE_DISK = "ramdisk"
    private const val RESTORE_KEY = "RestoreRamDisk"
    val TEST_BUILD = FirmwareRef("14.0", "18A373", "https://updates.cdn-apple.com/2020SummerFCS/fullrestores/001-46828/6A00C15C-8AEB-490E-A468-04E28C68E7C9/iPhone11,8,iPhone12,1_14.0_18A373_Restore.ipsw")

    /** Only plain HTTPS to Apple's own download hosts is ever accepted. */
    fun requireApple(url: String): URL {
        val u = runCatching { URL(url) }.getOrNull()
        if (u == null || u.protocol != "https" || u.host.lowercase() !in APPLE_HOSTS || u.userInfo != null || u.port !in listOf(-1, 443))
            throw UserError("Untrusted download", "Vessel only downloads iOS files directly from Apple. This link points somewhere else.")
        return u
    }

    fun parseCatalog(json: String): List<FirmwareRef> {
        val list = JSONObject(json).getJSONArray("firmwares")
        return (0 until list.length()).map { list.getJSONObject(it) }
            .map { FirmwareRef(it.getString("version"), it.getString("buildid"), it.getString("url").replaceFirst("http://", "https://")) }
    }

    fun findBuild(build: String): FirmwareRef {
        val text = try {
            (URL(CATALOG).openConnection()).apply { connectTimeout = 20_000; readTimeout = 20_000 }.getInputStream()
                .use { it.readBytes().decodeToString() }
        } catch (e: IOException) {
            throw UserError("Can't look up iOS $build", "Check your internet connection and try again.", e)
        }
        return parseCatalog(text).firstOrNull { it.build == build }
            ?: throw UserError("iOS build not listed", "Build $build isn't in the public firmware list. Rebuild your system file with the boot files included.")
    }

    data class Part(val key: String, val path: String, val sha384: ByteArray?)

    /** Finds the boot files for the iPhone 11 in a BuildManifest. */
    @Suppress("UNCHECKED_CAST")
    fun partsFrom(manifest: Map<String, Any>, restoreDisk: Boolean = false): List<Part> {
        val identities = manifest["BuildIdentities"] as? List<Map<String, Any>> ?: emptyList()
        val id = identities.firstOrNull {
            val info = it["Info"] as? Map<String, Any>
            info?.get("DeviceClass") == BOARD && info["RestoreBehavior"] == "Erase"
        } ?: throw UserError("Wrong firmware", "This firmware isn't for the iPhone 11, which is the model Vessel emulates.")
        val m = id["Manifest"] as Map<String, Any>
        return (PARTS.keys + listOfNotNull(RESTORE_KEY.takeIf { restoreDisk })).map { key ->
            val part = m[key] as? Map<String, Any> ?: throw UserError("Unsupported iOS version", "This iOS version doesn't contain a $key file.")
            val path = (part["Info"] as? Map<String, Any>)?.get("Path") as? String ?: throw UserError("Damaged firmware", "$key has no path.")
            Part(key, path, part["Digest"] as? ByteArray)
        }
    }

    /** Fetches just the boot files. Each is checked against the hash in Apple's manifest before it is kept. */
    fun download(source: RangeSource, dest: File, expectBuild: String?, progress: (Long, Long) -> Unit, cancelled: () -> Boolean = { false }, restoreDisk: Boolean = false) {
        val zip = RemoteZip(source)
        val manifest = Plist.dict(zip.read("BuildManifest.plist"))
        val build = manifest["ProductBuildVersion"]
        if (expectBuild != null && build != expectBuild)
            throw UserError("Wrong firmware", "Expected iOS build $expectBuild but the download contains $build.")
        val parts = partsFrom(manifest, restoreDisk)
        val entries = parts.map { zip.entries[it.path] ?: throw UserError("Damaged firmware", "${it.path} is missing.") }
        val total = entries.sumOf { it.size }
        var done = 0L
        dest.mkdirs()
        parts.zip(entries).forEach { (part, entry) ->
            val sha = MessageDigest.getInstance("SHA-384")
            val name = PARTS[part.key] ?: RESTORE_DISK
            val tmp = File(dest, "$name.part")
            zip.open(entry).use { input ->
                tmp.outputStream().use { out ->
                    val buf = ByteArray(128 * 1024)
                    while (true) {
                        if (cancelled()) { tmp.delete(); throw InterruptedException() }
                        val n = input.read(buf); if (n < 0) break
                        out.write(buf, 0, n); sha.update(buf, 0, n); done += n; progress(done, total)
                    }
                }
            }
            if (part.sha384 == null || !sha.digest().contentEquals(part.sha384)) {
                tmp.delete()
                throw UserError("Download is damaged", "${part.key} doesn't match Apple's checksum. Try again.")
            }
            if (!tmp.renameTo(File(dest, name))) throw IOException("could not save ${part.key}")
        }
    }
}
