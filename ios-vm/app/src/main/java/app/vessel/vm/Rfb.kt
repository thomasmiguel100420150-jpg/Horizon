package app.vessel.vm

import java.io.BufferedInputStream
import java.io.Closeable
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.nio.ByteBuffer

/** The latest iPhone screen, in RGBA order, plus which rows changed since it was last drawn. */
class Frame(val width: Int, val height: Int) {
    val pixels: ByteBuffer = ByteBuffer.allocateDirect(width * height * 4)
    private var top = height
    private var bottom = 0

    @Synchronized fun put(x: Int, y: Int, w: Int, row: ByteArray) { pixels.position((y * width + x) * 4); pixels.put(row, 0, w * 4) }
    @Synchronized fun damage(y: Int, h: Int) { top = minOf(top, y); bottom = maxOf(bottom, y + h) }
    @Synchronized fun damageAll() { top = 0; bottom = height }

    /** Runs [use] with the changed rows, holding the lock so a half-written row is never drawn. */
    @Synchronized fun take(use: (firstRow: Int, rows: Int) -> Unit): Boolean {
        if (bottom <= top) return false
        val t = top; val n = bottom - top; top = height; bottom = 0
        use(t, n); return true
    }
}

/** Keys the emulated iPhone maps to its physical buttons. */
enum class PhoneButton(val keysym: Int, val scancode: Int) {
    RINGER(0xffbf, 0x3c), VOLUME_DOWN(0xffc0, 0x3d), VOLUME_UP(0xffc1, 0x3e), POWER(0xffc2, 0x3f), HOME(0xffc3, 0x40)
}

/** Display, touch, buttons and sound over the engine's local VNC socket. */
class Rfb(input: InputStream, output: OutputStream, private val listener: Listener, private val onClose: () -> Unit) : Closeable {
    interface Listener {
        fun onResize(frame: Frame)
        fun onFrame()
        fun onAudioStart()
        fun onAudio(pcm: ByteArray, size: Int)
        fun onAudioStop()
    }

    private val inp = DataInputStream(BufferedInputStream(input, 1 shl 18))
    private val out = DataOutputStream(output.buffered())
    @Volatile var frame: Frame? = null; private set

    /** Blocks, delivering events until the engine goes away. */
    fun run() {
        handshake()
        var row = ByteArray(0)
        while (true) {
            when (val type = inp.readUnsignedByte()) {
                0 -> {
                    inp.readUnsignedByte()
                    repeat(inp.readUnsignedShort()) {
                        val x = inp.readUnsignedShort(); val y = inp.readUnsignedShort()
                        val w = inp.readUnsignedShort(); val h = inp.readUnsignedShort()
                        when (val enc = inp.readInt()) {
                            ENC_RAW -> {
                                val f = frame!!
                                if (x + w > f.width || y + h > f.height) throw IOException("rectangle outside the screen")
                                if (row.size < w * 4) row = ByteArray(w * 4)
                                for (i in 0 until h) { inp.readFully(row, 0, w * 4); f.put(x, y + i, w, row) }
                                f.damage(y, h)
                            }
                            ENC_RESIZE -> resize(w, h)
                            ENC_POINTER, ENC_KEY -> Unit
                            ENC_AUDIO -> enableAudio()
                            else -> throw IOException("unexpected encoding $enc")
                        }
                    }
                    listener.onFrame()
                    request(incremental = true)
                }
                1 -> { inp.skipFully(3); inp.skipFully(inp.readUnsignedShort() * 6) }
                2 -> Unit
                3 -> { inp.skipFully(3); inp.skipFully(inp.readInt()) }
                255 -> {
                    if (inp.readUnsignedByte() != 1) throw IOException("unexpected engine message")
                    when (inp.readUnsignedShort()) {
                        0 -> listener.onAudioStop()
                        1 -> listener.onAudioStart()
                        2 -> {
                            val n = inp.readInt()
                            if (n !in 0..(4 shl 20)) throw IOException("bad audio size")
                            val pcm = ByteArray(n); inp.readFully(pcm); listener.onAudio(pcm, n)
                        }
                    }
                }
                else -> throw IOException("unexpected message $type")
            }
        }
    }

    private fun DataInputStream.skipFully(n: Int) { var left = n; while (left > 0) { val s = skipBytes(left); if (s <= 0) { readByte(); left-- } else left -= s } }

    private fun handshake() {
        ByteArray(12).also(inp::readFully)
        send { write("RFB 003.008\n".toByteArray()) }
        val kinds = ByteArray(inp.readUnsignedByte()).also(inp::readFully)
        if (1.toByte() !in kinds) throw IOException("engine wants a password")
        send { writeByte(1) }
        if (inp.readInt() != 0) throw IOException("engine refused the display")
        send { writeByte(1) }
        val w = inp.readUnsignedShort(); val h = inp.readUnsignedShort()
        inp.skipFully(16); inp.skipFully(inp.readInt())
        send {
            // 32-bit little-endian pixels laid out R,G,B,A in memory: what OpenGL ES and Bitmap both take directly.
            write(byteArrayOf(0, 0, 0, 0, 32, 24, 0, 1)); repeat(3) { writeShort(255) }; write(byteArrayOf(0, 8, 16, 0, 0, 0))
            val enc = intArrayOf(ENC_RAW, ENC_RESIZE, ENC_POINTER, ENC_KEY, ENC_AUDIO)
            writeByte(2); writeByte(0); writeShort(enc.size); enc.forEach(::writeInt)
        }
        resize(w, h)
    }

    private fun resize(w: Int, h: Int) {
        if (w !in 1..8192 || h !in 1..8192) throw IOException("bad screen size")
        frame = Frame(w, h).also(listener::onResize)
        request(incremental = false)
    }

    private fun request(incremental: Boolean) = send {
        val f = frame!!
        writeByte(3); writeByte(if (incremental) 1 else 0); writeShort(0); writeShort(0); writeShort(f.width); writeShort(f.height)
    }

    private fun enableAudio() = send {
        writeByte(255); writeByte(1); writeShort(2); writeByte(3); writeByte(2); writeInt(SAMPLE_RATE) // S16, stereo
        writeByte(255); writeByte(1); writeShort(0)
    }

    fun touch(x: Int, y: Int, down: Boolean) = send { writeByte(5); writeByte(if (down) 1 else 0); writeShort(x); writeShort(y) }

    fun button(b: PhoneButton, down: Boolean) = send {
        writeByte(255); writeByte(0); writeShort(if (down) 1 else 0); writeInt(b.keysym); writeInt(b.scancode)
    }

    private fun send(block: DataOutputStream.() -> Unit) = synchronized(out) { out.block(); out.flush() }
    override fun close() = onClose()

    companion object {
        const val SAMPLE_RATE = 44_100
        private const val ENC_RAW = 0
        private const val ENC_RESIZE = -223
        private const val ENC_POINTER = -257
        private const val ENC_KEY = -258
        private const val ENC_AUDIO = -259
    }
}
