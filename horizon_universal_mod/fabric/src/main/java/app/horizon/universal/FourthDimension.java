package app.horizon.universal;

import net.minecraft.block.Blocks;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.entity.effect.StatusEffects;
import net.minecraft.particle.DustParticleEffect;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.registry.RegistryKey;
import net.minecraft.registry.RegistryKeys;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.math.BlockPos;
import net.minecraft.world.Heightmap;
import net.minecraft.world.World;
import org.joml.Vector3f;

/**
 * The Quarta Dimensão ("4th dimension"): a dimension defined by the mod's datapack
 * (data/horizon_universal/dimension). It has its own coordinate scale (1 block there = 4 here,
 * like the Nether's 8), floating islands, an End sky, and tesseracts (4D hypercubes projected
 * into 3D by the Rust core) rotating around everyone inside.
 */
public final class FourthDimension {
    public static final RegistryKey<World> WORLD = RegistryKey.of(RegistryKeys.WORLD, HorizonUniversal.id("quarta_dimensao"));
    private static final double SCALE = 4.0;
    private static final DustParticleEffect CYAN = new DustParticleEffect(new Vector3f(0.3f, 1.0f, 0.95f), 0.9f);
    private static final DustParticleEffect MAGENTA = new DustParticleEffect(new Vector3f(1.0f, 0.3f, 0.95f), 0.9f);

    private FourthDimension() {}

    /** Travel in or out of the 4th dimension. */
    public static void travel(ServerPlayerEntity player) {
        MinecraftServer server = player.getServer();
        if (server == null) return;
        ServerWorld from = player.getServerWorld();
        boolean leaving = from.getRegistryKey().equals(WORLD);
        ServerWorld to = leaving ? server.getOverworld() : server.getWorld(WORLD);
        if (to == null) {
            player.sendMessage(Text.literal("A Quarta Dimensão não existe neste mundo (datapack do mod não carregou).").formatted(Formatting.RED), false);
            return;
        }

        burst(from, player.getX(), player.getY() + 1, player.getZ(), from.getTime());
        from.playSound(null, player.getX(), player.getY(), player.getZ(), SoundEvents.BLOCK_PORTAL_TRAVEL, SoundCategory.PLAYERS, 0.6f, 1.6f);

        double factor = leaving ? SCALE : 1.0 / SCALE;
        int x = (int) Math.floor(player.getX() * factor);
        int z = (int) Math.floor(player.getZ() * factor);
        int y = safeY(to, x, z);
        player.teleport(to, x + 0.5, y, z + 0.5, player.getYaw(), player.getPitch());
        player.addStatusEffect(new StatusEffectInstance(StatusEffects.SLOW_FALLING, 200, 0));
        player.sendMessage(Text.literal(leaving ? "✦ De volta às 3 dimensões." : "✦ Bem-vindo à Quarta Dimensão!")
                .formatted(Formatting.LIGHT_PURPLE, Formatting.BOLD), true);
        to.playSound(null, x, y, z, SoundEvents.BLOCK_BEACON_ACTIVATE, SoundCategory.PLAYERS, 1.0f, 1.8f);
    }

    /** A safe standing height at x,z; builds a small amethyst platform over the void if needed. */
    private static int safeY(ServerWorld world, int x, int z) {
        int top = world.getTopY(Heightmap.Type.MOTION_BLOCKING_NO_LEAVES, x, z);
        if (top > world.getBottomY() + 2) return top;
        int y = 100;
        for (int dx = -2; dx <= 2; dx++) {
            for (int dz = -2; dz <= 2; dz++) {
                world.setBlockState(new BlockPos(x + dx, y - 1, z + dz), Blocks.AMETHYST_BLOCK.getDefaultState());
            }
        }
        return y;
    }

    /** Called every tick for every world: tesseracts spin around players in the 4th dimension. */
    public static void tick(ServerWorld world) {
        if (!world.getRegistryKey().equals(WORLD) || world.getTime() % 3 != 0) return;
        for (ServerPlayerEntity player : world.getPlayers()) {
            if (player.isSpectator()) continue;
            double t = world.getTime();
            // Orbiting tesseract a few blocks away from the player.
            double orbit = t * 0.02 + player.getId();
            double cx = player.getX() + Math.cos(orbit) * 6;
            double cz = player.getZ() + Math.sin(orbit) * 6;
            drawTesseract(world, cx, player.getY() + 3.5, cz, t, 1.6, 6);
            if (world.getRandom().nextInt(20) == 0) {
                world.spawnParticles(ParticleTypes.END_ROD, player.getX(), player.getY() + 1, player.getZ(), 6, 4, 3, 4, 0.01);
            }
        }
    }

    /** Big tesseract flash where someone crosses between dimensions. */
    private static void burst(ServerWorld world, double x, double y, double z, double t) {
        drawTesseract(world, x, y, z, t, 2.5, 10);
        world.spawnParticles(ParticleTypes.REVERSE_PORTAL, x, y, z, 120, 1.5, 1.5, 1.5, 0.4);
    }

    private static void drawTesseract(ServerWorld world, double x, double y, double z, double t, double size, int pointsPerEdge) {
        double[] pts = NativeCore.isLoaded() ? NativeCore.tesseract(t * 0.035, t * 0.021, size, pointsPerEdge) : null;
        if (pts == null) return;
        for (int i = 0; i + 2 < pts.length; i += 3) {
            // Colour by which half of the hypercube the point came from (first 16 edges vs rest).
            DustParticleEffect color = i < pts.length / 2 ? CYAN : MAGENTA;
            world.spawnParticles(color, x + pts[i], y + pts[i + 1], z + pts[i + 2], 1, 0, 0, 0, 0);
        }
    }
}
