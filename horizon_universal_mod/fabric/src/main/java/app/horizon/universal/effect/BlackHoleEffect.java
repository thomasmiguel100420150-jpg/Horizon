package app.horizon.universal.effect;

import app.horizon.universal.NativeCore;
import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.entity.Entity;
import net.minecraft.entity.FallingBlockEntity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.particle.DustParticleEffect;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.World;
import org.joml.Vector3f;

import java.util.List;

/**
 * A black hole that grows for 30 seconds: pulls every entity in (spiralling, gravity from Rust),
 * devours blocks around it, then collapses in a huge explosion.
 */
public final class BlackHoleEffect extends WorldEffect {
    private static final int LIFETIME = 600;
    private static final DustParticleEffect DISK_HOT = new DustParticleEffect(new Vector3f(1.0f, 0.55f, 0.1f), 1.6f);
    private static final DustParticleEffect DISK_COLD = new DustParticleEffect(new Vector3f(0.55f, 0.2f, 1.0f), 1.3f);

    private final Vec3d center;
    private final long seed;

    public BlackHoleEffect(Vec3d center, long seed) {
        this.center = center;
        this.seed = seed;
    }

    private double mass() {
        return Math.min(2.0 + age * 0.04, 26.0);
    }

    @Override
    protected boolean step(ServerWorld world) {
        double mass = mass();
        double horizon = 0.8 + mass * 0.06;
        double eatRadius = 2.0 + mass * 0.32;
        double reach = 10.0 + mass * 1.6;

        if (age == 1) {
            world.playSound(null, center.x, center.y, center.z, SoundEvents.ENTITY_WARDEN_SONIC_BOOM, SoundCategory.HOSTILE, 4.0f, 0.5f);
        }

        // Gravity on entities (Rust).
        List<Entity> entities = movable(world, around(center, reach));
        double[] f = NativeCore.blackHoleForces(positions(entities), center.x, center.y, center.z, mass, horizon);
        if (f != null) {
            for (int i = 0; i < entities.size(); i++) {
                Entity e = entities.get(i);
                if (f[i * 4 + 3] > 0.5) {
                    consume(world, e);
                } else {
                    push(e, f[i * 4], f[i * 4 + 1], f[i * 4 + 2]);
                }
            }
        }

        // Devour blocks (Rust picks which ones).
        int[] blocks = NativeCore.blackHoleBlocks(eatRadius, 40 + (int) mass * 4, seed + age);
        if (blocks != null) {
            BlockPos.Mutable pos = new BlockPos.Mutable();
            for (int i = 0; i + 2 < blocks.length; i += 3) {
                pos.set(center.x + blocks[i], center.y + blocks[i + 1], center.z + blocks[i + 2]);
                if (!inWorld(world, pos)) continue;
                BlockState state = world.getBlockState(pos);
                if (!breakable(world, pos, state)) continue;
                if (state.getFluidState().isEmpty() && world.getRandom().nextFloat() < 0.12f) {
                    // Some blocks get torn off as debris and spiral in.
                    FallingBlockEntity debris = FallingBlockEntity.spawnFromBlock(world, pos.toImmutable(), state);
                    debris.dropItem = false;
                    debris.setNoGravity(true);
                } else {
                    set(world, pos, Blocks.AIR.getDefaultState(), false);
                }
            }
        }

        // Visuals: dark core, spinning accretion disk (Rust), portal particles falling in.
        world.spawnParticles(ParticleTypes.SQUID_INK, center.x, center.y, center.z, 12, horizon * 0.4, horizon * 0.4, horizon * 0.4, 0.0);
        double[] disk = NativeCore.accretionDisk(horizon * 1.6, eatRadius + 3.0, 36, age, seed);
        if (disk != null) {
            for (int i = 0; i + 2 < disk.length; i += 3) {
                world.spawnParticles(i % 2 == 0 ? DISK_HOT : DISK_COLD, center.x + disk[i], center.y + disk[i + 1], center.z + disk[i + 2], 1, 0, 0, 0, 0);
            }
        }
        world.spawnParticles(ParticleTypes.REVERSE_PORTAL, center.x, center.y, center.z, 20, reach * 0.3, reach * 0.3, reach * 0.3, 0.2);
        if (age % 60 == 0) {
            world.playSound(null, center.x, center.y, center.z, SoundEvents.BLOCK_PORTAL_TRIGGER, SoundCategory.HOSTILE, 3.0f, 0.4f);
        }

        if (age >= LIFETIME) {
            collapse(world);
            return true;
        }
        return false;
    }

    private void consume(ServerWorld world, Entity e) {
        if (e instanceof PlayerEntity p) {
            if (p.isCreative()) return;
            p.damage(world.getDamageSources().outOfWorld(), 1000.0f);
        } else if (e instanceof LivingEntity living) {
            living.damage(world.getDamageSources().outOfWorld(), 1000.0f);
            if (living.isAlive()) living.discard();
        } else {
            e.discard();
        }
        world.spawnParticles(ParticleTypes.END_ROD, center.x, center.y, center.z, 4, 0.3, 0.3, 0.3, 0.05);
    }

    private void collapse(ServerWorld world) {
        world.spawnParticles(ParticleTypes.EXPLOSION_EMITTER, center.x, center.y, center.z, 3, 1, 1, 1, 0);
        world.spawnParticles(ParticleTypes.END_ROD, center.x, center.y, center.z, 300, 1, 1, 1, 0.8);
        world.createExplosion(null, center.x, center.y, center.z, 8.0f, false, World.ExplosionSourceType.TNT);
    }

    @Override
    public void stop(ServerWorld world) {
        world.spawnParticles(ParticleTypes.END_ROD, center.x, center.y, center.z, 80, 1, 1, 1, 0.4);
    }
}
