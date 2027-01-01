import { world, system, GameMode, InputPermissionCategory, ItemStack } from "@minecraft/server";
import { DIM, DEDOS, DERROTAS, FINAIS, GESTOS, GRAVATA, ITEM, PASSO, VITORIAS, Y, ganhaDe, resultado } from "./config.js";
import * as F from "./falas.js";
import { CADEIRA, LUGAR_NATE, PORTA_Z, ponto, prepararSala, sala, soltarSala } from "./sala.js";
import { escrever, espera, pedir } from "./ui.js";

const sorteia = F.sorteia;
const sessoes = new Map(); // id do jogador -> sessão
const entrando = new Map(); // id do jogador -> vaga reservada

const viva = (s) => s.p.isValid && sessoes.get(s.id) === s && !s.fim;
const som = (p, id, pitch = 1, volume = 1) => p.playSound(id, { pitch, volume });
const fala = (s, t) => s.p.sendMessage(`§8[Nate] §f${t}`);
const titulo = (p, t, sub = "", fica = 20) => p.onScreenDisplay.setTitle(t, { subtitle: sub, fadeInDuration: 0, stayDuration: fica, fadeOutDuration: 5 });
const escurecer = (p, segura) => p.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: 0.4, holdTime: segura, fadeOutTime: 1 } });
const placar = (s) => `§7Você §a${s.v}§7/${VITORIAS}   Nate §c${s.d}§7/${DERROTAS}   Dedos §e${s.dedos}§7/${DEDOS}   Ela parece ${F.HUMOR(s.humor)}`;

function humor(s, n) {
  s.humor = Math.max(-3, Math.min(3, s.humor + n));
  if (s.nate?.isValid) s.nate.setProperty("nate:furia", s.humor <= -2);
}
/** 0 normal, 1 corada, 2 vermelha, 3 susto. */
const rosto = (s, r) => s.nate?.isValid && s.nate.setProperty("nate:rosto", r);
const gesto = (s, g) => s.nate?.isValid && s.nate.setProperty("nate:gesto", g);

// ---------------------------------------------------------------- entrar e sair
function vagaLivre() {
  const usadas = new Set([...[...sessoes.values()].map((s) => s.vaga), ...entrando.values()]);
  let n = 0;
  while (usadas.has(n)) n++;
  return n;
}

/** Chama o elevador. Devolve false se o jogador já está a caminho. */
export function entrar(p) {
  if (sessoes.has(p.id) || entrando.has(p.id)) return false;
  const vaga = vagaLivre();
  entrando.set(p.id, vaga);
  const deFora = p.dimension.id !== DIM;
  if (deFora) {
    const l = p.location;
    p.setDynamicProperty("nate:volta", JSON.stringify({ d: p.dimension.id, x: l.x, y: l.y, z: l.z }));
  }
  chegar(p, vaga).catch((e) => {
    console.warn(`[Nate] ${e}\n${e?.stack ?? ""}`);
    encerrar(p.id);
    soltarSala(vaga);
    if (!p.isValid) return;
    if (p.dimension.id === DIM) voltar(p);
    if (deFora && p.getGameMode() !== GameMode.Creative) p.getComponent("minecraft:inventory").container.addItem(new ItemStack(ITEM, 1));
    p.sendMessage("§cO elevador emperrou. Tenta de novo daqui a pouco.");
  }).finally(() => {
    entrando.delete(p.id);
    if (!sessoes.has(p.id)) soltarSala(vaga); // saiu do mundo no caminho
  });
  return true;
}

async function chegar(p, vaga) {
  som(p, "random.click", 0.6);
  escurecer(p, 3);
  await Promise.all([prepararSala(vaga), espera(30)]);
  if (!p.isValid) return;
  const s = { id: p.id, p, vaga, humor: 0, v: 0, d: 0, dedos: DEDOS, fim: false, falando: false, sentou: false, conversas: [] };
  const [x, y, z] = CADEIRA;
  p.teleport(ponto(vaga, x, y, z), { dimension: sala(), rotation: { x: 0, y: 180 } });
  const aqui = ponto(vaga, ...LUGAR_NATE);
  for (let i = 0; !sala().getBlock(aqui); i++) {
    if (i > 100) throw new Error("a sala não carregou");
    await espera(5);
    if (!p.isValid) return;
  }
  for (const e of sala().getEntities({ type: "nate:nate", location: aqui, maxDistance: 30 })) e.remove();
  s.nate = sala().spawnEntity("nate:nate", aqui, { initialRotation: 0 });
  sessoes.set(p.id, s);
  p.runCommand("fog @s push nate:sala nate");
  await espera(40);
  if (!viva(s)) return;
  som(p, "mob.warden.heartbeat", 0.8);
  const vezes = (p.getDynamicProperty("nate:visitas") ?? 0) + 1;
  p.setDynamicProperty("nate:visitas", vezes);
  const namora = p.getDynamicProperty("nate:namorada");
  if (namora) { humor(s, 1); rosto(s, 1); }
  s.abertura = namora ? F.NAMORADA_OI : sorteia(F.CHEGADA) + (vezes > 1 ? `\n\n${F.VOLTOU}` : "");
  conversar(s);
}

/** Apaga a sessão, tira a Nate de cena e libera a sala. */
function encerrar(id) {
  const s = sessoes.get(id);
  if (!s) return;
  sessoes.delete(id);
  if (s.nate?.isValid) s.nate.remove();
  soltarSala(s.vaga);
}

function voltar(p) {
  let v;
  try { v = JSON.parse(p.getDynamicProperty("nate:volta")); } catch { /* sem registro: vai pro ponto inicial */ }
  if (!v) { const sp = world.getDefaultSpawnLocation(); v = { d: "minecraft:overworld", x: sp.x, y: Math.min(sp.y, 319), z: sp.z }; }
  p.runCommand("fog @s remove nate");
  p.teleport({ x: v.x, y: v.y, z: v.z }, { dimension: world.getDimension(v.d) });
}

async function terminar(s, id) {
  if (s.fim) return;
  s.fim = true;
  const { p } = s, f = FINAIS[id];
  escurecer(p, 4);
  som(p, f.morte ? "mob.endermen.stare" : "random.levelup", f.morte ? 0.5 : 0.7);
  await espera(15);
  encerrar(s.id);
  if (!p.isValid) return;
  const feitos = (p.getDynamicProperty("nate:finais") ?? 0) | (1 << f.n);
  p.setDynamicProperty("nate:finais", feitos);
  voltar(p);
  // as "mortes" são de mentira: você acorda fraco, mas não perde os itens
  if (f.morte) machucar(p, 99, 4);
  if (s.dedos < DEDOS) p.addEffect("mining_fatigue", 20 * 60 * (DEDOS - s.dedos), { amplifier: 0, showParticles: false });
  titulo(p, f.morte ? "§4VOCÊ MORREU" : "§fFINAL", `§7${f.n}: ${f.nome}`, 80);
  const total = Object.values(FINAIS), n = total.filter((x) => feitos & (1 << x.n)).length;
  p.sendMessage(`§8§o${f.texto}§r\n§7Final §f${f.nome}§7 (${n}/${total.length} descobertos)`);
}

/** Tira vida sem nunca matar. */
function machucar(p, quanto, minimo = 1) {
  const vida = p.getComponent("minecraft:health");
  if (vida.currentValue > minimo) vida.setCurrentValue(Math.max(minimo, vida.currentValue - quanto));
}

// ---------------------------------------------------------------- a conversa
/** Roda a cena até acabar ou a pessoa fechar a janela. Tocar na Nate continua de onde parou. */
async function conversar(s) {
  if (s.falando || !viva(s)) return;
  s.falando = true;
  try {
    while (viva(s)) {
      if (s.pergunta) { s.pergunta = false; if (!(await namoro(s))) return; }
      else if (!(await (s.sentou ? rodada(s) : abertura(s)))) return;
    }
  } catch (e) {
    console.warn(`[Nate] ${e}\n${e?.stack ?? ""}`);
  } finally {
    s.falando = false;
    if (viva(s)) {
      gesto(s, 0);
      s.p.sendMessage("§7Você se levanta. §8(toque na Nate pra voltar ao jogo... ou olhe o elevador atrás de você)");
    }
  }
}

async function abertura(s) {
  for (;;) {
    const r = await pedir(s.p, "Nate", s.abertura, ["Sentar e jogar", "Não posso, tenho dever de biologia", "Quem é você?"]);
    if (!viva(s) || r === undefined) return false;
    if (r === 1) {
      fala(s, "\"Biologia. Que coincidência. Eu também estudo corpos.\"");
      await espera(40);
      await terminar(s, "recusa");
      return false;
    }
    if (r === 2) { s.abertura = `§f${sorteia(F.QUEM)}`; continue; }
    const ok = await pedir(s.p, "As regras", F.REGRAS, ["Entendi"]);
    if (!viva(s) || ok === undefined) return false;
    s.sentou = true;
    return true;
  }
}

const chance = (x) => Math.random() < x;

async function rodada(s) {
  const { p } = s;
  if (s.v >= VITORIAS) return vitoria(s); // fechou a janela do pedido: ele continua valendo
  s.plano ??= 1 + Math.floor(Math.random() * 3);
  // de bom humor a mão dela entrega mais; com raiva ela finge
  s.dica ??= sorteia(F.DICAS[chance(0.6 + s.humor * 0.1) ? s.plano : 1 + Math.floor(Math.random() * 3)]);
  const r = await pedir(p, "Pedra, papel e tesoura", `${placar(s)}\n\n§7§o${s.dica}`, [...GESTOS, "Dar um beijo nela", "Falar com ela"]);
  if (!viva(s) || r === undefined) return false;
  if (r === GESTOS.length) return beijo(s);
  if (r > GESTOS.length) {
    const t = await escrever(p, "Falar com a Nate", "O que você quer dizer?", "Nate, você quer...");
    if (!viva(s)) return false;
    if (t) { p.sendMessage(`§8[Você] §7${t}`); ouvir(p, t); if (!s.pergunta) { fala(s, sorteia(F.NAO_ENTENDI)); await espera(25); } }
    return viva(s);
  }
  const meu = GESTOS[r].id;
  let dela = s.plano;
  s.plano = s.dica = undefined;
  const roubou = s.humor <= -2 && chance(0.3);
  if (roubou) dela = ganhaDe(meu);
  else if (s.humor >= 2 && chance(0.25)) dela = ganhaDe(ganhaDe(meu)); // deixa você ganhar

  gesto(s, 4);
  for (const [t, pitch] of [["§7PEDRA", 0.8], ["§7PAPEL", 0.9], ["§7TESOURA", 1]]) {
    titulo(p, t); som(p, "note.bass", pitch);
    await espera(10);
    if (!viva(s)) return false;
  }
  gesto(s, dela);
  const res = resultado(meu, dela);
  titulo(p, res > 0 ? "§aGANHOU" : res < 0 ? "§cPERDEU" : "§eEMPATE", `§fVocê: ${GESTOS[meu - 1].nome}  §8x  §fNate: ${GESTOS[dela - 1].nome}`, 35);
  som(p, res > 0 ? "random.orb" : res < 0 ? "random.anvil_land" : "random.click", res < 0 ? 0.5 : 1, 0.7);
  fala(s, sorteia(res > 0 ? F.GANHOU : res < 0 ? F.PERDEU : F.EMPATE));
  if (roubou) p.sendMessage("§8§oVocê jura que a mão dela mudou no último instante.");
  if (res > 0) s.v++; else if (res < 0) s.d++;
  await espera(45);
  if (!viva(s)) return false;
  gesto(s, 0);

  if (s.v >= VITORIAS) return vitoria(s);
  if (s.d >= DERROTAS) return derrota(s);
  if (res !== 0 && chance(0.6)) return papo(s);
  return true;
}

// ---------------------------------------------------------------- o beijo
function prender(p, sim) {
  for (const c of [InputPermissionCategory.Movement, InputPermissionCategory.Camera]) p.inputPermissions.setPermissionCategory(c, !sim);
  p.setDynamicProperty("nate:preso", sim || undefined); // se o mundo fechar no meio da cena, solta na volta
}
export function soltarPreso(p) {
  if (!p.getDynamicProperty("nate:preso")) return;
  prender(p, false);
  p.camera.clear();
}

/** Anda com o jogador em linha reta, um passinho por tick. */
async function andar(s, x, z) {
  const { p } = s, fim = ponto(s.vaga, x, 1, z), de = { ...p.location };
  const dist = Math.hypot(fim.x - de.x, fim.z - de.z), passos = Math.max(1, Math.ceil(dist / 0.17));
  const y = (Math.atan2(de.x - fim.x, fim.z - de.z) * 180) / Math.PI;
  for (let i = 1; i <= passos && viva(s); i++) {
    if (i % 20 === 1) p.playAnimation("animation.nate.player_andar", { blendOutTime: 0.1 });
    p.teleport({ x: de.x + ((fim.x - de.x) * i) / passos, y: fim.y, z: de.z + ((fim.z - de.z) * i) / passos }, { rotation: { x: 0, y } });
    await espera(1);
  }
}

/** Move a câmera pra um ponto da sala, olhando pra outro. */
const filmar = (s, de, para, t) => s.p.camera.setCamera("minecraft:free", { location: ponto(s.vaga, ...de), facingLocation: ponto(s.vaga, ...para), easeOptions: { easeTime: t } });

/** Roda uma cena com o jogador parado e garante que ele seja solto no fim, aconteça o que acontecer. */
async function emCena(s, roteiro) {
  const { p } = s;
  prender(p, true);
  try {
    if (!(await roteiro(s)) || !viva(s)) return false;
    gesto(s, 0);
    await espera(15);
    if (!viva(s)) return false;
    escurecer(p, 0.4);
    await espera(10);
    return viva(s);
  } finally {
    if (p.isValid) {
      prender(p, false);
      p.camera.clear();
      if (viva(s)) p.teleport(ponto(s.vaga, ...CADEIRA), { rotation: { x: 0, y: 180 } });
    }
  }
}

const beijo = (s) => emCena(s, async () => {
  const { p } = s, aceita = s.humor >= 1 || (p.getDynamicProperty("nate:namorada") && s.humor > -2), [nx, , nz] = LUGAR_NATE;
  const olhar = (de, para, t) => filmar(s, de, para, t);
  olhar([5.3, 3.4, 3.5], [0.5, 2, -1.5], 0.6);
  await espera(12);
  if (!viva(s)) return false;
  // dá a volta na mesa
  if (p.location.z > -0.5) { await andar(s, 2.7, 2.2); await andar(s, 2.7, -0.9); }
  const perto = nz + (aceita ? 0.75 : 0.8);
  await andar(s, nx, perto);
  if (!viva(s)) return false;
  p.teleport(ponto(s.vaga, nx, 1, perto), { rotation: { x: 0, y: 180 } });
  s.nate.setRotation({ x: 0, y: 0 });
  olhar([nx + 2.3, 2.75, nz + 0.4], [nx, 2.45, nz + 0.4], 0.7);
  som(p, "mob.warden.heartbeat", 1.2);
  await espera(22);
  if (!viva(s)) return false;
  if (aceita) {
    gesto(s, 5);
    p.playAnimation("animation.nate.player_beijo", { blendOutTime: 0.2 });
    await espera(12);
    if (!viva(s)) return false;
    som(p, "random.pop", 1.5);
    for (let i = 0; i < 5; i++) sala().spawnParticle("minecraft:heart_particle", ponto(s.vaga, nx + Math.random() * 0.8 - 0.4, 3 + Math.random() * 0.4, nz + 0.1 + Math.random() * 0.6));
    await espera(20);
    if (!s.beijou) humor(s, 1); // só o primeiro melhora o humor
    s.beijou = true;
    if (viva(s)) fala(s, sorteia(F.BEIJO));
  } else {
    gesto(s, 6);
    som(p, "note.bass", 0.5);
    humor(s, -1);
    fala(s, sorteia(F.BEIJO_NAO));
    await espera(30);
  }
  return true;
});

// ---------------------------------------------------------------- "quer ser minha namorada?"
/** Chamado quando o jogador fala algo com ela, pelo botão ou pelo chat. */
export function ouvir(p, texto) {
  const s = sessoes.get(p.id);
  if (!s || !viva(s) || !F.pedeNamoro(texto)) return;
  s.pergunta = true;
  if (!s.falando) conversar(s);
}

async function namoro(s) {
  const { p } = s, ja = p.getDynamicProperty("nate:namorada");
  if (s.humor < 1) {
    fala(s, sorteia(F.NAMORO_NAO));
    som(p, "note.bass", 0.5);
    await espera(45);
    return viva(s);
  }
  return emCena(s, async () => {
    const [nx, , nz] = LUGAR_NATE, falas = ja ? [[sorteia(F.JA_NAMORA), 2, 8, 60]] : F.GAGUEJA;
    filmar(s, [nx + 0.5, 2.7, nz + 2.3], [nx, 2.45, nz], 0.5);
    s.nate.setRotation({ x: 0, y: 0 });
    await espera(ja ? 12 : 25); // um silêncio antes do susto
    for (const [t, cara, g, pausa] of falas) {
      if (!viva(s)) return false;
      if (g === 7) { som(p, "random.pop", 0.6); som(p, "mob.warden.heartbeat", 1.6); }
      rosto(s, cara);
      gesto(s, g);
      fala(s, t);
      for (let i = 0; i < pausa && viva(s); i += 5) { // voz tremida e coração disparado
        som(p, "note.pling", 1.4 + Math.random() * 0.5, 0.25);
        if (i % 15 === 0) som(p, "mob.warden.heartbeat", 1.8, 0.5);
        await espera(5);
      }
    }
    if (!viva(s)) return false;
    for (let i = 0; i < 8; i++) sala().spawnParticle("minecraft:heart_particle", ponto(s.vaga, nx + Math.random() * 1.2 - 0.6, 2.6 + Math.random() * 0.8, nz + 0.4));
    som(p, "random.levelup", 1.3);
    if (!ja) {
      p.setDynamicProperty("nate:namorada", true);
      titulo(p, "§cNAMORANDO", "§7ela ainda está vermelha", 50);
    }
    humor(s, 3);
    await espera(30);
    rosto(s, 1); // continua coradinha o resto do jogo
    return true;
  });
}

async function papo(s) {
  if (!s.conversas.length) s.conversas = F.CONVERSAS.map((_, i) => i).sort(() => Math.random() - 0.5);
  const c = F.CONVERSAS[s.conversas.pop()];
  const r = await pedir(s.p, "Nate", `§f${c.q}`, c.r.map((x) => x[0]));
  if (!viva(s)) return false;
  if (r === undefined) { humor(s, -1); fala(s, "\"Não me deixe falando sozinha.\""); return false; }
  humor(s, c.r[r][1]);
  fala(s, c.r[r][2]);
  som(s.p, c.r[r][1] < 0 ? "mob.warden.heartbeat" : "random.click", 0.8);
  await espera(35);
  return viva(s);
}

async function derrota(s) {
  const perde = s.humor <= -2 ? 2 : 1;
  s.dedos = Math.max(0, s.dedos - perde);
  s.v = s.d = 0;
  som(s.p, "mob.endermen.stare", 0.6); som(s.p, "random.glass", 0.5);
  escurecer(s.p, 0.6);
  machucar(s.p, 3 * perde);
  titulo(s.p, perde > 1 ? "§4-2 DEDOS" : "§4-1 DEDO", `§7sobraram ${s.dedos}`, 40);
  fala(s, s.dedos ? "\"Trato é trato. De novo?\"" : "\"Acabou. Não tem mais com o que jogar.\"");
  await espera(50);
  if (!viva(s)) return false;
  if (!s.dedos) { await terminar(s, "dedos"); return false; }
  return true;
}

// ---------------------------------------------------------------- o pedido
async function vitoria(s) {
  const { p } = s;
  if (s.d === 0 && s.humor <= -2) { // 3 a 0 com ela furiosa: a pergunta especial
    const r = await pedir(p, "Nate", "As luzes param de piscar. Ela não está mais brava.\n\n§f\"Três a zero. Você sempre ganha de três a zero. Quantas vezes a gente já jogou essa partida?\"", ["É a primeira vez.", "Eu... não lembro.", "Essa é a última."]);
    if (!viva(s) || r === undefined) return false;
    fala(s, "\"Foi isso que você respondeu ontem.\"");
    await espera(50);
    await terminar(s, "loop");
    return false;
  }
  const r = await pedir(p, "O pedido", `${placar(s)}\n\n§f"Você ganhou. Faz o seu pedido."`, [
    "Quero sair daqui", "Quero ficar rico", "Devolve os meus dedos", s.humor >= 2 ? "Quer conversar mais um pouco?" : "Me conta quem você é",
  ]);
  if (!viva(s) || r === undefined) return false; // o pedido continua valendo: a partida só zera depois dele
  s.v = s.d = 0;
  if (r === 0) {
    if (s.humor < 0) {
      humor(s, 1);
      fala(s, "\"Sair? Depois do jeito que você falou comigo? Ganha mais uma e pede direito.\"");
      await espera(50);
      return viva(s);
    }
    fala(s, "\"Palavra é palavra. Aperta o térreo. Só o térreo.\"");
    await espera(40);
    await terminar(s, "fuga");
  } else if (r === 1) {
    fala(s, "\"Rico. Claro. Eu levo até a sua casa.\"");
    await espera(40);
    await terminar(s, "pacto");
    if (p.isValid) {
      dar(p, new ItemStack("minecraft:diamond", 5));
      p.setDynamicProperty("nate:pacto", 5); // quantas vezes ela ainda vai aparecer
    }
  } else if (r === 2) {
    fala(s, s.dedos < DEDOS ? "\"Estavam na gaveta. Nem usei.\"" : "\"Estão todos aí. Conta de novo.\"");
    s.dedos = DEDOS;
    som(p, "random.orb", 0.7);
    await espera(40);
  } else if (s.humor >= 2) {
    fala(s, "\"...Ninguém nunca pediu isso. Leva a minha gravata. Assim você lembra de mim.\"");
    await espera(50);
    await terminar(s, "amiga");
    if (p.isValid) dar(p, new ItemStack(GRAVATA, 1));
  } else {
    humor(s, 1);
    fala(s, sorteia(F.QUEM));
    await espera(60);
  }
  return viva(s);
}

function dar(p, item) {
  const resto = p.getComponent("minecraft:inventory").container.addItem(item);
  if (resto) p.dimension.spawnItem(resto, p.location);
}

// ---------------------------------------------------------------- vigias
function vigiar() {
  const dim = sala(), ps = dim.getPlayers();
  if (ps.length) for (const e of dim.getEntities({ families: ["monster"] })) e.remove();
  for (const p of ps) {
    const s = sessoes.get(p.id);
    if (!s) { if (!entrando.has(p.id)) entrar(p); continue; } // saiu do mundo no meio do jogo e voltou
    if (s.fim) continue;
    const l = p.location, x = l.x - s.vaga * PASSO;
    if (x < -7 || x > 8 || l.y < Y || l.y > Y + 7 || l.z < -9 || l.z > 14) { // fugiu pela parede
      p.teleport(ponto(s.vaga, ...CADEIRA), { rotation: { x: 0, y: 180 } });
      humor(s, -1);
      fala(s, "\"Essa parede é de enfeite. A sala não tem lado de fora.\"");
    } else if (l.z > PORTA_Z + 0.8) {
      titulo(p, "§4-1 -2 -3 -4", "§7o painel não para de descer", 30);
      terminar(s, "elevador");
    }
  }
  for (const [id, s] of sessoes) { // saiu por morte, /tp ou desconexão
    if (s.fim || (s.p.isValid && s.p.dimension.id === DIM)) continue;
    encerrar(id);
    if (s.p.isValid) s.p.runCommand("fog @s remove nate");
  }
}

/** Quem fez o pacto vê a Nate de longe, à noite, por alguns segundos. */
export function assombrar(p) {
  const resta = p.getDynamicProperty("nate:pacto") ?? 0;
  if (!resta || p.dimension.id !== "minecraft:overworld") return false;
  const a = (p.getRotation().y * Math.PI) / 180, l = p.location;
  const topo = p.dimension.getTopmostBlock({ x: l.x + Math.sin(a) * 10, z: l.z - Math.cos(a) * 10 }); // 10 blocos atrás
  if (!topo || topo.isLiquid || Math.abs(topo.y - l.y) > 8) return false;
  const pos = { x: topo.x + 0.5, y: topo.y + 1, z: topo.z + 0.5 };
  const nate = p.dimension.spawnEntity("nate:nate", pos, { initialRotation: (Math.atan2(pos.x - l.x, l.z - pos.z) * 180) / Math.PI });
  p.setDynamicProperty("nate:pacto", resta - 1);
  p.sendMessage(`§8§o${sorteia(F.SUSSURROS)}`);
  som(p, "mob.warden.heartbeat", 0.7);
  system.runTimeout(() => nate.isValid && nate.remove(), 120);
  return true;
}

function tocar(p, alvo) {
  const s = sessoes.get(p.id);
  if (s && alvo.id === s.nate?.id) conversar(s);
}

export function iniciarJogo() {
  // se o mundo fechou com ela à solta lá fora, some com ela
  world.afterEvents.entityLoad.subscribe(({ entity: e }) => {
    if (e.isValid && e.typeId === "nate:nate" && e.dimension.id !== DIM) e.remove();
  });
  system.runInterval(vigiar, 5);
  system.runInterval(() => {
    const hora = world.getTimeOfDay();
    if (hora < 13000 || hora > 23000) return;
    for (const p of world.getAllPlayers()) if (chance(0.25)) assombrar(p);
  }, 20 * 60);
  // na sala ninguém quebra nem constrói
  for (const ev of ["playerBreakBlock", "playerInteractWithBlock"]) world.beforeEvents[ev].subscribe((e) => { if (e.player.dimension.id === DIM) e.cancel = true; });
  world.beforeEvents.explosion.subscribe((e) => { if (e.dimension.id === DIM) e.cancel = true; });
  // toque (celular), botão direito ou pancada: todos continuam a conversa
  world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity }) => {
    for (const s of sessoes.values()) if (s.nate?.id === entity.id) conversar(s);
  }, { entityTypes: ["nate:nate"], eventTypes: ["nate:tocada"] });
  world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: p, hitEntity: n }) => n?.typeId === "nate:nate" && tocar(p, n));
}
