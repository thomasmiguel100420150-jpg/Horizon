package app.horizon.launcher.ui.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.padding
import app.horizon.launcher.ui.components.InstallationRow
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.Symbol
import kotlinx.coroutines.launch
import net.kdt.pojavlaunch.R

/** Lets the player choose what "Play" starts, without leaving the home screen. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun InstallationSheet(
    state: HomeState,
    onSelect: (String) -> Unit,
    onNewInstallation: () -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberBottomSheetState(SheetValue.Hidden)
    val scope = rememberCoroutineScope()
    fun closeAnd(action: () -> Unit) {
        action()
        scope.launch { sheetState.hide() }.invokeOnCompletion { onDismiss() }
    }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Text(
            stringResource(R.string.ui_choose_installation),
            modifier = Modifier.padding(horizontal = 24.dp).semantics { heading() },
            style = MaterialTheme.typography.titleLarge,
        )
        val count = state.installations.size + 1
        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
        ) {
            itemsIndexed(state.installations, key = { _, it -> it.id }) { index, installation ->
                val selected = installation.id == state.current?.id
                InstallationRow(
                    installation = installation,
                    catalog = state.catalog,
                    shapes = ListItemDefaults.segmentedShapes(index, count),
                    onClick = { closeAnd { onSelect(installation.id) } },
                    selected = selected,
                    trailing = if (selected) ({ Symbol(R.drawable.sym_check) }) else null,
                )
            }
            item {
                LinkRow(
                    title = stringResource(R.string.ui_new_installation),
                    icon = R.drawable.sym_add,
                    onClick = { closeAnd(onNewInstallation) },
                    shapes = ListItemDefaults.segmentedShapes(count - 1, count),
                )
            }
        }
    }
}
