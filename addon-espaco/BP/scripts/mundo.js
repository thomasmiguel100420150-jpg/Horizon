// Constrói os astros no espaço e gera a superfície dos planetas em volta dos jogadores.
import { world, system, BlockVolume } from "@minecraft/server";
import { ASTROS, ESPACO, QUARTA, Y_ESPACO, NUCLEO, temDimensao, dimensaoDe, astroDaDimensao } from "./config.js";

// ---- ruído ----
function hash(x, y, z, s = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s + 1, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const suave = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
function ruido(x, y, z, s) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = suave(x - X), v = suave(y - Y), w = suave(z - Z);
  const c = (a, b, d) => hash(X + a, Y + b, Z + d, s);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

// ---- astros vistos do espaço ----
const M = (n) => `minecraft:${n}`;
const faixas = (lista) => (x, y, z, r) => M(lista[Math.floor(((y / r + 1) / 2) * 7 + ruido(x / 5, y / 2, z / 5, 9) * 1.6) % lista.length]);
const PELE = {
  sol: (x, y, z) => M(["shroomlight", "glowstone", "ochre_froglight"][Math.floor(ruido(x / 4, y / 4, z / 4, 1) * 2.99)]),
  terra: (x, y, z, r) => {
    if (Math.abs(y) > r * 0.86) return M("snow");
    if (ruido(x / 3, y / 2, z / 3, 4) > 0.76) return M("white_concrete");
    const t = ruido(x / 5, y / 5, z / 5, 2);
    if (t > 0.6) return M("stone");
    if (t > 0.49) return M("grass_block");
    if (t > 0.46) return M("sandstone");
    return M(hash(x, y, z) > 0.5 ? "blue_concrete" : "blue_wool");
  },
  jupiter: (x, y, z, r) => (Math.hypot(x - r * 0.6, y + r * 0.35, z - r * 0.7) < 4.5 ? M("red_terracotta")
    : faixas(["orange_terracotta", "white_terracotta", "brown_terracotta", "smooth_sandstone"])(x, y, z, r)),
  saturno: faixas(["smooth_sandstone", "sandstone", "yellow_terracotta"]),
  urano: faixas(["light_blue_concrete", "light_blue_wool", "cyan_wool"]),
  netuno: faixas(["blue_concrete", "blue_wool", "lapis_block"]),
};

/** Blocos da casca de um astro, relativos ao centro. */
export function* cascaDoAstro(a) {
  const pele = PELE[a.id] ?? ((x, y, z) => (ruido(x / 3, y / 3, z / 3, 7) > 0.7 ? a.rocha : a.solo));
  const r = a.r;
  for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) for (let y = -r; y <= r; y++) {
    const d = Math.sqrt(x * x + y * y + z * z);
    if (d <= r + 0.3 && d > r - 1.5) yield { x, y, z, tipo: pele(x, y, z, r) };
  }
  if (a.anel) {
    for (let x = -a.anel; x <= a.anel; x++) for (let z = -a.anel; z <= a.anel; z++) {
      const d = Math.hypot(x, z);
      if (d >= r + 3 && d <= a.anel && Math.floor(d) !== r + 6) yield { x, y: Math.round(x * 0.3), z, tipo: M(d % 3 < 1.5 ? "smooth_sandstone" : "birch_planks") };
    }
  }
}

/** Roda um gerador aos poucos (sem travar o jogo) e avisa quando acabar. */
export function trabalho(gerador) {
  return new Promise((ok, erro) => {
    system.runJob((function* () {
      try { yield* gerador; ok(); } catch (e) { erro(e); }
    })());
  });
}

let contadorArea = 0;
/** Mantém uma região carregada enquanto `fn` roda. */
export async function comArea(dimension, de, ate, fn) {
  const id = `horizon_${contadorArea++}`, areas = world.tickingAreaManager, area = { dimension, from: de, to: ate };
  while (!areas.hasCapacity(area)) await new Promise((ok) => system.runTimeout(ok, 20)); // espera outra obra terminar
  await areas.createTickingArea(id, area);
  try { return await fn(); } finally { areas.removeTickingArea(id); }
}

function limites(a, folga = 0) {
  const r = Math.max(a.r, a.anel ?? 0) + folga;
  return [{ x: a.x - r, y: Y_ESPACO - r, z: a.z - r }, { x: a.x + r, y: Y_ESPACO + r, z: a.z + r }];
}

export async function construirAstro(a) {
  const dim = world.getDimension(ESPACO);
  await comArea(dim, ...limites(a), () => trabalho((function* () {
    let n = 0;
    for (const b of cascaDoAstro(a)) {
      dim.setBlockType({ x: a.x + b.x, y: Y_ESPACO + b.y, z: a.z + b.z }, b.tipo);
      if (++n % 40 === 0) yield;
    }
  })()));
}

export async function construirSistemaSolar() {
  for (const a of ASTROS) {
    const chave = `horizon:pronto_${a.id}`;
    if (world.getDynamicProperty(chave)) continue;
    try {
      await construirAstro(a);
      world.setDynamicProperty(chave, true);
    } catch (e) {
      console.warn(`[Horizon] não consegui montar ${a.nome}: ${e}`);
    }
  }
}

// ---- superfície dos planetas ----
const Y_BASE = 40;

function altura(a, x, z, s) {
  let h = 52 + ruido(x / 42, 0, z / 42, s) * a.relevo + ruido(x / 13, 5, z / 13, s) * a.relevo * 0.35;
  const cx = Math.floor(x / 44), cz = Math.floor(z / 44);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const gx = cx + i, gz = cz + j;
    if (hash(gx, 1, gz, s) > a.crateras) continue;
    const r = 6 + hash(gx, 2, gz, s) * 11;
    const d = Math.hypot(x - (gx + 0.2 + hash(gx, 3, gz, s) * 0.6) * 44, z - (gz + 0.2 + hash(gx, 4, gz, s) * 0.6) * 44) / r;
    if (d < 1) h += (d * d - 1) * r * 0.45 + 2.2 * d * d;
    else if (d < 1.5) h += 2.2 * (1.5 - d) * 2;
  }
  return Math.max(Y_BASE + 5, Math.round(h));
}

const encher = (dim, x1, y1, z1, x2, y2, z2, tipo) =>
  dim.fillBlocks(new BlockVolume({ x: x1, y: y1, z: z1 }, { x: x2, y: y2, z: z2 }), tipo);

function* gerarRochoso(dim, a, cx, cz) {
  const x0 = cx * 16, z0 = cz * 16, s = ASTROS.indexOf(a) + 20;
  const hs = [];
  let min = 999;
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) { const h = altura(a, x0 + x, z0 + z, s); hs.push(h); min = Math.min(min, h); }
    yield;
  }
  encher(dim, x0, Y_BASE + 1, z0, x0 + 15, min - 3, z0 + 15, a.rocha);
  for (let i = 0; i < 256; i++) {
    const x = x0 + (i >> 4), z = z0 + (i & 15), h = hs[i];
    if (h - 3 > min - 3) encher(dim, x, min - 2, z, x, h - 3, z, a.rocha);
    encher(dim, x, h - 2, z, x, h, z, a.solo);
    if (a.lava && h < a.lava) encher(dim, x, h + 1, z, x, a.lava, z, "minecraft:lava");
    if (i % 12 === 0) yield;
  }
  for (let k = 0; k < 5; k++) { // veios de minério
    const x = x0 + 1 + Math.floor(hash(cx, k, cz, s + 1) * 13), z = z0 + 1 + Math.floor(hash(cx, k, cz, s + 2) * 13);
    const y = Y_BASE + 2 + Math.floor(hash(cx, k, cz, s + 3) * (min - Y_BASE - 6));
    encher(dim, x, y, z, x + 1, y + 1, z + 1, a.minerio);
  }
  if (a.laboratorio && cx === LAB.cx && cz === LAB.cz) laboratorioSecreto(dim, x0, z0, Math.max(...hs));
  yield;
  encher(dim, x0, Y_BASE, z0, x0 + 15, Y_BASE, z0 + 15, "minecraft:bedrock"); // por último: marca o chunk como pronto
}

// Sala escondida embaixo de um monólito em Plutão, com o botão secreto dentro.
const LAB = { cx: 2, cz: 1 };
export const BOTAO = { x: LAB.cx * 16 + 8, y: Y_BASE + 3, z: LAB.cz * 16 + 8 };
function laboratorioSecreto(dim, x0, z0, topo) {
  const x = x0 + 8, z = z0 + 8, y = Y_BASE + 2;
  encher(dim, x - 4, y - 1, z - 4, x + 4, y + 5, z + 4, "minecraft:black_concrete");
  encher(dim, x - 3, y, z - 3, x + 3, y + 4, z + 3, "minecraft:air");
  encher(dim, x - 3, y - 1, z - 3, x + 3, y - 1, z + 3, "minecraft:polished_blackstone");
  for (const [i, j] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) dim.setBlockType({ x: x + i, y: y + 4, z: z + j }, "minecraft:sea_lantern");
  dim.setBlockType({ x, y, z }, "minecraft:crying_obsidian");
  dim.setBlockType({ ...BOTAO }, "horizon:botao_secreto");
  // o monólito fica do lado; cavando bem na frente dele (lado +x) você cai na sala
  encher(dim, x - 1, topo - 6, z, x - 1, topo + 14, z, "minecraft:crying_obsidian");
  encher(dim, x - 1, topo - 6, z - 1, x - 1, topo + 12, z - 1, "minecraft:obsidian");
  encher(dim, x - 1, topo - 6, z + 1, x - 1, topo + 12, z + 1, "minecraft:obsidian");
}

function* gerarGasoso(dim, a, cx, cz) {
  const x0 = cx * 16, z0 = cz * 16, s = ASTROS.indexOf(a) + 60;
  for (let k = 0; k < 7; k++) { // nuvens sem colisão
    const y = 60 + Math.floor(hash(cx, k, cz, s) * 150);
    const lx = 3 + Math.floor(hash(cx, k, cz, s + 1) * 8), lz = 3 + Math.floor(hash(cx, k, cz, s + 2) * 8);
    const x = x0 + Math.floor(hash(cx, k, cz, s + 3) * (15 - lx)), z = z0 + Math.floor(hash(cx, k, cz, s + 4) * (15 - lz));
    encher(dim, x, y, z, x + lx, y, z + lz, a.gas);
    encher(dim, x + 1, y + 1, z + 1, x + lx - 1, y + 1, z + lz - 1, a.gas);
    yield;
  }
  const { y: ny, r } = NUCLEO; // núcleo no centro do planeta, sem chão nenhum em volta
  if (x0 <= r && x0 + 15 >= -r && z0 <= r && z0 + 15 >= -r) {
    for (let x = Math.max(x0, -r); x <= Math.min(x0 + 15, r); x++) {
      for (let z = Math.max(z0, -r); z <= Math.min(z0 + 15, r); z++) {
        const m = Math.floor(Math.sqrt(r * r - x * x - z * z));
        if (m >= 0) encher(dim, x, ny - m, z, x, ny + m, z, a.nucleo);
      }
      yield;
    }
  }
  dim.setBlockType({ x: x0, y: 1, z: z0 }, "minecraft:barrier"); // marca o chunk como pronto
}

const gerando = new Set();
export function chunkPronto(dim, a, cx, cz) {
  const p = a.tipo === "gasoso" ? { x: cx * 16, y: 1, z: cz * 16 } : { x: cx * 16, y: Y_BASE, z: cz * 16 };
  return dim.getBlock(p)?.typeId === (a.tipo === "gasoso" ? "minecraft:barrier" : "minecraft:bedrock");
}

const RAIO = 6, ORDEM = [];
for (let i = -RAIO; i <= RAIO; i++) for (let j = -RAIO; j <= RAIO; j++) if (Math.hypot(i, j) <= RAIO + 0.5) ORDEM.push([i, j]);
ORDEM.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));

function gerarEmVoltaDosJogadores() {
  for (const p of world.getAllPlayers()) {
    if (!p.isValid || gerando.size >= 6) continue;
    const a = astroDaDimensao(p.dimension.id);
    if (!a) continue;
    const dim = p.dimension, px = Math.floor(p.location.x / 16), pz = Math.floor(p.location.z / 16);
    for (const [i, j] of ORDEM) {
      if (gerando.size >= 6) break;
      const cx = px + i, cz = pz + j, chave = `${a.id}:${cx}:${cz}`;
      if (gerando.has(chave) || !dim.isChunkLoaded({ x: cx * 16, y: 60, z: cz * 16 }) || chunkPronto(dim, a, cx, cz)) continue;
      gerando.add(chave);
      trabalho((a.tipo === "gasoso" ? gerarGasoso : gerarRochoso)(dim, a, cx, cz))
        .catch(() => {}) // o chunk descarregou no meio: tenta de novo quando alguém voltar
        .finally(() => gerando.delete(chave));
    }
  }
}

export function iniciarMundo() {
  construirSistemaSolar();
  system.runInterval(gerarEmVoltaDosJogadores, 4);
}

export function registrarDimensoes(registro) {
  registro.registerCustomDimension(ESPACO);
  registro.registerCustomDimension(QUARTA);
  for (const a of temDimensao) registro.registerCustomDimension(dimensaoDe(a));
}
