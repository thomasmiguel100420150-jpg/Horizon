package net.kdt.pojavlaunch.utils

import android.app.Application
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.common.truth.Truth.assertThat
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.concurrent.CancellationException
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.SocketEffect
import net.kdt.pojavlaunch.Tools
import okio.Buffer
import okio.ByteString.Companion.toByteString
import org.junit.After
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** How the game's files are downloaded when the connection has its moments. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class DownloadUtilsTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val server = MockWebServer()
    private val content = ByteArray(300_000) { it.toByte() }
    private val file by lazy { File(folder.root, "objects/ab/file") }

    @Before
    fun setUp() {
        DownloadUtils.sRetryPause = 1
        server.start()
    }

    @After
    fun tearDown() {
        DownloadUtils.sRetryPause = 1000
        server.close()
    }

    private fun answer() = MockResponse.Builder().body(Buffer().write(content))

    private fun download(file: File = this.file, monitor: Tools.DownloaderFeedback = Tools.DownloaderFeedback { _, _ -> }) {
        DownloadUtils.ensureSha1(file, content.toByteString().sha1().hex()) {
            DownloadUtils.downloadFileMonitored(server.url("/file").toString(), file, null, monitor)
        }
    }

    @Test
    fun `gets over short interruptions`() {
        server.enqueue(MockResponse(503))
        server.enqueue(answer().onResponseBody(SocketEffect.ShutdownConnection).build())
        server.enqueue(MockResponse(body = "<html>Sign in to this Wi-Fi</html>"))
        server.enqueue(answer().build())
        download()
        assertThat(file.readBytes()).isEqualTo(content)
        assertThat(server.requestCount).isEqualTo(4)
    }

    @Test
    fun `gives up when nothing helps`() {
        repeat(6) { server.enqueue(MockResponse(503)) }
        val error = assertThrows(IOException::class.java) { download() }
        assertThat(error).hasMessageThat().contains("HTTP 503")
        assertThat(server.requestCount).isEqualTo(5)
    }

    @Test
    fun `asks only once for a file that isn't there`() {
        repeat(2) { server.enqueue(MockResponse(404)) }
        assertThrows(FileNotFoundException::class.java) { download() }
        assertThrows(FileNotFoundException::class.java) { DownloadUtils.downloadFile(server.url("/file").toString(), file) }
        assertThat(server.requestCount).isEqualTo(2)
        assertThat(file.exists()).isFalse()
    }

    @Test
    fun `stops when the player wants it to`() {
        repeat(2) { server.enqueue(answer().build()) }
        assertThrows(CancellationException::class.java) { download { _, _ -> throw CancellationException() } }
        assertThat(server.requestCount).isEqualTo(1)
    }

    @Test
    fun `half a file doesn't stay behind`() {
        repeat(2) { server.enqueue(answer().onResponseBody(SocketEffect.ShutdownConnection).build()) }
        val address = server.url("/file").toString()
        assertThrows(IOException::class.java) { DownloadUtils.downloadFile(address, file) }
        assertThat(file.exists()).isFalse()
        assertThrows(IOException::class.java) { DownloadUtils.downloadFileMonitored(address, file, null) { _, _ -> } }
    }

    @Test
    fun `many files come through one connection`() {
        repeat(4) { server.enqueue(answer().build()) }
        repeat(4) { download(File(folder.root, "file$it")) }
        assertThat(List(4) { server.takeRequest().connectionIndex }.distinct()).hasSize(1)
    }
}
