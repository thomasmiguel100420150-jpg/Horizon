// Dados do sistema solar. Mexa aqui pra ajustar tamanho, posição e gravidade.
export const VERSAO = "1.2.0"; // ferramentas/gerar.py lê daqui
export const ESPACO = "horizon:espaco";
export const QUARTA = "horizon:quarta_parede";
export const FOGUETE = "horizon:foguete";
export const Y_ESPACO = 100; // altura do centro dos astros na dimensão do espaço

const G = { fraca: { pulo: 2, queda: true }, media: { pulo: 1, queda: true }, normal: null };

/*
 * tipo: "sol" (queima), "terra" (volta pro mundo normal), "rochoso" (tem chão, dá pra pousar)
 *       ou "gasoso" (só gás e núcleo, não dá pra pousar).
 * x, z, r: posição e raio da bola no espaço.
 */
export const ASTROS = [
  { id: "terra", nome: "Terra", cor: "§a", tipo: "terra", x: 130, z: 60, r: 12 },
  { id: "lua", nome: "Lua", cor: "§7", tipo: "rochoso", x: 162, z: 92, r: 5, solo: "horizon:solo_lua", rocha: "minecraft:andesite", minerio: "minecraft:iron_ore", relevo: 9, crateras: 0.8, gravidade: G.fraca },
  { id: "sol", nome: "Sol", cor: "§e", tipo: "sol", x: 0, z: 0, r: 20 },
  { id: "mercurio", nome: "Mercúrio", cor: "§8", tipo: "rochoso", x: -58, z: 28, r: 6, solo: "horizon:solo_mercurio", rocha: "minecraft:basalt", minerio: "minecraft:gold_ore", relevo: 10, crateras: 0.9, gravidade: G.media },
  { id: "venus", nome: "Vênus", cor: "§6", tipo: "rochoso", x: 25, z: -98, r: 10, solo: "horizon:solo_venus", rocha: "minecraft:blackstone", minerio: "minecraft:redstone_ore", relevo: 16, crateras: 0.1, lava: 55, gravidade: G.normal },
  { id: "marte", nome: "Marte", cor: "§c", tipo: "rochoso", x: -120, z: -150, r: 8, solo: "horizon:solo_marte", rocha: "minecraft:red_sandstone", minerio: "minecraft:copper_ore", relevo: 20, crateras: 0.3, gravidade: G.media },
  { id: "jupiter", nome: "Júpiter", cor: "§6", tipo: "gasoso", x: 60, z: 270, r: 18, gas: "horizon:gas_jupiter", nucleo: "minecraft:magma" },
  { id: "saturno", nome: "Saturno", cor: "§e", tipo: "gasoso", x: -300, z: 130, r: 14, anel: 24, gas: "horizon:gas_saturno", nucleo: "minecraft:magma" },
  { id: "urano", nome: "Urano", cor: "§b", tipo: "gasoso", x: 330, z: -230, r: 11, gas: "horizon:gas_urano", nucleo: "minecraft:blue_ice" },
  { id: "netuno", nome: "Netuno", cor: "§9", tipo: "gasoso", x: -80, z: -440, r: 11, gas: "horizon:gas_netuno", nucleo: "minecraft:blue_ice" },
  { id: "plutao", nome: "Plutão", cor: "§d", tipo: "rochoso", x: 420, z: 330, r: 5, solo: "horizon:solo_plutao", rocha: "minecraft:packed_ice", minerio: "minecraft:diamond_ore", relevo: 12, crateras: 0.5, gravidade: G.fraca, laboratorio: true },
];

export const astro = (id) => ASTROS.find((a) => a.id === id);
export const dimensaoDe = (a) => (a.tipo === "terra" ? "minecraft:overworld" : `horizon:${a.id}`);
export const astroDaDimensao = (dimId) => ASTROS.find((a) => (a.tipo === "rochoso" || a.tipo === "gasoso") && dimensaoDe(a) === dimId);
export const temDimensao = ASTROS.filter((a) => a.tipo === "rochoso" || a.tipo === "gasoso");
export const posAstro = (a) => ({ x: a.x, y: Y_ESPACO, z: a.z });

// Gigantes gasosos: abaixo destas alturas a pressão avisa, machuca e esmaga o foguete.
export const PRESSAO = { aviso: 130, dano: 85, esmaga: 55 };
export const NUCLEO = { y: 20, r: 14 };

// O buraco negro que fica aberto no espaço. Quem entra nele atravessa a quarta parede, e a gravidade cuida de chegar a VELOCIDADE_QUARTA m/s.
export const SINGULARIDADE = { x: 135, y: 124, z: 30, r: 7, tamanho: 10 };
export const VELOCIDADE_QUARTA = 100;
export const GRAVIDADE = 90; // de quão longe (em blocos) um buraco negro suga quem está indo pra ele
export const TURBO = 5.5; // velocidade máxima no espaço, em blocos por tick
/** Blocos por tick -> metros por segundo. */
export const ms = (vel) => Math.round(v3.tam(vel) * 20);

export const v3 = {
  mais: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
  menos: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  vezes: (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k }),
  tam: (a) => Math.hypot(a.x, a.y, a.z),
  norm: (a) => { const t = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / t, y: a.y / t, z: a.z / t }; },
  mistura: (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }),
};
