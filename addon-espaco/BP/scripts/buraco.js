// O botão que ninguém devia apertar.
import { world, system, StructureSaveMode, GameMode, EntityDamageCause } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ESPACO, SINGULARIDADE, VELOCIDADE_QUARTA, astro, posAstro, v3 } from "./config.js";
import { cascaDoAstro, comArea, construirAstro, trabalho } from "./mundo.js";

const TERRA = "minecraft:overworld";
const VOADOR = "horizon:bloco_voador", BURACO = "horizon:buraco_negro";
const RAIO = 24;          // raio da cratera na superfície
const FUNDO = 24, TOPO = 40; // só mexe entre chão-24 e chão+40
const ALTURA = 45;        // altura do buraco negro sobre o chão
const DURACAO = 60 * 20;
const POR_TICK = 11;      // blocos arrancados por tick
const MAX_VOANDO = 70;    // limite de entidades, pra não travar celular
const MAX_BACKUPS = 5;

const INTOCAVEIS = new Set(["bedrock", "barrier", "end_portal_frame", "end_portal", "end_gateway", "portal", "command_block",
  "chain_command_block", "repeating_command_block", "structure_block", "jigsaw", "allow", "deny", "border_block", "light_block"].map((x) => `minecraft:${x}`));
INTOCAVEIS.add("horizon:botao_secreto");

// mesma ordem de VOADORES em ferramentas/gerar.py
const TEXTURAS = [
  [/grass_block|moss|mycelium|podzol|farmland|path/, 1], [/leaves|vine|grass|fern|flower|cactus|bush|azalea/, 5], [/water|kelp|coral/, 6],
  [/planks|stairs|door|fence|chest|bookshelf|crafting/, 9], [/log|wood|stem|mushroom|bamboo/, 4], [/sand/, 3], [/snow/, 7], [/ice/, 11],
  [/glass/, 10], [/deepslate|obsidian|black|lava/, 8], [/dirt|mud|clay|root|terracotta/, 0], [/blue_/, 6], [/white_/, 7]];
const texturaDe = (tipo) => TEXTURAS.find(([re]) => re.test(tipo))?.[1] ?? 2;

let ativo = false;
const cenas = new Set(); // cada buraco: { dim, centro, r, e, voando }

// O do espaço não fecha sozinho: fica aberto até alguém mandar fechar.
const ABERTO = "horizon:buraco_aberto";
let aberto = false, fixo; // fixo: a entidade que gira no meio do buraco aberto
export const buracoAberto = () => aberto;
/** Buraco em que dá pra entrar nessa dimensão, { x, y, z, r }: o do espaço ou o que está comendo a superfície. */
export function buracoEm(dimId) {
  if (dimId === ESPACO) return aberto ? SINGULARIDADE : undefined;
  for (const c of cenas) if (c.dim.id === dimId) return { ...c.centro, r: c.r };
  return undefined;
}

const lerBackups = () => JSON.parse(world.getDynamicProperty("horizon:backups") ?? "[]");
const gravarBackups = (l) => world.setDynamicProperty("horizon:backups", JSON.stringify(l));
const esperar = (t) => new Promise((ok) => system.runTimeout(ok, t));
const paraTodos = (fn) => world.getAllPlayers().forEach((p) => { try { fn(p); } catch { /* saiu */ } });

export async function apertar(p) {
  if (ativo) return p.sendMessage("§c[???] Agora já era. Corre!");
  const backups = lerBackups();
  const form = new ActionFormData().title("§4???")
    .body("§cISTO CRIA UM BURACO NEGRO.\n\n§fA Terra lá no espaço vai ser sugada, e no seu mundo ele abre uma cratera de verdade:"
      + `\n§7- ${RAIO} blocos em volta de você (ou do seu último lançamento, se você estiver fora da Terra)\n- baús e construções da área também somem\n- no final ele engole até quem ficar perto\n\n§fO terreno é salvo antes, então dá pra restaurar depois neste mesmo botão.\n`);
  const acoes = [criarBuracoNegro, undefined];
  form.button("§4§lCRIAR BURACO NEGRO").button("§2Melhor não...");
  if (backups.length) { form.button(`§1Restaurar a Terra (${backups.length})`); acoes.push(restaurar); }
  if (aberto) { form.button("§5Fechar o buraco negro do espaço"); acoes.push(fecharBuraco); }
  const r = await form.show(p);
  if (!r.canceled && !ativo) await acoes[r.selection]?.(p);
}

export async function criarBuracoNegro(p) {
  if (ativo) return;
  ativo = true;
  try {
    world.setDynamicProperty("horizon:vezes", (world.getDynamicProperty("horizon:vezes") ?? 0) + 1);
    const terra = world.getDimension(TERRA);
    const base = p.dimension.id === TERRA ? p.location : p.getDynamicProperty("horizon:base") ?? world.getDefaultSpawnLocation();
    const cx = Math.floor(base.x), cz = Math.floor(base.z);
    paraTodos((q) => q.sendMessage("§4§l[!] §r§cAlguém apertou o botão. Uma singularidade está se formando..."));
    const falha = (onde) => (e) => console.warn(`[Horizon] buraco negro (${onde}): ${e}\n${e?.stack ?? ""}`);
    // Terra inteira de novo pra ser engolida, e o buraco do espaço já aberto quando a contagem acabar
    const preparo = Promise.all([construirAstro(astro("terra")).catch(falha("Terra")), abrirNoEspaco().catch(falha("abrir"))]);
    for (let s = 5; s > 0; s--) {
      paraTodos((q) => { q.onScreenDisplay.setTitle(`§4§l${s}`, { fadeInDuration: 0, stayDuration: 18, fadeOutDuration: 2 }); q.playSound("note.bass", { pitch: 0.5 }); });
      await esperar(20);
    }
    await preparo;
    paraTodos((q) => { q.onScreenDisplay.setTitle("§0§lBURACO NEGRO", { subtitle: "§cA Terra está sendo puxada!", fadeInDuration: 5, stayDuration: 70, fadeOutDuration: 20 }); q.playSound("mob.wither.spawn"); });
    paraTodos((q) => q.sendMessage("§5Dá pra entrar nele: §7voando no criativo, olhe pro buraco lá no alto e segure pra frente. No sobrevivência é só não fugir..."));

    await Promise.all([engolirTerraDoEspaco().catch(falha("espaço")), engolirSuperficie(terra, cx, cz).catch(falha("superfície"))]);
    paraTodos((q) => q.sendMessage(!aberto ? "§5O buraco negro evaporou."
      : `§5O buraco negro daqui evaporou, mas o do espaço continua aberto e está no Mapa Estelar. §7Quem entra nele a §f${VELOCIDADE_QUARTA} m/s§7 atravessa a quarta parede.`
      + "\n§8(Aperte o botão de novo pra restaurar o terreno ou fechar o buraco.)"));
  } finally { ativo = false; }
}

/** Nas bolas do espaço: o planeta Terra é desmanchado bloco por bloco. */
async function engolirTerraDoEspaco() {
  const dim = world.getDimension(ESPACO), a = astro("terra"), c = posAstro(a);
  const centro = SINGULARIDADE;
  const blocos = [...cascaDoAstro(a)].map((b) => {
    const pos = { x: c.x + b.x, y: c.y + b.y, z: c.z + b.z };
    return { pos, ordem: v3.tam(v3.menos(pos, centro)) + Math.random() * 7 };
  }).sort((m, n) => n.ordem - m.ordem); // o mais perto fica no fim, sai com pop()
  const passo = Math.ceil(blocos.length / (DURACAO - 200));
  await comArea(dim, { x: c.x - 16, y: 60, z: c.z - 48 }, { x: c.x + 24, y: 150, z: c.z + 16 }, async () => {
    await cena(dim, centro, SINGULARIDADE.tamanho, (cn) => {
      for (let i = 0; i < passo && blocos.length; i++) arrancar(cn, dim.getBlock(blocos.pop().pos), 0.4);
    }, true);
  });
}

/*
 * O jogo só mostra entidades de perto (uns 70 blocos), então o buraco também é feito de blocos: bola preta e disco
 * brilhante, todos sem colisão. O disco tem a mesma inclinação da animação "raiz" (18° em x, 8° em z).
 */
function* blocosDoBuraco() {
  for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) for (let z = -5; z <= 5; z++) if (Math.hypot(x, y, z) <= 5.3) yield { x, y, z, tipo: "horizon:singularidade" };
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) {
    const d = Math.hypot(x, z), giro = Math.sin(Math.atan2(z, x) * 3 + d * 0.7);
    if (d < 8 || d > 14 || (d > 11 && giro < (d - 11) * 0.5 - 0.7)) continue; // a borda se desfaz em espiral
    yield { x, y: Math.round(-0.14 * x - 0.325 * z), z, tipo: `horizon:disco_${d < 9.6 ? "quente" : d < 12 ? "morno" : "frio"}` };
  }
}
function* desenharBuraco(dim, existe) {
  let n = 0;
  for (const b of blocosDoBuraco()) {
    dim.setBlockType(v3.mais(SINGULARIDADE, b), existe ? b.tipo : "minecraft:air");
    if (++n % 60 === 0) yield;
  }
}

const EM_VOLTA = [-14, 14].map((k) => ({ x: SINGULARIDADE.x + k, y: 0, z: SINGULARIDADE.z + k }));
async function abrirNoEspaco() {
  const dim = world.getDimension(ESPACO);
  await comArea(dim, ...EM_VOLTA, () => trabalho(desenharBuraco(dim, true)));
  aberto = true;
  world.setDynamicProperty(ABERTO, true);
}

/** Abre só o buraco do espaço, sem encostar na Terra (é o que o Mapa Estelar faz no criativo). */
export async function abrirBuraco() {
  while (ativo && !aberto) await esperar(5); // o botão já está abrindo um
  if (aberto) return;
  ativo = true;
  try { await abrirNoEspaco(); } finally { ativo = false; }
}

/** Com alguém por perto, garante que o miolo que gira está lá. */
function guardarBuraco() {
  const dim = world.getDimension(ESPACO);
  if (!aberto || [...cenas].some((c) => c.dim.id === ESPACO)) return;
  if (!dim.getPlayers({ location: SINGULARIDADE, maxDistance: 100 }).length || !dim.isChunkLoaded(SINGULARIDADE)) return;
  if (!fixo?.isValid) fixo = dim.getEntities({ type: BURACO })[0] ?? dim.spawnEntity(BURACO, SINGULARIDADE);
  fixo.setProperty("horizon:tamanho", SINGULARIDADE.tamanho);
  fixo.clearVelocity();
}

export async function fecharBuraco(p) {
  if (!aberto || ativo) return;
  ativo = true;
  try {
    aberto = false; fixo = undefined;
    world.setDynamicProperty(ABERTO, undefined);
    const dim = world.getDimension(ESPACO);
    await comArea(dim, ...EM_VOLTA, async () => {
      await trabalho(desenharBuraco(dim, false));
      for (const e of dim.getEntities({ type: BURACO })) e.remove();
    });
    p.sendMessage("§aBuraco negro fechado. §7O espaço agradece.");
  } finally { ativo = false; }
}

/** No mundo de verdade: cratera embaixo do buraco negro no céu. */
async function engolirSuperficie(dim, cx, cz) {
  const de = { x: cx - RAIO, y: 0, z: cz - RAIO }, ate = { x: cx + RAIO, y: 0, z: cz + RAIO };
  await comArea(dim, de, ate, async () => {
    const { min, max } = dim.heightRange;
    const chao = dim.getTopmostBlock({ x: cx, z: cz })?.location.y ?? 64;
    de.y = Math.max(min, chao - FUNDO);
    ate.y = Math.min(max - 1, chao + TOPO);
    salvarTerreno(dim, de, ate);
    const centro = { x: cx + 0.5, y: Math.min(max - 12, chao + ALTURA), z: cz + 0.5 };
    let t = 0;
    await cena(dim, centro, 7, (cn) => {
      const r = Math.min(RAIO, 4 + (++t / (DURACAO * 0.7)) * RAIO);
      for (let i = 0; i < POR_TICK; i++) {
        const ang = Math.random() * Math.PI * 2, d = Math.random() * r; // mais fundo no meio
        const x = cx + Math.round(Math.cos(ang) * d), z = cz + Math.round(Math.sin(ang) * d);
        const b = dim.getTopmostBlock({ x, z });
        // a borda fica mais rasa que o centro: cratera em forma de tigela
        if (!b || b.location.y > ate.y || b.location.y <= de.y + FUNDO * (d / RAIO) ** 2) continue;
        arrancar(cn, b, 0.3);
      }
      puxarSeres(cn, 42, Math.max(0, Math.min(1, (t - 600) / 300)));
    });
  });
}

function arrancar(cn, bloco, chance) {
  if (!bloco || bloco.isAir || INTOCAVEIS.has(bloco.typeId)) return;
  const tipo = bloco.typeId, pos = bloco.location;
  bloco.setType("minecraft:air");
  if (cn.voando.size >= MAX_VOANDO || Math.random() > chance) return;
  const e = cn.dim.spawnEntity(VOADOR, { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
  e.setProperty("horizon:textura", texturaDe(tipo));
  cn.voando.set(e.id, { e, vida: 0 });
}

/** Abre o buraco, roda `passo` a cada tick até o fim e fecha tudo (com `fica`, o buraco continua lá). */
function cena(dim, centro, tamanho, passo, fica = false) {
  return new Promise((ok, erro) => {
    const cn = { dim, centro, r: tamanho / 2 + 1.5, voando: new Map(), e: dim.spawnEntity(BURACO, centro) };
    cenas.add(cn);
    let t = 0;
    const limpar = () => {
      system.clearRun(id);
      cenas.delete(cn);
      for (const { e } of cn.voando.values()) if (e.isValid) e.remove();
      if (fica) fixo = cn.e; else if (cn.e.isValid) cn.e.remove();
    };
    const id = system.runInterval(() => {
      try {
        t++;
        if (!cn.e.isValid) cn.e = dim.spawnEntity(BURACO, centro);
        const cresce = Math.min(1, t / 80), some = fica ? 1 : Math.max(0, Math.min(1, (DURACAO - t) / 40));
        if (t < 90 || t > DURACAO - 45 || t % 10 === 0) cn.e.setProperty("horizon:tamanho", Math.max(0.05, tamanho * cresce * some * (1 + 0.04 * Math.sin(t / 6))));
        cn.e.clearVelocity();
        if (t > 60 && t < DURACAO - 80) passo(cn);
        for (const [k, v] of cn.voando) {
          if (!v.e.isValid) { cn.voando.delete(k); continue; }
          const d = v3.menos(centro, v.e.location), dist = v3.tam(d);
          if (dist < tamanho / 2 || ++v.vida > 200) { v.e.remove(); cn.voando.delete(k); continue; }
          const n = v3.norm(d), giro = { x: -n.z, y: 0, z: n.x }; // cai em espiral
          const vel = Math.min(1.3, 0.12 + v.vida * 0.012);
          v.e.clearVelocity();
          v.e.applyImpulse(v3.mais(v3.vezes(n, vel), v3.vezes(giro, vel * 0.55)));
        }
        if (t % 60 === 0) for (const p of dim.getPlayers({ location: centro, maxDistance: 100 })) {
          p.runCommand("camerashake add @s 0.25 3 positional");
          p.playSound("portal.portal", { pitch: 0.4, volume: 0.7 });
        }
        if (t < DURACAO) return;
        if (fica) { limpar(); return ok(); }
        dim.spawnParticle("minecraft:huge_explosion_emitter", centro);
        dim.playSound("random.explode", centro, { volume: 10, pitch: 0.4 });
        for (const p of dim.getPlayers({ location: centro, maxDistance: 100 })) p.addEffect("slow_falling", 200, { showParticles: false });
        limpar();
        ok();
      } catch (e) { limpar(); erro(e); }
    }, 1);
  });
}

/** Jogadores, bichos e itens também são puxados. A fome (0 a 1) cresce no fim, até tirar jogador do chão. */
function puxarSeres(cn, alcance, fome) {
  if (system.currentTick % 2) return;
  for (const e of cn.dim.getEntities({ location: cn.centro, maxDistance: alcance + ALTURA, excludeTypes: [VOADOR, BURACO, "horizon:foguete"] })) {
    if (!e.isValid) continue;
    const jogador = e.typeId === "minecraft:player";
    if (jogador && (e.getGameMode() === GameMode.Creative || e.getGameMode() === GameMode.Spectator)) continue;
    const d = v3.menos(cn.centro, e.location), dist = v3.tam(d);
    if (Math.hypot(d.x, d.z) > alcance) continue;
    if (dist < cn.r) { // passou do horizonte de eventos
      if (!jogador) e.remove(); // jogador sai do outro lado (voo.js)
      continue;
    }
    const forca = 0.05 + 0.16 * Math.max(0, 1 - dist / (alcance + ALTURA)) + (jogador ? 0.18 * fome : 0);
    try { e.applyImpulse(v3.vezes(v3.norm(d), forca)); } catch { /* tipo que não aceita impulso */ }
  }
}

// ---------------------------------------------------------------- backup do terreno
function salvarTerreno(dim, de, ate) {
  const l = lerBackups(), id = `horizon:terra_${system.currentTick}_${Math.floor(Math.random() * 1e6)}`;
  world.structureManager.createFromWorld(id, dim, de, ate, { includeEntities: false, saveMode: StructureSaveMode.World });
  l.push({ id, de, ate });
  while (l.length > MAX_BACKUPS) world.structureManager.delete(l.shift().id);
  gravarBackups(l);
}

export async function restaurar(p) {
  const l = lerBackups(), b = l.at(-1);
  if (!b || ativo) return;
  ativo = true;
  try {
    const dim = world.getDimension(TERRA);
    await comArea(dim, b.de, b.ate, async () => { world.structureManager.place(b.id, dim, b.de); });
    world.structureManager.delete(b.id);
    gravarBackups(l.slice(0, -1));
    await construirAstro(astro("terra"));
    p.sendMessage("§aPronto, a Terra voltou ao normal. §7(Ufa!)");
  } finally { ativo = false; }
}

export function iniciarBuraco() {
  aberto = !!world.getDynamicProperty(ABERTO);
  system.runInterval(guardarBuraco, 20);
  // a cratera se abre debaixo do pé: ninguém se machuca caindo nela enquanto o buraco está puxando
  world.beforeEvents.entityHurt.subscribe((ev) => { if ([...cenas].some((c) => c.dim.id === ev.hurtEntity.dimension.id)) ev.cancel = true; },
    { allowedDamageCauses: [EntityDamageCause.fall], entityFilter: { type: "minecraft:player" } });
  // sobras de um mundo fechado no meio do evento
  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (!entity.isValid || (entity.typeId !== VOADOR && entity.typeId !== BURACO)) return;
    if ([...cenas].some((c) => c.e.id === entity.id || c.voando.has(entity.id))) return;
    if (aberto && entity.typeId === BURACO && entity.dimension.id === ESPACO && (!fixo?.isValid || fixo.id === entity.id)) fixo = entity;
    else entity.remove();
  });
}
