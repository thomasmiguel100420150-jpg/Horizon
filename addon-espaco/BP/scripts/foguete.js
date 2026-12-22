// Voo do foguete, viagem entre dimensões e piloto automático.
import { world, system, InputButton, ButtonState, GameMode, EquipmentSlot } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ASTROS, ESPACO, FOGUETE, PRESSAO, NUCLEO, astro, astroDaDimensao, dimensaoDe, posAstro, v3 } from "./config.js";
import { chunkPronto } from "./mundo.js";

const TERRA = "minecraft:overworld";
const ALTURA_ESPACO = { mundo: 308, planeta: 215, gas: 245 };
const foguetes = new Map(); // id -> { e, vel, conta, preso, alvo, embarque }

const estadoDe = (e) => e.getDynamicProperty("horizon:estado") ?? "parado";
function mudar(e, estado) {
  e.setDynamicProperty("horizon:estado", estado);
  e.setProperty("horizon:ligado", estado === "subindo" || estado === "descendo" || estado === "voando");
}
const passageiros = (e) => e.getComponent("minecraft:rideable")?.getRiders().filter((r) => r.typeId === "minecraft:player") ?? [];
const avisar = (ps, t) => ps.forEach((p) => p.onScreenDisplay.setActionBar(t));
/** Foguete em que o jogador está sentado. A API dá erro se o foguete acabou de ser removido. */
function fogueteDe(p) {
  try {
    const e = p.getComponent("minecraft:riding")?.entityRidingOn;
    return e?.typeId === FOGUETE ? e : undefined;
  } catch { return undefined; }
}
function remover(e) {
  foguetes.delete(e.id);
  e.getComponent("minecraft:rideable")?.ejectRiders();
  e.remove();
}

function comando(p) {
  try {
    const m = p.inputInfo.getMovementVector();
    return { x: m.x, y: m.y, pulo: p.inputInfo.getButtonState(InputButton.Jump) === ButtonState.Pressed };
  } catch { return { x: 0, y: 0, pulo: false }; }
}

/** Move sem depender da física: cada tick define a velocidade inteira. */
function mover(e, vel) {
  e.clearVelocity();
  if (v3.tam(vel) > 0.001) e.applyImpulse(vel);
}

const PES = [[0, 0], [0.75, 0.75], [0.75, -0.75], [-0.75, 0.75], [-0.75, -0.75]];
/** Distância até o que estiver mais alto embaixo do foguete (ele é largo, então olha o centro e os cantos). */
function alturaDoChao(e) {
  const l = e.location;
  let menor;
  for (const [x, z] of PES) {
    const hit = e.dimension.getBlockFromRay({ x: l.x + x, y: l.y + 0.2, z: l.z + z }, { x: 0, y: -1, z: 0 },
      { maxDistance: 400, includeLiquidBlocks: true, includePassableBlocks: false });
    if (!hit) continue;
    const h = l.y - (hit.block.location.y + 1);
    if (menor === undefined || h < menor) menor = h;
  }
  return menor;
}

// ---------------------------------------------------------------- viagem
/** Tira o foguete daqui e recria ele no destino com todo mundo dentro. */
export function viajar(e, ps, dim, pos, estado) {
  const grupo = `${system.currentTick}_${Math.floor(Math.random() * 1e6)}`;
  ps.forEach((p, i) => p.setDynamicProperty("horizon:viagem", JSON.stringify({ dim, pos, estado, grupo, piloto: i === 0 })));
  if (e?.isValid) remover(e);
  // carrega o destino por conta própria: em aparelho lento os chunks demoram a chegar
  const area = `horizon_chegada_${grupo}`, areas = world.tickingAreaManager;
  areas.createTickingArea(area, { dimension: world.getDimension(dim), from: { x: pos.x - 24, y: 0, z: pos.z - 24 }, to: { x: pos.x + 24, y: 0, z: pos.z + 24 } })
    .catch(() => {}); // sem vaga pra área: o próprio jogador carrega
  system.runTimeout(() => { if (areas.hasTickingArea(area)) areas.removeTickingArea(area); }, 300);
}

const viagens = new Map(); // jogador -> ticks de espera
function processarViagens() {
  for (const p of world.getAllPlayers()) {
    const bruto = p.isValid && p.getDynamicProperty("horizon:viagem");
    if (!bruto) continue;
    const v = JSON.parse(bruto);
    const t = (viagens.get(p.id) ?? 0) + 2;
    viagens.set(p.id, t);
    const dim = world.getDimension(v.dim);
    const fim = () => { p.setDynamicProperty("horizon:viagem", undefined); viagens.delete(p.id); };
    if (p.getComponent("minecraft:health")?.currentValue <= 0) { fim(); continue; }
    if (p.dimension.id !== v.dim || v3.tam(v3.menos(p.location, v.pos)) > 1.5) p.teleport(v.pos, { dimension: dim });
    p.addEffect("slow_falling", 40, { showParticles: false });
    if (p.dimension.id !== v.dim || t < 20 || !dim.isChunkLoaded(v.pos)) continue;
    if (v.piloto) {
      const novo = dim.spawnEntity(FOGUETE, v.pos);
      novo.setDynamicProperty("horizon:grupo", v.grupo);
      mudar(novo, v.estado);
      rastrear(novo);
      novo.getComponent("minecraft:rideable").addRider(p);
      fim();
      chegada(p, v.dim);
    } else {
      const f = dim.getEntities({ type: FOGUETE }).find((x) => x.getDynamicProperty("horizon:grupo") === v.grupo);
      if (f) { f.getComponent("minecraft:rideable").addRider(p); fim(); } else if (t > 200) { fim(); viajar(undefined, [p], v.dim, v.pos, v.estado); }
    }
  }
}

function chegada(p, dimId) {
  const a = astroDaDimensao(dimId);
  if (dimId === ESPACO) {
    p.onScreenDisplay.setTitle("§lESPAÇO", { subtitle: "§7Olhe pra onde quer ir e ande pra frente", fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
  } else if (a) {
    p.onScreenDisplay.setTitle(`${a.cor}§l${a.nome.toUpperCase()}`, {
      subtitle: a.tipo === "gasoso" ? "§cGigante gasoso: não tem chão, só núcleo!" : "§7Preparando pouso...", fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
    if (a.laboratorio) p.sendMessage("§8§o[Rádio] ...sinal estranho... vindo de baixo do monólito... §kNAOAPERTE§r§8§o...");
  } else p.onScreenDisplay.setTitle("§a§lTERRA", { subtitle: "§7Lar, doce lar", fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
}

function paraEspaco(e, ps, a) {
  const c = posAstro(a);
  viajar(e, ps, ESPACO, { x: c.x, y: c.y + a.r + 16, z: c.z }, "voando");
}

function entrarNoAstro(e, ps, a) {
  if (a.tipo === "sol") {
    avisar(ps, "§c§lQUENTE DEMAIS! O Sol não dá pra pousar, né mano");
    ps.forEach((p) => { p.setOnFire(4, true); p.applyDamage(2); });
    return v3.vezes(v3.norm(v3.menos(e.location, posAstro(a))), 1.2);
  }
  if (a.tipo === "terra") {
    const b = ps[0].getDynamicProperty("horizon:base") ?? world.getDefaultSpawnLocation();
    viajar(e, ps, TERRA, { x: b.x, y: 290, z: b.z }, "descendo");
  } else if (a.tipo === "gasoso") viajar(e, ps, dimensaoDe(a), { x: 0.5, y: 225, z: 0.5 }, "voando");
  else viajar(e, ps, dimensaoDe(a), { x: 8.5, y: 170, z: 8.5 }, "descendo");
  return undefined;
}

// ---------------------------------------------------------------- estados
function gastarCombustivel(p) {
  if (p.getGameMode() === GameMode.Creative) return true;
  const inv = p.getComponent("minecraft:inventory").container;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== "horizon:combustivel") continue;
    if (it.amount > 1) { it.amount--; inv.setItem(i, it); } else inv.setItem(i, undefined);
    return true;
  }
  return false;
}

function darMapa(p) {
  if (p.getDynamicProperty("horizon:ganhou_mapa")) return;
  p.setDynamicProperty("horizon:ganhou_mapa", true);
  p.runCommand("give @s horizon:mapa_estelar");
  p.sendMessage("§b[Horizon] §fVocê ganhou um §eMapa Estelar§f: use ele dentro do foguete pra decolar e, no espaço, pra ligar o piloto automático.");
}

function parado(f, ps) {
  const e = f.e;
  mover(e, { x: 0, y: 0, z: 0 });
  if (system.currentTick % 20 === 0) {
    const h = alturaDoChao(e);
    if (h === undefined || h > (f.folga ?? 0) + 0.4) { if (podeCair(e)) mudar(e, "descendo"); return; }
  }
  if (!ps.length) { f.embarque = 0; return; }
  if (f.embarque++ === 0) ps.forEach(darMapa);
  const c = comando(ps[0]);
  if (f.embarque < 20) return;
  if (system.currentTick % 10 === 0) avisar(ps, "§e▲ Ande pra frente, pule ou use o Mapa Estelar pra DECOLAR ▲");
  f.aperto = c.y > 0.5 || c.pulo ? (f.aperto ?? 0) + 1 : 0;
  if (f.aperto < 8) return;
  f.aperto = 0;
  decolar(e);
}

/** Começa a contagem, se puder. */
export function decolar(e) {
  const f = rastrear(e), ps = passageiros(e), d = e.dimension.id;
  if (!ps.length) return false;
  if (d !== TERRA && !astroDaDimensao(d)) { avisar(ps, "§cO foguete não decola desta dimensão."); return false; }
  if (d === TERRA && !gastarCombustivel(ps[0])) {
    avisar(ps, "§cSem combustível! Leve 1 Combustível de Foguete no inventário.");
    f.embarque = -40;
    return false;
  }
  if (d === TERRA) { ps[0].setDynamicProperty("horizon:base", e.location); }
  f.conta = 100;
  mudar(e, "contagem");
  return true;
}

function contagem(f, ps) {
  const e = f.e;
  mover(e, { x: 0, y: 0, z: 0 });
  if (!ps.length) return mudar(e, "parado");
  f.conta ??= 100;
  if (f.conta % 20 === 0) {
    ps.forEach((p) => p.onScreenDisplay.setTitle(f.conta ? `§e§l${f.conta / 20}` : "§c§lDECOLAR!", { fadeInDuration: 0, stayDuration: 18, fadeOutDuration: 4 }));
    e.dimension.playSound(f.conta ? "note.pling" : "random.explode", e.location, { volume: 2 });
  }
  if (f.conta-- <= 0) { f.vel = { x: 0, y: 0, z: 0 }; f.preso = 0; f.yAnterior = undefined; mudar(e, "subindo"); }
}

function subindo(f, ps) {
  const e = f.e, noMundo = e.dimension.id === TERRA;
  if (!ps.length) return mudar(e, "descendo");
  f.vel = { x: 0, y: Math.min(1.4, (f.vel?.y ?? 0) + 0.02), z: 0 };
  f.preso = f.yAnterior !== undefined && e.location.y - f.yAnterior < 0.005 ? (f.preso ?? 0) + 1 : 0;
  f.yAnterior = e.location.y;
  if (f.preso > 40) { avisar(ps, "§cTem alguma coisa bloqueando a subida!"); return mudar(e, "descendo"); }
  mover(e, f.vel);
  fogo(e);
  if (system.currentTick % 40 === 0) ps.forEach((p) => p.runCommand("camerashake add @s 0.15 2 positional"));
  if (e.location.y > (noMundo ? ALTURA_ESPACO.mundo : ALTURA_ESPACO.planeta)) {
    paraEspaco(e, ps, noMundo ? astro("terra") : astroDaDimensao(e.dimension.id));
  }
}

function podeCair(e) {
  const a = astroDaDimensao(e.dimension.id);
  if (a?.tipo === "gasoso" || e.dimension.id === ESPACO) return false;
  return !a || chunkPronto(e.dimension, a, Math.floor(e.location.x / 16), Math.floor(e.location.z / 16));
}

function descendo(f, ps) {
  const e = f.e;
  // segura no ar enquanto o chão do planeta ainda está sendo gerado
  if (!podeCair(e)) { mover(e, { x: 0, y: 0, z: 0 }); return avisar(ps, "§7Escaneando a superfície..."); }
  const h = alturaDoChao(e);
  // encostou em algo (laje, cerca, copa de árvore) e parou de descer: também conta como pouso
  f.preso = f.yAnterior !== undefined && Math.abs(e.location.y - f.yAnterior) < 0.002 ? (f.preso ?? 0) + 1 : 0;
  f.yAnterior = e.location.y;
  if (h !== undefined && (h < 0.08 || (h < 2 && f.preso > 10))) {
    f.preso = 0; f.folga = Math.max(0, h);
    f.vel = { x: 0, y: 0, z: 0 }; f.embarque = -20; f.alvo = undefined;
    mover(e, f.vel);
    e.dimension.playSound("random.anvil_land", e.location, { volume: 0.6, pitch: 0.6 });
    avisar(ps, "§a§lPOUSO PERFEITO! §r§7Agache pra sair");
    return mudar(e, "parado");
  }
  const vy = h === undefined ? 0.8 : Math.min(1.1, Math.max(0.06, h * 0.045));
  let vx = 0, vz = 0;
  if (ps.length && (h ?? 99) > 2) {
    const c = comando(ps[0]), ang = (ps[0].getRotation().y * Math.PI) / 180;
    vx = (-Math.sin(ang) * c.y + Math.cos(ang) * c.x) * 0.5;
    vz = (Math.cos(ang) * c.y + Math.sin(ang) * c.x) * 0.5;
  }
  f.vel = v3.mistura(f.vel ?? { x: 0, y: 0, z: 0 }, { x: vx, y: -vy, z: vz }, 0.15);
  f.vel.y = -Math.min(vy, Math.max(0.06, -f.vel.y)); // nunca mais rápido que o freio
  mover(e, f.vel);
  fogo(e);
  if (h !== undefined) avisar(ps, `§eAltura: §f${Math.max(0, Math.round(h))} §7| ande pra escolher onde pousar`);
}

function voando(f, ps) {
  const e = f.e, gas = astroDaDimensao(e.dimension.id);
  if (!ps.length) { f.alvo = undefined; f.vel = { x: 0, y: 0, z: 0 }; return mover(e, f.vel); }
  const c = comando(ps[0]);
  let alvo = { x: 0, y: 0, z: 0 };
  if (Math.abs(c.x) + Math.abs(c.y) > 0.3 || c.pulo) {
    f.alvo = undefined; // o piloto assumiu
    const o = ps[0].getViewDirection();
    const lado = v3.norm({ x: o.z, y: 0, z: -o.x });
    alvo = v3.mais(v3.vezes(o, c.y * 1.2), v3.vezes(lado, c.x * 0.7));
    if (c.pulo) alvo.y += 0.7;
  } else if (f.alvo) alvo = gas ? { x: 0, y: 1.2, z: 0 } : pilotoAutomatico(e, astro(f.alvo));
  if (gas) alvo.y -= 0.12; // o planeta te puxa devagar
  f.vel = v3.mistura(f.vel ?? alvo, alvo, 0.12);

  if (gas) { if (gigante(f, ps, gas)) return; } else {
    let perto, dist = Infinity;
    for (const a of ASTROS) {
      const d = v3.tam(v3.menos(e.location, posAstro(a))) - a.r;
      if (d < dist) { dist = d; perto = a; }
    }
    if (dist < 5) {
      const empurrao = entrarNoAstro(e, ps, perto);
      if (!empurrao) return;
      f.vel = empurrao; f.alvo = undefined;
    } else if (system.currentTick % 5 === 0) {
      const destino = f.alvo ? astro(f.alvo) : perto;
      const d = Math.round(v3.tam(v3.menos(e.location, posAstro(destino))) - destino.r);
      avisar(ps, `${f.alvo ? "§b[AUTO] " : ""}${destino.cor}${destino.nome} §f${d}m §7| ${Math.round(v3.tam(f.vel) * 20)} m/s`);
    }
    // não deixa sair voando pro nada
    if (Math.hypot(e.location.x, e.location.z) > 700 || e.location.y > 250 || e.location.y < 15) {
      f.vel = v3.vezes(v3.norm(v3.menos({ x: 0, y: 130, z: 0 }, e.location)), 0.6);
      avisar(ps, "§cFim do sistema solar! Voltando...");
    }
  }
  mover(e, f.vel);
  if (v3.tam(f.vel) > 0.3) fogo(e);
}

/** Sobe acima de todos os astros, atravessa reto e desce em cima do destino. */
function pilotoAutomatico(e, a) {
  const c = posAstro(a), l = e.location, dh = Math.hypot(c.x - l.x, c.z - l.z), rota = 155;
  if (dh > 6 && l.y < rota - 8 && dh > a.r) return { x: 0, y: 1.2, z: 0 };
  if (dh > 6) return v3.vezes(v3.norm({ x: c.x - l.x, y: rota - l.y, z: c.z - l.z }), Math.min(1.6, 0.25 + dh * 0.03));
  return v3.vezes(v3.norm(v3.menos(c, l)), 0.8);
}

/** Regras dos gigantes gasosos. Retorna true se o foguete deixou de existir aqui. */
function gigante(f, ps, a) {
  const e = f.e, y = e.location.y;
  if (y > ALTURA_ESPACO.gas) { paraEspaco(e, ps, a); return true; }
  if (y < PRESSAO.esmaga || v3.tam(v3.menos(e.location, { x: 0, y: NUCLEO.y, z: 0 })) < NUCLEO.r + 4) {
    e.dimension.spawnParticle("minecraft:huge_explosion_emitter", e.location);
    e.dimension.playSound("random.explode", e.location, { volume: 4, pitch: 0.6 });
    ps.forEach((p) => p.sendMessage(`§c§lCRASH! §r§7A pressão de ${a.nome} esmagou o foguete. Não tem chão aqui, só o núcleo...`));
    remover(e);
    return true;
  }
  if (system.currentTick % 5 === 0) {
    if (y < PRESSAO.dano) avisar(ps, `§4§l⚠ PRESSÃO CRÍTICA! SUBA AGORA! §r§c(foguete aguenta mais ${Math.round(y - PRESSAO.esmaga)}m)`);
    else if (y < PRESSAO.aviso) avisar(ps, "§6⚠ Pressão aumentando... aqui não tem onde pousar!");
    else avisar(ps, `${a.cor}${a.nome} §7| olhe pra cima e ande (ou use o mapa) pra voltar ao espaço`);
  }
  return false;
}

function fogo(e) {
  if (system.currentTick % 2) return;
  const l = e.location;
  for (let i = 0; i < 3; i++) {
    try {
      e.dimension.spawnParticle("minecraft:basic_flame_particle", { x: l.x + Math.random() - 0.5, y: l.y - 0.6 - Math.random(), z: l.z + Math.random() - 0.5 });
    } catch { /* fora da área carregada */ }
  }
  if (system.currentTick % 16 === 0) e.dimension.playSound("mob.blaze.shoot", l, { volume: 0.6, pitch: 0.5 });
}

// ---------------------------------------------------------------- laços e eventos
const ESTADOS = { parado, contagem, subindo, descendo, voando };

function rastrear(e) {
  let f = foguetes.get(e.id);
  if (!f) { f = { e, vel: { x: 0, y: 0, z: 0 }, embarque: 0 }; foguetes.set(e.id, f); }
  f.e = e;
  return f;
}

function tick() {
  for (const [id, f] of foguetes) {
    if (!f.e.isValid) { foguetes.delete(id); continue; }
    try { ESTADOS[estadoDe(f.e)](f, passageiros(f.e)); } catch (erro) {
      if (f.e.isValid && !/Unloaded|OutOfWorld/i.test(erro?.name ?? "")) console.warn(`[Horizon] foguete: ${erro}\n${erro?.stack ?? ""}`);
    }
  }
}

function abrirMapa(p) {
  const e = fogueteDe(p);
  if (!e) return p.onScreenDisplay.setActionBar("§eUse o mapa dentro do foguete.");
  if (estadoDe(e) === "parado") return decolar(e);
  if (astroDaDimensao(e.dimension.id)?.tipo === "gasoso") return definirAlvo(e, "subir");
  if (e.dimension.id !== ESPACO) return;
  const destinos = ASTROS.filter((a) => a.tipo !== "sol");
  const form = new ActionFormData().title("Mapa Estelar").body("Pra onde vamos, comandante?");
  for (const a of destinos) {
    const d = Math.round(v3.tam(v3.menos(e.location, posAstro(a))));
    form.button(`${a.nome} (${d}m)\n${a.tipo === "gasoso" ? "§4Gasoso: sem pouso" : "§2Dá pra pousar"}`);
  }
  form.show(p).then((r) => {
    if (r.canceled || !e.isValid) return;
    definirAlvo(e, destinos[r.selection].id);
  });
}
export function definirAlvo(e, id) { rastrear(e).alvo = id; }

/** Oxigênio, gravidade e resgate de quem está fora do foguete. */
function ambiente() {
  for (const p of world.getAllPlayers()) {
    if (!p.isValid || p.getDynamicProperty("horizon:viagem")) continue;
    const a = astroDaDimensao(p.dimension.id), noEspaco = p.dimension.id === ESPACO;
    if (!a && !noEspaco) continue;
    const dentro = !!fogueteDe(p), modo = p.getGameMode();
    const mortal = modo === GameMode.Survival || modo === GameMode.Adventure;
    if (a?.gravidade && !dentro) {
      p.addEffect("jump_boost", 60, { amplifier: a.gravidade.pulo, showParticles: false });
      if (a.gravidade.queda) p.addEffect("slow_falling", 60, { showParticles: false });
    }
    if (noEspaco && !dentro) {
      p.addEffect("slow_falling", 60, { showParticles: false });
      if (p.location.y < 25) {
        p.sendMessage("§b[Horizon] §fVocê ficou à deriva... foguete de resgate a caminho!");
        paraEspaco(undefined, [p], astro("terra"));
        continue;
      }
    }
    if (!mortal) continue;
    if (a?.tipo === "gasoso" && p.location.y < PRESSAO.dano) p.applyDamage(p.location.y < PRESSAO.esmaga ? 8 : 2);
    const capacete = p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Head)?.typeId === "horizon:capacete_espacial";
    if (!dentro && !capacete) {
      p.applyDamage(2);
      p.onScreenDisplay.setActionBar("§c§lSEM OXIGÊNIO! §r§cVista o Capacete Espacial ou volte pro foguete");
    }
  }
}

function neblina(p) {
  const a = astroDaDimensao(p.dimension.id);
  const nome = a ? a.id : p.dimension.id === ESPACO ? "espaco" : undefined;
  try { p.runCommand("fog @s remove horizon"); } catch { /* não tinha */ }
  if (nome) p.runCommand(`fog @s push horizon:${nome} horizon`);
}

export function iniciarFoguete() {
  const procurar = () => {
    for (const id of new Set([TERRA, ...world.getAllPlayers().map((p) => p.dimension.id)])) {
      for (const e of world.getDimension(id).getEntities({ type: FOGUETE })) rastrear(e);
    }
  };
  world.afterEvents.entitySpawn.subscribe(({ entity }) => { if (entity.isValid && entity.typeId === FOGUETE) rastrear(entity); });
  system.runInterval(tick, 1);
  system.runInterval(processarViagens, 2);
  system.runInterval(procurar, 20);
  system.runInterval(ambiente, 40);

  world.afterEvents.playerDimensionChange.subscribe(({ player }) => system.runTimeout(() => player.isValid && neblina(player), 10));
  world.afterEvents.playerSpawn.subscribe(({ player }) => system.runTimeout(() => player.isValid && neblina(player), 20));
  world.afterEvents.itemUse.subscribe(({ itemStack, source }) => { if (itemStack.typeId === "horizon:mapa_estelar") abrirMapa(source); });
  // bater no foguete parado e vazio guarda ele de volta
  world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: p, hitEntity: e }) => {
    if (!e?.isValid || e.typeId !== FOGUETE || p.typeId !== "minecraft:player" || passageiros(e).length || estadoDe(e) !== "parado") return;
    remover(e);
    p.runCommand("give @s horizon:foguete");
  });
}
