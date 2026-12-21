// Liga tudo: cria um Desconhecido pra cada jogador e conta pra ele o que acontece no mundo.
import { EntityDamageCause, EntityInitializationCause, Player, system, world } from "@minecraft/server";
import { ITENS_TROLAGEM, NPC, PROJETEIS_QUE_BATEM } from "./config.js";
import { ICONE } from "./entrada.js";
import { distancia, reclama, tenta } from "./mundo.js";
import { dentro, desliga } from "./natural_disaster/arena.js";
import { NaturalDisaster, SAIDA, voltaPraCasa } from "./natural_disaster/jogo.js";
import { ALVO } from "./perseguicao.js";
import { corpos, Desconhecido, TIPO } from "./personagem.js";

/** @type {Map<string, Desconhecido>} */
const todos = new Map();

const ilha = new NaturalDisaster();

/** @typedef {import("@minecraft/server").Entity} Entity */

/** @param {Entity} entidade */
const doCorpo = (entidade) => [...todos.values()].find((um) => um.npc?.id === entidade.id);

/** @param {Player} jogador */
function chegou(jogador) {
  todos.get(jogador.id)?.encerra();
  ilha.sumiu(jogador.id);
  tenta(() => jogador.removeTag(ALVO));
  // quem saiu do mundo no meio do Natural Disaster acorda em casa
  tenta(() => voltaPraCasa(jogador));
  todos.set(jogador.id, new Desconhecido(jogador, todos, ilha));
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn || !todos.has(player.id)) {
    chegou(player);
  } else {
    todos.get(player.id)?.renasceu();
  }
});

// quem já estava no mundo quando os scripts ligaram (depois de um /reload, por exemplo)
world.afterEvents.worldLoad.subscribe(() => {
  desliga();
  for (const jogador of world.getAllPlayers()) if (!todos.has(jogador.id)) chegou(jogador);
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  todos.get(playerId)?.encerra();
  todos.delete(playerId);
  ilha.sumiu(playerId);
});

system.runInterval(() => {
  for (const um of todos.values()) {
    if (!um.jogador.isValid) continue;
    try {
      um.passo();
    } catch (erro) {
      reclama(erro);
    }
  }
  ilha.passo();
});

// /scriptevent desconhecido:desastre tornado: escolhe o próximo desastre
system.afterEvents.scriptEventReceive.subscribe(({ message }) => ilha.escolheProximo(message.trim()), {
  namespaces: ["desconhecido"],
});

// ---------------------------------------------------------------- conversa

/** @param {{ player: Player, target: Entity }} evento */
function tocou({ player, target }) {
  system.run(() => {
    if (!target.isValid) return;
    if (target.typeId === TIPO) doCorpo(target)?.toque(player);
    else if (target.typeId === ICONE) todos.get(player.id)?.entrada.toque(target);
    else if (target.typeId === SAIDA) ilha.querSair(player);
  });
}
// o "before" avisa mesmo quando o jogo não considera que houve interação; o toque() ignora o aviso repetido
world.beforeEvents.playerInteractWithEntity.subscribe(tocou);
world.afterEvents.playerInteractWithEntity.subscribe(tocou);

// ---------------------------------------------------------------- pancadas e trolagens

world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (damagingEntity.typeId === TIPO) doCorpo(damagingEntity)?.cacada?.golpeou();
  else if (!(damagingEntity instanceof Player)) return;
  else if (hitEntity.typeId === TIPO) doCorpo(hitEntity)?.bateu(damagingEntity);
  // no ícone, bater vale igual a tocar
  else tocou({ player: damagingEntity, target: hitEntity });
});

world.afterEvents.projectileHitEntity.subscribe((evento) => {
  const { projectile, source } = evento;
  const atingido = evento.getEntityHit().entity;
  if (atingido?.typeId !== TIPO || !(source instanceof Player)) return;
  const dele = doCorpo(atingido);
  if (PROJETEIS_QUE_BATEM.includes(projectile.typeId)) dele?.bateu(source);
  else dele?.trolou(source);
});

world.afterEvents.playerInteractWithBlock.subscribe(({ player, block, beforeItemStack, itemStack }) => {
  const item = (beforeItemStack ?? itemStack)?.typeId;
  if (!item || !ITENS_TROLAGEM.includes(item)) return;
  const meio = { x: block.location.x + 0.5, y: block.location.y + 1, z: block.location.z + 0.5 };
  for (const um of todos.values()) {
    if (!um.npc?.isValid || um.npc.dimension.id !== block.dimension.id) continue;
    if (distancia(um.npc.location, meio) <= NPC.alcanceTrolagem) um.trolou(player);
  }
});

/** TNT e bigorna na cabeça: a culpa é do dono, a não ser que tenha sido outro bicho (um creeper, por exemplo). */
const ARMADILHAS = [
  EntityDamageCause.entityExplosion,
  EntityDamageCause.blockExplosion,
  EntityDamageCause.anvil,
  EntityDamageCause.fallingBlock,
];
const COISAS = ["minecraft:tnt", "minecraft:tnt_minecart", "minecraft:falling_block"];

world.afterEvents.entityHurt.subscribe(
  ({ hurtEntity, damageSource }) => {
    const dele = doCorpo(hurtEntity);
    if (!dele) return;
    const { cause, damagingEntity } = damageSource;
    dele.machucou(cause);
    // na ilha a culpa é do desastre
    if (!ARMADILHAS.includes(cause) || dentro(hurtEntity)) return;
    if (damagingEntity instanceof Player) dele.trolou(damagingEntity);
    else if (!damagingEntity || COISAS.includes(damagingEntity.typeId)) dele.trolou(dele.jogador);
  },
  { entityTypes: [TIPO] },
);

world.afterEvents.entityDie.subscribe(({ deadEntity }) => doCorpo(deadEntity)?.morreu(), { entityTypes: [TIPO] });

// ---------------------------------------------------------------- corpos que sobraram

/**
 * Ovo ou /summon: em vez de ter dois, chama o que já existe pra onde o novo apareceu.
 * @param {Entity} entidade
 * @param {EntityInitializationCause} cause
 */
function sobrou(entidade, cause) {
  if (entidade.typeId !== TIPO) return;
  const { dimension, location } = entidade;
  // espera um tick: se foi este mod que criou, já vai estar na lista
  system.run(() => {
    if (corpos.has(entidade.id) || !entidade.isValid) return;
    entidade.remove();
    if (cause === EntityInitializationCause.Loaded) return;
    const [perto] = dimension.getPlayers({ location, closest: 1 });
    const dele = perto && todos.get(perto.id);
    if (dele?.fase === "livre") tenta(() => dele.npc?.teleport(location, { dimension }));
  });
}
world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
  tenta(() => ilha.nasceu(entity));
  tenta(() => sobrou(entity, cause));
});
world.afterEvents.entityLoad.subscribe(({ entity }) => tenta(() => sobrou(entity, EntityInitializationCause.Loaded)));
