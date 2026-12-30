package app.horizon.oneui;

import static org.junit.Assert.*;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.util.ReflectionHelpers;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class MainActivityTest {
    private static TextView find(View v, String text) {
        if (v instanceof TextView && ((TextView) v).getText().toString().contains(text)) return (TextView) v;
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) {
            TextView t = find(((ViewGroup) v).getChildAt(i), text);
            if (t != null) return t;
        }
        return null;
    }

    @Test
    public void withoutShizukuNothingCanReboot() {
        try (ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup()) {
            View root = c.get().getWindow().getDecorView();
            assertNotNull(find(root, "não está rodando"));
            assertFalse(find(root, "3. Reiniciar").isEnabled());
            assertFalse(find(root, "1. Permitir").isEnabled());
            assertTrue(find(root, "2. Conferir").isEnabled());
        }
    }

    @Test
    public void checksChosenZip() throws Exception {
        ReflectionHelpers.setStaticField(Build.class, "BOOTLOADER", "S911BXXU3BWK5");
        ByteArrayOutputStream zip = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(zip)) {
            z.putNextEntry(new ZipEntry("BL_S911BXXU2AWH1_X.tar.md5"));
        }
        try (ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup()) {
            Uri uri = Uri.parse("content://teste/1");
            org.robolectric.shadows.ShadowContentResolver r = Shadows.shadowOf(c.get().getContentResolver());
            r.registerInputStream(uri, new ByteArrayInputStream(zip.toByteArray()));
            org.robolectric.fakes.RoboCursor name = new org.robolectric.fakes.RoboCursor();
            name.setColumnNames(java.util.Collections.singletonList("_display_name"));
            name.setResults(new Object[][]{{"firmware.zip"}});
            r.setCursor(uri, name);
            c.get().onActivityResult(1, -1, new Intent().setData(uri));
            View root = c.get().getWindow().getDecorView();
            for (int i = 0; i < 50 && find(root, "bloqueia") == null; i++) {
                Thread.sleep(50);
                Shadows.shadowOf(Looper.getMainLooper()).idle();
            }
            assertNotNull(find(root, "bloqueia"));
        }
    }
}
