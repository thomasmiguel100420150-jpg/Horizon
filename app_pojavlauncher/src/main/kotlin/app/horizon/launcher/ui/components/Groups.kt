package app.horizon.launcher.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ListItemColors
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.ListItemShapes
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.unit.dp
import app.horizon.launcher.ui.theme.rowColor
import kotlin.math.roundToInt

/** Collects the rows of a [Group], so that the first and the last one get rounder corners. */
class GroupScope {
    internal val items = mutableListOf<@Composable (ListItemShapes) -> Unit>()

    fun item(content: @Composable (shapes: ListItemShapes) -> Unit) {
        items += content
    }
}

/** Rows that belong together, with an optional title above them. */
@Composable
fun Group(
    modifier: Modifier = Modifier,
    title: String? = null,
    content: GroupScope.() -> Unit,
) {
    val items = GroupScope().apply(content).items
    if (items.isEmpty()) return
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap)) {
        if (title != null) GroupTitle(title)
        items.forEachIndexed { index, item ->
            item(ListItemDefaults.segmentedShapes(index, items.size))
        }
    }
}

@Composable
fun GroupTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier
            .padding(start = 16.dp, top = 8.dp, bottom = 8.dp)
            .semantics { heading() },
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.primary,
    )
}

/** The colours of every row in the launcher. */
@Composable
fun rowColors(): ListItemColors =
    ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.rowColor)

/** A row that opens something. */
@Composable
fun LinkRow(
    title: String,
    onClick: () -> Unit,
    shapes: ListItemShapes,
    modifier: Modifier = Modifier,
    text: String? = null,
    @DrawableRes icon: Int? = null,
    enabled: Boolean = true,
    trailing: @Composable (() -> Unit)? = null,
) {
    SegmentedListItem(
        onClick = onClick,
        shapes = shapes,
        modifier = modifier,
        enabled = enabled,
        leadingContent = icon?.let { { Symbol(it) } },
        trailingContent = trailing,
        supportingContent = text?.let { { Text(it) } },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) { RowTitle(title) }
}

/** Words that don't fit in a line, such as "Controller-Unterstützung", get a hyphen. */
@Composable
private fun RowTitle(title: String, modifier: Modifier = Modifier) {
    Text(title, modifier, style = LocalTextStyle.current.copy(hyphens = Hyphens.Auto))
}

/** A row with a switch. The whole row can be tapped. */
@Composable
fun SwitchRow(
    title: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    shapes: ListItemShapes,
    modifier: Modifier = Modifier,
    text: String? = null,
    @DrawableRes icon: Int? = null,
    enabled: Boolean = true,
) {
    SegmentedListItem(
        checked = checked,
        onCheckedChange = onCheckedChange,
        // A checked row keeps its shape: the switch already shows the state.
        shapes = ListItemShapes(
            shapes.shape, shapes.shape, shapes.pressedShape, shapes.focusedShape, shapes.hoveredShape, shapes.draggedShape,
        ),
        modifier = modifier.semantics { role = Role.Switch },
        enabled = enabled,
        leadingContent = icon?.let { { Symbol(it) } },
        trailingContent = { Switch(checked = checked, onCheckedChange = null, enabled = enabled) },
        supportingContent = text?.let { { Text(it) } },
        verticalAlignment = Alignment.CenterVertically,
        colors = with(MaterialTheme.colorScheme) {
            ListItemDefaults.segmentedColors(
                containerColor = rowColor,
                selectedContainerColor = rowColor,
                selectedContentColor = onSurface,
                selectedLeadingContentColor = onSurfaceVariant,
                selectedSupportingContentColor = onSurfaceVariant,
            )
        },
    ) { RowTitle(title) }
}

/** One of several choices, of which exactly one is picked. */
@Composable
fun ChoiceRow(
    title: String,
    selected: Boolean,
    onClick: () -> Unit,
    shapes: ListItemShapes,
    modifier: Modifier = Modifier,
    text: String? = null,
    enabled: Boolean = true,
    trailing: @Composable (() -> Unit)? = null,
) {
    SegmentedListItem(
        selected = selected,
        onClick = onClick,
        shapes = shapes,
        modifier = modifier.semantics { role = Role.RadioButton },
        enabled = enabled,
        leadingContent = { RadioButton(selected = selected, onClick = null, enabled = enabled) },
        trailingContent = trailing,
        supportingContent = text?.let { { Text(it) } },
        verticalAlignment = Alignment.CenterVertically,
        colors = rowColors(),
    ) { RowTitle(title) }
}

/**
 * A row with a slider. The number follows the finger, and [onValueChange] is called once the finger
 * is lifted.
 */
@Composable
fun SliderRow(
    title: String,
    value: Int,
    range: IntRange,
    step: Int,
    onValueChange: (Int) -> Unit,
    valueText: @Composable (Int) -> String,
    shapes: ListItemShapes,
    modifier: Modifier = Modifier,
    text: String? = null,
    @DrawableRes icon: Int? = null,
    enabled: Boolean = true,
) {
    val slider = remember(range) { SliderState(value.toFloat(), trackRange = range.first.toFloat()..range.last.toFloat()) }
    LaunchedEffect(value) { slider.value = value.toFloat() } // It can also change somewhere else
    val shown = slider.value.roundToInt()
    val label = valueText(shown)
    SegmentedListItem(
        shapes = shapes,
        modifier = modifier,
        enabled = enabled,
        leadingContent = icon?.let { { Symbol(it) } },
        supportingContent = {
            Column {
                if (text != null) Text(text)
                Slider(
                    state = slider,
                    onValueChange = { position ->
                        val steps = ((position - range.first) / step).roundToInt()
                        slider.value = (range.first + steps * step).coerceIn(range).toFloat()
                    },
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .semantics {
                            contentDescription = title
                            stateDescription = label
                        },
                    enabled = enabled,
                    onValueChangeFinished = {
                        val chosen = slider.value.roundToInt()
                        if (chosen != value) onValueChange(chosen)
                    },
                )
            }
        },
        colors = rowColors(),
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            RowTitle(title, Modifier.weight(1f))
            Text(label, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
        }
    }
}
