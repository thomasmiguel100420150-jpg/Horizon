package app.vessel.ui

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.GLES20
import android.util.Log
import android.view.MotionEvent
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import app.vessel.core.DeviceCheck
import app.vessel.vm.Frame
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Semaphore

/** Where the iPhone's picture sits inside the view, keeping its shape. */
fun fit(viewW: Int, viewH: Int, w: Int, h: Int): Rect {
    val s = minOf(viewW.toFloat() / w, viewH.toFloat() / h)
    val dw = (w * s).toInt(); val dh = (h * s).toInt()
    return Rect((viewW - dw) / 2, (viewH - dh) / 2, (viewW + dw) / 2, (viewH + dh) / 2)
}

private interface Presenter {
    fun draw(frame: Frame, viewW: Int, viewH: Int)
    fun release()
}

/** Shows frames with OpenGL ES, falling back to software drawing if that fails at any point. */
@SuppressLint("ViewConstructor")
class ScreenView(context: Context, private val softwareOnly: Boolean, private val onTouch: (Int, Int, Boolean) -> Unit) : SurfaceView(context), SurfaceHolder.Callback {
    @Volatile var frame: Frame? = null
        set(v) { field = v; v?.damageAll(); wake.release() }
    private val wake = Semaphore(0)
    private var thread: Thread? = null
    @Volatile private var running = false
    @Volatile private var viewW = 1
    @Volatile private var viewH = 1

    init { holder.addCallback(this); keepScreenOn = true }

    fun frameArrived() = wake.release()

    override fun surfaceCreated(h: SurfaceHolder) {
        running = true
        thread = Thread({ render(h.surface) }, "screen").apply { start() }
    }
    override fun surfaceChanged(h: SurfaceHolder, f: Int, w: Int, hh: Int) { viewW = w; viewH = hh; frame?.damageAll(); wake.release() }
    override fun surfaceDestroyed(h: SurfaceHolder) { running = false; wake.release(); thread?.join(); thread = null }

    private fun render(surface: Surface) {
        var presenter: Presenter = if (softwareOnly) CanvasPresenter(surface) else try { GlPresenter(surface) } catch (e: Exception) {
            Log.w("Vessel", "OpenGL unavailable, drawing in software", e); CanvasPresenter(surface)
        }
        frame?.damageAll()
        while (running) {
            wake.acquire(); wake.drainPermits()
            val f = frame ?: continue
            if (!running) break
            try { presenter.draw(f, viewW, viewH) } catch (e: Exception) {
                presenter.release()
                if (presenter is CanvasPresenter) { Log.e("Vessel", "cannot draw", e); return }
                Log.w("Vessel", "OpenGL failed, drawing in software", e)
                presenter = CanvasPresenter(surface); f.damageAll(); wake.release()
            }
        }
        presenter.release()
    }

    private var tracking = false

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        val f = frame ?: return true
        val r = fit(width, height, f.width, f.height)
        // The engine's touch panel tracks one finger, so follow the first and ignore the rest.
        val x = ((e.getX(0) - r.left) * f.width / r.width()).toInt(); val y = ((e.getY(0) - r.top) * f.height / r.height()).toInt()
        val cx = x.coerceIn(0, f.width - 1); val cy = y.coerceIn(0, f.height - 1)
        when (e.actionMasked) {
            // Starting just outside still counts, which is what makes swipes from the screen edge possible.
            MotionEvent.ACTION_DOWN -> { tracking = true; onTouch(cx, cy, true) }
            MotionEvent.ACTION_MOVE -> if (tracking) onTouch(cx, cy, true)
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (tracking) { tracking = false; onTouch(cx, cy, false) }
            MotionEvent.ACTION_POINTER_UP -> if (e.actionIndex == 0 && tracking) { tracking = false; onTouch(cx, cy, false) }
        }
        return true
    }
}

private class CanvasPresenter(private val surface: Surface) : Presenter {
    private var bitmap: Bitmap? = null
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG).apply { isDither = false }
    private val opaque = Paint().apply { color = Color.BLACK }

    override fun draw(frame: Frame, viewW: Int, viewH: Int) {
        val bmp = bitmap?.takeIf { it.width == frame.width && it.height == frame.height }
            ?: Bitmap.createBitmap(frame.width, frame.height, Bitmap.Config.ARGB_8888).also { it.setHasAlpha(false); bitmap = it }
        if (!frame.take { _, _ -> frame.pixels.rewind(); bmp.copyPixelsFromBuffer(frame.pixels) }) return
        val c = surface.lockCanvas(null)
        try { c.drawPaint(opaque); c.drawBitmap(bmp, null, fit(viewW, viewH, frame.width, frame.height), paint) } finally { surface.unlockCanvasAndPost(c) }
    }
    override fun release() { bitmap?.recycle(); bitmap = null }
}

private class GlPresenter(surface: Surface) : Presenter {
    private val dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    private var ctx = EGL14.EGL_NO_CONTEXT
    private var win = EGL14.EGL_NO_SURFACE
    private var texW = 0
    private var texH = 0

    init {
        try {
            check(EGL14.eglInitialize(dpy, IntArray(1), 0, IntArray(1), 0)) { "eglInitialize" }
            val cfg = arrayOfNulls<EGLConfig>(1)
            EGL14.eglChooseConfig(dpy, intArrayOf(EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_NONE), 0, cfg, 0, 1, IntArray(1), 0)
            ctx = EGL14.eglCreateContext(dpy, checkNotNull(cfg[0]) { "no config" }, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
            win = EGL14.eglCreateWindowSurface(dpy, cfg[0], surface, intArrayOf(EGL14.EGL_NONE), 0)
            check(EGL14.eglMakeCurrent(dpy, win, win, ctx)) { "eglMakeCurrent" }
            // An emulated GPU would only add overhead to plain software drawing.
            check(DeviceCheck.isHardwareGl(GLES20.glGetString(GLES20.GL_RENDERER))) { "no hardware renderer" }
            val prog = GLES20.glCreateProgram()
            for ((type, src) in listOf(GLES20.GL_VERTEX_SHADER to VERTEX, GLES20.GL_FRAGMENT_SHADER to FRAGMENT)) {
                val sh = GLES20.glCreateShader(type); GLES20.glShaderSource(sh, src); GLES20.glCompileShader(sh); GLES20.glAttachShader(prog, sh)
            }
            GLES20.glLinkProgram(prog)
            val ok = IntArray(1); GLES20.glGetProgramiv(prog, GLES20.GL_LINK_STATUS, ok, 0); check(ok[0] != 0) { GLES20.glGetProgramInfoLog(prog) }
            GLES20.glUseProgram(prog)
            val quad = ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer().put(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)).apply { rewind() }
            val pos = GLES20.glGetAttribLocation(prog, "p")
            GLES20.glEnableVertexAttribArray(pos); GLES20.glVertexAttribPointer(pos, 2, GLES20.GL_FLOAT, false, 0, quad)
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, IntArray(1).also { GLES20.glGenTextures(1, it, 0) }[0])
            for ((k, v) in listOf(GLES20.GL_TEXTURE_MIN_FILTER to GLES20.GL_LINEAR, GLES20.GL_TEXTURE_MAG_FILTER to GLES20.GL_LINEAR, GLES20.GL_TEXTURE_WRAP_S to GLES20.GL_CLAMP_TO_EDGE, GLES20.GL_TEXTURE_WRAP_T to GLES20.GL_CLAMP_TO_EDGE))
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, k, v)
        } catch (e: Exception) { release(); throw e }
    }

    override fun draw(frame: Frame, viewW: Int, viewH: Int) {
        val changed = frame.take { first, rows ->
            val b = frame.pixels
            if (texW != frame.width || texH != frame.height) {
                b.rewind(); texW = frame.width; texH = frame.height
                GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, texW, texH, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, b)
            } else {
                b.position(first * texW * 4)
                GLES20.glTexSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, first, texW, rows, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, b)
            }
        }
        if (!changed) return
        GLES20.glClearColor(0f, 0f, 0f, 1f); GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
        val r = fit(viewW, viewH, texW, texH)
        GLES20.glViewport(r.left, viewH - r.bottom, r.width(), r.height())
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        val err = GLES20.glGetError(); check(err == GLES20.GL_NO_ERROR) { "GL error $err" }
        check(EGL14.eglSwapBuffers(dpy, win)) { "eglSwapBuffers" }
    }

    override fun release() {
        EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
        if (win != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, win)
        if (ctx != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(dpy, ctx)
        win = EGL14.EGL_NO_SURFACE; ctx = EGL14.EGL_NO_CONTEXT
    }

    private companion object {
        const val VERTEX = "attribute vec2 p; varying vec2 t; void main(){ t = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }"
        const val FRAGMENT = "precision mediump float; varying vec2 t; uniform sampler2D s; void main(){ gl_FragColor = vec4(texture2D(s,t).rgb,1.); }"
    }
}
