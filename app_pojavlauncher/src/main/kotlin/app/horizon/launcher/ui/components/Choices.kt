package app.horizon.launcher.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ButtonGroupDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.ToggleButton
import androidx.compose.material3.ToggleButtonDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.horizon.launcher.ui.theme.rowColor
import net.kdt.pojavlaunch.R

/** One answer in a [ChoiceLinkRow]. */
data class Choice<T>(val value: T, val title: String, val text: String? = null)

/** Two or three choices next to each other. */
@Composable
fun <T> ChoiceButtons(
    choices: List<Choice<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    icon: ((T) -> Int)? = null,
) {
    Row(
        modifier.fillMaxWidth().selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(ButtonGroupDefaults.ConnectedSpaceBetween),
    ) {
        choices.forEachIndexed { index, choice ->
            ToggleButton(
                checked = choice.value == selected,
                onCheckedChange = { onSelect(choice.value) },
                modifier = Modifier.weight(1f).semantics { role = Role.RadioButton },
                icon = icon?.let { { Symbol(it(choice.value)) } },
                shapes = when (index) {
                    0 -> ButtonGroupDefaults.connectedLeadingButtonShapes()
                    choices.lastIndex -> ButtonGroupDefaults.connectedTrailingButtonShapes()
                    else -> ButtonGroupDefaults.connectedMiddleButtonShapes()
                },
                colors = ToggleButtonDefaults.colors(containerColor = MaterialTheme.colorScheme.rowColor),
                contentPadding = PaddingValues(horizontal = 12.dp),
            ) { ShrinkingText(choice.title, LocalTextStyle.current, minFontSize = 10.sp) }
        }
    }
}

/** A row that shows the current choice, and opens a dialog with all of them. */
@Composable
fun <T> ChoiceLinkRow(
    title: String,
    choices: List<Choice<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    shapes: ListItemShapes,
    modifier: Modifier = Modifier,
    icon: Int? = null,
    enabled: Boolean = true,
    /** Shown when [selected] isn't one of the [choices], for example because it was removed. */
    unknownTitle: String = selected.toString(),
) {
    var open by rememberSaveable { mutableStateOf(false) }
    LinkRow(
        title = title,
        text = choices.firstOrNull { it.value == selected }?.title ?: unknownTitle,
        icon = icon,
        onClick = { open = true },
        shapes = shapes,
        modifier = modifier,
        enabled = enabled,
        trailing = { Symbol(R.drawable.sym_unfold_more) },
    )
    if (open) {
        ChoiceDialog(
            title = title,
            choices = choices,
            selected = selected,
            onSelect = {
                open = false
                onSelect(it)
            },
            onDismiss = { open = false },
        )
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun <T> ChoiceDialog(
    title: String,
    choices: List<Choice<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    onDismiss: () -> Unit,
) {
    val start = choices.indexOfFirst { it.value == selected }.coerceAtLeast(0)
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            // Starts at the current choice, because lists of versions can be long.
            LazyColumn(Modifier.selectableGroup(), state = rememberLazyListState((start - 2).coerceAtLeast(0))) {
                items(choices) { choice ->
                    ChoiceItem(choice, selected = choice.value == selected, onClick = { onSelect(choice.value) })
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_cancel)) }
        },
    )
}

@Composable
private fun <T> ChoiceItem(choice: Choice<T>, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .selectable(selected = selected, role = Role.RadioButton, onClick = onClick)
            .heightIn(min = 56.dp)
            .padding(horizontal = 8.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = selected, onClick = null)
        Spacer(Modifier.width(16.dp))
        Column {
            Text(choice.title, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
            if (choice.text != null) Text(choice.text, style = MaterialTheme.typography.bodyMedium)
        }
    }
}
