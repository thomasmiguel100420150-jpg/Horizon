package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.IsoDates
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModFile
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModNeed
import app.horizon.launcher.engine.ModPage
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.ReleaseKind
import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request

/** The API that is described at https://docs.modrinth.com */
internal class Modrinth(private val http: OkHttpClient, private val address: HttpUrl) : ModWebsite {
    override suspend fun search(query: String, target: ModTarget, start: Int): ModPage {
        // Every group has to match, with any of its entries.
        val filters = listOf(
            listOf("project_type:mod"),
            listOf("versions:${target.gameVersion}"),
            target.loaderNames.map { "categories:$it" },
        )
        return get(
            "search",
            "query" to query,
            "facets" to JsonArray().also { all -> filters.forEach { all.add(it.toJson()) } },
            "index" to if (query.isEmpty()) "downloads" else "relevance",
            "offset" to start,
            "limit" to PAGE_SIZE,
        ) { answer ->
            val page = answer.asJsonObject
            val mods = page.children("hits").mapNotNull { it.toMod(idField = "project_id", pictures = it.texts("gallery")) }
            val next = start + PAGE_SIZE
            ModPage(mods, next.takeIf { it < (page.number("total_hits") ?: 0) })
        }
    }

    override suspend fun mods(ids: Collection<String>): List<Mod> =
        get("projects", "ids" to ids.toJson()) { answer -> answer.asJsonArray.mapNotNull { it.asJsonObject.toProject() } }

    override suspend fun mod(id: String): Mod = get("project/$id") { requireNotNull(it.asJsonObject.toProject()) }

    override suspend fun versions(id: String, target: ModTarget): List<ModVersion> {
        val versions = get(
            "project/$id/version",
            "loaders" to target.loaderNames.toJson(),
            "game_versions" to listOf(target.gameVersion).toJson(),
        ) { answer -> answer.asJsonArray.map { it.asJsonObject } }
        val owners = ownersOf(versions.flatMap { it.needed() }.filter { it.text("project_id") == null })
        return versions.mapNotNull { it.toVersion(owners) }.sortedByDescending { it.publishedAt }
    }

    /** Some versions only say which version of another mod they need, but not which mod that is. */
    private suspend fun ownersOf(needs: List<JsonObject>): Map<String, String> {
        val versionIds = needs.mapNotNull { it.text("version_id") }.distinct()
        if (versionIds.isEmpty()) return emptyMap()
        return get("versions", "ids" to versionIds.toJson()) { answer ->
            answer.asJsonArray.map { it.asJsonObject }.associate { it.text("id").orEmpty() to it.text("project_id").orEmpty() }
        }
    }

    private fun JsonObject.toProject(): Mod? = toMod(
        idField = "id",
        pictures = children("gallery").sortedByDescending { it.flag("featured") }.mapNotNull { it.text("url") },
    )

    private fun JsonObject.toMod(idField: String, pictures: List<String>): Mod? {
        val id = text(idField) ?: return null
        return Mod(
            id = ModId(ModSite.Modrinth, id),
            name = text("title") ?: return null,
            summary = text("description").orEmpty(),
            website = "https://modrinth.com/mod/${text("slug") ?: id}",
            author = text("author"),
            iconUrl = text("icon_url")?.ifEmpty { null },
            downloads = number("downloads"),
            pictures = pictures,
        )
    }

    private fun JsonObject.toVersion(owners: Map<String, String>): ModVersion? {
        val files = children("files")
        val file = files.firstOrNull { it.flag("primary") } ?: files.firstOrNull() ?: return null
        return ModVersion(
            id = text("id") ?: return null,
            name = text("version_number") ?: text("name").orEmpty(),
            kind = when (text("version_type")) {
                "beta" -> ReleaseKind.Beta
                "alpha" -> ReleaseKind.Alpha
                else -> ReleaseKind.Release
            },
            publishedAt = IsoDates.parse(text("date_published")),
            file = ModFile(
                name = file.text("filename") ?: return null,
                url = file.text("url") ?: return null,
                size = file.number("size") ?: 0,
                sha1 = file.child("hashes")?.text("sha1"),
            ),
            needs = needed().mapNotNull { need ->
                val versionId = need.text("version_id")
                val project = need.text("project_id") ?: owners[versionId]
                project?.let { ModNeed(ModId(ModSite.Modrinth, it), versionId) }
            }.distinctBy { it.mod },
        )
    }

    private fun JsonObject.needed() = children("dependencies").filter { it.text("dependency_type") == "required" }

    private val ModTarget.loaderNames get() = loaders.map { it.name.lowercase() }

    private suspend fun <T> get(path: String, vararg parameters: Pair<String, Any>, read: (JsonElement) -> T): T {
        val url = address.newBuilder().addPathSegments(path)
        parameters.forEach { (name, value) -> url.addQueryParameter(name, value.toString()) }
        return http.json(Request.Builder().url(url.build()).build(), read = read)
    }

    private fun Collection<String>.toJson() = JsonArray().also { array -> forEach { array.add(it) } }

    private companion object {
        const val PAGE_SIZE = 30
    }
}
