package net.kdt.pojavlaunch.authenticator.elyby

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect

private const val FACE_SIZE = 128

/** The front of the head with the hat over it, or null when [png] isn't a skin. */
fun faceOfSkin(png: ByteArray): Bitmap? {
    val skin = BitmapFactory.decodeByteArray(png, 0, png.size) ?: return null
    val scale = skin.width / 64 // Some skins have more detail
    if (scale == 0 || skin.height < 16 * scale) return null
    val face = Bitmap.createBitmap(FACE_SIZE, FACE_SIZE, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(face)
    val sharp = Paint().apply { isFilterBitmap = false }
    for (left in if (skin.hasHat(scale)) intArrayOf(8, 40) else intArrayOf(8)) {
        val part = Rect(left * scale, 8 * scale, (left + 8) * scale, 16 * scale)
        canvas.drawBitmap(skin, part, Rect(0, 0, FACE_SIZE, FACE_SIZE), sharp)
    }
    return face
}

/** Old skins can have one solid color in the half with the hat. The game doesn't show that either. */
private fun Bitmap.hasHat(scale: Int): Boolean {
    if (height != 32 * scale) return true
    val half = IntArray(width / 2 * height)
    getPixels(half, 0, width / 2, width / 2, 0, width / 2, height)
    return half.any { Color.alpha(it) < 128 }
}
