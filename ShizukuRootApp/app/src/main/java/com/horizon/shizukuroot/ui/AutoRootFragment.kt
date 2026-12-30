package com.horizon.shizukuroot.ui

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.horizon.shizukuroot.MainActivity
import com.horizon.shizukuroot.R
import com.horizon.shizukuroot.ShizukuCmd
import com.horizon.shizukuroot.databinding.FragmentAutoBinding
import kotlinx.coroutines.launch

/** Aba "Root Automático": roda uma rotina fixa de comandos com um toque. */
class AutoRootFragment : Fragment() {

    private var _binding: FragmentAutoBinding? = null
    private val binding get() = _binding!!

    private val presets = listOf(
        "id",
        "whoami",
        "uname -a",
        "getenforce",
        "getprop ro.product.model",
        "getprop ro.build.version.release",
        "getprop ro.build.version.sdk"
    )

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentAutoBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        binding.presetList.text = presets.joinToString("\n") { "$ $it" }
        binding.btnRunAuto.setOnClickListener { runAll() }
    }

    private fun runAll() {
        if (!ShizukuCmd.isReady()) {
            Toast.makeText(requireContext(), R.string.need_permission_toast, Toast.LENGTH_LONG).show()
            (activity as? MainActivity)?.requestPermission()
            return
        }
        binding.btnRunAuto.isEnabled = false
        binding.autoOutput.text = getString(R.string.running)

        viewLifecycleOwner.lifecycleScope.launch {
            val sb = StringBuilder()
            for (cmd in presets) {
                sb.append("$ ").append(cmd).append('\n')
                val result = try {
                    ShizukuCmd.exec(cmd).pretty()
                } catch (e: Throwable) {
                    "[erro] ${e.message}"
                }
                sb.append(result).append("\n\n")
                binding.autoOutput.text = sb.toString()
            }
            binding.btnRunAuto.isEnabled = true
        }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }
}
