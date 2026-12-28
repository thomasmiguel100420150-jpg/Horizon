package app.horizon.launcher.engine.rust

import com.google.gson.Gson
import java.security.MessageDigest
import java.util.Collections
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import okhttp3.OkHttpClient
import okio.Buffer
import org.junit.rules.ExternalResource

/** A release on the [FakeStarlingPage], with the content of its files. */
class PublishedRelease(
    val tag: String,
    val files: Map<String, ByteArray>,
    val isTest: Boolean = false,
    /** GitHub has the digests of newer files only. */
    val hasDigests: Boolean = true,
)

/** The project's page on GitHub. What it answers follows https://docs.github.com/rest/releases/releases#list-releases */
class FakeStarlingPage : ExternalResource() {
    private val server = MockWebServer()
    private val requests: MutableList<RecordedRequest> = Collections.synchronizedList(mutableListOf())

    /** The newest one comes first. */
    val releases = mutableListOf<PublishedRelease>()

    /** Something else that answers the requests whose path it is for, such as an error. */
    var broken: (path: String) -> MockResponse? = { null }

    val paths get() = synchronized(requests) { requests.map { it.url.encodedPath } }
    val downloads get() = paths.filter { it.startsWith("/files/") }

    internal fun releases(http: OkHttpClient) = StarlingReleases(http, server.url("/releases").toString())

    override fun before() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                requests += request
                val path = request.url.encodedPath
                broken(path)?.let { return it }
                if (path == "/releases") return MockResponse(body = Gson().toJson(releases.map(::describe)))
                val file = releases.firstNotNullOfOrNull { release ->
                    release.files.entries.firstOrNull { path == "/files/${release.tag}/${it.key}" }?.value
                }
                return if (file == null) MockResponse(404) else MockResponse.Builder().body(Buffer().write(file)).build()
            }
        }
        server.start()
    }

    override fun after() = server.close()

    private fun describe(release: PublishedRelease) = mapOf(
        "tag_name" to release.tag,
        "prerelease" to release.isTest,
        "draft" to false,
        "published_at" to "2026-12-20T10:00:00Z",
        "assets" to release.files.map { (name, content) ->
            mapOf(
                "name" to name,
                "size" to content.size,
                "digest" to if (release.hasDigests) "sha256:${sha256(content)}" else null,
                "browser_download_url" to server.url("/files/${release.tag}/$name").toString(),
            )
        },
    )

    private fun sha256(content: ByteArray) =
        MessageDigest.getInstance("SHA-256").digest(content).joinToString("") { "%02x".format(it) }
}
