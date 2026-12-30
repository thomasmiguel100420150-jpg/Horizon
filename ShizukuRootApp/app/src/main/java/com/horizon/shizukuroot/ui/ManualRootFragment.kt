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
import com.horizon.shizukuroot.databinding.FragmentManualBinding
import kotlinx.coroutines.launch

/** Aba "Root Manual": o usuario digita um comando e executa. */
class ManualRootFragment : Fragment() {

    private var _binding: FragmentManualBinding? = null
    private val binding get() = _binding!!

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentManualBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        binding.btnRunManual.setOnClickListener { run() }
    }

    private fun run() {
        val cmd = binding.cmdInput.text?.toString()?.trim().orEmpty()
        if (cmd.isEmpty()) return

        if (!ShizukuCmd.isReady()) {
            Toast.makeText(requireContext(), R.string.need_permission_toast, Toast.LENGTH_LONG).show()
            (activity as? MainActivity)?.requestPermission()
            return
        }

        binding.btnRunManual.isEnabled = false
        binding.manualOutput.text = getString(R.string.running)

        viewLifecycleOwner.lifecycleScope.launch {
            val output = try {
                ShizukuCmd.exec(cmd).pretty()
            } catch (e: Throwable) {
                "[erro] ${e.message}"
            }
            binding.manualOutput.text = "$ $cmd\n$output"
            binding.btnRunManual.isEnabled = true
        }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }
}
