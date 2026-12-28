package app.horizon.launcher.ui.components

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.toPath
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.CacheDrawScope
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Matrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.horizon.launcher.engine.Installation
import app.horizon.launcher.ui.theme.LauncherTheme
import app.horizon.launcher.ui.theme.LocalDarkTheme
import app.horizon.launcher.ui.theme.Palette
import app.horizon.launcher.ui.theme.mineralColorScheme
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/** The colours of a landscape: day in the light theme, night in the dark one. */
@Immutable
data class StrataColors(
    val skyTop: Color,
    val skyBottom: Color,
    val sun: Color,
    val farHills: Color,
    /** The front of the landscape. Text goes on this one. */
    val ground: Color,
    val onGround: Color,
    val onGroundVariant: Color,
    val ore: Color,
)

fun ColorScheme.strataColors(dark: Boolean): StrataColors = if (dark) {
    StrataColors(
        skyTop = surfaceContainerLowest,
        skyBottom = onPrimaryFixedVariant,
        sun = tertiaryFixedDim,
        farHills = lerp(onPrimaryFixedVariant, primaryFixedDim, 0.12f),
        ground = lerp(onPrimaryFixed, onPrimaryFixedVariant, 0.28f),
        onGround = primaryFixed,
        onGroundVariant = primaryFixedDim,
        ore = tertiaryFixedDim,
    )
} else {
    StrataColors(
        skyTop = primaryFixed,
        skyBottom = lerp(primaryFixed, surfaceBright, 0.8f),
        sun = tertiaryFixedDim,
        farHills = primaryFixedDim,
        ground = onPrimaryFixedVariant,
        onGround = Color.White,
        onGroundVariant = primaryFixed,
        ore = tertiaryFixedDim,
    )
}

/** Every installation has its own landscape and mineral, picked from its id. */
val Installation.seed: Int get() = id.hashCode()

@Composable
fun strataColorsFor(seed: Int): StrataColors {
    val dark = LocalDarkTheme.current
    return remember(seed, dark) {
        val palette = Palette.minerals[seed.mod(Palette.minerals.size)]
        palette.mineralColorScheme(dark).strataColors(dark)
    }
}

/**
 * A landscape of stepped hills. The sun stands at [sunHeight], from 0 (just rising) to 1 (noon), and
 * turns by [sunRotation] degrees. Both are read while drawing, so animating them is cheap.
 */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun StrataArtwork(
    seed: Int,
    modifier: Modifier = Modifier,
    colors: StrataColors = strataColorsFor(seed),
    stepSize: Dp = 14.dp,
    sunHeight: () -> Float = { DEFAULT_SUN_HEIGHT },
    sunRotation: () -> Float = { 0f },
) {
    val sunShape = MaterialShapes.Sunny.toPath()
    Spacer(
        modifier.drawWithCache {
            val landscape = Landscape(seed, colors, stepSize)
            val sky = Brush.verticalGradient(listOf(colors.skyTop, colors.skyBottom))
            val sun = landscape.sunPath(sunShape)
            onDrawBehind {
                drawRect(sky)
                drawSun(landscape, sun, colors.sun, sunHeight(), sunRotation())
                clipRect { landscape.hills.forEach { hill -> drawPath(hill.path, hill.color) } }
                drawPath(landscape.ores, colors.ore)
            }
        },
    )
}

const val DEFAULT_SUN_HEIGHT = 0.72f

private fun DrawScope.drawSun(landscape: Landscape, sun: Path, color: Color, height: Float, rotation: Float) {
    val lowest = landscape.horizon + landscape.sunRadius * 0.3f
    val highest = landscape.sunRadius * 1.45f
    val y = lowest + (highest - lowest) * height.coerceIn(0f, 1f)
    translate(landscape.sunX, y) {
        rotate(rotation, pivot = Offset.Zero) { drawPath(sun, color) }
    }
}

private class Hill(val path: Path, val color: Color)

/** Works out the hills for one size. Built only when the size, the seed or the colours change. */
private class Landscape(
    val hills: List<Hill>,
    val ores: Path,
    val sunX: Float,
    val sunRadius: Float,
    /** The height of the farthest hills, where the sun comes up. */
    val horizon: Float,
) {
    fun sunPath(shape: Path): Path = Path().apply {
        addPath(shape)
        transform(
            Matrix().apply {
                scale(sunRadius * 2, sunRadius * 2)
                translate(-0.5f, -0.5f)
            },
        )
    }
}

private fun CacheDrawScope.Landscape(seed: Int, colors: StrataColors, stepSize: Dp): Landscape {
    val random = Random(seed)
    val step = stepSize.toPx()
    val columns = (size.width / step).toInt() + 2
    val sunX = size.width * (0.24f + random.nextFloat() * 0.5f)

    val hills = mutableListOf<Hill>()
    val ores = Path()
    var horizon = size.height
    repeat(HILL_COUNT) { index ->
        val depth = index / (HILL_COUNT - 1f)
        // The farthest hills start at 40 % of the height, the nearest ones at 88 %.
        val base = size.height * (0.4f + 0.48f * depth)
        val swing = size.height * (0.17f - 0.06f * depth)
        val waves = List(3) { Wave(random, columns) }
        val tops = List(columns) { column ->
            val top = base + swing * waves.sumOf { it.at(column) }.toFloat() / waves.size
            (top / step).roundToInt() * step
        }
        if (index == 0) horizon = tops[(sunX / step).toInt().coerceIn(tops.indices)]
        hills += Hill(steps(tops, step, size), lerp(colors.farHills, colors.ground, depth))
        if (index >= HILL_COUNT - 2) ores.addOres(random, tops, step, size)
    }
    val radius = max(step * 1.6f, minOf(size.width, size.height) * 0.13f)
    return Landscape(hills, ores, sunX, radius, horizon)
}

private class Wave(random: Random, columns: Int) {
    private val length = columns * (0.35 + random.nextDouble() * 0.9)
    private val offset = random.nextDouble() * 2 * PI

    fun at(column: Int): Double = sin(column / length * 2 * PI + offset)
}

private fun steps(tops: List<Float>, step: Float, size: Size): Path = Path().apply {
    // A little deeper than the picture, which cuts it off. Some phones draw soft edges, and this one would look
    // like a line above the ground.
    val bottom = size.height + 2f
    moveTo(0f, bottom)
    tops.forEachIndexed { column, top ->
        lineTo(column * step, top)
        lineTo((column + 1) * step, top)
    }
    lineTo(tops.size * step, bottom)
    close()
}

/** A few veins of ore, two to four blocks each, below the surface of a hill. */
private fun Path.addOres(random: Random, tops: List<Float>, step: Float, size: Size) {
    val block = step * 0.5f
    repeat(tops.size / 9 + 1) {
        val column = random.nextInt(tops.size)
        val x = column * step
        if (x + block * 3 > size.width) return@repeat
        val y = tops[column] + step * random.nextInt(1, 4)
        val cells = listOf(Offset(0f, 0f), Offset(1f, 0f), Offset(1f, 1f), Offset(2f, 1f)).take(random.nextInt(2, 5))
        cells.forEach { cell ->
            val corner = Offset(x + cell.x * block, y + cell.y * block)
            if (corner.y + block < size.height) addRect(Rect(corner, Size(block, block)))
        }
    }
}

private const val HILL_COUNT = 5

/** The landscape of an installation as a small picture, for lists. */
@Composable
fun InstallationTile(
    installation: Installation,
    modifier: Modifier = Modifier,
    size: Dp = 56.dp,
) = StrataTile(installation.seed, modifier, size)

/** The same for Minecraft in Rust, which there is only one of. */
@Composable
fun RustTile(modifier: Modifier = Modifier, size: Dp = 56.dp) = StrataTile(RUST_SEED, modifier, size)

@Composable
private fun StrataTile(seed: Int, modifier: Modifier, size: Dp) {
    Surface(modifier.size(size), shape = MaterialTheme.shapes.large) {
        StrataArtwork(
            seed = seed,
            modifier = Modifier.fillMaxSize(),
            stepSize = size / 11,
            sunHeight = { 0.9f },
        )
    }
}

/** A landscape in amber, which comes closest to rust. */
private const val RUST_SEED = 3

@Preview(widthDp = 360)
@Composable
private fun StrataArtworkPreview() = LauncherTheme {
    StrataArtwork(seed = 4, modifier = Modifier.aspectRatio(1.4f))
}
