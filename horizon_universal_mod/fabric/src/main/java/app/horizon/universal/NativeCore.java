package app.horizon.universal;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Locale;

/**
 * Bridge to the Rust core (native/src/lib.rs). All the physics and shape generation of the
 * Universal Remote happens in Rust; Java only applies the results to the Minecraft world.
 *
 * Loading order:
 *  1. System.loadLibrary: the Horizon launcher ships the library in the APK, so on Horizon it
 *     is already on java.library.path.
 *  2. Otherwise the library for this platform is extracted from the mod jar
 *     (natives/&lt;platform&gt;/) into java.io.tmpdir and loaded from there.
 */
public final class NativeCore {
    private static boolean loaded;
    private static String error = "não carregado";

    private NativeCore() {}

    public static synchronized boolean load() {
        if (loaded) return true;
        try {
            System.loadLibrary("horizon_universal");
            loaded = sanityCheck();
            if (loaded) return true;
        } catch (Throwable ignored) {
            // Not bundled on java.library.path: fall back to the copy inside the jar.
        }
        String platform = platform();
        String file = libraryFileName();
        String resource = "/natives/" + platform + "/" + file;
        try (InputStream in = NativeCore.class.getResourceAsStream(resource)) {
            if (in == null) {
                error = "sem biblioteca Rust para " + platform + " (" + resource + ")";
                return false;
            }
            File dir = new File(System.getProperty("java.io.tmpdir"), "horizon_universal/" + HorizonUniversal.VERSION + "/" + platform);
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("não consegui criar " + dir);
            File out = new File(dir, file);
            Files.copy(in, out.toPath(), StandardCopyOption.REPLACE_EXISTING);
            System.load(out.getAbsolutePath());
            loaded = sanityCheck();
            if (!loaded) error = "biblioteca carregou mas não respondeu";
        } catch (Throwable t) {
            error = t.getClass().getSimpleName() + ": " + t.getMessage();
            loaded = false;
        }
        return loaded;
    }

    private static boolean sanityCheck() {
        String v = version();
        if (v != null) HorizonUniversal.LOGGER.info("Núcleo Rust carregado: {}", v);
        return v != null;
    }

    public static boolean isLoaded() {
        return loaded;
    }

    public static String error() {
        return error;
    }

    static boolean isAndroid() {
        return System.getenv("ANDROID_ROOT") != null
                || System.getenv("POJAV_NATIVEDIR") != null
                || new File("/system/build.prop").exists();
    }

    static String platform() {
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        String arch = System.getProperty("os.arch", "").toLowerCase(Locale.ROOT);
        boolean arm64 = arch.equals("aarch64") || arch.equals("arm64");
        boolean x64 = arch.equals("amd64") || arch.equals("x86_64");
        boolean x86 = arch.equals("x86") || arch.equals("i386") || arch.equals("i686");
        if (isAndroid()) {
            if (arm64) return "android-arm64-v8a";
            if (x64) return "android-x86_64";
            if (x86) return "android-x86";
            return "android-armeabi-v7a";
        }
        if (os.contains("win")) return "windows-x86_64";
        if (os.contains("mac") || os.contains("darwin")) return arm64 ? "macos-aarch64" : "macos-x86_64";
        return arm64 ? "linux-aarch64" : "linux-x86_64";
    }

    static String libraryFileName() {
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        if (!isAndroid() && os.contains("win")) return "horizon_universal.dll";
        if (!isAndroid() && (os.contains("mac") || os.contains("darwin"))) return "libhorizon_universal.dylib";
        return "libhorizon_universal.so";
    }

    // ---- Implemented in Rust (native/src/lib.rs). Arrays are flat; see physics.rs for layouts.

    /** Version string of the Rust core. */
    public static native String version();

    /** x,y,z per entity in → dvx,dvy,dvz,consumed per entity out. */
    public static native double[] blackHoleForces(double[] positions, double cx, double cy, double cz, double mass, double horizon);

    /** dx,dy,dz offsets of blocks to devour this tick. */
    public static native int[] blackHoleBlocks(double radius, int budget, long seed);

    /** x,y,z particle offsets on the spinning accretion disk. */
    public static native double[] accretionDisk(double inner, double outer, int count, long tick, long seed);

    /** forward,lateral,up triples of the wave front at this step. */
    public static native int[] tsunamiFront(int step, int halfWidth, int maxHeight, long seed);

    /** forward,up push speed for entities hit by a wave of this height. */
    public static native double[] tsunamiPush(double height);

    /** dx,dy,dz,material quads of a whole volcano, bottom-up. */
    public static native int[] volcano(int radius, int height, long seed);

    /** vx,vy,vz launch velocities of lava bombs. */
    public static native double[] eruptionBombs(int count, double power, long seed);

    /** x,y,z per entity in → dvx,dvy,dvz per entity out. */
    public static native double[] tornadoForces(double[] positions, double cx, double cy, double cz, double radius, double strength, double top);

    /** dx,dz drift of the tornado this tick. */
    public static native double[] tornadoWander(long tick, long seed);

    /** start dx,dy,dz and velocity vx,vy,vz per meteor. */
    public static native double[] meteorShower(int count, double spread, long seed);

    /** dx,dz lightning strike offsets. */
    public static native double[] lightningRing(int count, double radius, long seed);

    /** dx,dz,depth points along the earthquake fissures. */
    public static native int[] quakeFissures(int cracks, int length, long seed);

    /** x,y,z points of a rotating tesseract projected from 4D. */
    public static native double[] tesseract(double angleXW, double angleYZ, double size, int pointsPerEdge);
}
