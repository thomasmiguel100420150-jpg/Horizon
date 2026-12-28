package app.horizon.launcher.ui.mods

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.InstalledMod
import app.horizon.launcher.ui.components.MessageDialog
import app.horizon.launcher.ui.components.SEPARATOR
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.WithTooltip
import app.horizon.launcher.ui.components.compactNumberText
import app.horizon.launcher.ui.components.fileSizeText
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.crossfade
import net.kdt.pojavlaunch.R

/** The picture of a mod, or a coloured tile when it has none and while it loads. */
@Composable
fun ModPicture(address: String?, modifier: Modifier = Modifier, size: Dp = 48.dp, shape: Shape = MaterialTheme.shapes.medium) {
    var loaded by remember(address) { mutableStateOf(false) }
    Box(
        modifier
            .size(size)
            .clip(shape)
            .background(if (loaded) Color.Transparent else MaterialTheme.colorScheme.secondaryContainer),
        contentAlignment = Alignment.Center,
    ) {
        if (!loaded) Symbol(R.drawable.sym_extension, Modifier.size(size / 2), MaterialTheme.colorScheme.onSecondaryContainer)
        if (address != null) {
            RemotePicture(address, Modifier.fillMaxSize(), onLoaded = { loaded = true })
        }
    }
}

/** Decoration only: the websites don't say what is on their pictures. */
@Composable
fun RemotePicture(address: String, modifier: Modifier = Modifier, onLoaded: () -> Unit = {}) {
    val context = LocalContext.current
    AsyncImage(
        model = remember(address, context) { ImageRequest.Builder(context).data(address).crossfade(true).build() },
        contentDescription = null,
        modifier = modifier,
        onSuccess = { onLoaded() },
        contentScale = ContentScale.Crop,
    )
}

/** Adds a mod, or shows that this is done or on its way. */
@Composable
fun ModStatusButton(name: String, status: ModStatus, onAdd: () -> Unit, onCancel: () -> Unit) {
    when (status) {
        ModStatus.Missing -> AddButton(name, onAdd)
        is ModStatus.Installed -> InstalledMark()
        is ModStatus.Downloading -> {
            val label = stringResource(R.string.ui_cancel)
            WithTooltip(label, above = true) {
                IconButton(onClick = onCancel, shapes = IconButtonDefaults.shapes()) {
                    DownloadProgress(status.progress)
                    Icon(painterResource(R.drawable.sym_close), contentDescription = label, modifier = Modifier.size(16.dp))
                }
            }
        }
    }
}

@Composable
fun AddButton(name: String, onAdd: () -> Unit) {
    val label = stringResource(R.string.ui_mod_add, name)
    WithTooltip(label, above = true) {
        FilledTonalIconButton(onClick = onAdd, shapes = IconButtonDefaults.shapes()) {
            Icon(painterResource(R.drawable.sym_add), contentDescription = label)
        }
    }
}

/** As large as the buttons that it takes turns with. */
@Composable
fun InstalledMark() {
    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
        Icon(
            painterResource(R.drawable.sym_check_circle_fill),
            contentDescription = stringResource(R.string.ui_mod_installed),
            tint = MaterialTheme.colorScheme.primary,
        )
    }
}

@Composable
private fun DownloadProgress(progress: Float?) {
    if (progress == null) {
        CircularProgressIndicator(Modifier.size(36.dp), strokeWidth = 3.dp)
    } else {
        CircularProgressIndicator({ progress }, Modifier.size(36.dp), strokeWidth = 3.dp)
    }
}

/** "Quarry Works  ·  48M downloads" */
@Composable
fun modFacts(author: String?, downloads: Long?): String = listOfNotNull(
    author,
    downloads?.let { stringResource(R.string.ui_mod_downloads, compactNumberText(it)) },
).joinToString(SEPARATOR)

@Composable
fun RemoveModDialog(mod: InstalledMod, onRemove: () -> Unit, onDismiss: () -> Unit) {
    MessageDialog(
        icon = R.drawable.sym_delete,
        title = stringResource(R.string.ui_remove_named, mod.name),
        text = "${mod.fileName}$SEPARATOR${fileSizeText(mod.size)}\n\n${stringResource(R.string.ui_mod_remove_text)}",
        confirmLabel = stringResource(R.string.ui_remove),
        onConfirm = {
            onDismiss()
            onRemove()
        },
        onDismiss = onDismiss,
        destructive = true,
    )
}
