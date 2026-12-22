// A quarta parede: o quarto de quem está jogando. Chega aqui quem entra no buraco negro a 100 m/s.
import { world, system, BlockPermutation, BlockVolume, GameMode, InputMode } from "@minecraft/server";
import { QUARTA, astro } from "./config.js";
import { comArea, trabalho } from "./mundo.js";
import { aoChegar, entrarNoAstro } from "./foguete.js";
import { CHEGADA, ESCADA, LIMITES, OLHOS, PLACAS, TELA, pecasDoQuarto } from "./quarto.js";

const PRONTO = "horizon:pronto_quarta_1"; // mudou o quarto? troque o número pra ele ser montado de novo
const quarto = () => world.getDimension(QUARTA);

function* montar(dim) {
  let n = 0;
  for (const p of pecasDoQuarto()) {
    if (p[0] === "luz") {
      const pos = { x: p[1], y: p[2], z: p[3] };
      if (dim.getBlock(pos)?.isAir) dim.setBlockType(pos, "minecraft:light_block_15");
    } else dim.fillBlocks(new BlockVolume({ x: p[0], y: p[1], z: p[2] }, { x: p[3], y: p[4], z: p[5] }), p[6]);
    if (++n % 8 === 0) yield;
  }
  for (let y = ESCADA.y1; y <= ESCADA.y2; y++) dim.setBlockPermutation({ x: ESCADA.x, y, z: ESCADA.z }, BlockPermutation.resolve("minecraft:ladder", { facing_direction: 3 }));
  for (const { giro, texto, ...pos } of PLACAS) {
    dim.setBlockPermutation(pos, BlockPermutation.resolve("minecraft:standing_sign", { ground_sign_direction: giro }));
    const placa = dim.getBlock(pos).getComponent("minecraft:sign");
    placa.setText(texto);
    placa.setWaxed(true);
  }
}
async function construir() {
  if (world.getDynamicProperty(PRONTO)) return;
  const dim = quarto();
  await comArea(dim, ...LIMITES, () => trabalho(montar(dim)));
  world.setDynamicProperty(PRONTO, true);
}

// ---------------------------------------------------------------- quem fala com você
const MAO = {
  [InputMode.Touch]: "E limpa essa tela, dá pra ver a marca do seu dedão daqui.",
  [InputMode.Gamepad]: "E pode afrouxar o controle, tá quase quebrando de tanto apertar.",
  [InputMode.KeyboardAndMouse]: "Sua mão esquerda tá no W agora, né? Eu sabia.",
};
function falas(p) {
  const vezes = world.getDynamicProperty("horizon:vezes") ?? 0, visitas = (p.getDynamicProperty("horizon:visitas") ?? 0) + 1;
  p.setDynamicProperty("horizon:visitas", visitas);
  const saida = "Pra voltar pro jogo, encosta na tela do notebook. Ela fica bem atrás de você.";
  if (visitas > 1) return [`De novo, ${p.name}? Já é a ${visitas}ª vez que você quebra a minha parede.`, saida];
  return [
    `Ei, ${p.name}. Não o bonequinho... §fVOCÊ§7, aí do outro lado da tela.`,
    "Você foi rápido demais, passou reto pelo jogo e caiu aqui fora.",
    "Esse gigante de moletom na sua frente? É você, jogando. Olha a cara de susto.",
    MAO[p.inputInfo.lastInputModeUsed] ?? MAO[InputMode.KeyboardAndMouse],
    vezes > 1 ? `E você já criou ${vezes} buracos negros. Tá tudo bem em casa?`
      : vezes ? "E tudo isso porque apertou um botão que dizia NÃO APERTE." : "O mapa tinha a Lua, Marte... e você foi escolher logo o buraco negro.",
    world.getAllPlayers().length > 1 ? "Os outros nem perceberam que você sumiu do jogo. Conta pra eles." : "Não tem mais ninguém aqui. Só eu, você e a sua mãe chamando pra jantar.",
    saida,
  ];
}

const entrada = new Map(); // jogador -> tick em que chegou
function chegou(p) {
  const agora = system.currentTick;
  entrada.set(p.id, agora);
  p.teleport(CHEGADA, { dimension: quarto(), rotation: { x: -28, y: 0 } });
  p.playSound("random.glass", { pitch: 0.6 });
  p.onScreenDisplay.setTitle("§lA QUARTA PAREDE", { subtitle: "§7você saiu do jogo", fadeInDuration: 20, stayDuration: 70, fadeOutDuration: 20 });
  falas(p).forEach((t, i) => system.runTimeout(() => {
    if (!p.isValid || entrada.get(p.id) !== agora) return; // já foi embora
    p.sendMessage(`§8[???] §7${t}`);
    p.playSound("note.bass", { pitch: 0.6, volume: 0.5 });
  }, 90 + i * 80));
}

function sair(p) {
  entrada.delete(p.id);
  p.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: 0.2, holdTime: 1.5, fadeOutTime: 1 } });
  p.playSound("random.glass", { pitch: 1.4 });
  p.sendMessage("§8[???] §7Vai lá. E valeu por jogar. §8(tava falando com você, não com o bonequinho)");
  // quem veio voando no criativo volta voando; quem veio de foguete ganha ele de volta
  entrarNoAstro(undefined, [p], astro("terra"), p.getGameMode() === GameMode.Creative && !!p.getDynamicProperty("horizon:veio_a_pe"));
}

function cuidar() {
  const dim = quarto(), ps = dim.getPlayers();
  if (ps.length) for (const e of dim.getEntities({ families: ["monster"] })) e.remove(); // nem no telhado
  for (const p of ps) {
    if (p.getDynamicProperty("horizon:viagem")) continue;
    const l = p.location, agora = system.currentTick;
    if (!entrada.has(p.id)) entrada.set(p.id, agora);
    if (l.y < LIMITES[0].y - 3) p.teleport(CHEGADA);
    if (!p.isFlying) { // aqui fora você é leve: não se machuca caindo da mesa
      p.addEffect("slow_falling", 60, { showParticles: false });
      p.addEffect("jump_boost", 60, { amplifier: 2, showParticles: false });
    }
    if (agora - entrada.get(p.id) > 100 && l.z < TELA.z + 0.7 && l.z > TELA.z - 3 && l.x > TELA.x1 && l.x < TELA.x2 && l.y >= TELA.y1 && l.y < TELA.y2) sair(p);
  }
}

// ---------------------------------------------------------------- os olhos do gigante seguem você
let olhar;
function olhos() {
  const dim = quarto(), p = dim.getPlayers()[0];
  if (!p) { olhar = undefined; return; }
  const l = p.location, piscando = system.currentTick % 90 < 4;
  const dx = l.x > 6 ? 1 : l.x < -6 ? -1 : 0, dy = l.y > OLHOS.y + 5 ? 1 : l.y < OLHOS.y - 5 ? -1 : 0;
  const novo = piscando ? "piscando" : `${dx},${dy}`;
  if (novo === olhar || !OLHOS.xs.every((x) => dim.isChunkLoaded({ x, y: OLHOS.y, z: OLHOS.z }))) return;
  for (const x of OLHOS.xs) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    dim.setBlockType({ x: x + i, y: OLHOS.y + j, z: OLHOS.z }, piscando ? OLHOS.palpebra : i === dx && j === dy ? OLHOS.preto : OLHOS.branco);
  }
  olhar = novo;
}

export function iniciarQuarta() {
  construir().catch((e) => console.warn(`[Horizon] quarta parede: ${e}\n${e?.stack ?? ""}`));
  aoChegar.set(QUARTA, { espere: () => !world.getDynamicProperty(PRONTO), chegou });
  system.runInterval(cuidar, 5);
  system.runInterval(olhos, 2);
  world.afterEvents.itemUse.subscribe(({ itemStack, source: p }) => {
    if (itemStack.typeId === "horizon:mapa_estelar" && p.dimension.id === QUARTA && !p.getDynamicProperty("horizon:viagem")) sair(p);
  });
}
