package com.horizon.shizukuroot

import android.content.pm.PackageManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import rikka.shizuku.Shizuku

/**
 * Camada fina sobre a API do Shizuku para executar comandos de shell
 * com os privilegios que o usuario concedeu ao servico do Shizuku
 * (shell ADB, uid 2000, ou root, uid 0, se o Shizuku foi iniciado como root).
 */
object ShizukuCmd {

    const val REQUEST_CODE = 4211

    /** O servico do Shizuku esta rodando e acessivel? */
    fun isAvailable(): Boolean = try {
        Shizuku.pingBinder()
    } catch (_: Throwable) {
        false
    }

    /** O usuario ja concedeu a permissao do Shizuku para este app? */
    fun hasPermission(): Boolean = try {
        if (!isAvailable()) false
        else if (Shizuku.isPreV11()) false
        else Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
    } catch (_: Throwable) {
        false
    }

    /** Pronto para executar comandos. */
    fun isReady(): Boolean = isAvailable() && hasPermission()

    /** uid com que o Shizuku roda: 0 = root, 2000 = shell ADB, -1 = desconhecido. */
    fun uid(): Int = try {
        if (isAvailable()) Shizuku.getUid() else -1
    } catch (_: Throwable) {
        -1
    }

    data class Result(val stdout: String, val stderr: String, val exit: Int) {
        fun pretty(): String {
            val sb = StringBuilder()
            if (stdout.isNotBlank()) sb.append(stdout.trimEnd()).append('\n')
            if (stderr.isNotBlank()) sb.append("[stderr] ").append(stderr.trimEnd()).append('\n')
            sb.append("[exit ").append(exit).append(']')
            return sb.toString()
        }
    }

    /**
     * Executa um comando atraves de "sh -c" no processo do Shizuku.
     * Usa reflexao porque Shizuku.newProcess e um metodo interno da API.
     */
    suspend fun exec(command: String): Result = withContext(Dispatchers.IO) {
        val method = Shizuku::class.java.getDeclaredMethod(
            "newProcess",
            Array<String>::class.java,
            Array<String>::class.java,
            String::class.java
        ).apply { isAccessible = true }

        val process = method.invoke(
            null,
            arrayOf("sh", "-c", command),
            null,
            null
        ) as Process

        val out = process.inputStream.bufferedReader().use { it.readText() }
        val err = process.errorStream.bufferedReader().use { it.readText() }
        val code = process.waitFor()
        Result(out, err, code)
    }
}
