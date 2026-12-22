// Voo do criativo: sobe e desce bem mais rápido, vai pro espaço sem foguete e lá em cima acelera até passar de 100 m/s.
// Também é aqui que o buraco negro puxa quem está fora do foguete, em qualquer modo de jogo.
import { world, system, ButtonState, GameMode, InputButton } from "@minecraft/server";
import { ESPACO, astro, astroDaDimensao, v3 } from "./config.js";
import { buracoEm } from "./buraco.js";
import { ALTURA_ESPACO, astroPerto, avisar, bordaDoEspaco, entrarNoAstro, fogueteDe, gravidade, mirando, painel, paraEspaco, turbo } from "./foguete.js";

const TERRA = "minecraft:overworld";
const SAIDA = 345;                    // altura em que o voo sai da Terra (acima do limite de construção)
const NIVEIS = [0.9, 1.6, 2.3, 3];    // blocos por tick segurando subir/descer. O normal do jogo é 0,375
const CARENCIA = 5;                   // toque mais curto que isso continua na velocidade normal, pra construir

const voos = new Map(); // jogador -> estado do voo
const apertado = (p, b) => p.inputInfo.getButtonState(b) === ButtonState.Pressed;
const impulso = (p, v) => { p.clearVelocity(); p.applyImpulse(v); };

/**
 * Velocidade vertical pra impor neste tick (undefined = deixa com o jogo). No toque o jogo não conta direito que o botão
 * está apertado, então quem diz é a velocidade medida: segurando, o jogador anda 0,15 a mais que o pedido; soltando
 * tudo, cai pra 0,375 do pedido; soltando mas ainda andando pra frente, fica igual ao pedido.
 */
function vertical(p, f, vy, andando) {
  if (!f.sentido) {
    const s = Math.abs(vy) > 0.2 && Math.abs(vy) < 0.6 ? Math.sign(vy) : 0;
    f.n = s && s === f.antes ? f.n + 1 : 0;
    f.antes = s;
    if (f.n < CARENCIA) return undefined;
    const botao = s > 0 ? InputButton.Jump : InputButton.Sneak;
    Object.assign(f, { sentido: s, nivel: 0, t: 0, atraso: undefined, parou: 0, igual: 0, n: 0, botao: apertado(p, botao) ? botao : undefined });
    return s * NIVEIS[0];
  }
  f.t++;
  const medido = vy * f.sentido, pedido = NIVEIS[f.nivel];
  let soltou = f.botao !== undefined && !apertado(p, f.botao);
  if (f.atraso === undefined) { // o primeiro impulso ainda não chegou no aparelho
    if (medido > 0.7) f.atraso = f.t; else soltou ||= f.t > 20;
  } else {
    f.parou = medido < (NIVEIS[f.nivel - 1] ?? pedido) * 0.5 ? f.parou + 1 : 0;
    f.igual = andando && f.t > f.atraso + 1 && medido < pedido + 0.07 ? f.igual + 1 : 0;
    soltou ||= f.parou > 1 || f.igual > 2; // mais de um tick, porque a rede às vezes engasga
    if (!f.parou && !f.igual && f.t >= f.atraso + 3 && f.nivel < NIVEIS.length - 1) { f.nivel++; f.t = 0; }
  }
  if (!soltou) return f.sentido * NIVEIS[f.nivel];
  f.sentido = 0;
  return 0; // freia na hora
}

function voar(p, f, voando) {
  const v = p.getVelocity(), l = p.location, dim = p.dimension.id, a = astroDaDimensao(dim), m = p.inputInfo.getMovementVector();
  const meio = v3.mais(l, { x: 0, y: 0.9, z: 0 });
  const puxao = gravidade(f, undefined, [p], meio, v, m.y > 0.5 && (voando || dim === ESPACO) && mirando(p, meio));
  if (puxao || !voando) {
    f.segura = f.sentido = 0;
    if (puxao && puxao !== true) impulso(p, puxao);
    return;
  }
  if (dim === TERRA && l.y > SAIDA) {
    p.setDynamicProperty("horizon:base", { x: l.x, y: l.y, z: l.z }); // pra voltar pro mesmo lugar
    return paraEspaco(undefined, [p], astro("terra"), true);
  }
  if (a && l.y > (a.tipo === "gasoso" ? ALTURA_ESPACO.gas : ALTURA_ESPACO.planeta)) return paraEspaco(undefined, [p], a, true);
  if (dim === TERRA && l.y > 322 && system.currentTick % 10 === 0) avisar([p], "§b▲ Continua subindo que o espaço é logo ali ▲");

  if (dim === ESPACO) {
    const { perto, dist } = astroPerto(meio);
    const volta = dist < 5 ? entrarNoAstro(undefined, [p], perto, true) : bordaDoEspaco([p], l);
    if (volta) { f.segura = f.sentido = 0; return impulso(p, volta); }
    if (dist < 5) return; // já está entrando no planeta
    if (system.currentTick % 5 === 0) painel([p], meio, v);
    const rapido = turbo(f, m.y > 0.5);
    if (rapido) { f.sentido = 0; return impulso(p, v3.vezes(p.getViewDirection(), rapido)); }
  }
  const andando = Math.abs(m.x) + Math.abs(m.y) > 0.1, vy = vertical(p, f, v.y, andando);
  if (vy === undefined) return;
  const freio = andando ? 0.91 : 0.34; // o mesmo atrito que o jogo usa
  impulso(p, { x: v.x * freio, y: vy, z: v.z * freio });
}

export function iniciarVoo() {
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      if (!p.isValid) continue;
      const modo = p.getGameMode(), voando = p.isFlying && modo === GameMode.Creative;
      const puxavel = modo !== GameMode.Spectator && buracoEm(p.dimension.id) && p.getComponent("minecraft:health")?.currentValue > 0;
      if (!(voando || puxavel) || p.getDynamicProperty("horizon:viagem") || fogueteDe(p)) { voos.delete(p.id); continue; }
      let f = voos.get(p.id);
      if (!f) voos.set(p.id, f = { sentido: 0, n: 0 });
      voar(p, f, voando);
    }
  }, 1);
}
