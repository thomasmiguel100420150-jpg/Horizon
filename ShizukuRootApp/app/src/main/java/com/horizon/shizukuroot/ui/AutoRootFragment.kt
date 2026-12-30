package com.horizon.shizukuroot.ui

import android.content.Context
import android.os.BatteryManager
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.horizon.shizukuroot.MainActivity
import com.horizon.shizukuroot.R
import com.horizon.shizukuroot.ShizukuCmd
import com.horizon.shizukuroot.databinding.FragmentAutoBinding
import kotlinx.coroutines.launch

/**
 * Aba "Root Automático": script editável, salvo automaticamente, executado
 * em sequência com os privilégios do Shizuku. Ao terminar, reinicia o
 * celular (se a opção estiver marcada), pedindo confirmação antes.
 */
class AutoRootFragment : Fragment() {

    private var _binding: FragmentAutoBinding? = null
    private val binding get() = _binding!!

    private val prefs by lazy {
        requireContext().getSharedPreferences("auto_prefs", Context.MODE_PRIVATE)
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentAutoBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        // Carrega o script salvo (ou o modelo padrão na primeira vez).
        binding.scriptInput.setText(prefs.getString(KEY_SCRIPT, getString(R.string.default_script)))
        binding.rebootCheck.isChecked = prefs.getBoolean(KEY_REBOOT, true)

        // Salva automaticamente a cada alteração.
        binding.scriptInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun afterTextChanged(s: Editable?) {
                prefs.edit().putString(KEY_SCRIPT, s?.toString() ?: "").apply()
            }
        })
        binding.rebootCheck.setOnCheckedChangeListener { _, checked ->
            prefs.edit().putBoolean(KEY_REBOOT, checked).apply()
        }

        binding.btnRunAuto.setOnClickListener { runRoutine() }
        binding.btnRecoveryNow.setOnClickListener { enterRecoveryNow() }
        binding.btnClearCache.setOnClickListener { clearCache() }
    }

    /** Limpa caches do sistema/apps para reduzir lag (equivale ao "wipe cache"). */
    private fun clearCache() {
        if (!ShizukuCmd.isReady()) {
            Toast.makeText(requireContext(), R.string.need_permission_toast, Toast.LENGTH_LONG).show()
            (activity as? MainActivity)?.requestPermission()
            return
        }
        binding.btnClearCache.isEnabled = false
        binding.autoOutput.text = getString(R.string.running)
        viewLifecycleOwner.lifecycleScope.launch {
            val cmd = "pm trim-caches 999999999999G 2>/dev/null; " +
                "pm trim-caches 9999999999 2>/dev/null; " +
                "sync; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null; " +
                "echo 'Cache limpo.'"
            val output = try {
                ShizukuCmd.exec(cmd).pretty()
            } catch (e: Throwable) {
                "[erro] ${e.message}"
            }
            binding.autoOutput.text = output
            binding.btnClearCache.isEnabled = true
        }
    }

    /** Reinicia em recovery imediatamente (sem rodar a rotina). */
    private fun enterRecoveryNow() {
        if (!ShizukuCmd.isReady()) {
            Toast.makeText(requireContext(), R.string.need_permission_toast, Toast.LENGTH_LONG).show()
            (activity as? MainActivity)?.requestPermission()
            return
        }
        confirmReboot()
    }

    private fun runRoutine() {
        val script = binding.scriptInput.text?.toString()?.trim().orEmpty()
        if (script.isEmpty()) return

        // Exige pelo menos 10% de bateria para executar o root.
        val battery = batteryLevel()
        if (battery in 0..9) {
            val msg = getString(R.string.battery_too_low, battery)
            Toast.makeText(requireContext(), msg, Toast.LENGTH_LONG).show()
            binding.autoOutput.text = msg
            return
        }

        if (!ShizukuCmd.isReady()) {
            Toast.makeText(requireContext(), R.string.need_permission_toast, Toast.LENGTH_LONG).show()
            (activity as? MainActivity)?.requestPermission()
            return
        }

        binding.btnRunAuto.isEnabled = false
        binding.autoOutput.text = getString(R.string.running)

        viewLifecycleOwner.lifecycleScope.launch {
            // Executa o script inteiro como um shell (suporta &&, variáveis, # comentários).
            val output = try {
                ShizukuCmd.exec(script).pretty()
            } catch (e: Throwable) {
                "[erro] ${e.message}"
            }
            binding.autoOutput.text = output
            binding.btnRunAuto.isEnabled = true

            if (binding.rebootCheck.isChecked) confirmReboot()
        }
    }

    private fun confirmReboot() {
        if (!isAdded) return
        AlertDialog.Builder(requireContext())
            .setTitle(R.string.reboot_confirm_title)
            .setMessage(R.string.reboot_confirm_msg)
            .setCancelable(false)
            .setNegativeButton(R.string.reboot_cancel, null)
            .setPositiveButton(R.string.reboot_confirm_ok) { _, _ -> reboot() }
            .show()
    }

    private fun reboot() {
        binding.autoOutput.append("\n\n" + getString(R.string.rebooting))
        viewLifecycleOwner.lifecycleScope.launch {
            // Reinicia no modo recovery (tela de Power + Volume).
            // Tenta primeiro os métodos de root (instantâneos e confiáveis);
            // se o Shizuku for só shell ADB, cai no svc power reboot.
            val cmd = "reboot recovery 2>/dev/null || " +
                "setprop sys.powerctl reboot,recovery 2>/dev/null || " +
                "svc power reboot recovery"
            try {
                ShizukuCmd.exec(cmd)
            } catch (_: Throwable) {
                // O aparelho reinicia; nenhum resultado volta.
            }
        }
    }

    /** Nível de bateria em % (0-100), ou -1 se desconhecido. */
    private fun batteryLevel(): Int = try {
        val bm = requireContext().getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
    } catch (_: Throwable) {
        -1
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }

    private companion object {
        const val KEY_SCRIPT = "script"
        const val KEY_REBOOT = "reboot"
    }
}
