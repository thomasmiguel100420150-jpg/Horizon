package app.horizon.launcher.ui.components

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import app.horizon.launcher.ui.theme.rowColor
import net.kdt.pojavlaunch.R

/** Searches while the player types. [busy] shows that the results are still on their way. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun SearchField(state: TextFieldState, placeholder: String, modifier: Modifier = Modifier, busy: Boolean = false) {
    TextField(
        state = state,
        modifier = modifier,
        placeholder = { Text(placeholder) },
        leadingIcon = { if (busy) LoadingIndicator(Modifier.size(24.dp)) else Symbol(R.drawable.sym_search) },
        trailingIcon = {
            if (state.text.isNotEmpty()) {
                ActionIconButton(R.drawable.sym_close, stringResource(R.string.ui_clear), { state.clearText() })
            }
        },
        lineLimits = TextFieldLineLimits.SingleLine,
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Search),
        shape = MaterialTheme.shapes.extraLarge,
        colors = TextFieldDefaults.colors(
            focusedContainerColor = MaterialTheme.colorScheme.rowColor,
            unfocusedContainerColor = MaterialTheme.colorScheme.rowColor,
            focusedIndicatorColor = Color.Transparent,
            unfocusedIndicatorColor = Color.Transparent,
        ),
    )
}
