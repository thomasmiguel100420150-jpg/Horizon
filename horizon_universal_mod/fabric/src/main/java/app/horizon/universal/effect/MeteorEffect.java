package app.horizon.universal.effect;

import app.horizon.universal.NativeCore;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.World;

/** A shower of burning meteors (trajectories from Rust) that explode where they hit. */
public final class MeteorEffect extends WorldEffect {
    private static final int COUNT = 14;
    private static final int STAGGER = 7;

    private final double[] pos;   // x,y,z per meteor
    private final double[] vel;   // vx,vy,vz per meteor
    private final boolean[] done;
    private int remaining;

    public MeteorEffect(Vec3d target, long seed) {
        double[] m = NativeCore.meteorShower(COUNT, 20.0, seed);
        int n = m == null ? 0 : m.length / 6;
        pos = new double[n * 3];
        vel = new double[n * 3];
        done = new boolean[n];
        remaining = n;
        for (int i = 0; i < n; i++) {
            pos[i * 3] = target.x + m[i * 6];
            pos[i * 3 + 1] = target.y + m[i * 6 + 1];
            pos[i * 3 + 2] = target.z + m[i * 6 + 2];
            vel[i * 3] = m[i * 6 + 3];
            vel[i * 3 + 1] = m[i * 6 + 4];
            vel[i * 3 + 2] = m[i * 6 + 5];
        }
    }

    @Override
    protected boolean step(ServerWorld world) {
        BlockPos.Mutable block = new BlockPos.Mutable();
        for (int i = 0; i < done.length; i++) {
            if (done[i] || age < i * STAGGER) continue;
            double x = pos[i * 3] += vel[i * 3];
            double y = pos[i * 3 + 1] += vel[i * 3 + 1];
            double z = pos[i * 3 + 2] += vel[i * 3 + 2];
            world.spawnParticles(ParticleTypes.FLAME, x, y, z, 12, 0.4, 0.4, 0.4, 0.02);
            world.spawnParticles(ParticleTypes.LARGE_SMOKE, x, y, z, 6, 0.5, 0.5, 0.5, 0.01);
            world.spawnParticles(ParticleTypes.LAVA, x, y, z, 2, 0.3, 0.3, 0.3, 0);
            if (age == i * STAGGER + 1) {
                world.playSound(null, x, y, z, SoundEvents.ENTITY_GHAST_SHOOT, SoundCategory.HOSTILE, 4.0f, 0.4f);
            }
            block.set(x, y, z);
            boolean hit = y <= world.getBottomY() + 1 || (inWorld(world, block) && !world.getBlockState(block).isAir()
                    && !world.getBlockState(block).isReplaceable());
            if (hit) {
                world.createExplosion(null, x, y, z, 4.0f, true, World.ExplosionSourceType.TNT);
                world.spawnParticles(ParticleTypes.EXPLOSION_EMITTER, x, y, z, 1, 0, 0, 0, 0);
                done[i] = true;
                remaining--;
            }
        }
        return remaining <= 0 || age > 600;
    }
}
