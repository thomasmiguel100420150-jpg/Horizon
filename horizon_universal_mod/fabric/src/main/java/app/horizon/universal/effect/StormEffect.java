package app.horizon.universal.effect;

import app.horizon.universal.NativeCore;
import net.minecraft.entity.EntityType;
import net.minecraft.entity.LightningEntity;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.util.math.Vec3d;

/** Thunderstorm with rings of lightning strikes around the target (positions from Rust). */
public final class StormEffect extends WorldEffect {
    private static final int STRIKES = 30;
    private static final int EVERY = 4;

    private final Vec3d target;
    private final double[] ring;

    public StormEffect(Vec3d target, long seed) {
        this.target = target;
        double[] r = NativeCore.lightningRing(STRIKES, 24.0, seed);
        this.ring = r == null ? new double[0] : r;
    }

    @Override
    protected boolean step(ServerWorld world) {
        if (age == 1) world.setWeather(0, 1800, true, true);
        if (age % EVERY != 0) return false;
        int i = age / EVERY - 1;
        if (i * 2 + 1 >= ring.length) return true;
        double x = target.x + ring[i * 2];
        double z = target.z + ring[i * 2 + 1];
        int y = ground(world, (int) Math.floor(x), (int) Math.floor(z));
        LightningEntity bolt = EntityType.LIGHTNING_BOLT.create(world);
        if (bolt != null) {
            bolt.refreshPositionAfterTeleport(x, y, z);
            world.spawnEntity(bolt);
        }
        return false;
    }
}
