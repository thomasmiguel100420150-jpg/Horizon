package app.horizon.launcher.ui.accounts

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.dropUnlessResumed
import app.horizon.launcher.ui.components.ActionIconButton
import app.horizon.launcher.ui.components.EmptyState
import net.kdt.pojavlaunch.R

/** Microsoft's own sign-in page. The launcher never sees the password, only the code at the end. */
@Composable
fun MicrosoftSignInScreen(
    modifier: Modifier = Modifier,
    onClose: () -> Unit = {},
    onCode: (authorizationCode: String) -> Unit = {},
) {
    var webView by remember { mutableStateOf<WebView?>(null) }
    var loading by remember { mutableStateOf(true) }
    var failed by rememberSaveable { mutableStateOf(false) }
    var canGoBack by remember { mutableStateOf(false) }
    val savedPages = rememberSaveable { Bundle() }

    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) {
        savedPages.clear()
        webView?.saveState(savedPages)
    }
    BackHandler(enabled = canGoBack && !failed) { webView?.goBack() }

    Scaffold(
        modifier = modifier,
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.ui_sign_in_microsoft)) },
                navigationIcon = {
                    ActionIconButton(R.drawable.sym_close, stringResource(R.string.ui_close), dropUnlessResumed(block = onClose))
                },
            )
        },
        contentWindowInsets = WindowInsets.safeDrawing,
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            Column {
                if (loading && !failed) LinearWavyProgressIndicator(Modifier.fillMaxWidth())
                SignInPage(
                    savedPages = savedPages,
                    onCreated = { webView = it },
                    onLoading = { isLoading ->
                        loading = isLoading
                        canGoBack = webView?.canGoBack() == true
                    },
                    onFailed = { failed = true },
                    onResult = { code -> if (code != null) onCode(code) else onClose() },
                )
            }
            if (failed) {
                NoConnection(
                    onRetry = {
                        failed = false
                        webView?.startSignIn()
                    },
                    modifier = Modifier.align(Alignment.Center),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun NoConnection(onRetry: () -> Unit, modifier: Modifier) {
    Surface(modifier.fillMaxSize()) {
        EmptyState(
            icon = R.drawable.sym_cloud_off,
            title = stringResource(R.string.ui_sign_in_no_connection),
            text = stringResource(R.string.ui_sign_in_page_failed),
        ) {
            Button(onClick = onRetry, shapes = ButtonDefaults.shapes()) { Text(stringResource(R.string.ui_try_again)) }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled") // The page doesn't work without it, and only Microsoft's page is opened
@Composable
private fun SignInPage(
    savedPages: Bundle,
    onCreated: (WebView) -> Unit,
    onLoading: (Boolean) -> Unit,
    onFailed: () -> Unit,
    onResult: (code: String?) -> Unit,
) {
    val currentOnLoading by rememberUpdatedState(onLoading)
    val currentOnFailed by rememberUpdatedState(onFailed)
    val currentOnResult by rememberUpdatedState(onResult)
    AndroidView(
        factory = { context ->
            WebView(context).apply {
                settings.javaScriptEnabled = true
                webViewClient = SignInClient(
                    onLoading = { currentOnLoading(it) },
                    onFailed = { currentOnFailed() },
                    onResult = { currentOnResult(it) },
                )
                onCreated(this)
                if (savedPages.isEmpty || restoreState(savedPages) == null) startSignIn()
            }
        },
        modifier = Modifier.fillMaxSize(),
        onRelease = { it.destroy() },
    )
}

private class SignInClient(
    private val onLoading: (Boolean) -> Unit,
    private val onFailed: () -> Unit,
    private val onResult: (code: String?) -> Unit,
) : WebViewClient() {
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        val url = request.url.toString()
        return when {
            url.startsWith(REDIRECT_SCHEME) -> {
                onResult(url.toUri().getQueryParameter("code"))
                true
            }
            // The player pressed "Cancel" on the page.
            url.contains("res=cancel") -> {
                onResult(null)
                true
            }
            else -> false
        }
    }

    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) = onLoading(true)

    override fun onPageFinished(view: WebView, url: String?) = onLoading(false)

    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
        // Without a connection. The redirect at the end isn't a real address, so it doesn't count.
        if (request.isForMainFrame && !request.url.toString().startsWith(REDIRECT_SCHEME)) onFailed()
    }
}

/** Starts without the cookies of an earlier sign-in, so that another account can be added. */
private fun WebView.startSignIn() {
    CookieManager.getInstance().removeAllCookies {
        clearHistory()
        clearCache(true)
        clearFormData()
        loadUrl(SIGN_IN_URL)
    }
}

/** The official launcher's id. Microsoft sends the code to an address with it. */
private const val CLIENT_ID = "00000000402b5328"
private const val REDIRECT_SCHEME = "ms-xal-$CLIENT_ID"
private const val SIGN_IN_URL = "https://login.live.com/oauth20_authorize.srf" +
    "?client_id=$CLIENT_ID" +
    "&response_type=code" +
    "&scope=service%3A%3Auser.auth.xboxlive.com%3A%3AMBI_SSL" +
    "&redirect_url=https%3A%2F%2Flogin.live.com%2Foauth20_desktop.srf"
