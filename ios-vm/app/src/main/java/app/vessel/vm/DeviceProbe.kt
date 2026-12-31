package app.vessel.vm

import android.app.ActivityManager
import android.content.Context
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.GLES20
import android.os.Build
import app.vessel.core.DeviceFacts
import java.io.File
import java.util.concurrent.TimeUnit

object DeviceProbe {
    /** Slow (starts the engine once); call off the main thread. */
    fun read(context: Context): DeviceFacts {
        val mem = ActivityManager.MemoryInfo().also { context.getSystemService(ActivityManager::class.java).getMemoryInfo(it) }
        val error = tryEngine(context)
        return DeviceFacts(Build.SUPPORTED_ABIS.toList(), Build.VERSION.SDK_INT, mem.totalMem, context.filesDir.usableSpace,
            Runtime.getRuntime().availableProcessors(), error == null, error, glRenderer())
    }

    fun engine(context: Context) = File(context.applicationInfo.nativeLibraryDir, "libvesselengine.so")

    /** Creates a machine without running it, which proves the engine loads and may allocate JIT memory. */
    private fun tryEngine(context: Context): String? = try {
        val p = ProcessBuilder(engine(context).path, "-M", "none", "-accel", "tcg", "-display", "none", "-nodefaults", "-S", "-monitor", "stdio")
            .redirectErrorStream(true).start()
        p.outputStream.use { it.write("quit\n".toByteArray()) }
        val text = StringBuilder()
        val reader = Thread { runCatching { p.inputStream.bufferedReader().forEachLine { text.appendLine(it) } } }.apply { start() }
        if (!p.waitFor(20, TimeUnit.SECONDS)) { p.destroyForcibly(); "It didn't respond." }
        else { reader.join(1000); if (p.exitValue() == 0) null else text.lines().lastOrNull { it.isNotBlank() } ?: "Exit code ${p.exitValue()}." }
    } catch (e: Exception) { e.message ?: "Unknown error." }

    private fun glRenderer(): String? {
        val dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
        if (dpy == EGL14.EGL_NO_DISPLAY || !EGL14.eglInitialize(dpy, IntArray(1), 0, IntArray(1), 0)) return null
        val cfg = arrayOfNulls<EGLConfig>(1)
        EGL14.eglChooseConfig(dpy, intArrayOf(EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT, EGL14.EGL_NONE), 0, cfg, 0, 1, IntArray(1), 0)
        val c = cfg[0] ?: return null
        val ctx = EGL14.eglCreateContext(dpy, c, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
        val surf = EGL14.eglCreatePbufferSurface(dpy, c, intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE), 0)
        return try {
            if (EGL14.eglMakeCurrent(dpy, surf, surf, ctx)) GLES20.glGetString(GLES20.GL_RENDERER) else null
        } finally {
            EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
            EGL14.eglDestroySurface(dpy, surf); EGL14.eglDestroyContext(dpy, ctx)
        }
    }
}
