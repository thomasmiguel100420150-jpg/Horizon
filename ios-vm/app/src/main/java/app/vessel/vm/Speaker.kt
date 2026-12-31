package app.vessel.vm

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack

/** Plays the iPhone's sound. Drops audio instead of building up delay when the engine runs ahead. */
class Speaker {
    private var track: AudioTrack? = null

    @Synchronized fun start() {
        val t = track ?: AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(Rfb.SAMPLE_RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build())
            .setBufferSizeInBytes(Rfb.SAMPLE_RATE * 4 / 5) // 200 ms
            .build().also { track = it }
        t.play()
    }

    @Synchronized fun play(pcm: ByteArray, size: Int) { track?.write(pcm, 0, size, AudioTrack.WRITE_NON_BLOCKING) }
    @Synchronized fun pause() { track?.pause(); track?.flush() }
    @Synchronized fun release() { track?.release(); track = null }
}
