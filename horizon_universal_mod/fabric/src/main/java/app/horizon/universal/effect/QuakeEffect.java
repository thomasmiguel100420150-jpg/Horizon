package app.horizon.universal.effect;

import app.horizon.universal.NativeCore;
import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.entity.Entity;
import net.minecraft.particle.BlockStateParticleEffect;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;

/** Earthquake: the ground shakes and fissures (random walks from Rust) tear open, some with lava. */
public final class QuakeEffect extends WorldEffect {
    private static final int OPEN_TICKS = 80;
    private static final int SHAKE_TICKS = 160;

    private final BlockPos epicentre;
    private final int[] cracks;
    private int opened; // points carved so far

    public QuakeEffect(BlockPos epicentre, long seed) {
        this.epicentre = epicentre;
        int[] c = NativeCore.quakeFissures(6, 28, seed);
        this.cracks = c == null ? new int[0] : c;
    }

    @Override
    protected boolean step(ServerWorld world) {
        int points = cracks.length / 3;
        int target = Math.min(points, (int) Math.ceil(points * (age / (double) OPEN_TICKS)));
        BlockPos.Mutable pos = new BlockPos.Mutable();
        for (; opened < target; opened++) {
            int x = epicentre.getX() + cracks[opened * 3];
            int z = epicentre.getZ() + cracks[opened * 3 + 1];
            int depth = cracks[opened * 3 + 2];
            int top = ground(world, x, z) - 1;
            for (int d = 0; d < depth; d++) {
                pos.set(x, top - d, z);
                BlockState state = world.getBlockState(pos);
                if (!breakable(world, pos, state)) break;
                if (d == 0) world.spawnParticles(new BlockStateParticleEffect(ParticleTypes.BLOCK, state), x + 0.5, top + 1, z + 0.5, 8, 0.4, 0.2, 0.4, 0.1);
                boolean lava = d == depth - 1 && depth >= 8 && world.getRandom().nextFloat() < 0.3f;
                set(world, pos, lava ? Blocks.LAVA.getDefaultState() : Blocks.AIR.getDefaultState(), true);
            }
        }

        Vec3d c = Vec3d.ofCenter(epicentre);
        double strength = 0.12 * (1.0 - age / (double) SHAKE_TICKS);
        if (strength > 0) {
            for (Entity e : movable(world, around(c, 40))) {
                if (!e.isOnGround()) continue;
                push(e, (world.getRandom().nextDouble() - 0.5) * strength * 2, strength * 0.8, (world.getRandom().nextDouble() - 0.5) * strength * 2);
            }
        }
        if (age % 20 == 1) {
            world.playSound(null, c.x, c.y, c.z, SoundEvents.ENTITY_WARDEN_EMERGE, SoundCategory.BLOCKS, 4.0f, 0.5f);
        }
        return age >= SHAKE_TICKS;
    }
}
