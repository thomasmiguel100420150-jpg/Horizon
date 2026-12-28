package app.horizon.launcher.engine.amethyst

import android.app.Application
import android.os.Environment
import android.os.Looper
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.horizon.launcher.engine.BootState
import com.google.common.truth.Truth.assertThat
import java.io.File
import java.time.Duration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.After
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowEnvironment

/** What happens before the first screen. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class EngineBootTest {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val steps = mutableListOf<String>()
    private val boot = EngineBoot(RuntimeEnvironment.getApplication(), scope, EngineTasks(), { steps += "unpack" }) {
        steps += "load"
    }

    @After
    fun tearDown() = scope.cancel()

    private fun storageIs(state: String) = ShadowEnvironment.setExternalStorageState(File("/"), state)

    private fun waitFor(state: BootState) {
        val end = System.nanoTime() + 10_000_000_000L
        while (boot.state.value != state && System.nanoTime() < end) {
            Thread.sleep(5)
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(100))
        }
        assertThat(boot.state.value).isEqualTo(state)
    }

    @Test
    fun `goes on by itself once the storage is there`() {
        storageIs(Environment.MEDIA_UNMOUNTED)
        boot.start()
        waitFor(BootState.StorageMissing)
        assertThat(steps).isEmpty()

        storageIs(Environment.MEDIA_MOUNTED)
        waitFor(BootState.Ready)
        assertThat(steps).containsExactly("unpack", "load").inOrder()
    }

    @Test
    fun `starts only once`() {
        storageIs(Environment.MEDIA_MOUNTED)
        repeat(3) { boot.start() }
        waitFor(BootState.Ready)
        boot.start()
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(5))
        assertThat(steps).containsExactly("unpack", "load").inOrder()
    }
}
