package net.kdt.pojavlaunch.authenticator.elyby

import android.net.Uri
import androidx.annotation.Keep
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** What Ely.by gives out for a name and a password. */
class ElyBySession(val accessToken: String, val playerId: String, val playerName: String)

/** The address of the servers that the game talks to, and their own description of themselves. */
@Keep // Saved as JSON
class ElyByServer(val address: String, val description: String)

/** Ely.by understood the request and said no. The message is its own explanation, in English. */
class ElyByRefusedException(message: String) : IOException(message)

/** The password is right, but the account also needs a code from the player's authenticator app. */
class ElyByCodeNeededException : IOException("This account needs a two-factor code")

/**
 * Talks to [Ely.by](https://ely.by), which has its own accounts and skins for Minecraft.
 *
 * It works like Mojang's old sign-in, with a few additions: https://docs.ely.by/en/minecraft-auth.html
 */
class ElyByClient(
    private val accountServer: String = "https://authserver.ely.by",
    private val skinServer: String = "https://skinsystem.ely.by",
    private val website: String = "https://ely.by",
) {
    /** [code] is empty unless Ely.by asked for one before. [clientToken] is needed again to [refresh] the session. */
    @Throws(IOException::class)
    fun signIn(login: String, password: String, code: String, clientToken: String): ElyBySession {
        // The protocol has no place for the code, so Ely.by expects it behind the password.
        val secret = if (code.isEmpty()) password else "$password:$code"
        return session("/auth/authenticate", "username" to login, "password" to secret, "clientToken" to clientToken)
    }

    /** Exchanges a session for a new one. */
    @Throws(IOException::class)
    fun refresh(accessToken: String, clientToken: String): ElyBySession =
        session("/auth/refresh", "accessToken" to accessToken, "clientToken" to clientToken)

    /**
     * Asks where the game's servers are, and how it can check what comes from there. This is the search that
     * authlib-injector does by itself for the address "ely.by".
     */
    @Throws(IOException::class)
    fun server(): ElyByServer {
        val address = call(website) { answer ->
            answer.getHeaderField("X-Authlib-Injector-API-Location")?.let { URL(answer.url, it).toString() }
        } ?: "$accountServer/api/authlib-injector"
        val description = call(address) { it.inputStream.readBytes().decodeToString() }
        // The game doesn't start with anything else, such as the sign-in page of a public Wi-Fi.
        val isDescription = runCatching {
            val json = JsonParser.parseString(description).asJsonObject
            json.has("skinDomains") && "BEGIN PUBLIC KEY" in json.get("signaturePublickey").asString
        }.getOrDefault(false)
        if (!isDescription) throw IOException("Unexpected description of the Ely.by servers")
        return ElyByServer(address, description)
    }

    /** The player's skin as a PNG file, or null when they have none. */
    @Throws(IOException::class)
    fun skin(playerName: String): ByteArray? {
        val location = call("$skinServer/skins/${Uri.encode(playerName)}.png") { answer ->
            if (answer.responseCode == HttpURLConnection.HTTP_OK) return answer.inputStream.readBytes()
            answer.getHeaderField("Location")
        } ?: return null
        // Ely.by sends on to an "http:" address, which Java doesn't follow and Android doesn't allow.
        val file = if (location.startsWith("http:")) "https:" + location.removePrefix("http:") else location
        return call(file) { if (it.responseCode == HttpURLConnection.HTTP_OK) it.inputStream.readBytes() else null }
    }

    private fun session(path: String, vararg fields: Pair<String, String>): ElyBySession {
        val request = JsonObject()
        fields.forEach { (name, value) -> request.addProperty(name, value) }
        val answer = call(accountServer + path, request) { answer ->
            val refused = answer.responseCode >= HttpURLConnection.HTTP_BAD_REQUEST
            val text = (if (refused) answer.errorStream else answer.inputStream)?.readBytes()?.decodeToString().orEmpty()
            val json = runCatching { JsonParser.parseString(text).asJsonObject }.getOrNull()
                ?: throw IOException("Ely.by answered with HTTP ${answer.responseCode}")
            if (refused) throw refusal(json.get("errorMessage")?.asString ?: "HTTP ${answer.responseCode}")
            json
        }
        try {
            val player = answer.getAsJsonObject("selectedProfile")
            val name = player.get("name").asString
            // The name becomes part of the name of a file.
            if (name.isBlank() || '/' in name) throw IOException("Ely.by sent a player name that can't be used")
            return ElyBySession(answer.get("accessToken").asString, player.get("id").asString, name)
        } catch (e: RuntimeException) { // Something is missing
            throw IOException("Ely.by sent an incomplete answer", e)
        }
    }

    private fun refusal(message: String): IOException =
        if ("two factor" in message) ElyByCodeNeededException() else ElyByRefusedException(message)

    private inline fun <T> call(url: String, body: JsonObject? = null, read: (HttpURLConnection) -> T): T {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = CONNECT_TIMEOUT_MS
        connection.readTimeout = READ_TIMEOUT_MS
        try {
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                connection.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            return read(connection)
        } finally {
            connection.disconnect()
        }
    }

    private companion object {
        const val CONNECT_TIMEOUT_MS = 15_000
        const val READ_TIMEOUT_MS = 30_000
    }
}
