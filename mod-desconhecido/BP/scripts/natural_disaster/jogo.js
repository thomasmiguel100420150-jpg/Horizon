// O Natural Disaster: junta quem quis ir, espera na torre, sorteia o desastre e vê quem sobrevive.
import { system } from "@minecraft/server";
import { ILHA } from "../config.js";
import { escurece, estaVivo, limita, particulas, reclama, som, tenta, titulo } from "../mundo.js";
import * as arena from "./arena.js";
import { Cena, escolhe, sorteia } from "./cena.js";
import { DESASTRES } from "./desastres.js";
import { devolve, guarda, protege } from "./viagem.js";

/**
 * @typedef {import("@minecraft/server").Entity} Entity
 * @typedef {import("@minecraft/server").Player} Player
 * @typedef {import("../personagem.js").Desconhecido} Desconhecido
 * @typedef {import("./arena.js").Acao} Acao
 */

/** O ícone que fica na torre: tocar nele leva de volta pra casa. */
export const SAIDA = "desconhecido:volta";

/** Quantas rodadas o jogador já sobreviveu, guardado nele. */
const VITORIAS = "desconhecido:vitorias";

/** Os nomes das névoas do jogo na tela de cada um. */
const NEVOA_DA_ILHA = "desconhecido_ilha";
const NEVOA_DO_DESASTRE = "desconhecido_desastre";

/**
 * @param {Player} jogador
 * @param {string} nome
 * @param {string} [nevoa] sem ela, só tira a que estava
 */
function poeNevoa(jogador, nome, nevoa) {
  tenta(() => jogador.runCommand(`fog @s remove ${nome}`));
  if (nevoa) tenta(() => jogador.runCommand(`fog @s push ${nevoa} ${nome}`));
}

/**
 * Traz pra casa e arruma a tela de quem saiu do mundo no meio do jogo.
 * @param {Player} jogador
 * @param {boolean} [leva]
 */
export function voltaPraCasa(jogador, leva) {
  poeNevoa(jogador, NEVOA_DO_DESASTRE);
  poeNevoa(jogador, NEVOA_DA_ILHA);
  devolve(jogador, leva);
}

/** Uma pessoa que está na arena. */
export class Participante {
  /** De 0 a 100. É ela que aparece nos corações. */
  vida = 100;
  /** @type {"indo" | "torre" | "ilha"} */
  onde = "indo";
  /** O tick em que se machucou pela última vez. */
  machucado = 0;
  /** O ponto mais alto desde que tirou o pé do chão, pra saber o tamanho da queda. */
  alto = -Infinity;
  /** Contado pelo relógio da cena. */
  proximaPancada = 0;
  /** O jogo nunca mata ninguém, mas um /kill mata. */
  morreu = false;
  /** Enquanto muda de lugar com a tela escura. @type {Acao | undefined} */
  viagem = undefined;

  /** @param {Desconhecido} dele */
  constructor(dele) {
    this.dele = dele;
    this.jogador = dele.jogador;
    this.id = dele.jogador.id;
  }

  /** @param {"torre" | "ilha"} onde @param {number} x @param {number} z */
  poe(onde, x, z) {
    const torre = onde === "torre";
    this.jogador.teleport(arena.em(x, torre ? 19 : 1, z), {
      dimension: arena.dimensao(),
      rotation: { x: torre ? 25 : 0, y: 180 },
    });
    tenta(() => this.jogador.extinguishFire(false));
    this.onde = onde;
    this.vida = 100;
    this.alto = -Infinity;
    this.proximaPancada = 0;
    this.mostraVida();
  }

  /** Os corações de verdade mostram a vida do jogo. Nunca zera, que aí o Minecraft mataria a pessoa. */
  mostraVida() {
    tenta(() => {
      const saude = this.jogador.getComponent("minecraft:health");
      if (!saude) return;
      const coracoes = limita(Math.ceil((saude.effectiveMax * this.vida) / 100), 1, saude.effectiveMax);
      if (saude.currentValue !== coracoes) saude.setCurrentValue(coracoes);
    });
  }
}

export class NaturalDisaster {
  /** @type {Map<string, Participante>} */
  gente = new Map();
  /** A arena está montada e já pode chegar gente. */
  pronta = false;
  /** @type {Acao | undefined} */
  partida = undefined;
  /** O que aparece embaixo na tela, e quando a contagem acaba. */
  relogio = { texto: "", fim: 0 };
  /** @type {string | undefined} */
  nevoa = undefined;
  /** Os próximos desastres, na ordem. @type {string[]} */
  fila = [];
  ultimo = "";
  /** @type {Entity | undefined} */
  saida = undefined;

  /** @param {Player} jogador */
  tem(jogador) {
    return this.gente.has(jogador.id);
  }

  /** Quem está na ilha e ainda não perdeu. */
  vivos() {
    return [...this.gente.values()].filter((p) => p.onde === "ilha" && !p.viagem && p.jogador.isValid);
  }

  /** Quem está na torre e já se apresentou pro Desconhecido. */
  prontos() {
    return [...this.gente.values()].filter((p) => p.onde === "torre" && !p.viagem && p.dele.apresentado);
  }

  // ---------------------------------------------------------------- entrar e sair

  /** O jogador quis ir: escurece a tela, monta a ilha e leva ele. @param {Desconhecido} dele */
  entra(dele) {
    if (this.tem(dele.jogador)) return;
    const p = new Participante(dele);
    p.viagem = this.vai(p);
    this.gente.set(p.id, p);
  }

  /** @param {Participante} p @returns {Acao} */
  *vai(p) {
    const { jogador } = p;
    guarda(jogador);
    tenta(() => jogador.playSound("portal.travel", { volume: 0.25, pitch: 1.3 }));
    for (let i = 0; !this.pronta || i < 40; i++) {
      if (i % 20 === 0) {
        protege(jogador);
        escurece(jogador, i ? 0 : 0.6, 1.8);
        titulo(jogador, "§b§lNATURAL DISASTER", 30, `§fCarregando a ilha${".".repeat(1 + ((i / 20) % 3))}`);
      }
      yield;
    }
    p.poe("torre", sorteia(-3, 3), sorteia(39, 41));
    poeNevoa(jogador, NEVOA_DA_ILHA, "desconhecido:ilha");
    if (this.nevoa) poeNevoa(jogador, NEVOA_DO_DESASTRE, this.nevoa);
    // o tablet precisa de um tempinho pra desenhar a ilha
    escurece(jogador, 0, 2, 1);
    yield* arena.pausa(45);
    jogador.sendMessage("§7Pra voltar pro seu mundo, toca no ícone que está atrás de você ou em §fFalar§7 com o Desconhecido.");
    p.dele.chegouNaIlha();
  }

  /** O jogador pediu pra ir embora. @param {Player} jogador */
  querSair(jogador) {
    const p = this.gente.get(jogador.id);
    if (p && !p.viagem) p.viagem = this.vaiEmbora(p);
  }

  /** @param {Participante} p @returns {Acao} */
  *vaiEmbora(p) {
    p.dele.anuncia("ilha_voltar");
    yield* arena.pausa(24);
    tenta(() => p.jogador.playSound("portal.travel", { volume: 0.25, pitch: 1.6 }));
    escurece(p.jogador, 0.5, 2, 1);
    yield* arena.pausa(12);
    this.tira(p);
  }

  /**
   * @param {Participante} p
   * @param {boolean} leva false se ele já está em outro lugar
   */
  tira(p, leva = true) {
    this.gente.delete(p.id);
    voltaPraCasa(p.jogador, leva);
    p.dele.voltouDaIlha();
  }

  /** O jogador saiu do mundo. A volta fica pra quando ele entrar de novo. @param {string} id */
  sumiu(id) {
    this.gente.delete(id);
  }

  // ---------------------------------------------------------------- a cada tick

  passo() {
    for (const p of [...this.gente.values()]) this.cuida(p);
    if (!this.gente.size) {
      if (this.partida) this.fecha();
      return;
    }
    if (system.currentTick % 20 === 0) this.arrumaArena();
    this.partida ??= this.joga();
    try {
      this.partida.next();
    } catch (erro) {
      // a partida recomeça do zero, com todo mundo na torre
      reclama(erro);
      this.partida = undefined;
      this.pronta = false;
      for (const p of this.vivos()) p.viagem = this.vaiPraTorre(p);
    }
  }

  /** @param {Participante} p */
  cuida(p) {
    const { jogador } = p;
    if (!jogador.isValid) {
      this.gente.delete(p.id);
      return;
    }
    if (p.viagem) {
      try {
        if (p.viagem.next().done) p.viagem = undefined;
      } catch (erro) {
        reclama(erro);
        this.tira(p);
      }
      return;
    }
    if (!estaVivo(jogador)) {
      p.morreu = true;
      return;
    }
    if (!arena.dentro(jogador)) {
      // voou por cima da parede: volta. Em outro canto do mundo: renasceu ou usou um /tp, e já está em casa
      if (arena.doLadoDeFora(jogador)) return p.poe("torre", 0, 40);
      if (p.morreu) this.trazItens(jogador);
      this.tira(p, false);
      return;
    }
    const agora = system.currentTick;
    if (agora % 100 === 0) protege(jogador);
    const { y } = arena.aqui(jogador.location);
    if (p.onde === "torre") {
      if (y < 15) p.poe("torre", 0, 40);
    } else if (arena.noMar(jogador.location)) {
      som(jogador.dimension, "random.splash", jogador.location);
      this.perdeu(p, "§7Você caiu no mar!");
    } else {
      this.olhaQueda(p, y);
    }
    if (agora % 20 === 0 && agora - p.machucado > 60) p.vida = Math.min(100, p.vida + ILHA.cura);
    if (agora % 10 === 0) {
      p.mostraVida();
      this.mostraRelogio(p);
    }
  }

  /** Renasceu em casa: o que caiu dele na ilha vai atrás. @param {Player} jogador */
  trazItens(jogador) {
    tenta(() => {
      const naIlha = { location: arena.em(0, 0, 0), maxDistance: 80, type: "minecraft:item" };
      for (const item of arena.dimensao().getEntities(naIlha)) {
        item.teleport(jogador.location, { dimension: jogador.dimension });
      }
    });
  }

  /**
   * Destroço que cai de mau jeito vira item: some com ele antes que alguém leve pra casa.
   * @param {Entity} entidade
   */
  nasceu(entidade) {
    if (entidade.typeId !== "minecraft:item" || !this.partida || !arena.dentro(entidade)) return;
    const tipo = entidade.getComponent("minecraft:item")?.itemStack.typeId ?? "";
    if (/(_concrete_powder|:ladder)$/.test(tipo)) entidade.remove();
  }

  /** Quem cai de muito alto se machuca. @param {Participante} p @param {number} y */
  olhaQueda(p, y) {
    const { jogador } = p;
    if (!jogador.isOnGround && !jogador.isInWater && !jogador.isClimbing) {
      p.alto = Math.max(p.alto, y);
      return;
    }
    const queda = p.alto - y;
    p.alto = -Infinity;
    if (jogador.isOnGround && queda > 5) this.fere(p, (queda - 3) * 5);
  }

  /** @param {Participante} p */
  mostraRelogio(p) {
    const agora = system.currentTick;
    if (!this.relogio.texto || agora < p.dele.barraAte) return;
    const falta = Math.max(0, Math.ceil((this.relogio.fim - agora) / 20));
    const vivos = this.vivos().length;
    const quantos = this.gente.size > 1 && vivos ? ` §7· §fVivos: ${vivos}` : "";
    tenta(() => p.jogador.onScreenDisplay.setActionBar(`${this.relogio.texto} §f${falta}s${quantos}`));
  }

  /** @param {string} texto @param {number} ticks */
  conta(texto, ticks) {
    this.relogio = { texto, fim: system.currentTick + ticks };
  }

  /** O ícone da saída tem que estar lá, e monstro do jogo não é convidado. */
  arrumaArena() {
    if (!this.pronta) return;
    const dim = arena.dimensao();
    tenta(() => {
      if (!this.saida?.isValid) {
        this.saida = dim.spawnEntity(SAIDA, arena.em(0, 19.6, 46.4));
        this.saida.nameTag = "§lVoltar pro meu mundo";
      }
      const perto = { location: arena.em(0, 5, 0), maxDistance: 80, families: ["monster"] };
      for (const monstro of dim.getEntities(perto)) monstro.remove();
    });
  }

  /** Foi todo mundo embora: apaga a luz. */
  fecha() {
    tenta(() => this.partida?.return());
    this.partida = undefined;
    this.pronta = false;
    this.nevoa = undefined;
    this.relogio.texto = "";
    tenta(() => this.saida?.remove());
    this.saida = undefined;
    arena.desliga();
  }

  // ---------------------------------------------------------------- a partida

  /** @returns {Acao} */
  *joga() {
    if (!(yield* this.prepara())) {
      for (const p of [...this.gente.values()]) {
        p.jogador.sendMessage("§cNão deu pra abrir a ilha agora. Tenta de novo daqui a pouco!");
        this.tira(p);
      }
      return;
    }
    for (;;) {
      yield* this.espera();
      yield* this.rodada(this.sorteia());
    }
  }

  /** @returns {Generator<void, boolean, void>} */
  *prepara() {
    if (!arena.liga()) return false;
    for (let i = 0; !arena.abriu(); i++) {
      if (i > ILHA.paciencia / 5) return false;
      yield* arena.pausa(5);
    }
    yield* arena.monta();
    this.pronta = true;
    return true;
  }

  /** A contagem na torre só anda com alguém que já conheceu o Desconhecido. @returns {Acao} */
  *espera() {
    for (let falta = ILHA.espera; falta > 0; falta--) {
      if (!this.prontos().length) {
        falta = ILHA.espera + 1;
        this.relogio.texto = "";
      } else if (falta === ILHA.espera) {
        this.conta("§eA rodada começa em", falta);
      }
      if (falta === 60) for (const p of this.prontos()) p.dele.anuncia("ilha_comeca");
      if (falta <= 60 && falta % 20 === 0) this.toca("note.pling", 0.7, 1);
      yield;
    }
  }

  sorteia() {
    if (!this.fila.length) {
      this.fila = Object.keys(DESASTRES).sort(() => Math.random() - 0.5);
      if (this.fila[0] === this.ultimo) this.fila.reverse();
    }
    this.ultimo = this.fila.shift() ?? "meteoros";
    return DESASTRES[this.ultimo];
  }

  /** Pra escolher o próximo desastre na mão. @param {string} id */
  escolheProximo(id) {
    if (DESASTRES[id]) this.fila.unshift(id);
  }

  /** @param {import("./desastres.js").Desastre} desastre @returns {Acao} */
  *rodada(desastre) {
    for (const [i, p] of this.prontos().entries()) p.poe("ilha", -4 + ((i * 2) % 6), 11 + Math.floor(i / 3) * 2);
    this.toca("random.levelup", 0.6, 0.8);
    this.conta("§eQual vai ser o desastre?", ILHA.suspense);
    yield* arena.pausa(ILHA.suspense);

    const cena = new Cena(this, ILHA.desastre);
    try {
      this.anuncia(desastre);
      cena.comeca(desastre.acontece(cena));
      for (let i = 0; i < ILHA.desastre && this.vivos().length; i++) {
        cena.passo();
        yield;
      }
    } finally {
      cena.encerra();
      this.mudaNevoa(undefined);
    }

    this.conta("§eVoltando pra torre", ILHA.festa);
    for (const p of this.vivos()) this.ganhou(p);
    yield* arena.pausa(this.vivos().length ? ILHA.festa : 40);
    for (const p of this.vivos()) p.viagem = this.vaiPraTorre(p);
    while ([...this.gente.values()].some((p) => p.onde === "ilha")) yield;
    this.conta("§eA ilha está sendo refeita", 80);
    yield* arena.limpa();
    arena.fazIlha();
    yield* arena.pausa(60);
  }

  /** @param {import("./desastres.js").Desastre} desastre */
  anuncia({ nome, dica, fala, nevoa }) {
    this.conta(nome, ILHA.desastre);
    this.mudaNevoa(nevoa);
    this.toca("raid.horn", 1, 1);
    for (const { jogador, dele } of this.gente.values()) {
      titulo(jogador, `§l${nome}`, 50, dica);
      dele.anuncia(fala);
    }
  }

  /** @param {string | undefined} nevoa */
  mudaNevoa(nevoa) {
    this.nevoa = nevoa;
    for (const { jogador } of this.gente.values()) if (jogador.isValid) poeNevoa(jogador, NEVOA_DO_DESASTRE, nevoa);
  }

  /** Um som na tela de todo mundo. @param {string} nome @param {number} volume @param {number} tom */
  toca(nome, volume, tom) {
    for (const { jogador } of this.gente.values()) tenta(() => jogador.playSound(nome, { volume, pitch: tom }));
  }

  // ---------------------------------------------------------------- vida

  /** @param {Participante} p @param {number} quanto de 0 a 100 */
  fere(p, quanto) {
    if (p.onde !== "ilha" || p.viagem || quanto <= 0) return;
    p.vida -= quanto;
    p.machucado = system.currentTick;
    tenta(() => p.jogador.playSound("game.player.hurt"));
    p.mostraVida();
    if (p.vida <= 0) this.perdeu(p, "§7Fica olhando daqui e espera a próxima!");
  }

  /** @param {Participante} p @param {string} motivo */
  perdeu(p, motivo) {
    titulo(p.jogador, "§c§lVOCÊ PERDEU", 40, motivo);
    p.viagem = this.vaiPraTorre(p, escolhe(["ilha_perdeu_1", "ilha_perdeu_2"]));
  }

  /** @param {Participante} p */
  ganhou(p) {
    const { jogador, dele } = p;
    const antes = jogador.getDynamicProperty(VITORIAS);
    const vitorias = (typeof antes === "number" ? antes : 0) + 1;
    jogador.setDynamicProperty(VITORIAS, vitorias);
    titulo(jogador, "§a§lVOCÊ SOBREVIVEU!", 50, `§fVitórias: ${vitorias}`);
    tenta(() => jogador.playSound("random.totem", { volume: 0.5, pitch: 1.2 }));
    particulas(jogador.dimension, "minecraft:totem_manual", jogador.location, 25, 1);
    dele.anuncia(escolhe(["ilha_ganhou_1", "ilha_ganhou_2"]));
  }

  /**
   * @param {Participante} p
   * @param {import("../voz.js").Fala} [fala] o que o Desconhecido diz quando chega lá
   * @returns {Acao}
   */
  *vaiPraTorre(p, fala) {
    escurece(p.jogador, 0.25, 0.6, 0.6);
    yield* arena.pausa(8);
    p.poe("torre", sorteia(-3, 3), sorteia(39, 41));
    yield* arena.pausa(20);
    if (fala) p.dele.anuncia(fala);
  }
}
