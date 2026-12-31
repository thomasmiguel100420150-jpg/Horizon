package app.vessel.vm

import java.io.BufferedReader
import java.io.Closeable
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import org.json.JSONObject

/** Minimal QEMU control-protocol client. */
class Qmp(input: InputStream, private val out: OutputStream, private val onClose: () -> Unit) : Closeable {
    private val reader: BufferedReader = input.bufferedReader()

    init { reader.readLine() ?: throw IOException("engine closed"); run("qmp_capabilities") }

    @Synchronized
    fun run(command: String, args: JSONObject = JSONObject()): Any {
        out.write((JSONObject().put("execute", command).put("arguments", args).toString() + "\n").toByteArray()); out.flush()
        while (true) {
            val r = JSONObject(reader.readLine() ?: throw IOException("engine closed"))
            if (r.has("return")) return r.get("return")
            if (r.has("error")) throw IOException("$command: ${r.getJSONObject("error").optString("desc")}")
        }
    }

    override fun close() = onClose()
}
