package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModCatalog
import app.horizon.launcher.engine.ModDetails
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModPage
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ModVersion
import java.util.Collections
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient

/** What the launcher needs from a website with mods. */
internal interface ModWebsite {
    suspend fun search(query: String, target: ModTarget, start: Int): ModPage

    /** Mods that don't exist anymore are left out. */
    suspend fun mods(ids: Collection<String>): List<Mod>

    suspend fun mod(id: String): Mod

    /** Everything that fits [target], newest first. */
    suspend fun versions(id: String, target: ModTarget): List<ModVersion>
}

internal class ModWebsites(
    http: OkHttpClient,
    curseForgeKey: String?,
    private val onNewCurseForgeKey: (String) -> Unit = {},
    modrinthAddress: HttpUrl = "https://api.modrinth.com/v2/".toHttpUrl(),
    curseForgeAddress: HttpUrl = "https://api.curseforge.com/v1/".toHttpUrl(),
) : ModCatalog {
    private val modrinth = Modrinth(http, modrinthAddress)
    private val curseForge = CurseForge(http, curseForgeAddress, curseForgeKey)

    /** The mods that were in a list lately. */
    private val seen: MutableMap<ModId, Mod> = Collections.synchronizedMap(
        object : LinkedHashMap<ModId, Mod>() {
            override fun removeEldestEntry(eldest: Map.Entry<ModId, Mod>) = size > SEEN_LIMIT
        },
    )

    override suspend fun search(site: ModSite, query: String, target: ModTarget, start: Int): ModPage =
        website(site).search(query, target, start).also { page -> page.mods.forEach { seen[it.id] = it } }

    override suspend fun details(id: ModId, target: ModTarget): ModDetails = coroutineScope {
        val website = website(id.site)
        val mod = async { website.mod(id.value) }
        val versions = website.versions(id.value, target)
        val needs = versions.flatMap { it.needs }.map { it.mod.value }.distinct()
        val needed = if (needs.isEmpty()) emptyList() else website.mods(needs)
        ModDetails(remember(mod.await()), versions, needed.associateBy { it.id })
    }

    override fun remembered(id: ModId): Mod? = seen[id]

    override fun setCurseForgeKey(key: String) {
        curseForge.key = key
        onNewCurseForgeKey(key)
    }

    /** Modrinth only names the author in its lists. */
    private fun remember(mod: Mod): Mod =
        mod.copy(author = mod.author ?: remembered(mod.id)?.author).also { seen[it.id] = it }

    private fun website(site: ModSite): ModWebsite = when (site) {
        ModSite.Modrinth -> modrinth
        ModSite.CurseForge -> curseForge
    }

    private companion object {
        const val SEEN_LIMIT = 500
    }
}
