package app.horizon.launcher.ui

import android.content.ActivityNotFoundException
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts.OpenMultipleDocuments
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.navigation3.ListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigation3.LocalListDetailSceneScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import app.horizon.launcher.engine.Edition
import app.horizon.launcher.engine.InstallState
import app.horizon.launcher.engine.ModLoader
import app.horizon.launcher.engine.ModSite
import app.horizon.launcher.engine.TaskKind
import app.horizon.launcher.ui.accounts.AccountsScreen
import app.horizon.launcher.ui.accounts.MicrosoftSignInScreen
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.home.HomeScreen
import app.horizon.launcher.ui.home.HomeState
import app.horizon.launcher.ui.installations.InstallationDetailsScreen
import app.horizon.launcher.ui.installations.InstallationDetailsViewModel
import app.horizon.launcher.ui.installations.InstallationsScreen
import app.horizon.launcher.ui.installations.NewInstallationScreen
import app.horizon.launcher.ui.installations.NewInstallationViewModel
import app.horizon.launcher.ui.installations.NoInstallationOpen
import app.horizon.launcher.ui.mods.ModDetailsScreen
import app.horizon.launcher.ui.mods.ModDetailsViewModel
import app.horizon.launcher.ui.mods.ModsScreen
import app.horizon.launcher.ui.mods.ModsViewModel
import app.horizon.launcher.ui.mods.NoModOpen
import app.horizon.launcher.ui.navigation.Destination
import app.horizon.launcher.ui.navigation.SettingsPage
import app.horizon.launcher.ui.navigation.TopLevel
import app.horizon.launcher.ui.navigation.Transitions
import app.horizon.launcher.ui.settings.AboutPage
import app.horizon.launcher.ui.settings.AppearancePage
import app.horizon.launcher.ui.settings.ControlsPage
import app.horizon.launcher.ui.settings.FilesPage
import app.horizon.launcher.ui.settings.JavaPage
import app.horizon.launcher.ui.settings.JavaViewModel
import app.horizon.launcher.ui.settings.LanguagePage
import app.horizon.launcher.ui.settings.LauncherLanguage
import app.horizon.launcher.ui.settings.PerformancePage
import app.horizon.launcher.ui.settings.SettingsForm
import app.horizon.launcher.ui.settings.SettingsScreen
import app.horizon.launcher.ui.versions.RustContent
import app.horizon.launcher.ui.versions.VersionFilter
import app.horizon.launcher.ui.versions.VersionPickerScreen
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.contracts.OpenDocumentWithExtension

internal fun EntryProviderScope<NavKey>.homeEntry(
    actions: LauncherActions,
    transitions: Transitions,
    home: () -> HomeState,
) {
    entry<Destination.Home>(metadata = transitions.betweenTopLevel) {
        val state = home()
        HomeScreen(
            state = state,
            onPlay = actions.play,
            onCancel = actions.services.game::cancel,
            onSelect = actions.services.installations::select,
            onEdit = { id -> actions.navigation.showDetail(Destination.InstallationDetails(id), TopLevel.Installations) },
            onNewInstallation = actions::newInstallation,
            onAddAccount = actions::addAccount,
            onUnlockGame = actions::unlockGame,
            onOpenAccounts = { actions.navigation.switchTo(TopLevel.Accounts) },
            onOpenMods = { actions.openMods(it) },
            onOpenGameFolder = { actions.openGameFolder(state.current) },
            onEditControls = actions.screens::editControls,
            onShareLog = actions::shareLog,
        )
    }
}

@OptIn(ExperimentalMaterial3AdaptiveApi::class)
internal fun EntryProviderScope<NavKey>.installationEntries(
    actions: LauncherActions,
    transitions: Transitions,
    home: () -> HomeState,
) {
    val services = actions.services
    val navigation = actions.navigation

    entry<Destination.Installations>(
        metadata = ListDetailSceneStrategy.listPane(TopLevel.Installations) { NoInstallationOpen() } + transitions.betweenTopLevel,
    ) {
        val state = home()
        val rust by services.rust.state.collectAsStateWithLifecycle()
        InstallationsScreen(
            installations = state.installations,
            catalog = state.catalog,
            openId = (navigation.current as? Destination.InstallationDetails)?.installationId.takeIf { isNextToAnother() },
            canPlay = state.canPlay,
            rust = rust.installed,
            onOpen = { navigation.showDetail(Destination.InstallationDetails(it)) },
            onPlay = actions.play,
            onOpenRust = { navigation.navigate(Destination.VersionPicker(edition = Edition.Rust)) },
            onPlayRust = actions::playRust,
            onNew = actions::newInstallation,
        )
    }

    entry<Destination.InstallationDetails>(metadata = ListDetailSceneStrategy.detailPane(TopLevel.Installations)) { key ->
        val model = viewModel { InstallationDetailsViewModel(services, key.installationId) }
        val state by model.state.collectAsStateWithLifecycle()
        InstallationDetailsScreen(
            state = state,
            name = model.name,
            javaArguments = model.javaArguments,
            canPlay = home().canPlay,
            onBack = backUnlessNextToList(actions),
            onPlay = { actions.play(key.installationId) },
            onOpenFolder = { actions.openGameFolder(state.installation) },
            onOpenMods = { actions.openMods(key.installationId) },
            onChangeVersion = { navigation.navigate(Destination.VersionPicker(key.installationId)) },
            onRuntime = model::setRuntime,
            onRenderer = model::setRenderer,
            onDuplicate = { copyName ->
                model.duplicate(copyName) { copyId ->
                    navigation.showDetail(Destination.InstallationDetails(copyId))
                    actions.say(R.string.ui_duplicated)
                }
            },
            onDelete = {
                model.delete()
                navigation.popToTop()
            },
        )
    }

    entry<Destination.VersionPicker> { key ->
        val catalog by services.versions.state.collectAsStateWithLifecycle()
        val current = home().installations.firstOrNull { it.id == key.installationId }?.versionId
        VersionPickerScreen(
            catalog = catalog,
            selected = current,
            initialFilter = VersionFilter.of(current, catalog),
            initialEdition = key.edition,
            rust = if (key.installationId == null) ({ RustEntry(actions) }) else null,
            onBack = navigation::goBack,
            onRetry = services.versions::refresh,
            onPick = { versionId ->
                if (key.installationId == null) {
                    navigation.navigate(Destination.NewInstallation(versionId))
                } else {
                    services.installations.update(key.installationId) { it.copy(versionId = versionId) }
                    navigation.goBack()
                }
            },
        )
    }

    entry<Destination.NewInstallation> { key -> NewInstallationEntry(key.versionId, key.loader, actions) }
}

@Composable
private fun RustEntry(actions: LauncherActions) {
    val rust = actions.services.rust
    val state by rust.state.collectAsStateWithLifecycle()
    val accounts by actions.services.accounts.state.collectAsStateWithLifecycle()
    val canInstall = accounts.canUseMods
    LaunchedEffect(rust, canInstall) { if (canInstall) rust.refresh() }
    RustContent(
        state = state,
        canInstall = canInstall,
        modifier = Modifier.readableWidth(),
        onInstall = rust::install,
        onCancel = rust::cancel,
        onRetry = rust::refresh,
        onPlay = actions::playRust,
        onUnlockGame = actions::unlockGame,
        onOpenWebsite = actions.screens::openWebsite,
    )
}

@Composable
private fun NewInstallationEntry(versionId: String, loader: ModLoader, actions: LauncherActions) {
    val services = actions.services
    val activity = LocalActivity.current
    val model = viewModel { NewInstallationViewModel(services, versionId, loader) }
    val state by model.state.collectAsStateWithLifecycle()
    val install by services.loaders.state.collectAsStateWithLifecycle()
    val accounts by services.accounts.state.collectAsStateWithLifecycle()
    val tasks by services.tasks.tasks.collectAsStateWithLifecycle()
    NewInstallationScreen(
        versionId = versionId,
        state = state,
        name = model.name,
        loaders = model.loaders,
        canUseLoaders = accounts.canUseMods,
        install = install,
        installTask = tasks.firstOrNull { it.kind == TaskKind.InstallLoader }.takeIf { install is InstallState.Working },
        onBack = actions.navigation::goBack,
        onLoader = model::setLoader,
        onLoaderVersion = model::setLoaderVersion,
        onRetry = model::loadVersions,
        onUnlockGame = actions::unlockGame,
        onOwnFolder = model::setOwnFolder,
        onCreate = {
            val loaderVersion = state.loaderVersion
            val gameVersion = services.versions.state.value.resolve(versionId)
            if (state.loader == ModLoader.Vanilla) {
                model.createVanilla(onDone = { actions.navigation.returnHome() })
            } else if (activity != null && loaderVersion != null && gameVersion != null) {
                val name = model.name.text.toString()
                services.loaders.install(activity, name, gameVersion, state.loader, loaderVersion, state.ownFolder)
            }
        },
    )
}

@OptIn(ExperimentalMaterial3AdaptiveApi::class)
internal fun EntryProviderScope<NavKey>.modEntries(actions: LauncherActions) {
    val services = actions.services
    val navigation = actions.navigation

    entry<Destination.Mods>(metadata = ListDetailSceneStrategy.listPane(MODS) { NoModOpen() }) { key ->
        val model = viewModel { ModsViewModel(services, key.installationId, createSavedStateHandle()) }
        val mods by model.mods.collectAsStateWithLifecycle()
        val part by model.part.collectAsStateWithLifecycle()
        val search by model.search(part.site ?: ModSite.Modrinth).collectAsStateWithLifecycle()
        val pickFiles = rememberLauncherForActivityResult(OpenMultipleDocuments()) { files ->
            mods.installation?.takeIf { files.isNotEmpty() }?.let { services.mods.addFiles(it, files) }
        }
        LifecycleResumeEffect(model) {
            model.refresh() // The player can have changed the folder with another app
            onPauseOrDispose {}
        }
        ModsScreen(
            mods = mods,
            part = part,
            search = search,
            query = model.query,
            openId = (navigation.current as? Destination.ModDetails)?.mod.takeIf { isNextToAnother() },
            onBack = navigation::goBack,
            onPart = model::show,
            onOpen = { navigation.showMod(Destination.ModDetails(key.installationId, it)) },
            onAdd = model::add,
            onCancel = { mod -> mods.installation?.let { services.mods.cancel(it, mod) } },
            onLoadMore = model::loadMore,
            onRetry = model::retry,
            onKey = model::setCurseForgeKey,
            onOpenWebsite = actions.screens::openWebsite,
            onUnlockGame = actions::unlockGame,
            onNewInstallation = actions::newInstallationFor,
            onOpenFolder = { actions.openGameFolder(mods.installation) },
            onAddFiles = { actions.pick(pickFiles, arrayOf("*/*")) }, // Many file managers don't know what a .jar file is
            onEnable = { mod, enabled -> mods.installation?.let { services.mods.setEnabled(it, mod, enabled) } },
            onRemove = { mod -> mods.installation?.let { services.mods.remove(it, mod) } },
        )
    }

    entry<Destination.ModDetails>(metadata = ListDetailSceneStrategy.detailPane(MODS)) { key ->
        val model = viewModel { ModDetailsViewModel(services, key.installationId, key.mod) }
        val state by model.state.collectAsStateWithLifecycle()
        ModDetailsScreen(
            state = state,
            onBack = backUnlessNextToList(actions),
            onAdd = model::add,
            onCancel = model::cancel,
            onRemove = model::remove,
            onRetry = model::retry,
            onKey = model::setCurseForgeKey,
            onOpenWebsite = actions.screens::openWebsite,
            onUnlockGame = actions::unlockGame,
            onNewInstallation = actions::newInstallationFor,
        )
    }
}

/** Ties the list of mods to the page of one of them. */
private const val MODS = "mods"

internal fun EntryProviderScope<NavKey>.accountEntries(actions: LauncherActions, transitions: Transitions) {
    val accounts = actions.services.accounts

    entry<Destination.Accounts>(metadata = transitions.betweenTopLevel) {
        val state by accounts.state.collectAsStateWithLifecycle()
        val signIn by accounts.signIn.collectAsStateWithLifecycle()
        AccountsScreen(
            state = state,
            signIn = signIn,
            onSelect = accounts::select,
            onRemove = accounts::remove,
            onAdd = actions::addAccount,
            onUnlockGame = actions::unlockGame,
        )
    }

    entry<Destination.MicrosoftSignIn> { key ->
        MicrosoftSignInScreen(
            onClose = actions.navigation::goBack,
            onCode = { code ->
                accounts.signIn(code, key.purpose)
                actions.navigation.goBack()
            },
            onOpenWebsite = actions.screens::openWebsite,
        )
    }
}

@OptIn(ExperimentalMaterial3AdaptiveApi::class)
internal fun EntryProviderScope<NavKey>.settingsEntries(actions: LauncherActions, transitions: Transitions) {
    entry<Destination.Settings>(
        metadata = ListDetailSceneStrategy.listPane(TopLevel.Settings) { SettingsPageContent(FirstPage, actions) } +
            transitions.betweenTopLevel,
    ) {
        val open = (actions.navigation.current as? Destination.SettingsSection)?.page ?: FirstPage
        SettingsScreen(
            openPage = open.takeIf { isNextToAnother() },
            onOpen = { actions.navigation.showDetail(Destination.SettingsSection(it)) },
        )
    }
    entry<Destination.SettingsSection>(metadata = ListDetailSceneStrategy.detailPane(TopLevel.Settings)) { key ->
        SettingsPageContent(key.page, actions)
    }
}

/** Shown next to the list of pages until the player picks another one. */
private val FirstPage = SettingsPage.Appearance

@Composable
private fun SettingsPageContent(page: SettingsPage, actions: LauncherActions) {
    val services = actions.services
    val onBack = backUnlessNextToList(actions)
    when (page) {
        SettingsPage.Appearance -> {
            val appearance by services.appearance.appearance.collectAsStateWithLifecycle()
            AppearancePage(
                appearance = appearance,
                onBack = onBack,
                onThemeMode = services.appearance::setThemeMode,
                onPalette = services.appearance::setPalette,
            )
        }
        SettingsPage.Language ->
            LanguagePage(selected = LauncherLanguage.current(), onBack = onBack, onSelect = LauncherLanguage::apply)
        SettingsPage.Performance -> PerformancePage(rememberForm(actions), onBack = onBack)
        SettingsPage.Controls ->
            ControlsPage(rememberForm(actions), onBack = onBack, onEditControls = actions.screens::editControls)
        SettingsPage.Java -> JavaPageEntry(actions, onBack)
        SettingsPage.Files -> FilesPage(
            rememberForm(actions),
            onBack = onBack,
            onOpenGameFolder = { actions.openGameFolder(services.installations.state.value.current) },
            onShareLog = actions::shareLog,
        )
        SettingsPage.About -> AboutPageEntry(actions, onBack)
    }
}

@Composable
private fun rememberForm(actions: LauncherActions): SettingsForm {
    val store = actions.services.settings
    val settings by store.state.collectAsStateWithLifecycle()
    val device by store.device.collectAsStateWithLifecycle()
    return remember(store, settings, device) {
        SettingsForm(
            settings = settings,
            device = device,
            setSwitch = { setting, value -> store.set(setting, value) },
            setNumber = { setting, value -> store.set(setting, value) },
            setText = { setting, value -> store.set(setting, value) },
        )
    }
}

@Composable
private fun JavaPageEntry(actions: LauncherActions, onBack: (() -> Unit)?) {
    val runtimes = actions.services.runtimes
    val state by runtimes.state.collectAsStateWithLifecycle()
    val tasks by actions.services.tasks.tasks.collectAsStateWithLifecycle()
    val model = viewModel { JavaViewModel(actions.services.settings) }
    val pickFile = rememberLauncherForActivityResult(remember { OpenDocumentWithExtension("xz") }) { file ->
        if (file != null) runtimes.install(file)
    }
    JavaPage(
        state = state,
        task = tasks.firstOrNull { it.kind == TaskKind.UnpackRuntime },
        javaArguments = model.arguments,
        onBack = onBack,
        onDefault = runtimes::setDefault,
        onRemove = runtimes::remove,
        onAdd = runtimes::add,
        onInstallFile = { actions.pick(pickFile, Unit) },
        onProblemSeen = runtimes::acknowledgeProblem,
    )
}

@Composable
private fun AboutPageEntry(actions: LauncherActions, onBack: (() -> Unit)?) {
    val services = actions.services
    val pickInstaller = rememberLauncherForActivityResult(remember { OpenDocumentWithExtension("jar") }) { file ->
        if (file != null) actions.screens.runInstaller(file)
    }
    AboutPage(
        onBack = onBack,
        onRunInstaller = {
            when {
                !services.accounts.state.value.canUseMods -> actions.unlockGame()
                services.tasks.tasks.value.isNotEmpty() -> actions.say(R.string.ui_problem_busy_text)
                else -> actions.pick(pickInstaller, Unit)
            }
        },
        onMoreTools = actions.screens::openClassicLauncher,
        onOpenWebsite = actions.screens::openWebsite,
    )
}

/** Lets the player pick files. Some devices, such as TV boxes, have no app for that. */
private fun <T> LauncherActions.pick(picker: ActivityResultLauncher<T>, input: T) {
    try {
        picker.launch(input)
    } catch (_: ActivityNotFoundException) {
        say(R.string.ui_no_file_picker)
    }
}

/** True when there is room for this screen and the list it belongs to. */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
private fun isNextToAnother(): Boolean = LocalListDetailSceneScope.current != null

@Composable
private fun backUnlessNextToList(actions: LauncherActions): (() -> Unit)? =
    if (isNextToAnother()) null else actions.navigation::goBack
