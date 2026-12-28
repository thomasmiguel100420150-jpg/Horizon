package net.kdt.pojavlaunch.authenticator.elyby

import android.app.Application
import android.graphics.Color
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.common.truth.Truth.assertThat
import java.io.IOException
import mockwebserver3.MockResponse
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class ElyByClientTest {
    @get:Rule
    val elyBy = FakeElyBy()
    private val client by lazy { elyBy.client() }

    @Test
    fun `signs in and renews the session`() {
        val session = client.signIn("RiverStone", "right", "", "my-token")
        assertThat(session.playerName).isEqualTo("RiverStone")
        assertThat(session.playerId).isEqualTo("ffc8fdc95824509e8a57c99b940fb996")
        val renewed = client.refresh(session.accessToken, "my-token")
        assertThat(renewed.accessToken).isNotEqualTo(session.accessToken)
        assertThrows(ElyByRefusedException::class.java) { client.refresh(session.accessToken, "my-token") }
    }

    @Test
    fun `tells a wrong password from a missing code`() {
        elyBy.code = "123456"
        val wrong = assertThrows(ElyByRefusedException::class.java) { client.signIn("RiverStone", "wrong", "", "my-token") }
        assertThat(wrong).hasMessageThat().contains("Invalid credentials")
        assertThrows(ElyByCodeNeededException::class.java) { client.signIn("RiverStone", "right", "", "my-token") }
        assertThrows(ElyByRefusedException::class.java) { client.signIn("RiverStone", "right", "000000", "my-token") }
        assertThat(client.signIn("RiverStone", "right", "123456", "my-token").playerName).isEqualTo("RiverStone")
    }

    @Test
    fun `sends names and passwords with any characters`() {
        elyBy.password = "ä\"\\ пароль"
        assertThat(client.signIn("river@example.com", "ä\"\\ пароль", "", "my-token").accessToken).isNotEmpty()
    }

    @Test
    fun `an answer that isn't from Ely_by is a connection problem`() {
        val answers = listOf(
            MockResponse(502, body = "<html>Bad gateway</html>"),
            MockResponse(200, body = "<html>Sign in to this Wi-Fi</html>"),
            MockResponse(200, body = "{}"),
            MockResponse(200, body = """{"accessToken":"a","selectedProfile":{"id":"1","name":"../../escape"}}"""),
            MockResponse(500),
        )
        for (answer in answers) {
            elyBy.brokenWith = answer
            val error = assertThrows(IOException::class.java) { client.signIn("RiverStone", "right", "", "my-token") }
            assertThat(error).isNotInstanceOf(ElyByRefusedException::class.java)
        }
    }

    @Test
    fun `finds the servers and refuses a description that would keep the game from starting`() {
        for (address in listOf("/somewhere/else", null)) {
            elyBy.location = address
            val server = client.server()
            assertThat(server.address).isEqualTo(elyBy.apiAddress)
            assertThat(server.description).isEqualTo(elyBy.description)
        }

        elyBy.brokenWith = MockResponse(200, body = "<html>Sign in to this Wi-Fi</html>")
        assertThrows(IOException::class.java) { client.server() }
    }

    @Test
    fun `cuts the face out of a skin`() {
        assertThat(client.skin("RiverStone")).isNull()
        for (scale in listOf(1, 2)) {
            elyBy.skin = FakeElyBy.greenFaceWithRedHat(scale)
            val face = checkNotNull(faceOfSkin(checkNotNull(client.skin("RiverStone"))))
            assertThat(face.getPixel(0, 0)).isEqualTo(Color.RED)
            assertThat(face.getPixel(face.width - 1, face.height / 2 - 1)).isEqualTo(Color.RED)
            assertThat(face.getPixel(0, face.height / 2)).isEqualTo(Color.GREEN)
            assertThat(face.getPixel(face.width - 1, face.height - 1)).isEqualTo(Color.GREEN)
        }
        assertThat(faceOfSkin("not a picture".toByteArray())).isNull()
    }

    @Test
    fun `old skins can have a solid color in the place of a hat`() {
        for (color in listOf(Color.BLACK, Color.TRANSPARENT)) {
            val face = checkNotNull(faceOfSkin(FakeElyBy.oldSkin(noHat = color)))
            assertThat(face.getPixel(face.width / 2, face.height / 2)).isEqualTo(Color.GREEN)
        }
    }
}
