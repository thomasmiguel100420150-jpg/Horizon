package app.gambix.chat;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.TextView;

/**
 * Tela inicial pede o endereço do servidor Gambix (Rust) e depois abre o chat.
 * Voltar no chat leva de volta pra essa tela, pra trocar de servidor.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "gambix";
    private static final String KEY_SERVER = "server";

    private WebView web;
    private View setup;
    private EditText server;
    private TextView error;
    private String currentBase;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        web = findViewById(R.id.web);
        setup = findViewById(R.id.setup);
        server = findViewById(R.id.server);
        error = findViewById(R.id.error);

        configureWebView();

        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String saved = prefs.getString(KEY_SERVER, "");
        server.setText(saved);

        findViewById(R.id.connect).setOnClickListener(v -> connect());
        server.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO
                    || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                connect();
                return true;
            }
            return false;
        });

        if (savedInstanceState == null && !saved.isEmpty()) {
            connect();
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                Uri base = Uri.parse(currentBase);
                // Fica dentro do app só o próprio servidor; links externos abrem no navegador.
                if (url.getHost() != null && url.getHost().equals(base.getHost())
                        && url.getPort() == base.getPort()) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError err) {
                if (request.isForMainFrame()) {
                    showSetup(getString(R.string.load_error, currentBase));
                }
            }
        });
    }

    /** Aceita "192.168.0.10", "192.168.0.10:8787" ou uma URL completa. */
    static String normalize(String raw) {
        String s = raw.trim();
        if (s.isEmpty()) return null;
        if (!s.startsWith("http://") && !s.startsWith("https://")) {
            s = "http://" + s;
        }
        Uri u = Uri.parse(s);
        if (u.getHost() == null || u.getHost().isEmpty()) return null;
        int port = u.getPort();
        if (port == -1 && "http".equals(u.getScheme())) port = 8787;
        return u.getScheme() + "://" + u.getHost() + (port == -1 ? "" : ":" + port) + "/";
    }

    private void connect() {
        String base = normalize(server.getText().toString());
        if (base == null) {
            error.setText(R.string.invalid_url);
            error.setVisibility(View.VISIBLE);
            return;
        }
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_SERVER, base).apply();
        currentBase = base;
        error.setVisibility(View.GONE);
        setup.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(base);
    }

    private void showSetup(String message) {
        web.stopLoading();
        web.loadUrl("about:blank");
        web.setVisibility(View.GONE);
        setup.setVisibility(View.VISIBLE);
        if (message != null) {
            error.setText(message);
            error.setVisibility(View.VISIBLE);
        } else {
            error.setVisibility(View.GONE);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.getVisibility() == View.VISIBLE) {
            showSetup(null);
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
