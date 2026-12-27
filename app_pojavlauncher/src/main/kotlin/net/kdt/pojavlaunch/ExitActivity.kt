package net.kdt.pojavlaunch

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.annotation.Keep
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import app.horizon.launcher.AppActivity
import app.horizon.launcher.ui.start.GameStoppedScreen
import app.horizon.launcher.ui.theme.AppearanceStore
import app.horizon.launcher.ui.theme.LauncherTheme
import app.horizon.launcher.ui.theme.pageColor

/**
 * Says that the game stopped with an error. Native code opens it (see stdio_is.c), so this class and
 * [showExitMessage] have to keep their names.
 */
@Keep
class ExitActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val appearance = AppearanceStore(this).appearance.value
        setContent {
            LauncherTheme(appearance) {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.pageColor) {
                    GameStoppedScreen(
                        code = intent.getIntExtra(EXTRA_CODE, -1),
                        isSignal = intent.getBooleanExtra(EXTRA_IS_SIGNAL, false),
                        onShareLog = { Tools.shareLog(this) },
                        onContinue = {
                            startActivity(Intent(this, AppActivity::class.java))
                            finish()
                        },
                    )
                }
            }
        }
    }

    companion object {
        private const val EXTRA_CODE = "code"
        private const val EXTRA_IS_SIGNAL = "isSignal"

        @Keep
        @JvmStatic
        fun showExitMessage(context: Context, code: Int, isSignal: Boolean) {
            val intent = Intent(context, ExitActivity::class.java)
                .putExtra(EXTRA_CODE, code)
                .putExtra(EXTRA_IS_SIGNAL, isSignal)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK or Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
