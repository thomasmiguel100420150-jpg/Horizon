package app.horizon.launcher.engine.mods

import app.horizon.launcher.engine.ModSiteException
import app.horizon.launcher.engine.ModSiteProblem
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParseException
import com.google.gson.JsonParser
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import net.kdt.pojavlaunch.BuildConfig
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response

/** Modrinth asks every app to say its name. It mustn't say anything about the player. */
private const val USER_AGENT = "ZalithLauncher2/${BuildConfig.VERSION_NAME}"

internal fun modsHttpClient(): OkHttpClient = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(30, TimeUnit.SECONDS)
    .addInterceptor { it.proceed(it.request().newBuilder().header("User-Agent", USER_AGENT).build()) }
    .build()

/** Runs a request. The connection is closed at once when the coroutine is cancelled. */
internal suspend fun <T> OkHttpClient.fetch(request: Request, read: (Response) -> T): T {
    val call = newCall(request)
    try {
        return coroutineScope {
            val answer = async(Dispatchers.IO) { call.execute().use(read) }
            try {
                answer.await()
            } catch (e: CancellationException) {
                call.cancel()
                throw e
            }
        }
    } catch (e: IOException) {
        // A closed connection is only a problem when somebody still waits for the answer.
        currentCoroutineContext().ensureActive()
        throw e
    }
}

/**
 * Asks a website for JSON. Everything that isn't what [read] expects becomes a [ModSiteException]. [refused] is
 * the problem when the website doesn't let the launcher in.
 */
internal suspend fun <T> OkHttpClient.json(
    request: Request,
    refused: ModSiteProblem = ModSiteProblem.Unavailable,
    read: (JsonElement) -> T,
): T {
    val where = request.url.redact()
    try {
        return fetch(request) { answer ->
            val text = answer.body.string()
            if (!answer.isSuccessful) {
                val problem = if (answer.code == 401 || answer.code == 403) refused else ModSiteProblem.Unavailable
                throw ModSiteException(problem, "HTTP ${answer.code} from $where")
            }
            try {
                read(JsonParser.parseString(text))
            } catch (e: JsonParseException) {
                throw ModSiteException(ModSiteProblem.Unavailable, "No JSON from $where", e)
            } catch (e: RuntimeException) { // Something is missing, or has another type
                throw ModSiteException(ModSiteProblem.Unavailable, "Unexpected JSON from $where", e)
            }
        }
    } catch (e: ModSiteException) {
        throw e
    } catch (e: IOException) {
        throw ModSiteException(ModSiteProblem.NoConnection, "No answer from $where", e)
    }
}

/**
 * Downloads [url] to [file], and returns the [algorithm]'s digest of it. A website that doesn't help becomes a
 * [ModSiteException], and any other exception means that the file couldn't be written.
 */
internal suspend fun OkHttpClient.download(url: String, file: File, algorithm: String, onBytes: (Int) -> Unit): String {
    try {
        return fetch(Request.Builder().url(url).build()) { answer ->
            if (!answer.isSuccessful) {
                throw ModSiteException(ModSiteProblem.Unavailable, "HTTP ${answer.code} from ${answer.request.url.redact()}")
            }
            val digest = MessageDigest.getInstance(algorithm)
            saving { file.outputStream() }.use { output ->
                val input = answer.body.byteStream()
                val buffer = ByteArray(BUFFER_SIZE)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    saving { output.write(buffer, 0, count) }
                    digest.update(buffer, 0, count)
                    onBytes(count)
                }
            }
            digest.digest().toHex()
        }
    } catch (e: NotSavedException) {
        throw e
    } catch (e: ModSiteException) {
        throw e
    } catch (e: IOException) {
        throw ModSiteException(ModSiteProblem.NoConnection, "The download stopped", e)
    }
}

/** The same digest for a file that is here already. */
internal fun File.digest(algorithm: String): String {
    val digest = MessageDigest.getInstance(algorithm)
    forEachBlock(BUFFER_SIZE) { bytes, count -> digest.update(bytes, 0, count) }
    return digest.digest().toHex()
}

private fun ByteArray.toHex(): String = joinToString("") { "%02x".format(Locale.ROOT, it) }

private const val BUFFER_SIZE = 64 * 1024

/** Tells a full disk from a lost connection. */
private inline fun <T> saving(work: () -> T): T = try {
    work()
} catch (e: IOException) {
    throw NotSavedException(e)
}

private class NotSavedException(cause: IOException) : IOException(cause.localizedMessage ?: cause.toString(), cause)

/** Null when the field is missing or null. */
internal fun JsonObject.text(name: String): String? = value(name)?.asString

internal fun JsonObject.number(name: String): Long? = value(name)?.asLong

internal fun JsonObject.flag(name: String): Boolean = value(name)?.asBoolean ?: false

internal fun JsonObject.child(name: String): JsonObject? = get(name)?.takeIf { it.isJsonObject }?.asJsonObject

internal fun JsonObject.children(name: String): List<JsonObject> = list(name).filter { it.isJsonObject }.map { it.asJsonObject }

internal fun JsonObject.texts(name: String): List<String> = list(name).filter { it.isJsonPrimitive }.map { it.asString }

private fun JsonObject.value(name: String) = get(name)?.takeIf { it.isJsonPrimitive }

private fun JsonObject.list(name: String): List<JsonElement> = get(name)?.takeIf { it.isJsonArray }?.asJsonArray?.toList().orEmpty()
