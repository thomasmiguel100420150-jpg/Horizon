package app.horizon.universal.effect;

import app.horizon.universal.HorizonUniversal;
import net.minecraft.registry.RegistryKey;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.world.World;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

/** Keeps the running effects of every world and ticks them. Server thread only. */
public final class EffectManager {
    /** More than this at once and phones start to cry. */
    public static final int MAX_PER_WORLD = 10;
    private static final Map<RegistryKey<World>, List<WorldEffect>> ACTIVE = new HashMap<>();

    private EffectManager() {}

    public static boolean add(ServerWorld world, WorldEffect effect) {
        List<WorldEffect> list = ACTIVE.computeIfAbsent(world.getRegistryKey(), k -> new ArrayList<>());
        if (list.size() >= MAX_PER_WORLD) return false;
        list.add(effect);
        return true;
    }

    public static void tick(ServerWorld world) {
        List<WorldEffect> list = ACTIVE.get(world.getRegistryKey());
        if (list == null || list.isEmpty()) return;
        Iterator<WorldEffect> it = list.iterator();
        while (it.hasNext()) {
            WorldEffect effect = it.next();
            boolean done;
            try {
                done = effect.tick(world);
            } catch (RuntimeException e) {
                HorizonUniversal.LOGGER.error("Efeito {} falhou e foi removido", effect.getClass().getSimpleName(), e);
                done = true;
            }
            if (done) it.remove();
        }
    }

    public static int clear(ServerWorld world) {
        List<WorldEffect> list = ACTIVE.remove(world.getRegistryKey());
        if (list == null) return 0;
        for (WorldEffect effect : list) {
            try {
                effect.stop(world);
            } catch (RuntimeException e) {
                HorizonUniversal.LOGGER.warn("Falha ao parar {}", effect.getClass().getSimpleName(), e);
            }
        }
        return list.size();
    }
}
