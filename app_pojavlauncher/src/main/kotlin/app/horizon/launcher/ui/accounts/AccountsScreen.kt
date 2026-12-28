package app.horizon.launcher.ui.accounts

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.maxLengthTrim
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.OfflineNameProblem
import app.horizon.launcher.engine.SignInPurpose
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.engine.offlineNameProblem
import app.horizon.launcher.ui.SampleData
import app.horizon.launcher.ui.components.AccountAvatar
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.EmptyState
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.ListPage
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.Page
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.readableWidth
import app.horizon.launcher.ui.components.rowColors
import app.horizon.launcher.ui.installations.ButtonContent
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.R

/** The players who can use this launcher. The selected one is used for the next game. */
@Composable
fun AccountsScreen(
    state: AccountsState,
    signIn: SignInState,
    modifier: Modifier = Modifier,
    onSelect: (id: String) -> Unit = {},
    onRemove: (id: String) -> Unit = {},
    onAdd: (AccountKind) -> Unit = {},
    onUnlockGame: () -> Unit = {},
) {
    var removing by rememberSaveable { mutableStateOf<String?>(null) }
    val title = stringResource(R.string.ui_nav_accounts)

    if (state.loaded && state.accounts.isEmpty() && signIn !is SignInState.Working) {
        Page(title, modifier) { padding -> NoAccounts(state.ownsGame, onAdd, Modifier.padding(padding)) }
    } else {
        ListPage(title, modifier) {
            item {
                Column(Modifier.readableWidth(), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                    if (signIn is SignInState.Working && signIn.purpose != SignInPurpose.Renewal) SignInProgress(signIn)
                    if (state.playsDemo) DemoNotice(onUnlockGame)
                    Group(Modifier.selectableGroup()) {
                        state.accounts.forEach { account ->
                            item { shapes ->
                                AccountRow(
                                    account = account,
                                    selected = account.id == state.currentId,
                                    shapes = shapes,
                                    onSelect = { onSelect(account.id) },
                                    onRemove = { removing = account.id },
                                )
                            }
                        }
                    }
                    Group(title = stringResource(R.string.ui_add_account)) {
                        item { shapes ->
                            LinkRow(
                                title = stringResource(R.string.ui_account_microsoft),
                                text = stringResource(R.string.ui_add_microsoft_text),
                                icon = R.drawable.sym_person_add,
                                onClick = { onAdd(AccountKind.Microsoft) },
                                shapes = shapes,
                                enabled = signIn !is SignInState.Working,
                            )
                        }
                        item { shapes ->
                            LinkRow(
                                title = stringResource(R.string.ui_account_elyby),
                                text = stringResource(R.string.ui_add_elyby_text),
                                icon = R.drawable.sym_apparel,
                                onClick = { onAdd(AccountKind.ElyBy) },
                                shapes = shapes,
                            )
                        }
                        item { shapes ->
                            LinkRow(
                                title = stringResource(R.string.ui_account_offline),
                                text = stringResource(R.string.ui_add_offline_text),
                                icon = R.drawable.sym_wifi_off,
                                onClick = { onAdd(AccountKind.Offline) },
                                shapes = shapes,
                            )
                        }
                    }
                }
            }
        }
    }

    state.accounts.firstOrNull { it.id == removing }?.let { account ->
        MessageDialog(
            icon = R.drawable.sym_person_off,
            title = stringResource(R.string.ui_remove_account_title, account.name),
            text = stringResource(R.string.ui_remove_account_text),
            confirmLabel = stringResource(R.string.ui_remove),
            onConfirm = {
                removing = null
                onRemove(account.id)
            },
            onDismiss = { removing = null },
            destructive = true,
        )
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun NoAccounts(ownsGame: Boolean, onAdd: (AccountKind) -> Unit, modifier: Modifier) {
    EmptyState(
        icon = R.drawable.sym_account_circle,
        title = stringResource(R.string.ui_welcome_title),
        text = welcomeText(ownsGame),
        modifier = modifier,
    ) {
        val height = ButtonDefaults.MediumContainerHeight
        Button(
            onClick = { onAdd(AccountKind.Microsoft) },
            shapes = ButtonDefaults.shapesFor(height),
            modifier = Modifier.heightIn(min = height),
            contentPadding = ButtonDefaults.contentPaddingFor(height, hasStartIcon = true),
        ) { ButtonContent(R.drawable.sym_login, stringResource(R.string.ui_sign_in_microsoft)) }
        OtherAccountButtons(onAdd, ButtonDefaults.filledTonalButtonColors(), Modifier.padding(top = 8.dp))
    }
}

/** What the kinds of accounts are good for, for someone who doesn't have one here yet. */
@Composable
internal fun welcomeText(ownsGame: Boolean): String =
    stringResource(if (ownsGame) R.string.ui_welcome_text_owner else R.string.ui_welcome_text)

/** The accounts besides Microsoft's, next to each other when there is room. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun OtherAccountButtons(onAdd: (AccountKind) -> Unit, colors: ButtonColors, modifier: Modifier = Modifier) {
    FlowRow(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        FilledTonalButton(
            onClick = { onAdd(AccountKind.ElyBy) },
            shapes = ButtonDefaults.shapes(),
            modifier = Modifier.heightIn(min = 48.dp),
            colors = colors,
        ) { ButtonContent(R.drawable.sym_apparel, ELY_BY) }
        FilledTonalButton(
            onClick = { onAdd(AccountKind.Offline) },
            shapes = ButtonDefaults.shapes(),
            modifier = Modifier.heightIn(min = 48.dp),
            colors = colors,
        ) { ButtonContent(R.drawable.sym_wifi_off, stringResource(R.string.ui_account_offline)) }
    }
}

/** A name, so it is the same in every language. */
internal const val ELY_BY = "Ely.by"

@Composable
private fun SignInProgress(state: SignInState.Working) {
    Surface(
        Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        shape = MaterialTheme.shapes.largeIncreased,
        color = MaterialTheme.colorScheme.primaryContainer,
    ) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.ui_signing_in), style = MaterialTheme.typography.titleMedium)
            LinearWavyProgressIndicator(
                progress = { state.step / SignInState.STEPS.toFloat() },
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun AccountRow(
    account: Account,
    selected: Boolean,
    shapes: ListItemShapes,
    onSelect: () -> Unit,
    onRemove: () -> Unit,
) {
    SegmentedListItem(
        selected = selected,
        onClick = onSelect,
        shapes = shapes,
        modifier = Modifier.semantics { role = Role.RadioButton },
        leadingContent = { AccountAvatar(account, size = 48.dp) },
        trailingContent = {
            ActionIconButton(
                icon = R.drawable.sym_delete,
                label = stringResource(R.string.ui_remove_account_title, account.name),
                onClick = onRemove,
            )
        },
        supportingContent = {
            val kind = stringResource(account.kind.label())
            Text(if (selected) stringResource(R.string.ui_account_in_use, kind) else kind)
        },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) {
        Text(account.name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

private fun AccountKind.label(): Int = when (this) {
    AccountKind.Microsoft -> R.string.ui_account_microsoft
    AccountKind.ElyBy -> R.string.ui_account_elyby
    AccountKind.Offline -> R.string.ui_account_offline
    AccountKind.Demo -> R.string.ui_account_demo
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun OfflineAccountDialog(
    existing: Collection<String>,
    ownsGame: Boolean,
    onAdd: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val name = rememberTextFieldState()
    val focus = remember { FocusRequester() }
    var tried by rememberSaveable { mutableStateOf(false) }
    val problem = offlineNameProblem(name.text.toString(), existing)
    // A name that is still being typed isn't wrong yet.
    val shownProblem = problem?.takeIf { tried || it == OfflineNameProblem.WrongCharacters }
    val submit = {
        tried = true
        if (problem == null) onAdd(name.text.toString())
    }
    LaunchedEffect(Unit) { focus.requestFocus() }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Symbol(R.drawable.sym_wifi_off) },
        title = { Text(stringResource(R.string.ui_account_offline)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Text(stringResource(if (ownsGame) R.string.ui_offline_explanation else R.string.ui_offline_explanation_demo))
                OutlinedTextField(
                    state = name,
                    modifier = Modifier.fillMaxWidth().focusRequester(focus),
                    label = { Text(stringResource(R.string.ui_player_name)) },
                    supportingText = { Text(stringResource(shownProblem.message())) },
                    isError = shownProblem != null,
                    inputTransformation = InputTransformation.maxLengthTrim(MAX_NAME_LENGTH),
                    lineLimits = TextFieldLineLimits.SingleLine,
                    keyboardOptions = KeyboardOptions(
                        autoCorrectEnabled = false,
                        keyboardType = KeyboardType.Ascii,
                        imeAction = ImeAction.Done,
                    ),
                    onKeyboardAction = { submit() },
                )
            }
        },
        confirmButton = {
            TextButton(onClick = submit, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_add)) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_cancel)) }
        },
    )
}

private const val MAX_NAME_LENGTH = 16

private fun OfflineNameProblem?.message(): Int = when (this) {
    null, OfflineNameProblem.TooShort, OfflineNameProblem.TooLong -> R.string.ui_offline_name_rules
    OfflineNameProblem.WrongCharacters -> R.string.ui_offline_name_characters
    OfflineNameProblem.AlreadyUsed -> R.string.ui_offline_name_used
}

@Preview
@Composable
private fun AccountsScreenPreview() = LauncherTheme {
    AccountsScreen(
        AccountsState(true, SampleData.accounts, SampleData.microsoft.id),
        SignInState.Idle,
    )
}
