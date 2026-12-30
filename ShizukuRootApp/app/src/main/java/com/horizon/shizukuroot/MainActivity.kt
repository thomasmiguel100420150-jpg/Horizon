package com.horizon.shizukuroot

import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.tabs.TabLayoutMediator
import com.horizon.shizukuroot.databinding.ActivityMainBinding
import com.horizon.shizukuroot.ui.PagerAdapter
import rikka.shizuku.Shizuku

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding

    private val binderReceived = Shizuku.OnBinderReceivedListener { runOnUiThread { refreshStatus() } }
    private val binderDead = Shizuku.OnBinderDeadListener {
        runOnUiThread {
            toast(getString(R.string.shizuku_dead))
            refreshStatus()
        }
    }
    private val permissionResult =
        Shizuku.OnRequestPermissionResultListener { _, _ -> runOnUiThread { refreshStatus() } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.viewPager.adapter = PagerAdapter(this)
        TabLayoutMediator(binding.tabLayout, binding.viewPager) { tab, position ->
            tab.text = getString(
                if (position == 0) R.string.tab_auto else R.string.tab_manual
            )
        }.attach()

        binding.btnRequest.setOnClickListener { requestPermission() }
        binding.btnRefresh.setOnClickListener { refreshStatus() }

        Shizuku.addBinderReceivedListenerSticky(binderReceived)
        Shizuku.addBinderDeadListener(binderDead)
        Shizuku.addRequestPermissionResultListener(permissionResult)
    }

    override fun onResume() {
        super.onResume()
        refreshStatus()
    }

    override fun onDestroy() {
        super.onDestroy()
        Shizuku.removeBinderReceivedListener(binderReceived)
        Shizuku.removeBinderDeadListener(binderDead)
        Shizuku.removeRequestPermissionResultListener(permissionResult)
    }

    /** Pede a permissao do Shizuku ao usuario. Pode ser chamado pelos fragments. */
    fun requestPermission() {
        when {
            !ShizukuCmd.isAvailable() -> toast(getString(R.string.status_unavailable))
            ShizukuCmd.hasPermission() -> refreshStatus()
            Shizuku.shouldShowRequestPermissionRationale() ->
                toast(getString(R.string.need_permission_toast))
            else -> Shizuku.requestPermission(ShizukuCmd.REQUEST_CODE)
        }
    }

    private fun refreshStatus() {
        val text: String
        val canRequest: Boolean
        when {
            !ShizukuCmd.isAvailable() -> {
                text = getString(R.string.status_unavailable)
                canRequest = false
            }
            !ShizukuCmd.hasPermission() -> {
                text = getString(R.string.status_no_permission)
                canRequest = true
            }
            else -> {
                text = when (val uid = ShizukuCmd.uid()) {
                    0 -> getString(R.string.status_ready_root)
                    2000 -> getString(R.string.status_ready_shell)
                    else -> getString(R.string.status_ready_other, uid)
                }
                canRequest = false
            }
        }
        binding.statusText.text = text
        binding.btnRequest.isEnabled = canRequest
        updateDeviceInfo()
    }

    /** Mostra fabricante/modelo, "Powered by Knox" em Samsung e "ROOTED" quando uid 0. */
    private fun updateDeviceInfo() {
        val isSamsung = Build.MANUFACTURER.equals("samsung", true) ||
            Build.BRAND.equals("samsung", true)

        val parts = mutableListOf("${Build.MANUFACTURER.uppercase()} ${Build.MODEL}")
        if (isSamsung) parts.add(getString(R.string.knox_label))
        binding.deviceText.text = parts.joinToString(" • ")

        val rooted = ShizukuCmd.uid() == 0
        binding.rootedBadge.visibility = if (rooted) View.VISIBLE else View.GONE
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
}
