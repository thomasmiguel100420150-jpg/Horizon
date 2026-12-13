package app.horizon.universal.effect;

import net.minecraft.block.Block;
import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.Heightmap;

import java.util.List;

/** A running disaster. Ticked every server tick in its world until {@link #step} returns true. */
public abstract class WorldEffect {
    protected int age;

    /** @return true when the effect is finished and should be removed. */
    public final boolean tick(ServerWorld world) {
        age++;
        return step(world);
    }

    protected abstract boolean step(ServerWorld world);

    /** Called when the effect is stopped early (/horizon parar) so it can clean up. */
    public void stop(ServerWorld world) {}

    // ---- helpers shared by the effects

    /** Entities that physics should move: everything except spectators and creative fliers. */
    protected static List<Entity> movable(ServerWorld world, Box box) {
        return world.getOtherEntities(null, box, e -> e.isAlive() && !e.isSpectator()
                && !(e instanceof PlayerEntity p && p.getAbilities().flying));
    }

    protected static double[] positions(List<Entity> entities) {
        double[] p = new double[entities.size() * 3];
        for (int i = 0; i < entities.size(); i++) {
            Entity e = entities.get(i);
            p[i * 3] = e.getX();
            p[i * 3 + 1] = e.getY() + e.getHeight() * 0.5;
            p[i * 3 + 2] = e.getZ();
        }
        return p;
    }

    protected static void push(Entity e, double dx, double dy, double dz) {
        e.addVelocity(dx, dy, dz);
        e.velocityModified = true;
        e.fallDistance = 0;
    }

    /** Can the powers break this block? Never bedrock, barriers, portals or command blocks. */
    protected static boolean breakable(ServerWorld world, BlockPos pos, BlockState state) {
        return !state.isAir() && state.getHardness(world, pos) >= 0 && !state.isOf(Blocks.END_PORTAL_FRAME);
    }

    protected static boolean inWorld(ServerWorld world, BlockPos pos) {
        return pos.getY() > world.getBottomY() && pos.getY() < world.getTopY() - 1;
    }

    /** Y of the first air block above solid ground (ignores water and leaves). */
    protected static int ground(ServerWorld world, int x, int z) {
        return world.getTopY(Heightmap.Type.OCEAN_FLOOR, x, z);
    }

    protected static void set(ServerWorld world, BlockPos pos, BlockState state, boolean updateNeighbours) {
        if (inWorld(world, pos)) world.setBlockState(pos, state, updateNeighbours ? Block.NOTIFY_ALL : Block.NOTIFY_LISTENERS);
    }

    protected static Box around(Vec3d c, double r) {
        return new Box(c.x - r, c.y - r, c.z - r, c.x + r, c.y + r, c.z + r);
    }
}
