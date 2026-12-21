// A ida e a volta: guarda como o jogador estava no mundo dele e depois devolve tudo igual.
import { GameMode, world } from "@minecraft/server";
import { tenta } from "../mundo.js";

/** @typedef {import("@minecraft/server").Player} Player */

/** Fica guardado no jogador até ele voltar, mesmo se ele sair do mundo no meio do jogo. */
const BILHETE = "desconhecido:volta";

/** Na ilha o jogo não machuca ninguém de verdade: quem cuida da vida lá é o jogo.js. */
const PROTECAO = ["minecraft:resistance", "minecraft:fire_resistance", "minecraft:water_breathing"];

/** @param {string} id */
const comPrefixo = (id) => (id.includes(":") ? id : `minecraft:${id}`);

/** @param {Player} jogador */
export const temBilhete = (jogador) => typeof jogador.getDynamicProperty(BILHETE) === "string";

/** @param {Player} jogador */
export function guarda(jogador) {
  if (temBilhete(jogador)) return;
  const bilhete = {
    dimensao: jogador.dimension.id,
    lugar: jogador.location,
    olhar: jogador.getRotation(),
    modo: jogador.getGameMode(),
    vida: jogador.getComponent("minecraft:health")?.currentValue,
    efeitos: jogador
      .getEffects()
      .map(({ typeId, duration, amplifier }) => ({ id: comPrefixo(typeId), duration, amplifier }))
      .filter(({ id }) => PROTECAO.includes(id)),
  };
  jogador.setDynamicProperty(BILHETE, JSON.stringify(bilhete));
}

/**
 * Vale por uns segundos só: tem que chamar de vez em quando.
 * @param {Player} jogador
 */
export function protege(jogador) {
  for (const efeito of PROTECAO) {
    tenta(() => jogador.addEffect(efeito, 300, { amplifier: efeito === "minecraft:resistance" ? 4 : 0, showParticles: false }));
  }
  // ninguém fica com fome na ilha
  tenta(() => jogador.addEffect("minecraft:saturation", 2, { showParticles: false }));
  tenta(() => jogador.setGameMode(GameMode.Adventure));
}

/**
 * Deixa o jogador do jeito que ele estava antes de ir.
 * @param {Player} jogador
 * @param {boolean} leva false se ele já saiu da ilha sozinho (renasceu ou usou um comando)
 */
export function devolve(jogador, leva = true) {
  const guardado = jogador.getDynamicProperty(BILHETE);
  if (typeof guardado !== "string") return;
  const { dimensao, lugar, olhar, modo, vida, efeitos } = JSON.parse(guardado);
  if (leva) {
    jogador.teleport(lugar, { dimension: world.getDimension(dimensao), rotation: olhar });
  }
  jogador.setDynamicProperty(BILHETE, undefined);
  tenta(() => jogador.setGameMode(modo));
  tenta(() => jogador.extinguishFire(false));
  for (const efeito of PROTECAO) tenta(() => jogador.removeEffect(efeito));
  // uns segundinhos de proteção enquanto o mapa abre de novo
  if (leva) tenta(() => jogador.addEffect("minecraft:resistance", 100, { amplifier: 4, showParticles: false }));
  for (const { id, duration, amplifier } of efeitos) tenta(() => jogador.addEffect(id, duration, { amplifier }));
  if (vida > 0) tenta(() => jogador.getComponent("minecraft:health")?.setCurrentValue(vida));
}
