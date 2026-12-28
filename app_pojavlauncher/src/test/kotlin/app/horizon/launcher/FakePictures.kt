package app.horizon.launcher

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.asImage
import coil3.decode.DataSource
import coil3.intercept.Interceptor
import coil3.request.ImageResult
import coil3.request.SuccessResult
import kotlin.random.Random

/** Paints something for every address, because the tests have no internet. */
object FakePictures : Interceptor {
    fun install(context: Context) =
        SingletonImageLoader.setUnsafe(ImageLoader.Builder(context).components { add(this@FakePictures) }.build())

    override suspend fun intercept(chain: Interceptor.Chain): ImageResult {
        val address = chain.request.data.toString()
        // Such as https://example.com/trail-map.png and https://example.com/trail-map/1.png
        val picture = if (address.count { it == '/' } == 3) badge(address) else landscape(address)
        return SuccessResult(picture.asImage(), chain.request, DataSource.MEMORY_CACHE) // These don't fade in
    }

    /** Large pixels, the same on the left and on the right. */
    private fun badge(address: String): Bitmap {
        val random = Random(address.hashCode())
        val hue = random.nextFloat() * 360
        val picture = Bitmap.createBitmap(PIXELS + 2, PIXELS + 2, Bitmap.Config.ARGB_8888)
        picture.eraseColor(Color.HSVToColor(floatArrayOf(hue, 0.35f, 0.35f)))
        for (x in 0..PIXELS / 2) {
            for (y in 0 until PIXELS) {
                if (random.nextFloat() > 0.6f) continue
                val color = Color.HSVToColor(floatArrayOf((hue + random.nextInt(50)) % 360, 0.5f, 0.75f + random.nextFloat() / 4))
                picture.setPixel(x + 1, y + 1, color)
                picture.setPixel(PIXELS - x, y + 1, color)
            }
        }
        return Bitmap.createScaledBitmap(picture, 180, 180, false)
    }

    /** Hills made of blocks under a sky. */
    private fun landscape(address: String): Bitmap {
        val random = Random(address.hashCode())
        val hue = random.nextFloat() * 360
        val picture = Bitmap.createBitmap(640, 360, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(picture)
        val paint = Paint()
        val sky = Color.HSVToColor(floatArrayOf(hue, 0.35f, 0.95f))
        paint.shader = LinearGradient(0f, 0f, 0f, 360f, sky, Color.HSVToColor(floatArrayOf((hue + 40) % 360, 0.15f, 1f)), Shader.TileMode.CLAMP)
        canvas.drawPaint(paint)
        paint.shader = null
        for (row in 0..2) {
            paint.color = Color.HSVToColor(floatArrayOf((hue + 90 + row * 15) % 360, 0.3f + row * 0.12f, 0.75f - row * 0.17f))
            var height = 6 + random.nextInt(3) - row * 2
            for (column in 0 until 640 / BLOCK) {
                height = (height + random.nextInt(3) - 1).coerceIn(2, 9)
                canvas.drawRect(
                    column * BLOCK.toFloat(), 360f - height * BLOCK, (column + 1) * BLOCK.toFloat(), 360f, paint,
                )
            }
        }
        return picture
    }

    private const val PIXELS = 8
    private const val BLOCK = 32
}
