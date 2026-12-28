package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModSite
import com.google.gson.GsonBuilder
import com.google.gson.JsonParser
import java.io.ByteArrayOutputStream
import java.security.MessageDigest
import java.util.Collections
import java.util.jar.JarOutputStream
import java.util.jar.Manifest
import java.util.zip.ZipEntry
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import okhttp3.OkHttpClient
import okio.Buffer
import org.junit.rules.ExternalResource

/** A mod on one of the [FakeModSites]. */
class Project(
    val id: String,
    val name: String,
    vararg versions: ProjectVersion,
    val author: String = "Quarry Works",
    val downloads: Long = 1000,
) {
    val versions = versions.toMutableList()
}

class ProjectVersion(
    val id: String,
    val file: ByteArray = jar("$id.txt" to id),
    val fileName: String = "mod-$id.jar",
    val loader: String = "fabric",
    val gameVersion: String = "1.21.4",
    val kind: Int = 1,
    val date: String = "2025-01-01T10:00:00.123456Z",
    /** The ids of other mods. */
    val needs: List<String> = emptyList(),
    /** Ids of versions of other mods, without the mod itself. Only Modrinth has these. */
    val needsVersions: List<String> = emptyList(),
    /** Some authors on CurseForge only allow downloads from the website. */
    val downloadAllowed: Boolean = true,
    val sha1: String? = sha1(file),
)

/**
 * Small versions of Modrinth and CurseForge. What they answer follows https://docs.modrinth.com and
 * https://docs.curseforge.com
 */
class FakeModSites : ExternalResource() {
    private val server = MockWebServer()
    private val json = GsonBuilder().serializeNulls().create()
    val requests: MutableList<RecordedRequest> = Collections.synchronizedList(mutableListOf())

    val modrinth = mutableListOf<Project>()
    val curseForge = mutableListOf<Project>()

    /** The only key that CurseForge knows. */
    val key = "right-key"

    /** Something else that answers the requests whose path it is for, such as an error. */
    var broken: (path: String) -> MockResponse? = { null }

    val downloads get() = paths("/files/").map { it.substringAfterLast('/') }

    fun paths(prefix: String) = synchronized(requests) { requests.map { it.url.encodedPath } }.filter { it.startsWith(prefix) }

    internal fun websites(http: OkHttpClient = modsHttpClient(), key: String? = this.key) =
        ModWebsites(http, key, modrinthAddress = server.url("/v2/"), curseForgeAddress = server.url("/v1/"))

    override fun before() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                requests += request
                val path = request.url.encodedPath
                return broken(path) ?: answer(path.removePrefix("/").split('/'), request)
            }
        }
        server.start()
    }

    override fun after() = server.close()

    private fun answer(path: List<String>, request: RecordedRequest): MockResponse = when (path.first()) {
        "v2" -> modrinth(path.drop(1), request)
        "v1" -> if (request.headers["x-api-key"] == key) curseForge(path.drop(1), request) else MockResponse(403)
        "files" -> version(path[1])?.let { MockResponse.Builder().body(Buffer().write(it.file)).build() }
        else -> null
    } ?: MockResponse(404, body = """{"error":"not_found"}""")

    private fun version(id: String) = (modrinth + curseForge).flatMap { it.versions }.firstOrNull { it.id == id }

    // Modrinth

    private fun modrinth(path: List<String>, request: RecordedRequest): MockResponse? = when {
        path == listOf("search") -> modrinthSearch(request)
        path == listOf("projects") -> ok(request.ids().mapNotNull { id -> modrinth.find { it.id == id }?.forModrinth() })
        path == listOf("versions") ->
            ok(modrinth.flatMap { mod -> mod.versions.filter { it.id in request.ids() }.map { it.forModrinth(mod) } })
        path.first() == "project" -> modrinth.find { it.id == path[1] }?.let { mod ->
            if (path.size == 2) ok(mod.forModrinth()) else ok(mod.versionsFor(request).map { it.forModrinth(mod) })
        }
        else -> null
    }

    private fun modrinthSearch(request: RecordedRequest): MockResponse {
        val facets = JsonParser.parseString(request.parameter("facets")).asJsonArray
            .map { group -> group.asJsonArray.map { it.asString } }
        check(listOf("project_type:mod") in facets)
        val found = modrinth.filter { mod ->
            mod.name.contains(request.parameter("query").orEmpty(), ignoreCase = true) &&
                facets.filterNot { "project_type:mod" in it }.all { group ->
                    mod.versions.any { "versions:${it.gameVersion}" in group || "categories:${it.loader}" in group }
                }
        }
        val page = found.drop(request.parameter("offset")!!.toInt()).take(request.parameter("limit")!!.toInt())
        return ok(mapOf("hits" to page.map { it.forModrinthSearch() }, "total_hits" to found.size))
    }

    private fun Project.versionsFor(request: RecordedRequest): List<ProjectVersion> {
        val loaders = JsonParser.parseString(request.parameter("loaders")).asJsonArray.map { it.asString }
        val games = JsonParser.parseString(request.parameter("game_versions")).asJsonArray.map { it.asString }
        return versions.filter { it.loader in loaders && it.gameVersion in games }
    }

    private fun Project.forModrinthSearch() = mapOf(
        "project_id" to id,
        "project_type" to "mod",
        "slug" to slug,
        "author" to author,
        "title" to name,
        "description" to "About $name",
        "icon_url" to picture,
        "downloads" to downloads,
        "gallery" to listOf(picture),
    )

    private fun Project.forModrinth() = mapOf(
        "id" to id,
        "slug" to slug,
        "title" to name,
        "description" to "About $name",
        "body" to "# $name",
        "icon_url" to picture,
        "downloads" to downloads,
        "gallery" to listOf(
            mapOf("url" to "$picture?second", "featured" to false, "title" to null),
            mapOf("url" to "$picture?first", "featured" to true, "title" to "The first one"),
        ),
    )

    private fun ProjectVersion.forModrinth(mod: Project) = mapOf(
        "id" to id,
        "project_id" to mod.id,
        "name" to "${mod.name} $id",
        "version_number" to id,
        "version_type" to listOf("release", "beta", "alpha")[kind - 1],
        "date_published" to date,
        "dependencies" to needs.map { need(project = it, version = null, "required") } +
            needsVersions.map { need(project = null, version = it, "required") } +
            need("anything", null, "optional") + need("anything", null, "incompatible") + need("anything", null, "embedded"),
        "files" to listOf(
            mapOf("filename" to "$id-sources.jar", "url" to address("sources"), "primary" to false, "size" to 1),
            mapOf(
                "filename" to fileName,
                "url" to address(id),
                "primary" to true,
                "size" to file.size,
                "hashes" to mapOf("sha512" to "0", "sha1" to sha1),
            ),
        ),
    )

    private fun need(project: String?, version: String?, type: String) =
        mapOf("project_id" to project, "version_id" to version, "file_name" to null, "dependency_type" to type)

    // CurseForge

    private fun curseForge(path: List<String>, request: RecordedRequest): MockResponse? {
        val mod = curseForge.find { it.id == path.getOrNull(1) }
        return when {
            path == listOf("mods") -> {
                val ids = JsonParser.parseString(request.body!!.utf8()).asJsonObject["modIds"].asJsonArray.map { it.asString }
                ok(mapOf("data" to curseForge.filter { it.id in ids }.map { it.forCurseForge() }))
            }
            path == listOf("mods", "search") -> curseForgeSearch(request)
            mod == null -> null
            path.size == 2 -> ok(mapOf("data" to mod.forCurseForge()))
            path[2] == "files" -> {
                val files = mod.versions.filter { it.gameVersion == request.parameter("gameVersion") }
                ok(files.page(request) { it.forCurseForge() })
            }
            else -> null
        }
    }

    private fun curseForgeSearch(request: RecordedRequest): MockResponse {
        check(request.parameter("gameId") == "432" && request.parameter("classId") == "6")
        val loaders = request.parameter("modLoaderTypes")!!.trim('[', ']').split(',').map { it.toInt() }
        val found = curseForge.filter { mod ->
            mod.name.contains(request.parameter("searchFilter").orEmpty(), ignoreCase = true) &&
                mod.versions.any { it.gameVersion == request.parameter("gameVersion") && LoaderNumbers[it.loader] in loaders }
        }
        return ok(found.page(request) { it.forCurseForge() })
    }

    private fun <T> List<T>.page(request: RecordedRequest, write: (T) -> Any): Map<String, Any> {
        val index = request.parameter("index")!!.toInt()
        val pageSize = request.parameter("pageSize")!!.toInt()
        val page = drop(index).take(pageSize)
        return mapOf(
            "data" to page.map(write),
            "pagination" to mapOf("index" to index, "pageSize" to pageSize, "resultCount" to page.size, "totalCount" to size),
        )
    }

    private fun Project.forCurseForge() = mapOf(
        "id" to id.toLong(),
        "name" to name,
        "slug" to slug,
        "links" to mapOf("websiteUrl" to "https://www.curseforge.com/minecraft/mc-mods/$slug", "wikiUrl" to null),
        "summary" to "About $name",
        "downloadCount" to downloads,
        "authors" to listOf(mapOf("id" to 1, "name" to author, "url" to "")),
        "logo" to mapOf("thumbnailUrl" to picture, "url" to "$picture?large"),
        "screenshots" to listOf(mapOf("title" to "", "url" to "$picture?first")),
    )

    private fun ProjectVersion.forCurseForge() = mapOf(
        "id" to id.toLong(),
        "displayName" to "Version $id",
        "fileName" to fileName,
        "releaseType" to kind,
        "fileDate" to date,
        "fileLength" to file.size,
        "downloadUrl" to if (downloadAllowed) address(id) else null,
        "gameVersions" to listOf("Client", loader.replaceFirstChar { it.uppercase() }, gameVersion),
        "hashes" to listOf(mapOf("value" to "0", "algo" to 2), mapOf("value" to sha1, "algo" to 1)),
        "dependencies" to needs.map { mapOf("modId" to it.toLong(), "relationType" to 3) } + mapOf("modId" to 1, "relationType" to 2),
    )

    private val Project.slug get() = name.lowercase().replace(' ', '-')

    private val picture get() = server.url("/picture.png").toString()

    private fun address(versionId: String) = server.url("/files/$versionId").toString()

    private fun ok(answer: Any) = MockResponse(body = json.toJson(answer))

    private fun RecordedRequest.parameter(name: String) = url.queryParameter(name)

    private fun RecordedRequest.ids() = JsonParser.parseString(parameter("ids")).asJsonArray.map { it.asString }

    private companion object {
        val LoaderNumbers = mapOf("forge" to 1, "fabric" to 4, "quilt" to 5, "neoforge" to 6)
    }
}

internal fun modrinth(id: String) = ModId(ModSite.Modrinth, id)

internal fun curseForge(id: String) = ModId(ModSite.CurseForge, id)

/** A .jar file with these texts in it. */
internal fun jar(vararg entries: Pair<String, String>, manifest: String? = null): ByteArray =
    jarOf(entries.associate { (path, text) -> path to text.toByteArray() }, manifest)

internal fun jarOf(entries: Map<String, ByteArray>, manifest: String? = null): ByteArray {
    val bytes = ByteArrayOutputStream()
    val jar = if (manifest == null) JarOutputStream(bytes) else JarOutputStream(bytes, Manifest(manifest.byteInputStream()))
    jar.use {
        for ((path, content) in entries) {
            it.putNextEntry(ZipEntry(path))
            it.write(content)
        }
    }
    return bytes.toByteArray()
}

/** The file of a mod for Fabric. */
internal fun fabricMod(id: String, name: String, version: String = "1.0"): ByteArray =
    jar("fabric.mod.json" to """{"schemaVersion":1,"id":"$id","version":"$version","name":"$name"}""")

internal fun sha1(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-1").digest(bytes).joinToString("") { "%02x".format(it) }
