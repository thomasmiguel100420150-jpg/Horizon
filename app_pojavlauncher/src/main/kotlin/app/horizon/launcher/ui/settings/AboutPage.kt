package app.horizon.launcher.ui.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.horizon.launcher.ui.components.Group
import app.horizon.launcher.ui.components.LinkRow
import app.horizon.launcher.ui.components.StrataArtwork
import app.horizon.launcher.ui.components.Symbol
import app.horizon.launcher.ui.components.strataColorsFor
import app.horizon.launcher.ui.home.WELCOME_SEED
import app.horizon.launcher.ui.theme.LauncherTheme
import net.kdt.pojavlaunch.BuildConfig
import net.kdt.pojavlaunch.R

/** A project this launcher is built on. */
private data class Credit(val name: String, val license: String, val url: String)

private val Credits = listOf(
    Credit("Amethyst (AngelAuraMC)", "LGPL-3.0", "https://github.com/AngelAuraMC/Amethyst-Android"),
    Credit("PojavLauncher", "LGPL-3.0", "https://github.com/PojavLauncherTeam/PojavLauncher"),
    Credit("authlib-injector", "AGPL-3.0", "https://github.com/yushijinhun/authlib-injector"),
    Credit("Jetpack Compose", "Apache-2.0", "https://developer.android.com/compose"),
    Credit("Material Symbols", "Apache-2.0", "https://fonts.google.com/icons"),
    Credit("Google Sans Flex", "OFL-1.1", "https://fonts.google.com/specimen/Google+Sans+Flex"),
)

@Composable
fun AboutPage(
    modifier: Modifier = Modifier,
    versionName: String = BuildConfig.VERSION_NAME,
    onBack: (() -> Unit)? = null,
    onRunInstaller: () -> Unit = {},
    onMoreTools: () -> Unit = {},
    onOpenWebsite: (url: String) -> Unit = {},
) {
    SettingsList(R.string.ui_settings_about, modifier, onBack) {
        AppCard(versionName)
        Group(title = stringResource(R.string.ui_tools)) {
            item { shapes ->
                LinkRow(
                    title = stringResource(R.string.ui_run_installer),
                    text = stringResource(R.string.ui_run_installer_text),
                    icon = R.drawable.sym_extension,
                    onClick = onRunInstaller,
                    shapes = shapes,
                )
            }
            item { shapes ->
                LinkRow(
                    title = stringResource(R.string.ui_more_tools),
                    text = stringResource(R.string.ui_more_tools_text),
                    icon = R.drawable.sym_handyman,
                    onClick = onMoreTools,
                    shapes = shapes,
                    trailing = { Symbol(R.drawable.sym_open_in_new) },
                )
            }
        }
        Group(title = stringResource(R.string.ui_credits)) {
            Credits.forEach { credit ->
                item { shapes ->
                    LinkRow(
                        title = credit.name,
                        text = credit.license,
                        onClick = { onOpenWebsite(credit.url) },
                        shapes = shapes,
                        trailing = { Symbol(R.drawable.sym_open_in_new) },
                    )
                }
            }
        }
        Text(
            stringResource(R.string.ui_disclaimer),
            modifier = Modifier.padding(horizontal = 16.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun AppCard(versionName: String) {
    val colors = strataColorsFor(WELCOME_SEED)
    Surface(shape = MaterialTheme.shapes.extraLargeIncreased, color = colors.ground, contentColor = colors.onGround) {
        Column {
            StrataArtwork(WELCOME_SEED, Modifier.fillMaxWidth().height(120.dp), colors, stepSize = 10.dp)
            Column(Modifier.padding(start = 24.dp, end = 24.dp, top = 4.dp, bottom = 24.dp)) {
                Text(stringResource(R.string.app_name), style = MaterialTheme.typography.headlineSmallEmphasized)
                Text(
                    stringResource(R.string.ui_app_version, versionName, BuildConfig.ENGINE_VERSION),
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onGroundVariant,
                )
            }
        }
    }
}

@Preview
@Composable
private fun AboutPagePreview() = LauncherTheme { AboutPage(versionName = "1.0.0", onBack = {}) }
