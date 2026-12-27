package app.horizon.launcher.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import net.kdt.pojavlaunch.R

/** Roundness of the headline letters, from 0 (sharp) to 100 (fully round). */
private const val HEADLINE_ROUNDNESS = 60f

private val HeadlineWeight = FontWeight(640)
private val HeadlineEmphasizedWeight = FontWeight(780)

/**
 * Google Sans Flex, used for names and headlines. The file holds the Latin letters only: other
 * scripts, and everything on Android 7, use the system font.
 */
@OptIn(ExperimentalTextApi::class)
private fun headlineFont(weight: FontWeight) = Font(
    resId = R.font.google_sans_flex,
    weight = weight,
    variationSettings = FontVariation.Settings(
        FontVariation.weight(weight.weight),
        FontVariation.Setting("ROND", HEADLINE_ROUNDNESS),
    ),
)

internal val HeadlineFontFamily = FontFamily(
    headlineFont(FontWeight.Medium),
    headlineFont(HeadlineWeight),
    headlineFont(HeadlineEmphasizedWeight),
)

private fun TextStyle.headline(weight: FontWeight = HeadlineWeight) =
    copy(fontFamily = HeadlineFontFamily, fontWeight = weight)

internal val LauncherTypography: Typography = Typography().run {
    copy(
        displayLarge = displayLarge.headline(),
        displayMedium = displayMedium.headline(),
        displaySmall = displaySmall.headline(),
        headlineLarge = headlineLarge.headline(),
        headlineMedium = headlineMedium.headline(),
        headlineSmall = headlineSmall.headline(),
        titleLarge = titleLarge.headline(),
        displayLargeEmphasized = displayLargeEmphasized.headline(HeadlineEmphasizedWeight),
        displayMediumEmphasized = displayMediumEmphasized.headline(HeadlineEmphasizedWeight),
        displaySmallEmphasized = displaySmallEmphasized.headline(HeadlineEmphasizedWeight),
        headlineLargeEmphasized = headlineLargeEmphasized.headline(HeadlineEmphasizedWeight),
        headlineMediumEmphasized = headlineMediumEmphasized.headline(HeadlineEmphasizedWeight),
        headlineSmallEmphasized = headlineSmallEmphasized.headline(HeadlineEmphasizedWeight),
        titleLargeEmphasized = titleLargeEmphasized.headline(HeadlineEmphasizedWeight),
    )
}
