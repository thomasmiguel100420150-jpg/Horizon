// O Desconhecido: cada jogador tem o seu, com nome, raiva e humor próprios.
import { system } from "@minecraft/server";
import { AVISOS, MONSTRO, NPC, RAIVA } from "./config.js";
import { Entrada } from "./entrada.js";
import * as janelas from "./janelas.js";
import { distancia, estaVivo, lugarPerto, particulas, som, tenta, titulo, tremeTela } from "./mundo.js";
import { dentro, noMar } from "./natural_disaster/arena.js";
import { Perseguicao } from "./perseguicao.js";
import { assunto, ehCriador, semCores, tiraNome } from "./textos.js";
import { Voz } from "./voz.js";

/**
 * @typedef {import("@minecraft/server").Entity} Entity
 * @typedef {import("@minecraft/server").Player} Player
 * @typedef {import("@minecraft/server").Vector3} Vector3
 * @typedef {import("./voz.js").Fala} Fala
 * @typedef {"bater" | "trolar" | "feio"} Motivo
 */

export const TIPO = "desconhecido:desconhecido";

/** Os corpos que estão valendo agora. Qualquer outro que aparecer no mundo é sobra. @type {Set<string>} */
export const corpos = new Set();

/** O que ele responde quando o irritam, em ordem. @type {Record<Motivo, Fala[]>} */
const RECLAMA = {
  bater: ["bater_1", "bater_2", "bater_3"],
  trolar: ["trolar_1", "trolar_2", "trolar_3"],
  feio: ["feio_1", "feio_2", "feio_3"],
};

/** @type {Record<Motivo, Fala>} */
const RECLAMA_COM_CRIADOR = { bater: "criador_bater", trolar: "criador_trolar", feio: "criador_feio" };

/** Quem manda no que ele fala: a fala mais importante corta a menos importante. */
const PANCADA = 0;
const AVISO = 2;
const RESPOSTA = 3;
const APRESENTACAO = 5;
const VIRADA = 9;

/** Onde fica guardado, no jogador, o nome que ele disse da última vez nesse mundo. */
const NOME_GUARDADO = "desconhecido:nome";

/** Quanto tempo ele leva se transformando. */
const TRANSFORMACAO = 72;

export class Desconhecido {
  voz = new Voz();
  /** @type {Entity | undefined} */
  npc = undefined;
  /** @type {string | undefined} */
  nome = undefined;
  criador = false;
  raiva = 0;
  /**
   * entrada → apresentacao → livre → transformando → monstro → pegou ou derrotado → livre
   * Quem toca no ícone passa por "viajando" e a apresentação acontece na ilha.
   * @type {"entrada" | "viajando" | "apresentacao" | "livre" | "transformando" | "monstro" | "pegou" | "derrotado"}
   */
  fase = "entrada";
  /** Muda junto com a fase: é o que cancela o que estava combinado pra depois. */
  etapa = 0;
  ticks = 0;
  sumido = 0;
  /** Quantas vezes fecharam a pergunta do nome sem responder, e se ela está aberta agora. */
  perguntas = 0;
  perguntando = false;
  conversas = 0;
  irritadas = { bater: 0, trolar: 0, feio: 0 };
  ultima = { bater: -100, trolar: -100, toque: -100 };
  ocupado = false;
  deveDesculpa = false;
  gestos = 0;
  /** Até que tick a barrinha de raiva fica na tela do jogador. */
  barraAte = 0;
  /** Quem vai ser caçado. @type {Player | undefined} */
  alvo = undefined;
  /** @type {Perseguicao | undefined} */
  cacada = undefined;

  /**
   * @param {Player} jogador
   * @param {Map<string, Desconhecido>} todos o Desconhecido de cada jogador, pelo id do jogador
   * @param {import("./natural_disaster/jogo.js").NaturalDisaster} ilha
   */
  constructor(jogador, todos, ilha) {
    this.jogador = jogador;
    this.todos = todos;
    this.ilha = ilha;
    this.entrada = new Entrada(jogador);
    // o criador continua sendo o criador mesmo se fechar a pergunta sem responder
    this.criador = ehCriador(this.nomeDeAntes() ?? "");
  }

  /** Roda a cada tick. */
  passo() {
    this.ticks++;
    if (this.npc?.isValid) this.voz.passo(this.npc);
    if (this.fase === "entrada") {
      const fim = this.entrada.passo();
      if (fim === "tocou") this.vaiPraIlha();
      else if (fim === "sumiu") this.aparece();
    } else if (this.fase === "transformando") {
      this.tremeDeRaiva();
    } else if (this.fase === "monstro") {
      this.cacada?.passo();
    } else if (this.ticks % 10 === 0) {
      this.acompanha();
    }
  }

  // ---------------------------------------------------------------- o corpo dele

  /** @param {Desconhecido["fase"]} fase */
  muda(fase) {
    this.fase = fase;
    this.etapa++;
  }

  /**
   * Faz uma coisa daqui a pouco, se até lá a fase não mudar.
   * @param {number} ticks
   * @param {() => void} acao
   */
  daquiA(ticks, acao) {
    const { etapa } = this;
    system.runTimeout(() => {
      if (etapa === this.etapa && this.jogador.isValid) acao();
    }, ticks);
  }

  /**
   * Põe um corpo novo no mundo no lugar do antigo.
   * @param {Vector3} lugar
   */
  cria(lugar, dimensao = this.jogador.dimension, monstro = false) {
    this.tira();
    const evento = monstro ? { spawnEvent: "desconhecido:nasce_monstro" } : undefined;
    const npc = tenta(() => dimensao.spawnEntity(TIPO, lugar, evento));
    if (!npc) return false;
    corpos.add(npc.id);
    this.npc = npc;
    this.sumido = 0;
    tenta(() => npc.teleport(lugar, { facingLocation: this.jogador.getHeadLocation() }));
    this.mostraRaiva();
    this.gesto(monstro ? "rugir" : "surgir", monstro ? 44 : 16);
    return true;
  }

  tira() {
    const { npc } = this;
    this.voz.cala(npc);
    this.npc = undefined;
    if (!npc) return;
    corpos.delete(npc.id);
    tenta(() => npc.remove());
  }

  /** @param {string} nome */
  evento(nome) {
    tenta(() => this.npc?.triggerEvent(nome));
  }

  /**
   * @param {"nenhum" | "surgir" | "acenar" | "reverencia" | "transformar" | "rugir" | "atacar"} nome
   * @param {number} ticks
   */
  gesto(nome, ticks) {
    const vez = ++this.gestos;
    tenta(() => this.npc?.setProperty("desconhecido:gesto", nome));
    if (nome === "nenhum") return;
    system.runTimeout(() => {
      if (vez === this.gestos) this.gesto("nenhum", 0);
    }, ticks);
  }

  /**
   * @param {Fala} id
   * @param {number} importancia
   * @returns quantos ticks a fala dura
   */
  fala(id, importancia) {
    return this.npc?.isValid ? this.voz.fala(this.npc, id, importancia) : 0;
  }

  /**
   * Diz pro jogo de quem ele é, que é quem ele vai seguir.
   * @param {Player} jogador
   */
  doma(jogador) {
    tenta(() => this.npc?.getComponent("minecraft:tameable")?.tame(jogador));
    this.evento("desconhecido:domado");
  }

  /** Deixa ele andar por aí seguindo o jogador. */
  solta() {
    this.doma(this.jogador);
    this.evento("desconhecido:solta");
  }

  /** Não deixa o jogador perder ele de vista. */
  acompanha() {
    const { jogador, npc } = this;
    if (this.fase !== "livre" && this.fase !== "apresentacao") return;
    if (!estaVivo(jogador)) return;
    if (!npc?.isValid) {
      if (++this.sumido < 4) return;
      const lugar = lugarPerto(jogador, 3);
      if (lugar && this.cria(lugar) && this.fase === "livre") this.solta();
      return;
    }
    this.sumido = 0;
    const caiu = dentro(npc) && noMar(npc.location);
    if (caiu || npc.dimension.id !== jogador.dimension.id || distancia(npc.location, jogador.location) > NPC.longe) {
      this.vemPraPerto();
    }
  }

  vemPraPerto() {
    const { jogador, npc } = this;
    const lugar = lugarPerto(jogador, 4, 150);
    if (!lugar) return;
    tenta(() => npc?.teleport(lugar, { dimension: jogador.dimension, facingLocation: jogador.getHeadLocation() }));
  }

  // ---------------------------------------------------------------- a apresentação

  /** O ícone explodiu: ele aparece ali, acena, se apresenta e pergunta o nome. */
  aparece() {
    this.muda("apresentacao");
    this.cria(lugarPerto(this.jogador, 3) ?? this.jogador.location);
    this.daquiA(20, () => {
      this.gesto("acenar", 48);
      const dura = this.fala("ola", APRESENTACAO);
      this.daquiA(dura + 5, () => this.perguntaNome());
    });
  }

  nomeDeAntes() {
    const guardado = this.jogador.getDynamicProperty(NOME_GUARDADO);
    return typeof guardado === "string" ? guardado : undefined;
  }

  async perguntaNome() {
    if (this.perguntando || this.nome) return;
    const { etapa, jogador } = this;
    this.perguntando = true;
    const resposta = await janelas.perguntaNome(jogador, this.nomeDeAntes());
    this.perguntando = false;
    if (etapa !== this.etapa || !jogador.isValid) return;
    if (resposta && assunto(resposta) !== "nada") this.ouveNome(resposta);
    else this.semResposta();
  }

  /**
   * Vale qualquer resposta como nome, menos ofensa.
   * @param {string} resposta
   */
  ouveNome(resposta) {
    this.repete(this.jogador, resposta);
    const tipo = assunto(resposta);
    if (tipo === "feio" || tipo === "xingo") {
      this.ficaLivre();
      this.provoca(this.jogador, tipo === "feio" ? "feio" : "trolar");
    } else {
      this.conhece(resposta);
    }
  }

  /** Fechou a janela sem responder: ele cobra e pergunta mais uma vez. Depois dá pra dizer no menu. */
  semResposta() {
    const dura = this.fala("sem_nome", APRESENTACAO);
    this.perguntas++;
    if (this.perguntas < 2) this.daquiA(dura + 80, () => this.perguntaNome());
    else this.daquiA(dura, () => this.ficaLivre());
  }

  /** @param {string} resposta */
  conhece(resposta) {
    this.nome = tiraNome(resposta) || semCores(resposta);
    this.criador = ehCriador(resposta);
    this.jogador.setDynamicProperty(NOME_GUARDADO, this.nome);
    const dura = this.fala(this.criador ? "thomas" : "nome_lindo", APRESENTACAO);
    if (this.criador) this.gesto("reverencia", 52);
    this.coracoes();
    this.daquiA(Math.max(dura, 20), () => this.ficaLivre());
  }

  ficaLivre() {
    const primeira = this.fase === "apresentacao";
    this.muda("livre");
    this.solta();
    if (primeira) {
      this.jogador.sendMessage("§7Chega perto dele e toca em §fFalar§7 pra conversar, trolar ou chamar de feio.");
      if (this.ilha.tem(this.jogador)) this.daquiA(12, () => this.boasVindas());
    }
  }

  // ---------------------------------------------------------------- o Natural Disaster

  /** Se já se apresentou: antes disso ninguém é mandado pra ilha. */
  get apresentado() {
    return !["entrada", "viajando", "apresentacao"].includes(this.fase);
  }

  /** O jogador quer ir pro Natural Disaster, e ele vai junto. */
  vaiPraIlha() {
    if (this.fase === "entrada") {
      this.entrada.tira();
      this.muda("viajando");
      this.ilha.entra(this);
    } else if (this.fase === "livre") {
      const dura = this.fala("ilha_vamos", APRESENTACAO);
      this.daquiA(dura + 4, () => this.ilha.entra(this));
    }
  }

  chegouNaIlha() {
    if (this.fase === "viajando") {
      this.aparece();
    } else {
      this.vemPraPerto();
      this.daquiA(15, () => this.boasVindas());
    }
  }

  boasVindas() {
    this.anuncia(this.criador ? "ilha_criador" : "ilha_chegou");
  }

  /** Voltaram pra casa. Se os dois ainda não se conheciam, é a hora. */
  voltouDaIlha() {
    if (this.fase === "viajando") this.daquiA(30, () => this.aparece());
  }

  /**
   * Fala só pro jogador dele: na ilha tem um Desconhecido pra cada pessoa, e não é pra virar coral.
   * @param {Fala} id
   */
  anuncia(id) {
    if (this.fase === "livre" && this.npc?.isValid) this.voz.fala(this.npc, id, APRESENTACAO, [this.jogador]);
  }

  // ---------------------------------------------------------------- a conversa

  /**
   * Alguém tocou nele.
   * @param {Player} quem
   */
  async toque(quem) {
    if (this.fase === "apresentacao" && this.perguntas > 0 && quem.id === this.jogador.id) {
      this.perguntaNome();
      return;
    }
    if (this.fase !== "livre" || this.ocupado || system.currentTick - this.ultima.toque < 10) return;
    this.ocupado = true;
    this.evento("desconhecido:segura");
    try {
      await this.atende(quem);
    } finally {
      this.ocupado = false;
      this.ultima.toque = system.currentTick;
      if (this.fase === "livre") this.evento("desconhecido:solta");
    }
  }

  /** @param {Player} quem */
  async atende(quem) {
    const dono = quem.id === this.jogador.id;
    const nome = dono ? this.nome : quem.name;
    const escolha = await janelas.menu(quem, this.raiva, nome, this.ilha.tem(quem));
    if (escolha === "feio") {
      this.repete(quem, "Você é feio!");
      this.provoca(quem, "feio");
    } else if (escolha === "trolar") {
      const trolagem = await janelas.escolheTrolagem(quem);
      if (trolagem) this.trola(quem, trolagem);
    } else if (escolha === "falar") {
      const frase = await janelas.conversa(quem);
      if (frase) this.responde(quem, frase);
    } else if (escolha === "ilha") {
      this.todos.get(quem.id)?.vaiPraIlha();
    } else if (escolha === "volta") {
      this.ilha.querSair(quem);
    } else if (escolha === "nome") {
      const resposta = await janelas.perguntaNome(quem, this.nomeDeAntes());
      if (resposta && assunto(resposta) !== "nada" && this.fase === "livre") this.ouveNome(resposta);
    }
  }

  /**
   * Mostra no chat o que o jogador falou pra ele.
   * @param {Player} quem
   * @param {string} frase
   */
  repete(quem, frase) {
    const texto = `<${quem.name}> ${semCores(frase)}`;
    tenta(() => {
      const { dimension, location } = quem;
      for (const perto of dimension.getPlayers({ location, maxDistance: NPC.alcanceVoz })) perto.sendMessage(texto);
    });
  }

  /**
   * @param {Player} quem
   * @param {string} frase
   */
  responde(quem, frase) {
    if (this.fase !== "livre") return;
    this.repete(quem, frase);
    switch (assunto(frase)) {
      case "feio":
        this.provoca(quem, "feio");
        break;
      case "xingo":
        this.provoca(quem, "trolar");
        break;
      case "nome":
        if (quem.id === this.jogador.id) this.conhece(frase);
        else this.fala("nome_lindo", RESPOSTA);
        break;
      case "desculpa":
        this.raiva = Math.max(0, this.raiva + RAIVA.desculpa);
        this.mostraRaiva(quem);
        this.fala("conversa_desculpa", RESPOSTA);
        break;
      case "elogio":
        this.coracoes();
        this.fala("conversa_elogio", RESPOSTA);
        break;
      case "quem":
        this.fala("conversa_quem", RESPOSTA);
        break;
      case "oi":
        this.fala("conversa_oi", RESPOSTA);
        break;
      default:
        this.fala(this.conversas++ % 2 ? "conversa_serio" : "conversa_entendi", RESPOSTA);
    }
  }

  coracoes() {
    if (!this.npc?.isValid) return;
    particulas(this.npc.dimension, "minecraft:heart_particle", this.npc.getHeadLocation(), 6, 0.6);
  }

  // ---------------------------------------------------------------- a raiva

  /** @param {Player} quem */
  ehCriador(quem) {
    return this.todos.get(quem.id)?.criador === true;
  }

  /**
   * Levou uma pancada.
   * @param {Player} quem
   */
  bateu(quem) {
    if (system.currentTick - this.ultima.bater < 8) return;
    this.ultima.bater = system.currentTick;
    this.provoca(quem, "bater");
  }

  /**
   * Levou uma trolagem de verdade: bola de neve, balde, TNT...
   * @param {Player} quem
   */
  trolou(quem) {
    if (system.currentTick - this.ultima.trolar < 20) return;
    this.ultima.trolar = system.currentTick;
    this.provoca(quem, "trolar");
  }

  /**
   * As trolagens do menu.
   * @param {Player} quem
   * @param {string} qual
   */
  trola(quem, qual) {
    if (this.fase !== "livre" || !this.npc?.isValid) return;
    const { npc } = this;
    const { dimension } = npc;
    const cabeca = npc.getHeadLocation();
    const susto = () => tenta(() => npc.applyImpulse({ x: 0, y: 0.38, z: 0 }));
    if (qual === "torta") {
      particulas(dimension, "minecraft:egg_destroy_emitter", cabeca, 3, 0.2);
      som(dimension, "mob.slime.big", cabeca, 1, 1.3);
    } else if (qual === "agua") {
      particulas(dimension, "minecraft:water_splash_particle_manual", cabeca, 40, 0.5);
      som(dimension, "random.splash", cabeca, 1, 1);
      susto();
    } else if (qual === "chifre") {
      const { x, z } = quem.location;
      const longe = Math.max(Math.hypot(x - cabeca.x, z - cabeca.z), 0.5);
      tenta(() => npc.applyImpulse({ x: ((x - cabeca.x) / longe) * 0.4, y: 0.2, z: ((z - cabeca.z) / longe) * 0.4 }));
      som(dimension, "random.pop", cabeca, 1, 0.6);
    } else if (qual === "creeper") {
      som(dimension, "random.fuse", cabeca, 1, 1);
      this.daquiA(26, () => {
        particulas(dimension, "minecraft:large_explosion", cabeca);
        som(dimension, "random.explode", cabeca, 1, 1.2);
        susto();
        this.provoca(quem, "trolar");
      });
      return;
    }
    this.provoca(quem, "trolar");
  }

  /**
   * Sobe a raiva e reclama. Com 100% vira monstro, menos com o criador.
   * @param {Player} quem
   * @param {Motivo} motivo
   */
  provoca(quem, motivo) {
    if ((this.fase !== "livre" && this.fase !== "apresentacao") || !this.npc?.isValid) return;
    const criador = this.ehCriador(quem);
    const antes = this.raiva;
    this.raiva = Math.min(100, antes + RAIVA[motivo]);
    this.mostraRaiva(quem);
    if (this.raiva >= 100) {
      if (criador) this.perdoa(quem);
      else this.transforma(quem);
      return;
    }
    const cabeca = this.npc.getHeadLocation();
    particulas(this.npc.dimension, "minecraft:villager_angry", cabeca, 1 + Math.ceil(RAIVA[motivo] / 10), 0.5);
    const importancia = motivo === "bater" ? PANCADA : RESPOSTA;
    if (criador) {
      this.fala(RECLAMA_COM_CRIADOR[motivo], importancia);
      return;
    }
    const falas = RECLAMA[motivo];
    if (this.fala(falas[this.irritadas[motivo] % falas.length], importancia)) this.irritadas[motivo]++;
    const aviso = AVISOS.find((um) => antes < um.raiva && this.raiva >= um.raiva);
    if (aviso) this.voz.falaDepois(this.npc, aviso.fala, AVISO);
  }

  /**
   * Atualiza a cara dele, o nome em cima da cabeça e a barrinha de quem provocou.
   * @param {Player} [quem]
   */
  mostraRaiva(quem) {
    const { npc, raiva } = this;
    tenta(() => {
      if (!npc) return;
      npc.setProperty("desconhecido:raiva", raiva);
      npc.nameTag = this.fase === "monstro" ? "" : raiva > 0 ? `Desconhecido\n§cRaiva: ${raiva}%` : "Desconhecido";
    });
    if (!quem) return;
    tenta(() => quem.onScreenDisplay.setActionBar(janelas.barraDeRaiva(raiva)));
    const dele = this.todos.get(quem.id);
    if (dele) dele.barraAte = system.currentTick + 40;
  }

  /**
   * Chegou em 100% com o criador: ele respira fundo e deixa pra lá.
   * @param {Player} quem
   */
  perdoa(quem) {
    this.fala("criador_limite", VIRADA);
    this.raiva = 0;
    this.mostraRaiva(quem);
    this.coracoes();
  }

  /**
   * O jogo machucou ele de algum jeito. No corpo normal ele sempre se recupera.
   * @param {string} causa
   */
  machucou(causa) {
    const { npc } = this;
    if (this.fase === "monstro" || this.fase === "pegou" || !npc?.isValid) return;
    tenta(() => npc.getComponent("minecraft:health")?.resetToMaxValue());
    tenta(() => npc.extinguishFire(false));
    if (["lava", "void", "suffocation", "magma"].includes(causa)) this.vemPraPerto();
  }

  // ---------------------------------------------------------------- o monstro

  /** @param {Player} alvo */
  transforma(alvo) {
    const { npc } = this;
    if (!npc?.isValid) return;
    this.muda("transformando");
    this.alvo = alvo;
    this.evento("desconhecido:vira_transformando");
    npc.setProperty("desconhecido:forma", "transformando");
    npc.nameTag = "";
    this.gesto("transformar", TRANSFORMACAO + 20);
    this.voz.cala(npc);
    this.fala("limite", VIRADA);
    som(npc.dimension, "ambient.weather.thunder", npc.location, 1, 0.8);
    // o coração vai acelerando até ele explodir
    for (const tick of [4, 20, 34, 46, 55, 62, 68]) {
      this.daquiA(tick, () => {
        tenta(() => alvo.playSound("mob.warden.heartbeat", { volume: 1 }));
        tremeTela(alvo, 0.1 + tick / 200, 0.3);
      });
    }
    this.daquiA(TRANSFORMACAO, () => this.viraMonstro());
  }

  tremeDeRaiva() {
    if (this.ticks % 3 !== 0 || !this.npc?.isValid) return;
    particulas(this.npc.dimension, "desconhecido:sombra", this.npc.location);
  }

  viraMonstro() {
    const { alvo } = this;
    if (!alvo || !estaVivo(alvo)) {
      this.acalma();
      return;
    }
    const onde = this.npc?.isValid ? this.npc.location : lugarPerto(alvo, 5) ?? alvo.location;
    const dimensao = this.npc?.isValid ? this.npc.dimension : alvo.dimension;
    this.muda("monstro");
    if (!this.cria(onde, dimensao, true)) {
      this.acalma();
      return;
    }
    particulas(dimensao, "desconhecido:fumaca", onde, 3, 0.8);
    particulas(dimensao, "minecraft:knockback_roar_particle", onde);
    som(dimensao, "mob.ravager.roar", onde, 1.5, 0.7);
    som(dimensao, "mob.enderdragon.growl", onde, 1, 0.8);
    tremeTela(alvo, 1.2, 2);
    titulo(alvo, "§4§lCORRE!", 34);
    this.daquiA(MONSTRO.vantagemInicial, () => {
      if (!alvo.isValid) {
        this.desiste();
        return;
      }
      this.fala("monstro_corre", APRESENTACAO);
      this.cacada = new Perseguicao(this, alvo);
    });
  }

  /**
   * No criativo e no pacífico: em vez de machucar, prega um susto daqueles.
   * @param {Player} alvo
   */
  assusta(alvo) {
    const { npc } = this;
    if (!npc?.isValid) return;
    const de = npc.location;
    const ate = alvo.location;
    const longe = Math.max(Math.hypot(ate.x - de.x, ate.z - de.z), 0.1);
    this.gesto("atacar", 11);
    som(npc.dimension, "mob.ravager.roar", de, 1.5, 0.9);
    tremeTela(alvo, 1.8, 0.8);
    tenta(() => alvo.addEffect("minecraft:blindness", 50, { showParticles: false }));
    tenta(() => alvo.applyKnockback({ x: ((ate.x - de.x) / longe) * 1.6, z: ((ate.z - de.z) / longe) * 1.6 }, 0.5));
    titulo(alvo, "§4§lTE PEGUEI!", 30);
    this.pegou();
  }

  paraCacada() {
    this.cacada?.para();
    this.cacada = undefined;
  }

  /** Pegou o jogador: diz que avisou e volta ao normal. */
  pegou() {
    this.paraCacada();
    this.muda("pegou");
    this.evento("desconhecido:para_caca");
    this.deveDesculpa = true;
    const dura = this.fala("monstro_pegou", VIRADA);
    this.daquiA(dura + 10, () => this.acalma());
  }

  /** O alvo saiu do mundo ou virou espectador: não tem mais quem caçar. */
  desiste() {
    this.paraCacada();
    this.acalma();
  }

  /** O corpo dele morreu. Se era o monstro, o jogador venceu. */
  morreu() {
    if (this.fase !== "monstro" && this.fase !== "pegou") return;
    this.paraCacada();
    this.muda("derrotado");
    this.raiva = 0;
    this.daquiA(60, () => {
      this.cria(lugarPerto(this.jogador, 4) ?? this.jogador.location);
      this.ficaLivre();
      this.daquiA(18, () => this.fala("derrotado", APRESENTACAO));
    });
  }

  /** Volta a ser o de sempre, com a raiva zerada. */
  acalma() {
    const { jogador, npc } = this;
    let lugar;
    if (npc?.isValid) {
      particulas(npc.dimension, "desconhecido:fumaca", npc.location, 2, 0.5);
      som(npc.dimension, "mob.endermen.portal", npc.location, 1, 0.8);
      const pertinho = npc.dimension.id === jogador.dimension.id && distancia(npc.location, jogador.location) < 16;
      if (pertinho || !estaVivo(jogador)) lugar = { ponto: npc.location, dimensao: npc.dimension };
    }
    lugar ??= { ponto: lugarPerto(jogador, 4) ?? jogador.location, dimensao: jogador.dimension };
    this.raiva = 0;
    this.muda("livre");
    this.cria(lugar.ponto, lugar.dimensao);
    this.solta();
    this.daquiA(25, () => this.pedeDesculpa());
  }

  /** Só pede desculpa se pegou o jogador, e depois que ele renascer. */
  pedeDesculpa() {
    if (!this.deveDesculpa || !estaVivo(this.jogador)) return;
    this.deveDesculpa = false;
    this.acompanha();
    this.fala("calmo", RESPOSTA);
  }

  /** O jogador morreu e voltou. */
  renasceu() {
    if (this.fase === "entrada") {
      this.entrada.tira();
      this.entrada = new Entrada(this.jogador);
    } else {
      this.daquiA(40, () => this.pedeDesculpa());
    }
  }

  /** O jogador saiu do mundo. */
  encerra() {
    this.etapa++;
    this.paraCacada();
    this.entrada.tira();
    this.tira();
  }
}
