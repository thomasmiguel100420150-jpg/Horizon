// A caçada do monstro: mais rápido que o jogador, não fica preso e sempre acha.
import { Difficulty, EntityDamageCause, GameMode, world } from "@minecraft/server";
import { MONSTRO } from "./config.js";
import { distancia, distanciaPlana, estaVivo, limita, lugarPerto, particulas, som, tenta } from "./mundo.js";
import { dentro } from "./natural_disaster/arena.js";

/**
 * @typedef {import("@minecraft/server").Entity} Entity
 * @typedef {import("@minecraft/server").Player} Player
 * @typedef {import("@minecraft/server").Vector3} Vector3
 */

/** Só quem tem essa etiqueta é atacado (ver o grupo "caca" em entities/desconhecido.json). */
export const ALVO = "desconhecido_alvo";

const POR_TICK = 1 / 20;

/** Dessa distância pra menos ele já consegue bater no jogador. */
const ALCANCE = 1.9;

/**
 * No criativo, no pacífico e na ilha o monstro não consegue machucar: ali ele pega no susto.
 * @param {Player} jogador
 */
const naoMachuca = (jogador) =>
  jogador.getGameMode() === GameMode.Creative || world.getDifficulty() === Difficulty.Peaceful || dentro(jogador);

export class Perseguicao {
  ticks = 0;
  /** Quantas vezes seguidas ele estava sumido, travado, dando voltas, embaixo ou grudado no jogador. */
  sumido = 0;
  preso = 0;
  enrolado = 0;
  embaixo = 0;
  colado = 0;
  parado = 0;
  /** O mais perto que ele já chegou desde a última vez que encostou no jogador. */
  recorde = Infinity;
  /** Ticks que ainda faltam indo em linha reta, porque o cérebro dele não achou caminho. */
  guiado = 0;
  /** O empurrão a mais por tick e o quanto cada um andou no último tick. */
  reforco = 0;
  andou = 0;
  ritmoDoAlvo = 0;
  ultimoGolpe = 0;
  ultimaVolta = -100;
  proximaFala = 100;
  proximaBatida = 0;

  /**
   * @param {import("./personagem.js").Desconhecido} dono
   * @param {Player} alvo
   */
  constructor(dono, alvo) {
    this.dono = dono;
    this.alvo = alvo;
    /** Onde o jogador e o monstro estavam no último tick, e o monstro na última conferida se travou. */
    this.la = this.aqui = this.marca = alvo.location;
    this.susto = false;
    this.solta();
  }

  /** Liga o cérebro do monstro do jeito que funciona com esse alvo. */
  solta() {
    const { dono, alvo } = this;
    this.susto = naoMachuca(alvo);
    this.la = this.aqui = this.marca = alvo.location;
    if (dono.npc?.isValid) this.aqui = this.marca = dono.npc.location;
    if (this.susto) {
      // ninguém consegue atacar jogador no criativo, então ele "segue o dono" até alcançar
      dono.doma(alvo);
      dono.evento("desconhecido:persegue_dono");
    } else {
      dono.evento("desconhecido:caca");
    }
  }

  /** Roda a cada tick enquanto ele é monstro. */
  passo() {
    const { dono, alvo } = this;
    if (!alvo.isValid || alvo.getGameMode() === GameMode.Spectator) return dono.desiste();
    if (!estaVivo(alvo)) return dono.pegou();
    this.ticks++;
    if (this.ticks % 20 === 1) {
      tenta(() => alvo.addTag(ALVO));
      if (naoMachuca(alvo) !== this.susto) return this.recomeca();
    }

    const { npc } = dono;
    if (!npc?.isValid || npc.dimension.id !== alvo.dimension.id) {
      if (++this.sumido % 10 === 0) this.recomeca();
      return;
    }
    this.sumido = 0;

    const antes = this.aqui;
    const alvoAntes = this.la;
    const aqui = (this.aqui = npc.location);
    const la = (this.la = alvo.location);
    const longe = distanciaPlana(aqui, la);
    const altura = la.y - aqui.y;
    this.ritmoDoAlvo += (Math.min(distanciaPlana(la, alvoAntes), 1.5) - this.ritmoDoAlvo) * 0.2;

    if (longe > MONSTRO.longe) return this.apareceNaFrente(npc);
    this.acelera(npc, aqui, antes, la, longe);
    if (this.ticks % 10 === 0) this.destrava(npc, aqui, la, longe, altura);
    this.assombra(npc, longe);
    this.ataca(npc, aqui, la, longe, altura);
  }

  /**
   * Empurra ele até ficar mais rápido que o jogador, não importa como o jogador fuja.
   * @param {Entity} npc
   * @param {Vector3} aqui
   * @param {Vector3} antes
   * @param {Vector3} la
   * @param {number} longe
   */
  acelera(npc, aqui, antes, la, longe) {
    this.andou = distanciaPlana(aqui, antes);
    this.parado = this.andou < 0.04 && longe > ALCANCE ? this.parado + 1 : 0;
    if (this.parado > 12) this.guiado = 100;
    if (longe < 1 || !(npc.isOnGround || npc.isInWater)) {
      this.reforco = 0;
      return;
    }

    // o normal é empurrar pra onde ele já vai, que é o caminho que o jogo achou
    let direcao = { x: (aqui.x - antes.x) / this.andou, z: (aqui.z - antes.z) / this.andou };
    if (this.guiado > 0) {
      this.guiado--;
      direcao = { x: (la.x - aqui.x) / longe, z: (la.z - aqui.z) / longe };
      npc.setRotation({ x: 0, y: (Math.atan2(-direcao.x, direcao.z) * 180) / Math.PI });
    } else if (this.andou < 0.04) {
      this.reforco = 0;
      return;
    }

    const pressa = limita(
      this.ritmoDoAlvo * MONSTRO.vantagem,
      MONSTRO.velocidadeMinima * POR_TICK,
      MONSTRO.velocidadeMaxima * POR_TICK,
    );
    // chegando perto ele iguala a velocidade do jogador, pra não passar direto
    const meta = Math.min(pressa, this.ritmoDoAlvo + (longe - 0.8) * 0.3);
    this.reforco = limita(this.reforco + (this.andou < meta ? 0.03 : -0.05), 0, 0.5);
    if (this.reforco === 0) return;
    npc.applyImpulse({ x: direcao.x * this.reforco, y: 0, z: direcao.z * this.reforco });
  }

  /**
   * Se travou num canto ele pula; se não adiantar ou ficar dando voltas, aparece na frente do jogador.
   * @param {Entity} npc
   * @param {Vector3} aqui
   * @param {Vector3} la
   * @param {number} longe
   * @param {number} altura
   */
  destrava(npc, aqui, la, longe, altura) {
    const andou = distanciaPlana(aqui, this.marca);
    this.marca = aqui;
    this.preso = longe > ALCANCE && andou < 0.6 ? this.preso + 1 : 0;
    this.embaixo = longe < 8 && altura > 2.2 && altura < 14 ? this.embaixo + 1 : 0;
    if (longe > ALCANCE && longe > this.recorde - 0.5) {
      this.enrolado++;
    } else {
      this.enrolado = 0;
      this.recorde = longe > ALCANCE ? longe : Infinity;
    }
    if (this.preso >= 6 || this.enrolado >= 12) {
      this.apareceNaFrente(npc);
    } else if (npc.isOnGround && this.embaixo >= 3) {
      // jogador em cima de uma torre ou voando: pula até lá
      this.pula(npc, aqui, la, longe, altura + 1.2, 1);
    } else if (this.preso >= 2) {
      this.guiado = 0;
      this.pula(npc, aqui, la, longe, 1.3, 2);
    }
  }

  /**
   * Chega no jogador na subida (tempos = 1) ou só quando cair de volta no chão (tempos = 2).
   * @param {Entity} npc
   * @param {Vector3} aqui
   * @param {Vector3} la
   * @param {number} longe
   * @param {number} altura
   * @param {1 | 2} tempos
   */
  pula(npc, aqui, la, longe, altura, tempos) {
    const subida = 1.12 * Math.sqrt(2 * 0.08 * altura);
    const ticks = (subida / 0.08) * tempos;
    // no ar ele perde 9% da velocidade por tick: compensa pra cair em cima do jogador
    const frente = (Math.min(longe, 7) * 0.09) / (1 - 0.91 ** ticks);
    npc.clearVelocity();
    npc.applyImpulse({
      x: ((la.x - aqui.x) / Math.max(longe, 0.1)) * frente,
      y: subida,
      z: ((la.z - aqui.z) / Math.max(longe, 0.1)) * frente,
    });
  }

  /**
   * Some numa fumaça e volta na frente do jogador.
   * @param {Entity} npc
   */
  apareceNaFrente(npc) {
    const { dono, alvo } = this;
    if (this.ticks - this.ultimaVolta < 60) return;
    const lugar = lugarPerto(alvo, 8) ?? lugarPerto(alvo, 3) ?? lugarPerto(alvo, 1.2);
    if (!lugar) return;
    this.ultimaVolta = this.ticks;
    this.preso = this.enrolado = 0;
    this.recorde = Infinity;
    particulas(npc.dimension, "desconhecido:fumaca", npc.location);
    npc.teleport(lugar, { facingLocation: alvo.location });
    this.aqui = this.marca = lugar;
    particulas(npc.dimension, "desconhecido:fumaca", lugar);
    som(npc.dimension, "mob.endermen.portal", lugar, 1, 0.5);
    dono.fala("monstro_vendo", 3);
  }

  /** Faz outro corpo perto do jogador: serve pra quando ele some, muda de mundo ou o modo de jogo muda. */
  recomeca() {
    const { dono, alvo } = this;
    const { npc } = dono;
    const perto = npc?.isValid && npc.dimension.id === alvo.dimension.id;
    const lugar = perto ? npc.location : lugarPerto(alvo, 8) ?? lugarPerto(alvo, 3) ?? lugarPerto(alvo, 1.2);
    if (!lugar) return;
    const vida = npc?.isValid ? npc.getComponent("minecraft:health")?.currentValue : undefined;
    if (!dono.cria(lugar, alvo.dimension, true)) return;
    if (vida) tenta(() => dono.npc?.getComponent("minecraft:health")?.setCurrentValue(vida));
    dono.gesto("nenhum", 0);
    this.solta();
  }

  /**
   * Coração batendo, passos pesados e provocações enquanto ele corre atrás.
   * @param {Entity} npc
   * @param {number} longe
   */
  assombra(npc, longe) {
    const { alvo, dono, ticks } = this;
    if (ticks >= this.proximaBatida) {
      this.proximaBatida = ticks + limita(Math.round(longe * 1.6), 8, 40);
      tenta(() => alvo.playSound("mob.warden.heartbeat", { volume: limita(1.4 - longe / 30, 0.3, 1.2) }));
    }
    if (ticks % 6 === 0 && npc.isOnGround && this.andou > 0.1) {
      som(npc.dimension, "mob.ravager.step", this.aqui, 1, 0.7);
    }
    if (ticks % 5 === 0) particulas(npc.dimension, "desconhecido:sombra", this.aqui);
    if (ticks >= this.proximaFala) {
      this.proximaFala = ticks + 160 + Math.floor(Math.random() * 80);
      dono.fala(alvo.isSprinting || Math.random() < 0.4 ? "monstro_rapido" : "monstro_corre", 3);
    }
  }

  /**
   * @param {Entity} npc
   * @param {Vector3} aqui
   * @param {Vector3} la
   * @param {number} longe
   * @param {number} altura
   */
  ataca(npc, aqui, la, longe, altura) {
    if (this.susto) {
      if (distancia(aqui, la) < 2.6) this.dono.assusta(this.alvo);
      return;
    }
    // o ataque é do próprio jogo; isso aqui só garante o golpe se ele encostar e nada acontecer
    this.colado = longe < ALCANCE && Math.abs(altura) < 2.6 ? this.colado + 1 : 0;
    const demora = npc.isOnGround ? 30 : 3;
    if (this.colado < demora || this.ticks - this.ultimoGolpe < 30) return;
    const acertou = this.alvo.applyDamage(MONSTRO.dano, {
      cause: EntityDamageCause.entityAttack,
      damagingEntity: npc,
    });
    if (acertou) this.golpeou();
  }

  /** Chamado quando ele acerta o jogador. */
  golpeou() {
    this.ultimoGolpe = this.ticks;
    this.dono.gesto("atacar", 11);
  }

  para() {
    tenta(() => this.alvo.removeTag(ALVO));
  }
}
