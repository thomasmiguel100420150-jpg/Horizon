package net.kdt.pojavlaunch.authenticator.elyby

import android.util.Base64
import android.util.Log
import com.google.gson.JsonParseException
import java.io.File
import java.io.IOException
import net.kdt.pojavlaunch.Tools

/**
 * Makes the game use Ely.by's skins and servers instead of Mojang's, with
 * [authlib-injector](https://github.com/yushijinhun/authlib-injector).
 */
object ElyByGame {
    private val injector get() = File(Tools.DIR_DATA, "authlib_injector/authlib-injector.jar")
    private val serverFile get() = File(Tools.DIR_DATA, "ely_by_server.json")

    val isPrepared: Boolean get() = readServer() != null

    /**
     * authlib-injector would ask for the description itself, and end the game when it can't. With a saved one
     * the game also starts without a connection.
     */
    @Throws(IOException::class)
    fun prepare(client: ElyByClient) = Tools.write(serverFile.path, Tools.GLOBAL_GSON.toJson(client.server()))

    /** Empty when Ely.by could never be reached: the game still runs then, but with Mojang's skins and servers. */
    @JvmStatic
    fun getJavaArguments(): List<String> {
        val server = readServer()
        if (server == null || !injector.isFile) {
            Log.w("ElyByGame", "Starting without Ely.by, prepared=${server != null}")
            return emptyList()
        }
        val description = Base64.encodeToString(server.description.toByteArray(), Base64.NO_WRAP)
        return listOf(
            "-javaagent:$injector=${server.address}",
            "-Dauthlibinjector.yggdrasil.prefetched=$description",
        )
    }

    private fun readServer(): ElyByServer? = try {
        if (serverFile.isFile) Tools.GLOBAL_GSON.fromJson(Tools.read(serverFile), ElyByServer::class.java) else null
    } catch (e: IOException) {
        Log.w("ElyByGame", "Failed to read $serverFile", e)
        null
    } catch (e: JsonParseException) {
        Log.w("ElyByGame", "Damaged $serverFile", e)
        null
    }
}
