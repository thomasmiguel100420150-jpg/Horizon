package app.vessel.core

import java.io.File
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test

/** Downloads the real boot files from Apple. Set VESSEL_LIVE to a folder to keep them in, to enable. */
class AppleDownloadTest {
    @Test fun downloadsBootFilesFromApple() {
        val dest = System.getenv("VESSEL_LIVE")
        assumeTrue("VESSEL_LIVE not set", dest != null)
        val ref = Firmware.findBuild("18A373")
        var last = 0L to 0L
        Firmware.download(HttpRangeSource(Firmware.requireApple(ref.url)), File(dest!!), ref.build, { done, total -> last = done to total })
        println("downloaded iOS ${ref.version}: ${last.first} of ${last.second} bytes")
        assertEquals(last.second, last.first)
        Firmware.FILES.forEach { assertTrue(File(dest, it).length() > 0) }
    }
}
