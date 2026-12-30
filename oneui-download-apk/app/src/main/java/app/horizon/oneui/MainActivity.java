package app.horizon.oneui;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.provider.OpenableColumns;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.IOException;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import rikka.shizuku.Shizuku;

public class MainActivity extends Activity {
    private static final int PICK = 1, PERMISSION = 2;
    private TextView shizuku, firmware;
    private Button permission, reboot;
    private boolean rebooting;

    private final Shizuku.OnBinderReceivedListener onBinder = () -> runOnUiThread(this::refresh);
    private final Shizuku.OnBinderDeadListener onDead = () -> runOnUiThread(this::refresh);
    private final Shizuku.OnRequestPermissionResultListener onPermission =
            (code, result) -> runOnUiThread(this::refresh);

    private final ServiceConnection shell = new ServiceConnection() {
        @Override
        public void onServiceConnected(ComponentName name, IBinder binder) {
            if (!rebooting) return;
            new Thread(() -> {
                String error;
                try {
                    error = IShell.Stub.asInterface(binder).rebootDownload();
                } catch (Exception e) {
                    error = e.toString();
                }
                String result = error;
                runOnUiThread(() -> {
                    rebooting = false;
                    if (!result.isEmpty()) message("O comando falhou", result);
                    refresh();
                });
            }).start();
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {
            rebooting = false;
            refresh();
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (20 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        setContentView(scroll);

        text(box, "Celular: " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + "\nVersão: " + Build.BOOTLOADER);
        shizuku = text(box, "");
        permission = button(box, "1. Permitir no Shizuku", v -> askPermission());
        button(box, "2. Conferir arquivo do One UI", v -> startActivityForResult(
                new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK));
        firmware = text(box, "Escolha o .zip ou .tar.md5 para saber se ele serve no seu celular.");
        reboot = button(box, "3. Reiniciar em Download Mode", v -> confirm());
        text(box, "Este app não instala o One UI. Em Download Mode, a gravação é feita por um PC com o Odin, "
                + "pelo cabo USB, e apaga o celular.\n\n"
                + "Para sair do Download Mode sem mudar nada, segure Volume − e Ligar por uns 10 segundos.");

        Shizuku.addBinderReceivedListenerSticky(onBinder);
        Shizuku.addBinderDeadListener(onDead);
        Shizuku.addRequestPermissionResultListener(onPermission);
        refresh();
    }

    @Override
    protected void onDestroy() {
        Shizuku.removeBinderReceivedListener(onBinder);
        Shizuku.removeBinderDeadListener(onDead);
        Shizuku.removeRequestPermissionResultListener(onPermission);
        super.onDestroy();
    }

    private TextView text(LinearLayout box, String value) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(16);
        t.setPadding(0, 24, 0, 24);
        box.addView(t);
        return t;
    }

    private Button button(LinearLayout box, String label, View.OnClickListener action) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setOnClickListener(action);
        box.addView(b);
        return b;
    }

    private void message(String title, String body) {
        if (!isFinishing()) new AlertDialog.Builder(this).setTitle(title).setMessage(body)
                .setPositiveButton("OK", null).show();
    }

    private boolean running() {
        return Shizuku.pingBinder() && !Shizuku.isPreV11();
    }

    private boolean allowed() {
        return running() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
    }

    private void refresh() {
        boolean ok = allowed();
        shizuku.setText(!running() ? "Shizuku: não está rodando. Abra o Shizuku e inicie pela Depuração por Wi-Fi."
                : ok ? "Shizuku: permitido ✅" : "Shizuku: rodando, falta permitir.");
        permission.setEnabled(running() && !ok);
        reboot.setEnabled(ok && !rebooting);
    }

    private void askPermission() {
        if (!running()) refresh();
        else if (Shizuku.shouldShowRequestPermissionRationale())
            message("Permissão negada", "Abra o Shizuku > Aplicativos autorizados e ative o One UI Download.");
        else Shizuku.requestPermission(PERMISSION);
    }

    private void confirm() {
        if (!Build.MANUFACTURER.equalsIgnoreCase("samsung")) {
            message("Só para Samsung", "O Download Mode existe apenas em aparelhos Samsung.");
            return;
        }
        new AlertDialog.Builder(this).setTitle("Reiniciar em Download Mode?")
                .setMessage("O celular vai mostrar a tela \"Downloading...\" e esperar um PC. Nada será instalado "
                        + "nem apagado sozinho.\n\nPara sair: segure Volume − e Ligar por uns 10 segundos.")
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Reiniciar", (d, w) -> rebootNow()).show();
    }

    private void rebootNow() {
        if (!allowed()) {
            refresh();
            return;
        }
        rebooting = true;
        refresh();
        try {
            Shizuku.bindUserService(new Shizuku.UserServiceArgs(new ComponentName(this, ShellService.class))
                    .daemon(false).processNameSuffix("shell").version(1), shell);
        } catch (RuntimeException e) {
            rebooting = false;
            refresh();
            message("O Shizuku recusou", e.toString());
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK || result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        firmware.setText("Conferindo...");
        new Thread(() -> {
            String report = check(uri);
            runOnUiThread(() -> firmware.setText(report));
        }).start();
    }

    private String check(Uri uri) {
        try {
            Version phone = Version.parse(Build.BOOTLOADER);
            if (phone == null) return "Não consegui ler a versão deste celular (" + Build.BOOTLOADER + ").";
            String name = displayName(uri);
            Version file = Version.parse(name);
            // No .zip, os nomes de dentro são mais confiáveis que o nome do download.
            if (name.toLowerCase(java.util.Locale.ROOT).endsWith(".zip")) file = firstInZip(uri);
            if (file == null) return "Não parece um firmware Samsung: " + name;
            return file.compare(phone) + "\n\nConferido só pelo nome; não verifica se o arquivo está corrompido.";
        } catch (IOException | RuntimeException e) {
            return "Não consegui ler o arquivo: " + e.getMessage();
        }
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            return c != null && c.moveToFirst() && c.getString(0) != null ? c.getString(0) : "";
        }
    }

    private Version firstInZip(Uri uri) throws IOException {
        try (ZipInputStream zip = new ZipInputStream(getContentResolver().openInputStream(uri))) {
            for (ZipEntry e; (e = zip.getNextEntry()) != null; ) {
                Version v = Version.parse(e.getName());
                if (v != null) return v;
            }
        }
        return null;
    }
}
