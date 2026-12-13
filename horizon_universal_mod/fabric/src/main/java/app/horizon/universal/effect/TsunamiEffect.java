package app.horizon.universal.effect;

import app.horizon.universal.NativeCore;
import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.entity.Entity;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Vec3d;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * A wall of water rolling across the land in the direction the player looks. The wave shape
 * comes from Rust; it follows the terrain, smashes plants and leaves, sweeps entities away and
 * drains behind itself so it does not leave a permanent flood.
 */
public final class TsunamiEffect extends WorldEffect {
    private static final int STEPS = 110;
    private static final int TICKS_PER_STEP = 2;
    private static final int HALF_WIDTH = 20;
    private static final int MAX_HEIGHT = 14;
    /** How many steps the water stays before draining. */
    private static final int DRAIN_AFTER = 5;

    private final BlockPos origin;
    private final double dirX, dirZ;
    private final long seed;
    private final Map<Long, Integer> groundCache = new HashMap<>();
    private final Deque<List<BlockPos>> placedPerStep = new ArrayDeque<>();
    private int step;

    public TsunamiEffect(BlockPos origin, Vec3d look, long seed) {
        this.origin = origin;
        Vec3d flat = new Vec3d(look.x, 0, look.z);
        if (flat.lengthSquared() < 1e-4) flat = new Vec3d(1, 0, 0);
        flat = flat.normalize();
        this.dirX = flat.x;
        this.dirZ = flat.z;
        this.seed = seed;
    }

    private int groundAt(ServerWorld world, int x, int z) {
        return groundCache.computeIfAbsent(BlockPos.asLong(x, 0, z), k -> ground(world, x, z));
    }

    @Override
    protected boolean step(ServerWorld world) {
        if (age % TICKS_PER_STEP != 0) return false;
        step++;

        if (step <= STEPS) {
            List<BlockPos> placed = new ArrayList<>();
            int[] wave = NativeCore.tsunamiFront(step, HALF_WIDTH, MAX_HEIGHT, seed);
            int crest = 0;
            if (wave != null) {
                BlockPos.Mutable pos = new BlockPos.Mutable();
                for (int i = 0; i + 2 < wave.length; i += 3) {
                    int forward = wave[i], lateral = wave[i + 1], up = wave[i + 2];
                    int x = (int) Math.round(origin.getX() + forward * dirX - lateral * dirZ);
                    int z = (int) Math.round(origin.getZ() + forward * dirZ + lateral * dirX);
                    int y = groundAt(world, x, z) + up;
                    pos.set(x, y, z);
                    if (!inWorld(world, pos)) continue;
                    BlockState state = world.getBlockState(pos);
                    boolean soft = state.isAir() || state.isReplaceable() || state.isIn(net.minecraft.registry.tag.BlockTags.LEAVES)
                            || state.isIn(net.minecraft.registry.tag.BlockTags.FLOWERS);
                    if (soft && !state.isOf(Blocks.WATER)) {
                        // NOTIFY_LISTENERS only: the wall stays a wall instead of flooding everything.
                        set(world, pos, Blocks.WATER.getDefaultState(), false);
                        placed.add(pos.toImmutable());
                    }
                    crest = Math.max(crest, up);
                    if (up == crest && i % 9 == 0) {
                        world.spawnParticles(ParticleTypes.SPLASH, x + 0.5, y + 1.2, z + 0.5, 6, 0.5, 0.3, 0.5, 0.1);
                        world.spawnParticles(ParticleTypes.CLOUD, x + 0.5, y + 1.0, z + 0.5, 1, 0.3, 0.2, 0.3, 0.02);
                    }
                }
            }
            placedPerStep.addLast(placed);
            sweep(world, crest);
            if (step % 8 == 1) {
                Vec3d front = front();
                world.playSound(null, front.x, origin.getY() + 4, front.z, SoundEvents.ENTITY_PLAYER_SPLASH_HIGH_SPEED, SoundCategory.WEATHER, 4.0f, 0.5f);
            }
        }

        // Drain the water placed DRAIN_AFTER steps ago.
        if (placedPerStep.size() > DRAIN_AFTER || (step > STEPS && !placedPerStep.isEmpty())) {
            drain(world, placedPerStep.pollFirst());
        }
        return step > STEPS && placedPerStep.isEmpty();
    }

    private Vec3d front() {
        return new Vec3d(origin.getX() + step * dirX, origin.getY(), origin.getZ() + step * dirZ);
    }

    /** Push everything in front of the wave forward and up (speed from Rust). */
    private void sweep(ServerWorld world, int crest) {
        double[] push = NativeCore.tsunamiPush(crest);
        if (push == null) return;
        Vec3d front = front();
        double halfLen = HALF_WIDTH + 2;
        Box box = new Box(front.x - halfLen, origin.getY() - 10, front.z - halfLen, front.x + halfLen, origin.getY() + MAX_HEIGHT + 10, front.z + halfLen);
        for (Entity e : movable(world, box)) {
            double rel = (e.getX() - origin.getX()) * dirX + (e.getZ() - origin.getZ()) * dirZ;
            double side = Math.abs(-(e.getX() - origin.getX()) * dirZ + (e.getZ() - origin.getZ()) * dirX);
            if (rel > step - 4 && rel < step + 3 && side <= HALF_WIDTH + 1) {
                push(e, dirX * push[0], push[1], dirZ * push[0]);
            }
        }
    }

    private void drain(ServerWorld world, List<BlockPos> positions) {
        if (positions == null) return;
        for (BlockPos pos : positions) {
            if (world.getBlockState(pos).isOf(Blocks.WATER)) set(world, pos, Blocks.AIR.getDefaultState(), false);
        }
    }

    @Override
    public void stop(ServerWorld world) {
        while (!placedPerStep.isEmpty()) drain(world, placedPerStep.pollFirst());
    }
}
