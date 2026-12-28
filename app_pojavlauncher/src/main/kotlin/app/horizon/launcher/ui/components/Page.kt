package app.horizon.launcher.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.plus
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MediumFlexibleTopAppBar
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.dropUnlessResumed
import app.horizon.launcher.ui.theme.pageColor
import net.kdt.pojavlaunch.R

/** Below this height, a screen keeps its title small. */
private val LowScreen = 480.dp

/**
 * The frame of every screen except the first one: a title that gets smaller while scrolling, and
 * room for the system bars and the keyboard.
 */
@Composable
fun Page(
    title: String,
    modifier: Modifier = Modifier,
    /** Null for the first screen of a section, and for one that is shown next to its list. */
    onBack: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {},
    floatingActionButton: @Composable () -> Unit = {},
    subtitle: String? = null,
    content: @Composable (PaddingValues) -> Unit,
) {
    val low = LocalWindowInfo.current.containerDpSize.height < LowScreen
    val scrollBehavior =
        if (low) TopAppBarDefaults.pinnedScrollBehavior() else TopAppBarDefaults.exitUntilCollapsedScrollBehavior()
    val titleText = @Composable { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) }
    val subtitleText = subtitle?.let { @Composable { Text(it, maxLines = 1, overflow = TextOverflow.Ellipsis) } }
    val navigationIcon = @Composable {
        if (onBack != null) {
            ActionIconButton(R.drawable.sym_arrow_back, stringResource(R.string.ui_back), dropUnlessResumed(block = onBack))
        }
    }
    val pageColor = MaterialTheme.colorScheme.pageColor
    val colors = TopAppBarDefaults.topAppBarColors(containerColor = pageColor, scrolledContainerColor = pageColor)
    Scaffold(
        modifier = modifier.nestedScroll(scrollBehavior.nestedScrollConnection),
        topBar = {
            // As wide as the column below it, so that the title starts where the rows do.
            Box(
                Modifier
                    .fillMaxWidth()
                    .background(pageColor)
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)),
                contentAlignment = Alignment.TopCenter,
            ) {
                val barWidth = Modifier.widthIn(max = ReadableWidth + PageMargin * 2)
                if (low) {
                    TopAppBar(
                        titleText, subtitleText ?: {}, barWidth, navigationIcon, actions, colors = colors,
                        scrollBehavior = scrollBehavior,
                    )
                } else {
                    MediumFlexibleTopAppBar(
                        titleText, barWidth, subtitleText, navigationIcon, actions, colors = colors,
                        scrollBehavior = scrollBehavior,
                    )
                }
            }
        },
        floatingActionButton = floatingActionButton,
        containerColor = pageColor,
        contentWindowInsets = WindowInsets.safeDrawing,
        content = content,
    )
}

/** A [Page] with a list that stays readable on wide screens. */
@Composable
fun ListPage(
    title: String,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {},
    floatingActionButton: @Composable () -> Unit = {},
    /** More room at the end, so that a floating button doesn't cover the last row. */
    bottomPadding: Dp = 24.dp,
    listState: LazyListState = rememberLazyListState(),
    subtitle: String? = null,
    content: LazyListScope.() -> Unit,
) {
    Page(title, modifier, onBack, actions, floatingActionButton, subtitle) { padding ->
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                state = listState,
                contentPadding = padding + PaddingValues(start = PageMargin, end = PageMargin, top = 8.dp, bottom = bottomPadding),
                horizontalAlignment = Alignment.CenterHorizontally,
                content = content,
            )
        }
    }
}

/** The widest a column of text or settings gets. */
val ReadableWidth = 720.dp

/** Between the content of a page and its edges. */
private val PageMargin = 16.dp

fun Modifier.readableWidth(): Modifier = widthIn(max = ReadableWidth).fillMaxWidth()
