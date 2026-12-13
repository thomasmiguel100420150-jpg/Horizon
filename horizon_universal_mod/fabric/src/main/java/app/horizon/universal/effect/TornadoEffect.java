package app.horizon.universal.effect;

import app.horizon.universal.NativeCore;
import net.minecraft.block.BlockState;
import net.minecraft.entity.Entity;
import net.minecraft.entity.FallingBlockEntity;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;

import java.util.List;

/** A wandering tornado: spins, lifts and flings entities and rips loose blocks off the ground. */
public final class TornadoEffect extends WorldEffect {
    private static final int LIFETIME = 500;
    private static final double RADIUS = 7.0;
    private static final double TOP = 34.0;
    private static final double STRENGTH = 0.32;

    private final long seed;
    private double x, y, z;

    public TornadoEffect(Vec3d base, long seed) {
        this.x = base.x;
        this.y = base.y;
        this.z = base.z;
        this.seed = seed;
    }

    @Override
    protected boolean step(ServerWorld world) {
        double[] drift = NativeCore.tornadoWander(age, seed);
        if (drift != null) {
            x += drift[0];
            z += drift[1];
            y = ground(world, (int) Math.floor(x), (int) Math.floor(z));
        }

        List<Entity> entities = movable(world, new net.minecraft.util.math.Box(x - RADIUS * 2, y - 4, z - RADIUS * 2, x + RADIUS * 2, y + TOP + 4, z + RADIUS * 2));
        double[] f = NativeCore.tornadoForces(positions(entities), x, y, z, RADIUS, STRENGTH, TOP);
        if (f != null) {
            for (int i = 0; i < entities.size(); i++) push(entities.get(i), f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
        }

        // Rip loose blocks off the surface (soft ones only: dirt, sand, wood, leaves...).
        if (age % 2 == 0) {
            for (int k = 0; k < 3; k++) {
                double a = world.getRandom().nextDouble() * Math.PI * 2;
                double r = world.getRandom().nextDouble() * RADIUS * 0.6;
                int bx = (int) Math.floor(x + Math.cos(a) * r);
                int bz = (int) Math.floor(z + Math.sin(a) * r);
                BlockPos pos = new BlockPos(bx, ground(world, bx, bz) - 1, bz);
                BlockState state = world.getBlockState(pos);
                float hardness = state.getHardness(world, pos);
                if (breakable(world, pos, state) && hardness <= 2.5f && state.getFluidState().isEmpty()) {
                    FallingBlockEntity debris = FallingBlockEntity.spawnFromBlock(world, pos, state);
                    debris.dropItem = false;
                    debris.setVelocity(0, 0.6, 0);
                    debris.velocityModified = true;
                }
            }
        }

        // Funnel of particles, wider at the top.
        for (int k = 0; k < 70; k++) {
            double h = world.getRandom().nextDouble() * TOP;
            double r = 0.8 + h * 0.22;
            double a = age * 0.45 + h * 0.35 + world.getRandom().nextDouble() * 0.6 + (k % 3) * 2.094;
            world.spawnParticles(k % 4 == 0 ? ParticleTypes.LARGE_SMOKE : ParticleTypes.CLOUD,
                    x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, 1, 0, 0, 0, 0);
        }
        if (age % 40 == 0) {
            world.playSound(null, x, y, z, SoundEvents.ENTITY_ENDER_DRAGON_FLAP, SoundCategory.WEATHER, 4.0f, 0.3f);
        }
        return age >= LIFETIME;
    }
}
