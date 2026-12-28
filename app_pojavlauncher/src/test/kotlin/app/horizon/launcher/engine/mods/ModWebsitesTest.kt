package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModNeed
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ReleaseKind
import app.horizon.launcher.engine.best
import com.google.common.truth.Truth.assertThat
import com.google.common.truth.Truth.assertWithMessage
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import mockwebserver3.MockResponse
import mockwebserver3.SocketEffect
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test

class ModWebsitesTest {
    @get:Rule
    val sites = FakeModSites()
    private val websites by lazy { sites.websites() }

    @Test
    fun `finds mods on Modrinth, page by page`() = test {
        repeat(65) { sites.modrinth += Project("id$it", "Lantern $it", ProjectVersion("v$it")) }
        sites.modrinth += Project("other", "Something else", ProjectVersion("o"))
        sites.modrinth += Project("forge", "Lantern for Forge", ProjectVersion("f", loader = "forge"))
        sites.modrinth += Project("old", "Lantern of the past", ProjectVersion("p", gameVersion = "1.16.5"))

        val first = websites.search(ModSite.Modrinth, "lantern", Fabric)
        assertThat(first.mods).hasSize(30)
        assertThat(first.mods.first()).isEqualTo(
            Mod(
                id = modrinth("id0"),
                name = "Lantern 0",
                summary = "About Lantern 0",
                website = "https://modrinth.com/mod/lantern-0",
                author = "Quarry Works",
                iconUrl = first.mods.first().iconUrl,
                downloads = 1000,
                pictures = first.mods.first().pictures,
            ),
        )
        val second = websites.search(ModSite.Modrinth, "lantern", Fabric, first.next!!)
        val third = websites.search(ModSite.Modrinth, "lantern", Fabric, second.next!!)
        assertThat(third.next).isNull()
        assertThat((first.mods + second.mods + third.mods).map { it.name }).isEqualTo(List(65) { "Lantern $it" })
    }

    @Test
    fun `finds mods on CurseForge, page by page`() = test {
        repeat(120) { sites.curseForge += Project("${1000 + it}", "Lantern $it", ProjectVersion("$it")) }
        sites.curseForge += Project("1", "Lantern for Forge", ProjectVersion("1", loader = "forge"))

        val first = websites.search(ModSite.CurseForge, "", Fabric)
        val second = websites.search(ModSite.CurseForge, "", Fabric, first.next!!)
        val third = websites.search(ModSite.CurseForge, "", Fabric, second.next!!)
        assertThat(third.next).isNull()
        assertThat((first.mods + second.mods + third.mods).map { it.name }).isEqualTo(List(120) { "Lantern $it" })
        val mod = first.mods.first()
        assertThat(mod.id).isEqualTo(curseForge("1000"))
        assertThat(mod.website).isEqualTo("https://www.curseforge.com/minecraft/mc-mods/lantern-0")
        assertThat(mod.author).isEqualTo("Quarry Works")
        assertThat(mod.downloads).isEqualTo(1000)
        assertThat(mod.pictures).hasSize(1)
    }

    @Test
    fun `without a search the most popular mods come first`() = test {
        websites.search(ModSite.Modrinth, "", Fabric)
        websites.search(ModSite.Modrinth, "map", Fabric)
        assertThat(sites.requests.map { it.url.queryParameter("index") }).containsExactly("downloads", "relevance").inOrder()
    }

    @Test
    fun `the websites only learn the name and the version of the app`() = test {
        websites.search(ModSite.Modrinth, "", Fabric)
        websites.search(ModSite.CurseForge, "", Fabric)
        for (request in sites.requests) {
            assertThat(request.headers["User-Agent"]).matches("ZalithLauncher2/[0-9.]+")
            assertThat(request.headers.names())
                .containsNoneOf("Cookie", "Authorization", "Referer", "From")
        }
        assertThat(sites.requests.first().headers["x-api-key"]).isNull()
    }

    @Test
    fun `mods for Fabric are also for Quilt, but not the other way round`() = test {
        for (site in ModSite.entries) {
            val projects = if (site == ModSite.Modrinth) sites.modrinth else sites.curseForge
            projects += Project("1", "Only Quilt", ProjectVersion("1", loader = "quilt"))
            projects += Project("2", "Only Fabric", ProjectVersion("2", loader = "fabric"))
            projects += Project("3", "Only NeoForge", ProjectVersion("3", loader = "neoforge"))
            val quilt = ModTarget("1.21.4", ModLoader.Quilt)
            assertThat(websites.search(site, "", quilt).mods.map { it.name }).containsExactly("Only Quilt", "Only Fabric")
            assertThat(websites.search(site, "", Fabric).mods.map { it.name }).containsExactly("Only Fabric")
        }
    }

    @Test
    fun `the first NeoForge runs mods for Forge`() {
        assertThat(ModTarget("1.20.1", ModLoader.NeoForge).loaders).containsExactly(ModLoader.NeoForge, ModLoader.Forge)
        assertThat(ModTarget("1.21.1", ModLoader.NeoForge).loaders).containsExactly(ModLoader.NeoForge)
    }

    @Test
    fun `knows everything about a mod on Modrinth`() = test {
        sites.modrinth += Project("library", "Copper Library", ProjectVersion("lib1"), ProjectVersion("lib2"))
        sites.modrinth += Project("api", "Tin API", ProjectVersion("api1"))
        sites.modrinth += Project(
            "map", "Trail Map",
            ProjectVersion("1.0", date = "2024-01-01T00:00:00Z"),
            ProjectVersion(
                "2.0-beta", date = "2025-03-01T00:00:00Z", kind = 2, needs = listOf("api"), needsVersions = listOf("lib1", "gone"),
            ),
            ProjectVersion("1.1", date = "2024-06-01T00:00:00Z", needs = listOf("api", "was-deleted"), fileName = "trail-map.jar"),
            ProjectVersion("1.1-forge", loader = "forge"),
        )
        websites.search(ModSite.Modrinth, "trail", Fabric)

        val details = websites.details(modrinth("map"), Fabric)
        assertThat(details.mod.name).isEqualTo("Trail Map")
        // Its page doesn't say who made it, but the list did.
        assertThat(details.mod.author).isEqualTo("Quarry Works")
        assertThat(details.mod.pictures.map { it.substringAfter('?') }).containsExactly("first", "second").inOrder()
        assertThat(details.versions.map { it.id }).containsExactly("2.0-beta", "1.1", "1.0").inOrder()
        assertThat(details.versions.best()?.id).isEqualTo("1.1")
        assertThat(details.versions.first().kind).isEqualTo(ReleaseKind.Beta)
        assertThat(details.versions.first().needs).containsExactly(ModNeed(modrinth("api")), ModNeed(modrinth("library"), "lib1"))
        assertThat(details.versions[1].needs).containsExactly(ModNeed(modrinth("api")), ModNeed(modrinth("was-deleted")))
        assertThat(details.needs.mapValues { it.value.name })
            .containsExactly(modrinth("api"), "Tin API", modrinth("library"), "Copper Library")
        with(details.versions[1].file) {
            assertThat(name).isEqualTo("trail-map.jar")
            assertThat(url).endsWith("/files/1.1")
            assertThat(sha1).hasLength(40)
        }
    }

    @Test
    fun `knows everything about a mod on CurseForge`() = test {
        sites.curseForge += Project("20", "Copper Library", ProjectVersion("200"))
        sites.curseForge += Project(
            "10", "Trail Map",
            ProjectVersion("100", kind = 3, date = "2025-05-01T00:00:00Z"),
            ProjectVersion("101", needs = listOf("20"), downloadAllowed = false),
            ProjectVersion("102", loader = "forge"),
        )
        val details = websites.details(curseForge("10"), Fabric)
        assertThat(details.versions.map { it.id }).containsExactly("100", "101").inOrder()
        assertThat(details.versions.map { it.kind }).containsExactly(ReleaseKind.Alpha, ReleaseKind.Release).inOrder()
        assertThat(details.versions.last().file.url).isNull()
        assertThat(details.versions.last().file.sha1).hasLength(40)
        assertThat(details.versions.last().needs).containsExactly(ModNeed(curseForge("20")))
        assertThat(details.needs.values.map { it.name }).containsExactly("Copper Library")
    }

    @Test
    fun `finds the files for one mod loader behind many others`() = test {
        val files = List(120) { ProjectVersion("$it", loader = "forge") } + ProjectVersion("500")
        sites.curseForge += Project("10", "Trail Map", *files.toTypedArray())
        assertThat(websites.details(curseForge("10"), Fabric).versions.map { it.id }).containsExactly("500")
        assertThat(sites.paths("/v1/mods/10/files")).hasSize(3)
        val quilt = ModTarget("1.21.4", ModLoader.NeoForge)
        assertThat(websites.details(curseForge("10"), quilt).versions).isEmpty()
    }

    @Test
    fun `old files on CurseForge that name no mod loader are for Forge`() = test {
        sites.curseForge += Project("10", "Trail Map", ProjectVersion("100", loader = "java", gameVersion = "1.12.2"))
        assertThat(websites.details(curseForge("10"), ModTarget("1.12.2", ModLoader.Forge)).versions).hasSize(1)
        assertThat(websites.details(curseForge("10"), ModTarget("1.12.2", ModLoader.Fabric)).versions).isEmpty()
    }

    @Test
    fun `CurseForge needs a key, and says when it is wrong`() = test {
        val websites = sites.websites(key = null)
        assertProblem(ModSiteProblem.KeyNeeded) { websites.search(ModSite.CurseForge, "", Fabric) }
        assertThat(sites.requests).isEmpty()
        websites.setCurseForgeKey("wrong-key")
        assertProblem(ModSiteProblem.KeyRefused) { websites.search(ModSite.CurseForge, "", Fabric) }
        websites.setCurseForgeKey(sites.key)
        assertThat(websites.search(ModSite.CurseForge, "", Fabric).mods).isEmpty()
        // The other website works without any of this.
        assertThat(sites.websites(key = null).search(ModSite.Modrinth, "", Fabric).mods).isEmpty()
    }

    @Test
    fun `an answer that makes no sense isn't the player's connection`() = test {
        val answers = listOf(
            MockResponse(502, body = "<html>Bad gateway</html>"),
            MockResponse(403, body = "<html>Blocked</html>"),
            MockResponse(429),
            MockResponse(200, body = "<html>Sign in to this Wi-Fi</html>"),
            MockResponse(200, body = ""),
            MockResponse(200, body = "[]"),
            MockResponse(200, body = """{"hits":[{"project_id":"1","title":"One","downloads":"many"}]}"""),
        )
        for (answer in answers) {
            sites.broken = { answer }
            assertProblem(ModSiteProblem.Unavailable) { websites.search(ModSite.Modrinth, "", Fabric) }
        }
        sites.broken = { MockResponse(500) }
        assertProblem(ModSiteProblem.Unavailable) { websites.search(ModSite.CurseForge, "", Fabric) }
        assertProblem(ModSiteProblem.Unavailable) { websites.details(modrinth("1"), Fabric) }
    }

    @Test
    fun `a lost connection is one`() = test {
        sites.broken = { MockResponse.Builder().onResponseStart(SocketEffect.ShutdownConnection).build() }
        assertProblem(ModSiteProblem.NoConnection) { websites.search(ModSite.Modrinth, "", Fabric) }
        assertProblem(ModSiteProblem.NoConnection) { websites.details(modrinth("1"), Fabric) }
        sites.broken = {
            MockResponse.Builder().body("{\"hits\":".repeat(20_000)).onResponseBody(SocketEffect.ShutdownConnection).build()
        }
        assertProblem(ModSiteProblem.NoConnection) { websites.search(ModSite.Modrinth, "", Fabric) }
    }

    @Test
    fun `stops at once when nobody waits for the answer anymore`() = test {
        sites.broken = { MockResponse.Builder().headersDelay(1, TimeUnit.MINUTES).build() }
        var problem: Exception? = null
        val search = launch(Dispatchers.IO) {
            try {
                websites.search(ModSite.Modrinth, "", Fabric)
            } catch (e: ModSiteException) {
                problem = e
            }
        }
        while (sites.requests.isEmpty()) delay(10)
        withTimeout(2_000) { search.cancelAndJoin() }
        // It isn't a problem to tell the player about.
        assertThat(problem).isNull()
    }

    @Test
    fun `names in any script arrive as they are`() = test {
        sites.modrinth += Project("1", "Карта \"Троп\" & 地図", ProjectVersion("1"))
        val found = websites.search(ModSite.Modrinth, "\"троп\" & 地図", Fabric).mods.single()
        assertThat(found.name).isEqualTo("Карта \"Троп\" & 地図")
    }

    private fun assertProblem(problem: ModSiteProblem, work: suspend () -> Unit) {
        val error = assertThrows(ModSiteException::class.java) { runBlocking { work() } }
        assertWithMessage("$error").that(error.problem).isEqualTo(problem)
    }

    private fun test(work: suspend CoroutineScope.() -> Unit) = runBlocking { withTimeout(20_000, work) }

    private companion object {
        val Fabric = ModTarget("1.21.4", ModLoader.Fabric)
    }
}
