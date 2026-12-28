package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModCatalog
import app.horizon.launcher.engine.ModDetails
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModOrigin
import app.horizon.launcher.engine.ModProblem
import app.horizon.launcher.engine.ModResult
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.best
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient

/** Downloads mods, together with the ones that they need. */
internal class ModInstaller(
    private val catalog: ModCatalog,
    private val http: OkHttpClient,
    /** For the work on a [ModsFolder]. */
    private val disk: CoroutineDispatcher,
) {
    /**
     * Adds [mod] to [folder], and what it needs. The folder only changes once everything is here, so a lost
     * connection never leaves half of it. [onProgress] gets the percentage, unless the size is unknown.
     */
    suspend fun install(
        folder: ModsFolder,
        target: ModTarget,
        mod: Mod,
        versionId: String?,
        onProgress: (percent: Int) -> Unit,
    ): ModResult {
        val parts = mutableMapOf<Item, File>()
        try {
            val items = plan(folder, target, mod, versionId)
            val total = items.sumOf { it.version.file.size }
            var done = 0L
            var percent = 0
            for (item in items) {
                val part = withContext(disk) { folder.newPart() }
                parts[item] = part
                download(item, part) { bytes ->
                    done += bytes
                    val before = percent
                    if (total > 0) percent = (done * 100 / total).toInt().coerceAtMost(100)
                    if (percent != before) onProgress(percent)
                }
            }
            withContext(disk) {
                // What the mod needs comes first, in case that the disk is full in the middle of it.
                for (item in items.asReversed()) {
                    val origin = ModOrigin(item.mod.id, item.version.id)
                    folder.add(parts.getValue(item), item.version.file.name, origin, item.mod.iconUrl)
                }
            }
            return ModResult.Added(mod.name, others = items.drop(1).map { it.mod.name })
        } catch (e: StoppedException) {
            return ModResult.Failed(mod.name, e.problem)
        } catch (e: ModSiteException) {
            return ModResult.Failed(mod.name, ModProblem.Site(mod.id.site, e.problem))
        } catch (e: IOException) {
            return ModResult.Failed(mod.name, ModProblem.NotSaved(e.localizedMessage ?: e.toString()))
        } finally {
            withContext(NonCancellable + disk) { parts.values.forEach { it.delete() } }
        }
    }

    /** The version of a mod to download. */
    private class Item(val mod: Mod, val version: ModVersion)

    private class Wanted(val id: ModId, val name: String, val versionId: String?)

    /** Finds out what to download. The mod itself comes first. */
    private suspend fun plan(folder: ModsFolder, target: ModTarget, mod: Mod, versionId: String?): List<Item> {
        val installed = withContext(disk) { folder.list() }
        val items = mutableListOf<Item>()
        val seen = mutableSetOf<ModId>()
        val wanted = ArrayDeque(listOf(Wanted(mod.id, mod.name, versionId)))
        while (wanted.isNotEmpty()) {
            val next = wanted.removeFirst()
            if (!seen.add(next.id)) continue
            val details = detailsOf(next.id, target)
            // The player can have added a mod by hand, for example when its author wants that.
            if (items.isNotEmpty() && withContext(disk) { details.versions.any(folder::has) }) continue
            val version = details.versions.firstOrNull { it.id == next.versionId } ?: details.versions.best()
                ?: throw StoppedException(ModProblem.NoVersion(next.name, target))
            if (version.file.url == null) {
                throw StoppedException(ModProblem.OnlyOnWebsite(details.mod.name, details.mod.websiteOf(version)))
            }
            items += Item(details.mod, version)
            version.needs.filterNot { it.mod.isIn(installed) }
                .mapTo(wanted) { Wanted(it.mod, details.needs[it.mod]?.name ?: it.mod.value, it.versionId) }
        }
        return items
    }

    private fun ModId.isIn(installed: List<InstalledMod>): Boolean =
        installed.any { it.enabled && it.origin != null && (it.origin.mod == this || it.origin.mod == forQuilt[this]) }

    private suspend fun detailsOf(id: ModId, target: ModTarget): ModDetails {
        val replacement = forQuilt[id].takeIf { target.loader == ModLoader.Quilt }
        if (replacement != null) {
            try {
                val details = catalog.details(replacement, target)
                if (details.versions.isNotEmpty()) return details
            } catch (e: ModSiteException) {
                if (e.problem == ModSiteProblem.NoConnection) throw e
            }
        }
        return catalog.details(id, target)
    }

    private suspend fun download(item: Item, part: File, onBytes: (Int) -> Unit) {
        val file = item.version.file
        val sha1 = http.download(file.url.orEmpty(), part, "SHA-1", onBytes)
        val isComplete = if (file.sha1 == null) file.size == 0L || file.size == part.length() else sha1.equals(file.sha1, ignoreCase = true)
        if (!isComplete) throw StoppedException(ModProblem.Damaged)
    }

    private class StoppedException(val problem: ModProblem) : IOException(problem.toString())

    private companion object {
        /**
         * Quilt has its own versions of two mods that many mods for Fabric need, but not for every version of the
         * game: Quilted Fabric API and Quilt Kotlin Libraries.
         */
        val forQuilt = mapOf(
            ModId(ModSite.Modrinth, "P7dR8mSH") to ModId(ModSite.Modrinth, "qvIfYCYJ"),
            ModId(ModSite.Modrinth, "Ha28R6CL") to ModId(ModSite.Modrinth, "lwVhp9o5"),
            ModId(ModSite.CurseForge, "306612") to ModId(ModSite.CurseForge, "634179"),
            ModId(ModSite.CurseForge, "308769") to ModId(ModSite.CurseForge, "720410"),
        )
    }
}

/** The page where the player can download [version] by hand. */
internal fun Mod.websiteOf(version: ModVersion): String = when (id.site) {
    ModSite.Modrinth -> "$website/version/${version.id}"
    ModSite.CurseForge -> "$website/files/${version.id}"
}
