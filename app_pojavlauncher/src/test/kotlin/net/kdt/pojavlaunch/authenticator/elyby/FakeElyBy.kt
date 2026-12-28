package net.kdt.pojavlaunch.authenticator.elyby

import android.graphics.Bitmap
import android.graphics.Color
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.ByteArrayOutputStream
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import okio.Buffer
import org.junit.rules.ExternalResource

/**
 * A small Ely.by with one account in it. What it answers follows https://docs.ely.by/en/minecraft-auth.html
 * and https://docs.ely.by/en/authlib-injector.html
 */
class FakeElyBy : ExternalResource() {
    private val server = MockWebServer()
    val requests = mutableListOf<RecordedRequest>()

    var playerName = "RiverStone"
    var password = "right"

    /** The code from the authenticator app, when the account is protected with one. */
    var code: String? = null
    var skin: ByteArray? = null

    /** The newest session. Older ones don't work anymore. */
    var accessToken = "first-token"
        private set
    var clientToken: String? = null
        private set

    /** Something else that answers every request, such as an error. */
    var brokenWith: MockResponse? = null

    val description = """{"meta":{"serverName":"Ely.by"},"skinDomains":["ely.by"],"signaturePublickey":""" +
        """"-----BEGIN PUBLIC KEY-----\nMIIBIjAN\n-----END PUBLIC KEY-----\n"}"""

    /** Where the website says that the servers are. */
    var location: String? = "/somewhere/else"
    val apiAddress get() = server.url(location ?: "/api/authlib-injector").toString()

    fun client() = server.url("/").toString().removeSuffix("/").let { ElyByClient(it, it, it) }

    fun endSessions() {
        accessToken = "nobody-has-this"
    }

    override fun before() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                requests += request
                return brokenWith ?: answer(request)
            }
        }
        server.start()
    }

    override fun after() = server.close()

    private fun answer(request: RecordedRequest): MockResponse = when (request.url.encodedPath) {
        "/" -> MockResponse.Builder().body("<html>").apply { location?.let { setHeader(LOCATION, it) } }.build()
        location ?: "/api/authlib-injector" -> MockResponse(body = description)
        "/auth/authenticate" -> signIn(request.json())
        "/auth/refresh" -> refresh(request.json())
        "/skins/$playerName.png" -> skin?.let { MockResponse.Builder().body(Buffer().write(it)).build() } ?: MockResponse(404)
        else -> MockResponse(404)
    }

    private fun signIn(json: JsonObject): MockResponse {
        val sent = json.get("password").asString
        if (sent != password && sent != "$password:$code") return refusal("Invalid credentials. Invalid email or password.")
        if (code != null && sent == password) return refusal("Account protected with two factor auth.")
        clientToken = json.get("clientToken").asString
        return session("first-token")
    }

    private fun refresh(json: JsonObject): MockResponse {
        val isKnown = json.get("accessToken").asString == accessToken && json.get("clientToken").asString == clientToken
        return if (isKnown) session("$accessToken+") else refusal("Invalid token.")
    }

    private fun session(token: String): MockResponse {
        accessToken = token
        val player = """{"id":"ffc8fdc95824509e8a57c99b940fb996","name":"$playerName"}"""
        return MockResponse(
            body = """{"accessToken":"$token","clientToken":"$clientToken","availableProfiles":[$player],"selectedProfile":$player}""",
        )
    }

    private fun refusal(message: String) =
        MockResponse(401, body = """{"error":"ForbiddenOperationException","errorMessage":"$message"}""")

    private fun RecordedRequest.json() = JsonParser.parseString(body!!.utf8()).asJsonObject

    companion object {
        private const val LOCATION = "X-Authlib-Injector-API-Location"

        /** A skin with a green face, and a hat that covers its upper half in red. */
        fun greenFaceWithRedHat(scale: Int = 1): ByteArray {
            val skin = Bitmap.createBitmap(64 * scale, 64 * scale, Bitmap.Config.ARGB_8888)
            fun fill(left: Int, top: Int, right: Int, bottom: Int, color: Int) {
                for (x in left * scale until right * scale) for (y in top * scale until bottom * scale) skin.setPixel(x, y, color)
            }
            fill(8, 8, 16, 16, Color.GREEN)
            fill(40, 8, 48, 12, Color.RED)
            return ByteArrayOutputStream().also { skin.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        }
    }
}
