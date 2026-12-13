package app.horizon.universal;

import app.horizon.universal.effect.EffectManager;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.itemgroup.v1.ItemGroupEvents;
import net.fabricmc.fabric.api.networking.v1.ServerPlayConnectionEvents;
import net.minecraft.item.Item;
import net.minecraft.item.ItemGroups;
import net.minecraft.item.ItemStack;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.server.command.CommandManager;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.Identifier;
import net.minecraft.util.Rarity;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class HorizonUniversal implements ModInitializer {
    public static final String MOD_ID = "horizon_universal";
    public static final String VERSION = "1.0.0";
    public static final Logger LOGGER = LoggerFactory.getLogger("Horizon Universal");

    /** Tag put on a player once they got their free remote, so it is only given once. */
    private static final String GIVEN_TAG = "horizon_universal.controle_recebido";

    public static final Item CONTROLE_UNIVERSAL = Registry.register(Registries.ITEM, id("controle_universal"),
            new UniversalRemoteItem(new Item.Settings().maxCount(1).rarity(Rarity.EPIC).fireproof()));

    public static Identifier id(String path) {
        return Identifier.of(MOD_ID, path);
    }

    @Override
    public void onInitialize() {
        if (!NativeCore.load()) {
            LOGGER.error("Núcleo Rust do Horizon Universal NÃO carregou ({}). O controle não vai funcionar.", NativeCore.error());
        }

        ItemGroupEvents.modifyEntriesEvent(ItemGroups.TOOLS).register(entries -> entries.add(CONTROLE_UNIVERSAL));
        ServerTickEvents.END_WORLD_TICK.register(world -> {
            EffectManager.tick(world);
            FourthDimension.tick(world);
        });

        // Everyone gets a remote the first time they join, so it works right away.
        ServerPlayConnectionEvents.JOIN.register((handler, sender, server) -> {
            ServerPlayerEntity player = handler.getPlayer();
            if (!player.getCommandTags().contains(GIVEN_TAG)) {
                player.addCommandTag(GIVEN_TAG);
                player.giveItemStack(new ItemStack(CONTROLE_UNIVERSAL));
                player.sendMessage(Text.literal("Você recebeu o Controle Universal! ").formatted(Formatting.LIGHT_PURPLE)
                        .append(Text.literal("Botão direito usa o poder, agachado + botão direito troca o poder.").formatted(Formatting.GRAY)), false);
            }
        });

        CommandRegistrationCallback.EVENT.register((dispatcher, registryAccess, environment) -> dispatcher.register(
                CommandManager.literal("horizon")
                        .requires(src -> src.hasPermissionLevel(2))
                        .then(CommandManager.literal("controle").executes(ctx -> {
                            ctx.getSource().getPlayerOrThrow().giveItemStack(new ItemStack(CONTROLE_UNIVERSAL));
                            return 1;
                        }))
                        .then(CommandManager.literal("parar").executes(ctx -> {
                            int n = EffectManager.clear(ctx.getSource().getWorld());
                            ctx.getSource().sendFeedback(() -> Text.literal(n + " efeito(s) parado(s).").formatted(Formatting.YELLOW), false);
                            return n;
                        }))
                        .then(CommandManager.literal("status").executes(ctx -> {
                            String msg = NativeCore.isLoaded() ? "Núcleo Rust OK: " + NativeCore.version() : "Núcleo Rust com erro: " + NativeCore.error();
                            ctx.getSource().sendFeedback(() -> Text.literal(msg + " | plataforma " + NativeCore.platform()), false);
                            return 1;
                        }))));

        LOGGER.info("Horizon Universal {} pronto ({} poderes).", VERSION, Mode.values().length);
    }
}
