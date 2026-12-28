package net.kdt.pojavlaunch.tasks

import android.app.Application
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.common.truth.Truth.assertThat
import net.kdt.pojavlaunch.value.DependentLibrary
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class MinecraftDownloaderTest {
    private fun nativesOf(library: String) =
        MinecraftDownloader.getNativeLibraryPath(DependentLibrary().apply { name = library })

    @Test
    fun `finds the Android build of a library`() {
        assertThat(nativesOf("net.java.dev.jna:jna:5.17.0")).isEqualTo("net/java/dev/jna/jna/5.17.0/jna-5.17.0.aar")
        // As in Minecraft 26.4
        assertThat(nativesOf("net.java.dev.jna:jna:5.19.1-mojang")).isEqualTo("net/java/dev/jna/jna/5.19.1/jna-5.19.1.aar")
    }
}
