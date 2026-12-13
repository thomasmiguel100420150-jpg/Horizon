package app.horizon.universal;

import app.horizon.universal.effect.BlackHoleEffect;
import app.horizon.universal.effect.EffectManager;
import app.horizon.universal.effect.MeteorEffect;
import app.horizon.universal.effect.QuakeEffect;
import app.horizon.universal.effect.StormEffect;
import app.horizon.universal.effect.TornadoEffect;
import app.horizon.universal.effect.TsunamiEffect;
import app.horizon.universal.effect.VolcanoEffect;
import app.horizon.universal.effect.WorldEffect;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.Hand;
import net.minecraft.util.TypedActionResult;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.hit.HitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.World;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * The Universal Remote. Right click: unleash the selected power where you are looking
 * (up to 160 blocks away). Sneak + right click: switch power.
 */
public final class UniversalRemoteItem extends Item {
    private static final double REACH = 160.0;
    private static final Map<UUID, Mode> MODES = new HashMap<>();

    public UniversalRemoteItem(Settings settings) {
        super(settings);
    }

    public static Mode modeOf(PlayerEntity player) {
        return MODES.getOrDefault(player.getUuid(), Mode.BURACO_NEGRO);
    }

    @Override
    public boolean hasGlint(ItemStack stack) {
        return true;
    }

    @Override
    public TypedActionResult<ItemStack> use(World world, PlayerEntity user, Hand hand) {
        ItemStack stack = user.getStackInHand(hand);
        if (world.isClient || !(world instanceof ServerWorld serverWorld) || !(user instanceof ServerPlayerEntity player)) {
            return TypedActionResult.success(stack, world.isClient);
        }

        if (player.isSneaking()) {
            Mode next = modeOf(player).next();
            MODES.put(player.getUuid(), next);
            player.sendMessage(next.label(), true);
            serverWorld.playSound(null, player.getX(), player.getY(), player.getZ(),
                    SoundEvents.BLOCK_AMETHYST_BLOCK_CHIME, SoundCategory.PLAYERS, 1.0f, 0.6f + next.ordinal() * 0.12f);
            return TypedActionResult.success(stack);
        }

        if (!NativeCore.isLoaded()) {
            player.sendMessage(Text.literal("Núcleo Rust não carregou: " + NativeCore.error()).formatted(Formatting.RED), false);
            return TypedActionResult.fail(stack);
        }

        Mode mode = modeOf(player);
        if (mode == Mode.QUARTA_DIMENSAO) {
            FourthDimension.travel(player);
            player.getItemCooldownManager().set(this, 40);
            return TypedActionResult.success(stack);
        }

        HitResult hit = player.raycast(REACH, 1.0f, true);
        Vec3d target = hit.getPos();
        BlockPos targetBlock = hit.getType() == HitResult.Type.BLOCK ? ((BlockHitResult) hit).getBlockPos() : BlockPos.ofFloored(target);
        long seed = serverWorld.getRandom().nextLong();
        Vec3d look = player.getRotationVector();

        WorldEffect effect = switch (mode) {
            case BURACO_NEGRO -> new BlackHoleEffect(target.add(0, 6, 0), seed);
            case TSUNAMI -> new TsunamiEffect(targetBlock, look, seed);
            case VULCAO -> new VolcanoEffect(targetBlock, seed);
            case TORNADO -> new TornadoEffect(Vec3d.ofBottomCenter(targetBlock.up()), seed);
            case METEOROS -> new MeteorEffect(target, seed);
            case TEMPESTADE -> new StormEffect(target, seed);
            case TERREMOTO -> new QuakeEffect(targetBlock, seed);
            case QUARTA_DIMENSAO -> throw new IllegalStateException();
        };

        if (EffectManager.add(serverWorld, effect)) {
            player.sendMessage(Text.literal("✦ " + mode.title + "!").formatted(mode.color, Formatting.BOLD), true);
            player.getItemCooldownManager().set(this, 20);
        } else {
            player.sendMessage(Text.literal("Calma! Muitos desastres ao mesmo tempo (use /horizon parar).").formatted(Formatting.RED), true);
        }
        return TypedActionResult.success(stack);
    }
}
