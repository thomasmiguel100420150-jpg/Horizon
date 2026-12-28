package app.horizon.launcher.engine.rust

import app.horizon.launcher.engine.IsoDates
import app.horizon.launcher.engine.mods.children
import app.horizon.launcher.engine.mods.flag
import app.horizon.launcher.engine.mods.json
import app.horizon.launcher.engine.mods.number
import app.horizon.launcher.engine.mods.text
import com.google.gson.JsonObject
import java.util.Locale
import okhttp3.OkHttpClient
import okhttp3.Request

/** A version of Starling, with the one of its files that fits this device. */
internal data class StarlingRelease(val version: String, val publishedAt: Long?, val file: ApkFile) {
    data class ApkFile(val name: String, val url: String, val size: Long, val sha256: String?)
}

/** What the project has published on GitHub. */
internal class StarlingReleases(
    private val http: OkHttpClient,
    private val address: String = "https://api.github.com/repos/starling-client/starling/releases",
) {
    /**
     * The newest version for one of [abis], which start with the best one. Versions for testing only count when there
     * are no others. Null when there is nothing for this device.
     *
     * @throws app.horizon.launcher.engine.ModSiteException when the website doesn't help
     */
    suspend fun newest(abis: List<String>): StarlingRelease? {
        // Not just the latest one: for a while after it was published it can be without files.
        val request = Request.Builder().url("$address?per_page=10").header("Accept", "application/vnd.github+json").build()
        return http.json(request) { answer ->
            val releases = answer.asJsonArray.map { it.asJsonObject }
            val (tests, finished) = releases.partition { it.flag("prerelease") }
            (finished + tests).firstNotNullOfOrNull { release(it, abis) }
        }
    }

    private fun release(json: JsonObject, abis: List<String>): StarlingRelease? {
        val file = bestFile(json.children("assets").mapNotNull(::apk), abis) ?: return null
        val version = json.text("tag_name")?.removePrefix("v") ?: return null
        return StarlingRelease(version, IsoDates.parse(json.text("published_at")), file)
    }

    private fun apk(json: JsonObject): StarlingRelease.ApkFile? {
        val name = json.text("name")?.takeIf { it.endsWith(".apk", ignoreCase = true) } ?: return null
        val url = json.text("browser_download_url") ?: return null
        val sha256 = json.text("digest")?.takeIf { it.startsWith(SHA256) }?.removePrefix(SHA256)
        return StarlingRelease.ApkFile(name, url, json.number("size") ?: 0, sha256)
    }

    /** A file for the best of [abis], then one for every device, and then one for the older abis. */
    private fun bestFile(files: List<StarlingRelease.ApkFile>, abis: List<String>): StarlingRelease.ApkFile? {
        val byAbi = files.groupBy { abiOf(it.name) }
        val order = listOf(abis.firstOrNull(), null) + abis.drop(1)
        return order.firstNotNullOfOrNull { byAbi[it]?.first() }
    }

    /** Null for a file that says nothing about it, which is one for every device. */
    private fun abiOf(fileName: String): String? {
        val name = fileName.lowercase(Locale.ROOT)
        return ABI_NAMES.firstOrNull { (_, words) -> words.any { it in name } }?.first
    }

    private companion object {
        const val SHA256 = "sha256:"

        /** The words for each abi. "x86" comes last, because it is also in the name of the other one. */
        val ABI_NAMES = listOf(
            "arm64-v8a" to listOf("arm64", "aarch64", "armv8", "v8a"),
            "armeabi-v7a" to listOf("armeabi", "armv7", "arm32", "v7a"),
            "x86_64" to listOf("x86_64", "x86-64", "x64"),
            "x86" to listOf("x86", "i686"),
        )
    }
}
