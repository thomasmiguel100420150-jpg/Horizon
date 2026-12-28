package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.IsoDates
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModFile
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModNeed
import app.horizon.launcher.engine.ModPage
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.ReleaseKind
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import okhttp3.HttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/** The API that is described at https://docs.curseforge.com. It only answers with a key. */
internal class CurseForge(
    private val http: OkHttpClient,
    private val address: HttpUrl,
    @Volatile var key: String?,
) : ModWebsite {
    override suspend fun search(query: String, target: ModTarget, start: Int): ModPage = get(
        "mods/search",
        "gameId" to MINECRAFT,
        "classId" to MODS,
        "searchFilter" to query,
        "gameVersion" to target.gameVersion,
        "modLoaderTypes" to target.loaders.map { it.number }.joinToString(",", "[", "]"),
        "sortField" to BY_POPULARITY,
        "sortOrder" to "desc",
        "index" to start,
        "pageSize" to PAGE_SIZE,
    ) { answer ->
        val next = start + PAGE_SIZE
        val total = answer.child("pagination")?.number("totalCount") ?: 0
        ModPage(answer.children("data").mapNotNull { it.toMod() }, next.takeIf { it < total && it + PAGE_SIZE <= SEARCH_LIMIT })
    }

    override suspend fun mods(ids: Collection<String>): List<Mod> {
        val body = JsonObject().apply { add("modIds", JsonArray().also { array -> ids.forEach { array.add(it.toLong()) } }) }
        val request = Request.Builder().url(address.newBuilder().addPathSegment("mods").build())
            .post(body.toString().toRequestBody("application/json".toMediaType()))
        return call(request) { answer -> answer.children("data").mapNotNull { it.toMod() } }
    }

    override suspend fun mod(id: String): Mod = get("mods/$id") { requireNotNull(it.child("data")?.toMod()) }

    /** The files of all mod loaders come together, so the first page can be without one that fits. */
    override suspend fun versions(id: String, target: ModTarget): List<ModVersion> {
        for (page in 0 until FILE_PAGES) {
            var isLast = false
            val versions = get(
                "mods/$id/files",
                "gameVersion" to target.gameVersion,
                "index" to page * PAGE_SIZE,
                "pageSize" to PAGE_SIZE,
            ) { answer ->
                val files = answer.children("data")
                isLast = files.size < PAGE_SIZE
                files.filter { it.fits(target) }.mapNotNull { it.toVersion() }
            }
            if (versions.isNotEmpty() || isLast) return versions.sortedByDescending { it.publishedAt }
        }
        return emptyList()
    }

    private fun JsonObject.fits(target: ModTarget): Boolean {
        val names = texts("gameVersions").map { it.lowercase() }
        val loaders = ModLoader.entries.filter { it.name.lowercase() in names }
        // Files from before there was a choice don't name a mod loader.
        return if (loaders.isEmpty()) ModLoader.Forge in target.loaders else loaders.any { it in target.loaders }
    }

    private fun JsonObject.toMod(): Mod? {
        val id = number("id") ?: return null
        val slug = text("slug")
        return Mod(
            id = ModId(ModSite.CurseForge, "$id"),
            name = text("name") ?: return null,
            summary = text("summary").orEmpty(),
            website = child("links")?.text("websiteUrl")?.takeIf { it.startsWith("https://") }
                ?: "https://www.curseforge.com/minecraft/mc-mods/${slug ?: id}",
            author = children("authors").firstOrNull()?.text("name"),
            iconUrl = child("logo")?.let { it.text("thumbnailUrl")?.ifEmpty { null } ?: it.text("url") },
            downloads = number("downloadCount"),
            pictures = children("screenshots").mapNotNull { it.text("url") },
        )
    }

    private fun JsonObject.toVersion(): ModVersion? {
        val id = number("id") ?: return null
        val fileName = text("fileName") ?: return null
        return ModVersion(
            id = "$id",
            name = text("displayName")?.ifEmpty { null } ?: fileName,
            kind = when (number("releaseType")) {
                2L -> ReleaseKind.Beta
                3L -> ReleaseKind.Alpha
                else -> ReleaseKind.Release
            },
            publishedAt = IsoDates.parse(text("fileDate")),
            file = ModFile(
                name = fileName,
                url = text("downloadUrl")?.ifEmpty { null },
                size = number("fileLength") ?: 0,
                sha1 = children("hashes").firstOrNull { it.number("algo") == SHA1 }?.text("value"),
            ),
            needs = children("dependencies").filter { it.number("relationType") == REQUIRED }
                .mapNotNull { need -> need.number("modId")?.let { ModNeed(ModId(ModSite.CurseForge, "$it")) } }
                .distinct(),
        )
    }

    private val ModLoader.number
        get() = when (this) {
            ModLoader.Forge -> 1
            ModLoader.Fabric -> 4
            ModLoader.Quilt -> 5
            ModLoader.NeoForge -> 6
            ModLoader.Vanilla, ModLoader.OptiFine -> 0 // Any
        }

    private suspend fun <T> get(path: String, vararg parameters: Pair<String, Any>, read: (JsonObject) -> T): T {
        val url = address.newBuilder().addPathSegments(path)
        parameters.forEach { (name, value) -> url.addQueryParameter(name, value.toString()) }
        return call(Request.Builder().url(url.build()), read)
    }

    private suspend fun <T> call(request: Request.Builder, read: (JsonObject) -> T): T {
        val key = key ?: throw ModSiteException(ModSiteProblem.KeyNeeded, "There is no key for CurseForge")
        return http.json(request.header("x-api-key", key).build(), ModSiteProblem.KeyRefused) { read(it.asJsonObject) }
    }

    private companion object {
        const val MINECRAFT = 432
        const val MODS = 6
        const val BY_POPULARITY = 2
        const val PAGE_SIZE = 50
        const val SEARCH_LIMIT = 10_000
        const val FILE_PAGES = 4
        const val SHA1 = 1L
        const val REQUIRED = 3L
    }
}
