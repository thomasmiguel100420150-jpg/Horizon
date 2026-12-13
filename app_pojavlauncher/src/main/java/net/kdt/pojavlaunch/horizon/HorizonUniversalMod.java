package net.kdt.pojavlaunch.horizon;

import android.util.Log;

import net.kdt.pojavlaunch.Tools;

import org.apache.commons.io.FileUtils;

import java.io.File;
import java.io.IOException;
import java.util.Locale;

/**
 * Ships the Horizon Universal mod (horizon_universal_mod/) with the launcher: when a Fabric
 * profile for the supported Minecraft version is launched, the bundled jar is copied into that
 * profile's mods folder, so the Universal Remote works without installing anything.
 *
 * The jar is unpacked from assets/components/horizon_universal by AsyncAssetManager.
 * Put an empty file named "horizon-universal.disabled" in the mods folder to opt out.
 */
public final class HorizonUniversalMod {
    private static final String TAG = "HorizonUniversal";
    public static final String COMPONENT = "horizon_universal";
    public static final String JAR_NAME = "horizon-universal.jar";
    /** Minecraft version the bundled build targets (fabric.mod.json: "~1.21.1"). */
    public static final String MINECRAFT_VERSION = "1.21.1";

    private HorizonUniversalMod() {}

    static boolean isSupportedProfile(String versionId) {
        if (versionId == null) return false;
        String v = versionId.toLowerCase(Locale.ROOT);
        return v.contains("fabric") && (v.endsWith("-" + MINECRAFT_VERSION) || v.endsWith(" " + MINECRAFT_VERSION));
    }

    public static void installIfNeeded(File gameDir, String versionId) {
        if (!isSupportedProfile(versionId)) return;
        File source = new File(Tools.DIR_DATA, COMPONENT + "/" + JAR_NAME);
        if (!source.isFile()) {
            Log.w(TAG, "Bundled mod not found at " + source + ", skipping");
            return;
        }
        File mods = new File(gameDir, "mods");
        if (new File(mods, "horizon-universal.disabled").exists()) {
            Log.i(TAG, "Disabled by the user, skipping");
            return;
        }
        File target = new File(mods, JAR_NAME);
        try {
            if (target.isFile() && FileUtils.contentEquals(source, target)) return;
            FileUtils.copyFile(source, target);
            Log.i(TAG, "Installed " + JAR_NAME + " into " + mods);
        } catch (IOException e) {
            Log.e(TAG, "Could not install the bundled mod", e);
        }
    }
}
