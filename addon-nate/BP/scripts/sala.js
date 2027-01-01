// Monta a sala da Nate. Cada jogador ganha uma cópia, longe das outras.
import { world, system, BlockVolume } from "@minecraft/server";
import { DIM, PASSO, Y } from "./config.js";

const VERSAO_SALA = 1; // mudou a sala? aumente pra ela ser montada de novo
const M = (n) => `minecraft:${n}`;
export const sala = () => world.getDimension(DIM);
export const ponto = (vaga, x, y, z) => ({ x: vaga * PASSO + x, y: Y + y, z });
export const CADEIRA = [0.5, 1, 4.2], LUGAR_NATE = [0.5, 1, -2.5];
export const PORTA_Z = 9; // passou daqui, entrou no elevador

/** Caixas [x1,y1,z1,x2,y2,z2,bloco] relativas à sala; quem vem depois fica por cima. */
export const PECAS = [
  [-8, -1, -10, 8, 8, 13, "black_concrete"],
  [-6, 0, -8, 6, 0, 8, "dark_oak_planks"],
  [-6, 1, -8, 6, 5, 8, "air"],
  [-7, 1, -9, 7, 1, -9, "polished_blackstone"], [-7, 1, -8, -7, 1, 8, "polished_blackstone"], [7, 1, -8, 7, 1, 8, "polished_blackstone"],
  [-7, 2, -9, 7, 5, -9, "gray_wool"], [-7, 2, -8, -7, 5, 8, "gray_wool"], [7, 2, -8, 7, 5, 8, "gray_wool"],
  [-3, 0, -5, 3, 0, 6, "gray_concrete"], // tapete
  [-1, 1, 0, 1, 1, 1, "polished_blackstone_slab"], // mesa baixa: a mão dela aparece por cima
  [0, 5, 0, 0, 5, 0, "sea_lantern"], // luz em cima da mesa
  [-6, 5, -8, -6, 5, -8, "redstone_block"], [6, 5, -8, 6, 5, -8, "redstone_block"],
  [-6, 1, -8, -6, 4, -5, "bookshelf"], [6, 1, -8, 6, 3, -6, "bookshelf"],
  // relógio parado na parede do fundo
  [-1, 3, -9, 1, 5, -9, "white_concrete"], [0, 4, -9, 0, 5, -9, "black_concrete"], [1, 4, -9, 1, 4, -9, "black_concrete"],
  // elevador atrás do jogador
  [-3, 1, 9, 3, 5, 9, "iron_block"], [-1, 1, 9, 1, 3, 12, "air"], [-1, 0, 9, 1, 0, 12, "smooth_stone"],
  [-2, 1, 10, -2, 3, 12, "iron_block"], [2, 1, 10, 2, 3, 12, "iron_block"], [-1, 1, 13, 1, 3, 13, "iron_block"],
  [0, 4, 11, 0, 4, 11, "redstone_lamp"], [0, 4, 9, 0, 4, 9, "red_concrete"],
];

const areaId = (vaga) => `nate_${vaga}`;

/** Carrega a sala (e monta, na primeira vez). Ela fica carregada até `soltarSala`. */
export async function prepararSala(vaga) {
  const dim = sala(), id = areaId(vaga), areas = world.tickingAreaManager, chave = `nate:sala_${vaga}`;
  const area = { dimension: dim, from: ponto(vaga, -8, -1, -10), to: ponto(vaga, 8, 8, 13) };
  soltarSala(vaga);
  for (let i = 0; !areas.hasCapacity(area); i++) {
    if (i > 20) throw new Error("sem espaço pra carregar a sala");
    await new Promise((ok) => system.runTimeout(() => ok(undefined), 20));
  }
  await areas.createTickingArea(id, area);
  if (world.getDynamicProperty(chave) === VERSAO_SALA) return;
  for (const [x1, y1, z1, x2, y2, z2, b] of PECAS) dim.fillBlocks(new BlockVolume(ponto(vaga, x1, y1, z1), ponto(vaga, x2, y2, z2)), M(b));
  world.setDynamicProperty(chave, VERSAO_SALA);
}
export function soltarSala(vaga) {
  const areas = world.tickingAreaManager, id = areaId(vaga);
  if (areas.getTickingArea(id)) areas.removeTickingArea(id);
}
