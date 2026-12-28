package app.horizon.launcher

import android.app.Activity
import android.content.Context
import android.net.Uri
import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.AccountRepository
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.AvailableJava
import app.horizon.launcher.engine.Boot
import app.horizon.launcher.engine.BootState
import app.horizon.launcher.engine.DeviceTraits
import app.horizon.launcher.engine.ElyByAnswer
import app.horizon.launcher.engine.EngineTask
import app.horizon.launcher.engine.ExternalScreens
import app.horizon.launcher.engine.GameLauncher
import app.horizon.launcher.engine.GameSetting
import app.horizon.launcher.engine.InstallState
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.engine.InstallationRepository
import app.horizon.launcher.engine.InstallationsState
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.engine.LaunchState
import app.horizon.launcher.engine.LoaderInstaller
import app.horizon.launcher.engine.LoaderVersion
import app.horizon.launcher.engine.Mod
import app.horizon.launcher.engine.ModCatalog
import app.horizon.launcher.engine.ModDetails
import app.horizon.launcher.engine.ModDownload
import app.horizon.launcher.engine.ModId
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModOrigin
import app.horizon.launcher.engine.ModPage
import app.horizon.launcher.engine.ModRepository
import app.horizon.launcher.engine.ModResult
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import app.horizon.launcher.engine.ModTarget
import app.horizon.launcher.engine.ModVersion
import app.horizon.launcher.engine.ModsState
import app.horizon.launcher.engine.NumberSetting
import app.horizon.launcher.engine.RuntimeRepository
import app.horizon.launcher.engine.RuntimesState
import app.horizon.launcher.engine.RustApp
import app.horizon.launcher.engine.RustEdition
import app.horizon.launcher.engine.RustState
import app.horizon.launcher.engine.RustStep
import app.horizon.launcher.engine.SettingsSnapshot
import app.horizon.launcher.engine.SettingsStore
import app.horizon.launcher.engine.SignInPurpose
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.engine.SwitchSetting
import app.horizon.launcher.engine.TaskMonitor
import app.horizon.launcher.engine.TextSetting
import app.horizon.launcher.engine.VersionCatalog
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.theme.AppearanceStore
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/** A launcher without an engine: everything stays in memory, and tests can look at it and change it. */
class FakeServices(context: Context) : LauncherServices {
    override val boot = FakeBoot()
    override val appearance = AppearanceStore(context)
    override val accounts = FakeAccounts()
    override val installations = FakeInstallations()
    override val versions = FakeVersions()
    override val loaders = FakeLoaders()
    override val modCatalog = FakeModCatalog()
    override val mods = FakeMods()
    override val rust = FakeRust()
    override val runtimes = FakeRuntimes()
    override val settings = FakeSettings()
    override val tasks = FakeTasks()
    override val game = FakeGame()
    override val unexpectedErrors = MutableSharedFlow<Throwable>(extraBufferCapacity = 1)

    override fun refresh() {}
}

class FakeBoot : Boot {
    override val state = MutableStateFlow(BootState.Ready)
    var starts = 0

    override fun start() {
        starts++
    }
}

class FakeTasks : TaskMonitor {
    override val tasks = MutableStateFlow<List<EngineTask>>(emptyList())
}

class FakeAccounts : AccountRepository {
    override val state = MutableStateFlow(AccountsState(true, SampleData.accounts, SampleData.microsoft.id))
    override val signIn = MutableStateFlow<SignInState>(SignInState.Idle)
    val codes = mutableListOf<String>()

    /** What Ely.by says to the next requests. Without an answer it takes forever. */
    val elyByAnswers = ArrayDeque<ElyByAnswer>()

    /** The requests so far, as "login password code". */
    val elyByRequests = mutableListOf<String>()

    override fun refresh() {}

    override fun select(id: String) = state.update { it.copy(currentId = id) }

    override fun remove(id: String) = state.update { before ->
        val left = before.accounts.filterNot { it.id == id }
        before.copy(accounts = left, currentId = left.firstOrNull()?.id)
    }

    override fun addOffline(name: String) = add(Account(name, AccountKind.Offline))

    override suspend fun signInElyBy(login: String, password: String, code: String): ElyByAnswer {
        elyByRequests += "$login $password $code".trim()
        val answer = elyByAnswers.removeFirstOrNull() ?: awaitCancellation()
        if (answer == ElyByAnswer.SignedIn) add(SampleData.elyBy)
        return answer
    }

    override fun signIn(authorizationCode: String, purpose: SignInPurpose) {
        codes += authorizationCode
        signIn.value = SignInState.Working(1, purpose)
    }

    /** Ends a sign-in that [signIn] started. */
    fun finishSignIn(account: Account) {
        val purpose = (signIn.value as SignInState.Working).purpose
        add(account, select = purpose == SignInPurpose.AddAccount)
        signIn.value = SignInState.Done(account, purpose)
    }

    private fun add(account: Account, select: Boolean = true) = state.update { before ->
        AccountsState(
            loaded = true,
            accounts = before.accounts.filterNot { it.id == account.id } + account,
            currentId = if (select) account.id else before.currentId,
            ownsGame = before.ownsGame || account.kind == AccountKind.Microsoft,
        )
    }

    override fun renewSessionIfNeeded() {}

    override fun acknowledgeSignIn() {
        signIn.value = SignInState.Idle
    }
}

class FakeInstallations : InstallationRepository {
    override val state = MutableStateFlow(InstallationsState(true, SampleData.installations, SampleData.latest.id))

    override fun refresh() {}

    override fun select(id: String) = state.update { it.copy(currentId = id) }

    override fun update(id: String, change: (Installation) -> Installation) =
        state.update { it.copy(installations = it.installations.map { one -> if (one.id == id) change(one) else one }) }

    override suspend fun add(name: String, versionId: String, ownFolder: Boolean): String {
        val folder = if (ownFolder) "custom_instances/${name.ifEmpty { versionId }}" else null
        return add(Installation("new-${state.value.installations.size}", name, versionId, gameFolder = folder))
    }

    override suspend fun duplicate(id: String, name: String): String =
        add(state.value.installations.first { it.id == id }.copy(id = "copy-of-$id", name = name, lastPlayedAt = null))

    private fun add(installation: Installation): String {
        state.update { it.copy(installations = it.installations + installation, currentId = installation.id) }
        return installation.id
    }

    override fun delete(id: String) =
        state.update { it.copy(installations = it.installations.filterNot { one -> one.id == id }) }

    override fun markPlayed(id: String) {}
}

class FakeVersions : VersionCatalog {
    override val state = MutableStateFlow(SampleData.catalog)

    /** Null when the lists can't be downloaded. */
    var loaderVersions: List<LoaderVersion>? =
        listOf(LoaderVersion("0.17.0-beta.1", stable = false), LoaderVersion("0.16.10"), LoaderVersion("0.16.9"))
    var refreshes = 0

    override fun refresh() {
        refreshes++
    }

    override suspend fun loaderVersions(loader: ModLoader, gameVersion: String): List<LoaderVersion> =
        loaderVersions ?: throw IOException("offline")

    fun makeUnavailable() {
        state.value = VersionCatalogState(VersionCatalogState.Status.Unavailable, installed = SampleData.catalog.installed)
    }
}

class FakeLoaders : LoaderInstaller {
    data class Request(
        val name: String,
        val gameVersion: String,
        val loader: ModLoader,
        val version: LoaderVersion,
        val ownFolder: Boolean,
    )

    override val state = MutableStateFlow<InstallState>(InstallState.Idle)
    val requests = mutableListOf<Request>()

    override fun install(
        activity: Activity,
        name: String,
        gameVersion: String,
        loader: ModLoader,
        version: LoaderVersion,
        ownFolder: Boolean,
    ) {
        requests += Request(name, gameVersion, loader, version, ownFolder)
        state.value = InstallState.Working(loader)
    }

    override fun resume(activity: Activity) {}

    override fun acknowledge() {
        state.value = InstallState.Idle
    }
}

/** Two websites with the mods from [SampleData]. CurseForge wants a key. */
class FakeModCatalog : ModCatalog {
    /** Why a website doesn't help at the moment. */
    val problems = mutableMapOf(ModSite.CurseForge to ModSiteProblem.KeyNeeded)

    /** The searches so far, such as "Modrinth 'map' Fabric 1.21.4 from 0". */
    val searches = mutableListOf<String>()

    /** While this isn't complete, no answer arrives. */
    var answers = CompletableDeferred(Unit)
    private val seen = mutableMapOf<ModId, Mod>()

    override suspend fun search(site: ModSite, query: String, target: ModTarget, start: Int): ModPage {
        searches += "$site '$query' ${target.title} from $start"
        answer(site)
        val found = SampleData.mods.filter { it.name.contains(query, ignoreCase = true) }
            .map { it.copy(id = it.id.copy(site = site)) }
        found.associateByTo(seen) { it.id }
        val next = start + PAGE_SIZE
        return ModPage(found.drop(start).take(PAGE_SIZE), next.takeIf { it < found.size })
    }

    override suspend fun details(id: ModId, target: ModTarget): ModDetails {
        answer(id.site)
        return SampleData.detailsOf(SampleData.mods.first { it.id.value == id.value }.copy(id = id))
    }

    private suspend fun answer(site: ModSite) {
        answers.await()
        problems[site]?.let { throw ModSiteException(it, "This is a test") }
    }

    override fun remembered(id: ModId): Mod? = seen[id]

    override fun setCurseForgeKey(key: String) {
        if (key == "right-key") problems -= ModSite.CurseForge else problems[ModSite.CurseForge] = ModSiteProblem.KeyRefused
    }

    private companion object {
        const val PAGE_SIZE = 8
    }
}

class FakeMods : ModRepository {
    override val state = MutableStateFlow(ModsState(mapOf(SampleData.modded.gameFolder to SampleData.installedMods, null to emptyList())))
    override val results = MutableSharedFlow<ModResult>(extraBufferCapacity = 8)

    /** The mods that were asked for, with the version when the player picked one. */
    val added = mutableListOf<String>()
    val files = mutableListOf<Uri>()

    override fun refresh(installation: Installation) {}

    override fun add(installation: Installation, mod: Mod, version: ModVersion?) {
        added += listOfNotNull(mod.name, version?.name).joinToString(" ")
        state.update { it.copy(downloads = it.downloads + ModDownload(installation.gameFolder, mod.id, progress = 0.4f)) }
    }

    /** Ends the download of [mod]. */
    fun finish(installation: Installation, mod: Mod, result: ModResult) {
        cancel(installation, mod.id)
        if (result is ModResult.Added) {
            val file = InstalledMod("${mod.id.value}.jar", mod.name, "1.0", icon = mod.iconUrl, origin = ModOrigin(mod.id, "1.0"))
            change(installation) { mods -> mods + file }
        }
        check(results.tryEmit(result))
    }

    override fun cancel(installation: Installation, mod: ModId) =
        state.update { state -> state.copy(downloads = state.downloads.filterNot { it.mod == mod }) }

    override fun addFiles(installation: Installation, files: List<Uri>) {
        this.files += files
    }

    override fun setEnabled(installation: Installation, mod: InstalledMod, enabled: Boolean) =
        change(installation) { mods -> mods.map { if (it == mod) it.copy(enabled = enabled) else it } }

    override fun remove(installation: Installation, mod: InstalledMod) = change(installation) { it - mod }

    private fun change(installation: Installation, change: (List<InstalledMod>) -> List<InstalledMod>) = state.update {
        val folder = installation.gameFolder
        it.copy(installed = it.installed + (folder to change(it.installed[folder].orEmpty())))
    }
}

/** Finds [SampleData]'s release, and installs it once a test says so. */
class FakeRust : RustEdition {
    override val state = MutableStateFlow(RustState())
    var opened = 0

    override fun refresh() = state.update { it.copy(newest = it.newest ?: SampleData.rust.newest) }

    override fun install() = state.update { it.copy(step = RustStep.Downloading(0.42f), problem = null) }

    fun finish() = state.update { RustState(RustApp(it.newest!!.version, it.newest.version), it.newest) }

    override fun cancel() = state.update { it.copy(step = RustStep.Idle) }

    override fun open() {
        opened++
    }

    override fun resume(activity: Activity) {}
}

class FakeRuntimes : RuntimeRepository {
    private val available = listOf(AvailableJava(17, included = true), AvailableJava(25, included = false))
    override val state = MutableStateFlow(RuntimesState(true, SampleData.runtimes, available, "Internal-21"))
    val added = mutableListOf<Int>()

    override fun refresh() {}

    override fun setDefault(name: String) = state.update { it.copy(defaultName = name) }

    override fun remove(name: String) =
        state.update { it.copy(installed = it.installed.filterNot { runtime -> runtime.name == name }) }

    override fun add(major: Int) {
        added += major
    }

    override fun install(archive: Uri) {}

    override fun acknowledgeProblem() = state.update { it.copy(problem = null) }
}

class FakeSettings : SettingsStore {
    private var values = emptyMap<String, Any>()
    override val state = MutableStateFlow(SettingsSnapshot())
    override val device = MutableStateFlow(
        DeviceTraits(
            hasGyroscope = true,
            hasNotch = true,
            hasVulkan = true,
            rendererIds = listOf("opengles_mobileglues", "opengles2", "opengles3_desktopgl_zink_kopper", "opengles3_ltw"),
        ),
    )

    override fun refresh() {}

    override fun set(setting: SwitchSetting, value: Boolean) = store(setting, value)

    override fun set(setting: NumberSetting, value: Int) = store(setting, value)

    override fun set(setting: TextSetting, value: String) = store(setting, value)

    private fun store(setting: GameSetting, value: Any) {
        values = values + (setting.key to value)
        state.value = SettingsSnapshot(values)
    }
}

class FakeGame : GameLauncher {
    override val state = MutableStateFlow<LaunchState>(LaunchState.Idle)
    val launched = mutableListOf<String>()
    var sodiumRemoved = false

    override fun launch(activity: Activity, installationId: String) {
        launched += installationId
        state.value = LaunchState.Preparing(installationId)
    }

    override fun removeSodiumAndLaunch(activity: Activity, installationId: String) {
        sodiumRemoved = true
        launch(activity, installationId)
    }

    override fun cancel() {
        state.value = LaunchState.Idle
    }

    override fun dismissProblem() {
        state.value = LaunchState.Idle
    }
}

/** Remembers what was opened instead of opening it. */
class FakeScreens : ExternalScreens {
    val opened = mutableListOf<String>()
    var hasLog = true

    override fun openGameFolder(installation: Installation?) {
        opened += "folder:${installation?.id}"
    }

    override fun editControls() {
        opened += "controls"
    }

    override fun shareLog(): Boolean {
        if (hasLog) opened += "log"
        return hasLog
    }

    override fun runInstaller(jar: Uri) {
        opened += "installer:$jar"
    }

    override fun openClassicLauncher() {
        opened += "classic"
    }

    override fun openWebsite(url: String) {
        opened += url
    }
}
