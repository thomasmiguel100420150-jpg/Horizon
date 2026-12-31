package app.vessel.core

import java.nio.ByteBuffer

/** The compression Apple's system images use, through Apple's own open-source library. */
object Lzfse {
    init { System.loadLibrary("vessellzfse") }

    /** Unpacks one block into [dst], which must be a direct buffer. Returns the unpacked size, or -1 if the data is damaged. */
    @JvmStatic external fun decode(src: ByteArray, offset: Int, length: Int, dst: ByteBuffer): Int
}
