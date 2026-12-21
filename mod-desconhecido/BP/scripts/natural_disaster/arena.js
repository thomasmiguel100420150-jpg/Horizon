// A arena do Natural Disaster: uma ilha no céu, bem longe de tudo, com o mar em volta e a torre de espera.
import { BlockVolume, world } from "@minecraft/server";
import { tenta } from "../mundo.js";

/**
 * @typedef {import("@minecraft/server").Vector3} Vector3
 * @typedef {import("@minecraft/server").BlockFilter} BlockFilter
 * @typedef {[number, number, number]} Ponto x, y e z contados a partir do meio da ilha
 * @typedef {Generator<void, void, void>} Acao uma coisa feita aos poucos: cada yield é um tick
 */

/** O meio da ilha, na altura da grama. Alto e longe assim não encosta em nada que o jogador construiu. */
const CENTRO = { x: 20000, y: 257, z: 20000 };

/** Em volta do mar tem uma parede invisível, que segura a água e as pessoas. */
export const RAIO = 52;
const PAREDE = 12;
/** O mar é uma camada só de água, em cima de um fundo que brilha pra ela não virar gelo. */
export const MAR = -6;
const FUNDO = MAR - 1;

/** Onde encaixam as construções de ferramentas/gerar_ilha.py. */
const ILHA = { canto: /** @type {Ponto} */ ([-24, MAR, -20]), alto: 22 };
const TORRE = { canto: /** @type {Ponto} */ ([-7, 17, 36]), chao: 17 };
const COLUNA = "minecraft:gray_concrete";

/** Guardado no mundo quando o mar fica pronto. Se a arena mudar, é só mudar o número que ela é refeita. */
const PRONTA = "desconhecido:arena";
const VERSAO = 1;

/** O pedaço do mapa que fica ligado enquanto tem gente jogando. */
const AREA = "desconhecido_ilha";

export const dimensao = () => world.getDimension("minecraft:overworld");

/** @type {(...ponto: Ponto) => Vector3} */
export const em = (x, y, z) => ({ x: CENTRO.x + x, y: CENTRO.y + y, z: CENTRO.z + z });

/** O contrário do em(). @param {Vector3} lugar */
export const aqui = ({ x, y, z }) => ({ x: x - CENTRO.x, y: y - CENTRO.y, z: z - CENTRO.z });

/**
 * Se a entidade está na arena: na ilha, no mar ou na torre.
 * @param {import("@minecraft/server").Entity} entidade
 */
export function dentro({ dimension, location }) {
  const { x, y, z } = aqui(location);
  return Math.hypot(x, z) < RAIO + 12 && y > -30 && y < 62 && dimension.id === dimensao().id;
}

/** Se está mais baixo que a ilha, onde só tem mar. @param {Vector3} lugar */
export const noMar = (lugar) => aqui(lugar).y < MAR + 1.6;

/** @param {number} quantos */
export function* pausa(quantos) {
  for (let i = 0; i < quantos; i++) yield;
}

/**
 * Troca os blocos de uma caixa inteira de uma vez.
 * @param {Ponto} de
 * @param {Ponto} ate
 * @param {string} bloco
 * @param {BlockFilter} [quais]
 */
export function enche(de, ate, bloco, quais) {
  dimensao().fillBlocks(new BlockVolume(em(...de), em(...ate)), bloco, quais && { blockFilter: quais });
}

/** O mar é redondo: até que x vai cada fileira. */
function* fileiras(raio = RAIO) {
  for (let z = -raio; z <= raio; z++) yield { z, x: Math.floor(Math.sqrt(raio * raio - z * z)) };
}

/** O que a água pode ocupar. */
const VAZIO = { includeTypes: ["minecraft:air", "minecraft:flowing_water", "minecraft:light_block_14"] };
const CHAO = {
  includeTypes: ["desconhecido:grama", "desconhecido:terra", "desconhecido:parede_cinza", "minecraft:packed_mud"],
};
const AGUA = { includeTypes: ["minecraft:water", "minecraft:flowing_water"] };

/**
 * Sobe ou desce um andar de água na arena inteira.
 * @param {number} y
 * @param {boolean} sobe
 * @returns {Acao}
 */
export function* andarDeAgua(y, sobe) {
  for (const { z, x } of fileiras()) {
    fatiaDeAgua([-x, y, z], [x, y, z], sobe);
    if (z % 26 === 0) yield;
  }
}

/**
 * Um pedaço da onda do tsunami.
 * @param {Ponto} de
 * @param {Ponto} ate
 * @param {boolean} agua true põe água, false tira
 */
export const fatiaDeAgua = (de, ate, agua) =>
  enche(de, ate, agua ? "minecraft:water" : "minecraft:air", agua ? VAZIO : AGUA);

/** O chão da ilha some até o mar. @param {number} x @param {number} z */
export const abreChao = (x, z) => enche([x, MAR, z], [x, 0, z], "minecraft:air", CHAO);

// ---------------------------------------------------------------- o mapa

/** Pede pro jogo deixar a arena ligada. Devolve false se ele não deixou. */
export function liga() {
  desliga();
  const de = em(-RAIO - 1, 0, -RAIO - 1);
  const ate = em(RAIO + 1, 0, RAIO + 1);
  const pedido = `tickingarea add ${de.x} 0 ${de.z} ${ate.x} 0 ${ate.z} ${AREA} true`;
  return (tenta(() => dimensao().runCommand(pedido).successCount) ?? 0) > 0;
}

export function desliga() {
  tenta(() => dimensao().runCommand(`tickingarea remove ${AREA}`));
}

/** Se todos os pedaços do mapa da arena já abriram. */
export function abriu() {
  for (let x = -RAIO - 1; x < RAIO + 16; x += 16) {
    for (let z = -RAIO - 1; z < RAIO + 16; z += 16) {
      const ponto = em(Math.min(x, RAIO + 1), 0, Math.min(z, RAIO + 1));
      if (!tenta(() => dimensao().getBlock(ponto))) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------- a construção

/**
 * Deixa a arena novinha, não importa como ela estava.
 * @returns {Acao}
 */
export function* monta() {
  if (world.getDynamicProperty(PRONTA) !== VERSAO) yield* fazMar();
  fazTorre();
  yield* limpa();
  fazIlha(false);
  world.setDynamicProperty(PRONTA, VERSAO);
}

/** @returns {Acao} */
function* fazMar() {
  for (const { z, x } of fileiras(RAIO + 1)) {
    enche([-x, MAR, z], [x, 45, z], "minecraft:air", { excludeTypes: ["minecraft:air"] });
    enche([-x, FUNDO, z], [x, FUNDO, z], "desconhecido:fundo_do_mar");
    if (z % 4 === 0) yield;
  }
  /** @type {(x: number, z: number) => boolean} */
  const agua = (x, z) => x * x + z * z <= RAIO * RAIO;
  for (const { z, x: borda } of fileiras(RAIO + 1)) {
    for (let x = -borda; x <= borda; x++) {
      if (agua(x, z) || !(agua(x - 1, z) || agua(x + 1, z) || agua(x, z - 1) || agua(x, z + 1))) continue;
      enche([x, MAR, z], [x, PAREDE, z], "minecraft:barrier");
    }
    if (z % 8 === 0) yield;
  }
}

/** A torre fica fora da ilha, então nenhum desastre chega nela. */
function fazTorre() {
  enche([-2, MAR, 43], [1, TORRE.chao - 1, 46], COLUNA);
  world.structureManager.place("desconhecido:lobby", dimensao(), em(...TORRE.canto));
}

/**
 * Tira os destroços e a água que sobrou, e alisa o mar de novo. No lugar da ilha fica só o mar.
 * @returns {Acao}
 */
export function* limpa() {
  for (const { z, x } of fileiras()) {
    // em cima dessas últimas fileiras fica a torre, com gente dentro
    const alto = z >= TORRE.canto[2] ? TORRE.chao - 1 : ILHA.alto;
    enche([-x, MAR + 1, z], [x, alto, z], "minecraft:air", { excludeTypes: ["minecraft:air", COLUNA] });
    enche([-x, MAR, z], [x, MAR, z], "minecraft:water", { excludeTypes: ["minecraft:water", COLUNA] });
    if (z % 4 === 0) yield;
  }
}

/** Põe a ilha inteira de volta. Com `nascendo`, ela sobe do mar camada por camada. */
export function fazIlha(nascendo = true) {
  const jeito = nascendo ? { animationMode: "Layers", animationSeconds: 2.5 } : undefined;
  world.structureManager.place(
    "desconhecido:ilha",
    dimensao(),
    em(...ILHA.canto),
    /** @type {import("@minecraft/server").StructurePlaceOptions} */ (jeito),
  );
}
