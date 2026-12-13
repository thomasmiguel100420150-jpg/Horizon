package app.horizon.universal.effect;

import app.horizon.universal.NativeCore;
import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.entity.Entity;
import net.minecraft.entity.FallingBlockEntity;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.World;

/**
 * A volcano that rises out of the ground (shape generated in Rust), shaking everything nearby,
 * then erupts for 25 seconds throwing lava bombs, smoke and explosions out of its crater.
 */
public final class VolcanoEffect extends WorldEffect {
    private static final int RADIUS = 22;
    private static final int HEIGHT = 30;
    private static final int BLOCKS_PER_TICK = 1200;
    private static final int ERUPTION_TICKS = 500;

    // Must match physics::material in Rust.
    private static final BlockState[] MATERIALS = {
            Blocks.BASALT.getDefaultState(),
            Blocks.BLACKSTONE.getDefaultState(),
            Blocks.MAGMA_BLOCK.getDefaultState(),
            Blocks.LAVA.getDefaultState(),
            Blocks.OBSIDIAN.getDefaultState(),
            Blocks.AIR.getDefaultState(),
    };
    private static final int LAVA = 3;

    private final BlockPos base;
    private final long seed;
    private int[] shape;
    private int cursor;
    private int eruptionStart = -1;
    private final Vec3d crater;

    public VolcanoEffect(BlockPos target, long seed) {
        this.base = target;
        this.seed = seed;
        this.crater = new Vec3d(target.getX() + 0.5, target.getY() + Math.round(HEIGHT * 0.7) + 1.5, target.getZ() + 0.5);
    }

    @Override
    protected boolean step(ServerWorld world) {
        if (shape == null) {
            shape = NativeCore.volcano(RADIUS, HEIGHT, seed);
            if (shape == null) return true;
            world.playSound(null, base.getX(), base.getY(), base.getZ(), SoundEvents.ENTITY_ENDER_DRAGON_GROWL, SoundCategory.HOSTILE, 4.0f, 0.4f);
        }

        if (cursor < shape.length - shape.length % 4) {
            build(world);
            shake(world, 0.08);
            return false;
        }

        if (eruptionStart < 0) eruptionStart = age;
        int t = age - eruptionStart;
        erupt(world, t);
        return t >= ERUPTION_TICKS;
    }

    private void build(ServerWorld world) {
        BlockPos.Mutable pos = new BlockPos.Mutable();
        int end = Math.min(shape.length - shape.length % 4, cursor + BLOCKS_PER_TICK * 4);
        for (; cursor < end; cursor += 4) {
            int material = shape[cursor + 3];
            pos.set(base.getX() + shape[cursor], base.getY() + shape[cursor + 1], base.getZ() + shape[cursor + 2]);
            if (!inWorld(world, pos)) continue;
            BlockState old = world.getBlockState(pos);
            if (!old.isAir() && old.getHardness(world, pos) < 0) continue; // keep bedrock & co.
            if (material < 0 || material >= MATERIALS.length) continue;
            // Lava streams on the slopes flow (full update); everything else is placed quietly.
            boolean flowing = material == LAVA && shape[cursor] * shape[cursor] + shape[cursor + 2] * shape[cursor + 2] > 25;
            set(world, pos, MATERIALS[material], flowing);
        }
        world.spawnParticles(ParticleTypes.LARGE_SMOKE, crater.x, base.getY() + 2, crater.z, 30, RADIUS * 0.5, 2, RADIUS * 0.5, 0.02);
    }

    private void erupt(ServerWorld world, int t) {
        world.spawnParticles(ParticleTypes.CAMPFIRE_SIGNAL_SMOKE, crater.x, crater.y + 1, crater.z, 8, 2.0, 1.0, 2.0, 0.08);
        world.spawnParticles(ParticleTypes.LAVA, crater.x, crater.y, crater.z, 10, 2.0, 0.5, 2.0, 0.0);
        world.spawnParticles(ParticleTypes.FLAME, crater.x, crater.y + 2, crater.z, 20, 1.5, 3.0, 1.5, 0.1);

        if (t % 6 == 0) {
            double[] bombs = NativeCore.eruptionBombs(2, 1.0, seed + t);
            if (bombs != null) {
                for (int i = 0; i + 2 < bombs.length; i += 3) {
                    BlockPos spawn = BlockPos.ofFloored(crater.x, crater.y + 3, crater.z);
                    if (!world.getBlockState(spawn).isAir()) continue;
                    FallingBlockEntity bomb = FallingBlockEntity.spawnFromBlock(world, spawn,
                            world.getRandom().nextBoolean() ? Blocks.MAGMA_BLOCK.getDefaultState() : Blocks.BLACKSTONE.getDefaultState());
                    bomb.dropItem = false;
                    bomb.setVelocity(bombs[i], bombs[i + 1], bombs[i + 2]);
                    bomb.velocityModified = true;
                }
            }
        }
        if (t % 80 == 40) {
            world.createExplosion(null, crater.x, crater.y + 1, crater.z, 3.0f, true, World.ExplosionSourceType.NONE);
        }
        if (t % 30 == 0) {
            world.playSound(null, crater.x, crater.y, crater.z, SoundEvents.BLOCK_LAVA_POP, SoundCategory.BLOCKS, 4.0f, 0.5f);
        }
        // Heat: things standing in the crater catch fire.
        for (Entity e : movable(world, around(crater, 6))) e.setOnFireFor(4);
        if (t % 4 == 0) shake(world, 0.04);
    }

    private void shake(ServerWorld world, double strength) {
        for (Entity e : movable(world, around(new Vec3d(base.getX(), base.getY(), base.getZ()), RADIUS + 12))) {
            if (!e.isOnGround()) continue;
            push(e, (world.getRandom().nextDouble() - 0.5) * strength * 2, strength, (world.getRandom().nextDouble() - 0.5) * strength * 2);
        }
    }
}
