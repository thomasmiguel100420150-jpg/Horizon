package app.horizon.launcher

import android.content.Context
import android.util.AndroidRuntimeException
import android.webkit.WebView
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowWebView

/** What Android does while its WebView is missing, turned off or being updated. */
@Implements(WebView::class)
class MissingWebView : ShadowWebView() {
    @Implementation
    @Suppress("unused", "FunctionName")
    fun __constructor__(context: Context) {
        if (missing) throw AndroidRuntimeException("No WebView installed for ${context.packageName}")
    }

    companion object {
        var missing = true
    }
}
