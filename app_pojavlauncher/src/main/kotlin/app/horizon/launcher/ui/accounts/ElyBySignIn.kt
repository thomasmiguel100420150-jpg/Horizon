package app.horizon.launcher.ui.accounts

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.TextObfuscationMode
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.maxLengthTrim
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.OutlinedSecureTextField
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import app.horizon.launcher.engine.AccountRepository
import app.horizon.launcher.engine.ElyByAnswer
import app.horizon.launcher.engine.UiText
import app.horizon.launcher.engine.asString
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.Symbol
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.R

data class ElyByState(
    val working: Boolean = false,
    val needsCode: Boolean = false,
    val problem: UiText? = null,
    val signedIn: Boolean = false,
)

/** Keeps what was typed while the screen rotates, and nowhere else: a password doesn't belong in saved state. */
class ElyByViewModel(private val accounts: AccountRepository) : ViewModel() {
    val login = TextFieldState()
    val password = TextFieldState()
    val code = TextFieldState()

    private val _state = MutableStateFlow(ElyByState())
    val state: StateFlow<ElyByState> = _state.asStateFlow()
    private var signIn: Job? = null

    fun submit() {
        val name = login.text.trim().toString()
        val secret = password.text.toString()
        val number = code.text.toString()
        val isIncomplete = name.isEmpty() || secret.isEmpty() || (state.value.needsCode && number.isEmpty())
        if (state.value.working || isIncomplete) return
        _state.update { it.copy(working = true, problem = null) }
        signIn = viewModelScope.launch {
            val answer = accounts.signInElyBy(name, secret, number)
            _state.update {
                when (answer) {
                    ElyByAnswer.SignedIn -> ElyByState(signedIn = true)
                    ElyByAnswer.CodeNeeded -> ElyByState(needsCode = true)
                    is ElyByAnswer.Refused -> it.copy(working = false, problem = answer.reason)
                }
            }
        }
    }

    fun forget() {
        signIn?.cancel()
        listOf(login, password, code).forEach { it.clearText() }
        _state.value = ElyByState()
    }
}

/** Asks for the name and the password, and for a code when the account is protected with one. */
@Composable
internal fun ElyBySignIn(model: ElyByViewModel, ownsGame: Boolean, onRegister: () -> Unit, onDone: () -> Unit) {
    val state by model.state.collectAsStateWithLifecycle()
    val close = {
        model.forget()
        onDone()
    }
    LaunchedEffect(state.signedIn) { if (state.signedIn) close() }
    ElyByDialog(state, ownsGame, model.login, model.password, model.code, model::submit, onRegister, close)
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun ElyByDialog(
    state: ElyByState,
    ownsGame: Boolean,
    login: TextFieldState,
    password: TextFieldState,
    code: TextFieldState,
    onSubmit: () -> Unit,
    onRegister: () -> Unit,
    onDismiss: () -> Unit,
) {
    val focus = remember { FocusRequester() }
    val problem = state.problem?.asString()
    LaunchedEffect(state.needsCode) { focus.requestFocus() }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Symbol(R.drawable.sym_apparel) },
        title = { Text(stringResource(R.string.ui_sign_in_elyby)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(12.dp)) {
                val field = Modifier.fillMaxWidth()
                if (state.needsCode) {
                    Text(stringResource(R.string.ui_elyby_code_text))
                    OutlinedTextField(
                        state = code,
                        modifier = field.focusRequester(focus),
                        enabled = !state.working,
                        label = { Text(stringResource(R.string.ui_elyby_code)) },
                        supportingText = problem?.let { { Text(it) } },
                        isError = problem != null,
                        inputTransformation = InputTransformation.maxLengthTrim(MAX_CODE_LENGTH),
                        lineLimits = TextFieldLineLimits.SingleLine,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
                        onKeyboardAction = { onSubmit() },
                    )
                } else {
                    Text(stringResource(if (ownsGame) R.string.ui_elyby_text else R.string.ui_elyby_text_demo))
                    OutlinedTextField(
                        state = login,
                        modifier = field
                            .focusRequester(focus)
                            .semantics { contentType = ContentType.Username + ContentType.EmailAddress },
                        enabled = !state.working,
                        label = { Text(stringResource(R.string.ui_elyby_login)) },
                        isError = problem != null,
                        lineLimits = TextFieldLineLimits.SingleLine,
                        keyboardOptions = KeyboardOptions(
                            autoCorrectEnabled = false,
                            keyboardType = KeyboardType.Email,
                            imeAction = ImeAction.Next,
                        ),
                    )
                    PasswordField(password, problem, !state.working, field, onSubmit)
                    TextButton(onClick = onRegister, shapes = ButtonDefaults.shapes()) {
                        Text(stringResource(R.string.ui_elyby_register))
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onSubmit, shapes = ButtonDefaults.shapes(), enabled = !state.working) {
                Box(contentAlignment = Alignment.Center) {
                    // Only invisible while it works, so that the button keeps its size.
                    Text(stringResource(R.string.ui_sign_in), Modifier.alpha(if (state.working) 0f else 1f))
                    if (state.working) LoadingIndicator(Modifier.size(24.dp))
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_cancel)) }
        },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PasswordField(state: TextFieldState, problem: String?, enabled: Boolean, modifier: Modifier, onDone: () -> Unit) {
    var visible by remember { mutableStateOf(false) }
    OutlinedSecureTextField(
        state = state,
        modifier = modifier.semantics { contentType = ContentType.Password },
        enabled = enabled,
        label = { Text(stringResource(R.string.ui_password)) },
        supportingText = problem?.let { { Text(it) } },
        isError = problem != null,
        textObfuscationMode = if (visible) TextObfuscationMode.Visible else TextObfuscationMode.RevealLastTyped,
        trailingIcon = {
            ActionIconButton(
                icon = if (visible) R.drawable.sym_visibility_off else R.drawable.sym_visibility,
                label = stringResource(if (visible) R.string.ui_hide_password else R.string.ui_show_password),
                onClick = { visible = !visible },
            )
        },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
        onKeyboardAction = { onDone() },
    )
}

private const val MAX_CODE_LENGTH = 8
