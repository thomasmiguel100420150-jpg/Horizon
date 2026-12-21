// O palco de um desastre: várias coisas acontecendo juntas, blocos voando e gente se machucando.
import { caminhoLivre, distancia, limita, particulas, reclama, som, tenta, tremeTela } from "../mundo.js";
import * as arena from "./arena.js";

/**
 * @typedef {import("@minecraft/server").Entity} Entity
 * @typedef {import("@minecraft/server").Vector3} Vector3
 * @typedef {import("./arena.js").Acao} Acao
 * @typedef {import("./jogo.js").Participante} Participante
 */

/** Nenhum desastre tira esses do lugar. */
const FICA = new Set([
  "minecraft:air",
  "minecraft:water",
  "minecraft:flowing_water",
  "minecraft:light_block_14",
  "minecraft:barrier",
  "desconhecido:fundo_do_mar",
]);

/** No jogo só pó de concreto cai e voa: cada bloco sai voando disfarçado de pó da mesma cor. @type {Record<string, string>} */
const COR = {
  "desconhecido:grama": "green",
  "desconhecido:terra": "brown",
  "desconhecido:parede_verde": "lime",
  "desconhecido:parede_cinza": "light_gray",
  "desconhecido:tijolo": "red",
  "minecraft:andesite_slab": "gray",
  "minecraft:azalea_leaves": "green",
  "minecraft:deepslate_tile_stairs": "black",
  "minecraft:gray_concrete": "gray",
  "minecraft:packed_mud": "brown",
  "minecraft:smooth_quartz_stairs": "white",
  "minecraft:white_concrete": "white",
};

/** Mais bloco que isso voando ao mesmo tempo começa a pesar em tablet. */
const MAXIMO_VOANDO = 70;

/** @type {(de: number, ate: number) => number} */
export const sorteia = (de, ate) => de + Math.random() * (ate - de);

/**
 * @template T
 * @param {T[]} lista
 */
export const escolhe = (lista) => lista[Math.floor(Math.random() * lista.length)];

/** @param {Vector3} lugar */
const bloquinho = ({ x, y, z }) => ({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });

/** @param {Vector3} lugar */
const chave = ({ x, y, z }) => `${x} ${y} ${z}`;

export class Cena {
  dim = arena.dimensao();
  tick = 0;
  /** @type {Set<Acao>} */
  acoes = new Set();
  /** Blocos que acabaram de ser soltos, e o empurrão que cada um vai levar assim que começar a cair.
   *  @type {Map<string, { ponto: Vector3, empurra: (onde: Vector3) => Vector3, ate: number }>} */
  soltos = new Map();
  /** Blocos no ar. @type {Map<string, Entity>} */
  voando = new Map();

  /**
   * @param {import("./jogo.js").NaturalDisaster} jogo
   * @param {number} duracao
   */
  constructor(jogo, duracao) {
    this.jogo = jogo;
    this.duracao = duracao;
  }

  /** Quem ainda está de pé na ilha. */
  get vivos() {
    return this.jogo.vivos();
  }

  /** Vai de 0 a 1: os desastres pioram com o tempo. */
  get progresso() {
    return Math.min(1, this.tick / this.duracao);
  }

  /** Põe mais uma coisa pra acontecer junto com o resto. @param {Acao} acao */
  comeca(acao) {
    this.acoes.add(acao);
  }

  /** Roda a cada tick. */
  passo() {
    this.tick++;
    for (const acao of this.acoes) {
      try {
        if (acao.next().done) this.acoes.delete(acao);
      } catch (erro) {
        this.acoes.delete(acao);
        reclama(erro);
      }
    }
    if (this.soltos.size || this.tick % 2 === 0) this.cuidaDosDestrocos();
    if (this.tick % 10 === 0) this.queima();
  }

  /** Acaba com tudo que ainda estiver acontecendo. */
  encerra() {
    for (const acao of this.acoes) tenta(() => acao.return());
    this.acoes.clear();
    for (const bloco of this.voando.values()) tenta(() => bloco.remove());
    this.voando.clear();
    for (const { ponto } of this.soltos.values()) tenta(() => this.dim.setBlockType(ponto, "minecraft:air"));
    this.soltos.clear();
  }

  // ---------------------------------------------------------------- lugares

  /** Um lugar qualquer em cima da ilha. */
  qualquerLugar() {
    const angulo = sorteia(0, 2 * Math.PI);
    const longe = Math.sqrt(Math.random());
    return { x: Math.cos(angulo) * longe * 21, z: Math.sin(angulo) * longe * 17 };
  }

  /**
   * Um lugar perto de alguém que ainda está vivo, ou um qualquer se não tiver ninguém.
   * @param {number} raio
   */
  pertoDeAlguem(raio) {
    const { vivos } = this;
    if (!vivos.length) return this.qualquerLugar();
    const { x, z } = arena.aqui(escolhe(vivos).jogador.location);
    return { x: x + sorteia(-raio, raio), z: z + sorteia(-raio, raio) };
  }

  /**
   * O bloco mais alto daquele lugar da ilha, ou undefined se ali só tiver mar.
   * @param {number} x
   * @param {number} z
   */
  topo(x, z) {
    const { x: mundoX, z: mundoZ } = arena.em(x, 0, z);
    const bloco = tenta(() => this.dim.getTopmostBlock({ x: mundoX, z: mundoZ }));
    if (!bloco || FICA.has(bloco.typeId)) return undefined;
    return { x: Math.floor(x), y: arena.aqui(bloco.location).y, z: Math.floor(z), tipo: bloco.typeId };
  }

  /** Se tem alguma coisa em cima da cabeça da pessoa. @param {Participante} p */
  abrigado(p) {
    const cabeca = p.jogador.getHeadLocation();
    return (tenta(() => caminhoLivre(this.dim, cabeca, { x: 0, y: 1, z: 0 }, 30)) ?? 30) < 30;
  }

  // ---------------------------------------------------------------- gente

  /**
   * @param {Participante} p
   * @param {number} quanto de 0 a 100
   * @param {boolean} pancada pancada só vale de meio em meio segundo
   */
  fere(p, quanto, pancada = false) {
    if (pancada && this.tick < p.proximaPancada) return;
    if (pancada) p.proximaPancada = this.tick + 10;
    this.jogo.fere(p, quanto);
  }

  /**
   * Empurra a pessoa pra longe de um ponto (ou pra perto, com força negativa).
   * @param {Participante} p
   * @param {Vector3} centro
   * @param {number} forca
   * @param {number} cima
   */
  empurra(p, centro, forca, cima) {
    const { x, z } = p.jogador.location;
    const longe = Math.max(Math.hypot(x - centro.x, z - centro.z), 0.3);
    tenta(() =>
      p.jogador.applyKnockback({ x: ((x - centro.x) / longe) * forca, z: ((z - centro.z) / longe) * forca }, cima),
    );
  }

  /** @param {number} forca @param {number} segundos */
  treme(forca, segundos) {
    for (const p of this.vivos) tremeTela(p.jogador, forca, segundos);
  }

  /** Chuva ou neve: cada um vê só a que cai em volta dele. @param {string} particula */
  clima(particula) {
    for (const { jogador } of this.vivos) {
      const { x, z } = jogador.location;
      tenta(() => jogador.spawnParticle(particula, { x, y: arena.em(0, 21, 0).y, z }));
    }
  }

  /**
   * Um som que fica tocando pra todo mundo até o desastre acabar.
   * @param {string} nome
   * @param {number} dura
   * @param {number} volume
   * @param {number} tom
   * @returns {Acao}
   */
  *ambiente(nome, dura, volume = 1, tom = 1) {
    const cala = () => {
      for (const { jogador } of this.jogo.gente.values()) tenta(() => jogador.runCommand(`stopsound @s ${nome}`));
    };
    try {
      for (;;) {
        cala();
        for (const { jogador } of this.jogo.gente.values()) tenta(() => jogador.playSound(nome, { volume, pitch: tom }));
        yield* arena.pausa(dura);
      }
    } finally {
      cala();
    }
  }

  /** Quem pisa no fogo se queima. */
  queima() {
    for (const p of this.vivos) {
      if (!p.jogador.getComponent("minecraft:onfire")) continue;
      tenta(() => p.jogador.extinguishFire(false));
      this.fere(p, 4);
    }
  }

  // ---------------------------------------------------------------- estrago

  /**
   * Cria uma coisa do desastre (o meteoro, o tornado) que some sozinha quando a ação dela acaba.
   * @param {string} tipo
   * @param {Vector3} onde
   * @param {(coisa: Entity) => Acao} acao
   * @returns {Acao}
   */
  *comCoisa(tipo, onde, acao) {
    const coisa = this.dim.spawnEntity(tipo, onde);
    try {
      yield* acao(coisa);
    } finally {
      tenta(() => coisa.remove());
    }
  }

  /**
   * Anda exatamente esse tanto nesse tick. Com teleporte ela andaria aos trancos na tela.
   * @param {Entity} coisa
   * @param {Vector3} quanto
   */
  anda(coisa, quanto) {
    if (!coisa.isValid) return;
    coisa.clearVelocity();
    coisa.applyImpulse(quanto);
  }

  /**
   * Os blocos numa bola em volta de um ponto, com a borda irregular.
   * @param {Vector3} centro
   * @param {number} raio
   */
  bola(centro, raio) {
    const meio = bloquinho(centro);
    const r = Math.ceil(raio);
    const pontos = [];
    for (let x = -r; x <= r; x++) {
      for (let y = -r; y <= r; y++) {
        for (let z = -r; z <= r; z++) {
          if (Math.hypot(x, y, z) <= raio * sorteia(0.8, 1.1)) {
            pontos.push({ x: meio.x + x, y: meio.y + y, z: meio.z + z });
          }
        }
      }
    }
    return pontos;
  }

  /**
   * Arranca blocos do lugar. Alguns saem voando de verdade, o resto some.
   * @param {Vector3[]} pontos
   * @param {(onde: Vector3) => Vector3} empurra a velocidade que cada um ganha, em blocos por tick
   * @param {number} voam no máximo quantos saem voando
   * @returns quantos blocos saíram do lugar
   */
  arranca(pontos, empurra, voam) {
    /** @type {{ ponto: Vector3, cor: string }[]} */
    const coloridos = [];
    let sairam = 0;
    let vidro;
    for (const ponto of pontos) {
      const bloco = tenta(() => this.dim.getBlock(ponto));
      if (!bloco || FICA.has(bloco.typeId)) continue;
      const cor = COR[bloco.typeId];
      if (cor) coloridos.push({ ponto, cor });
      if (bloco.typeId === "minecraft:glass") vidro = ponto;
      bloco.setType("minecraft:air");
      sairam++;
    }
    if (vidro) som(this.dim, "random.glass", vidro, 1.5, sorteia(0.8, 1.1));
    let vagas = Math.min(voam, MAXIMO_VOANDO - this.voando.size - this.soltos.size);
    while (vagas > 0 && coloridos.length) {
      const [{ ponto, cor }] = coloridos.splice(Math.floor(Math.random() * coloridos.length), 1);
      // com chão embaixo ele não cairia
      if (!tenta(() => this.dim.getBlock({ ...ponto, y: ponto.y - 1 })?.isAir)) continue;
      this.dim.setBlockType(ponto, `minecraft:${cor}_concrete_powder`);
      this.soltos.set(chave(ponto), { ponto, empurra, ate: this.tick + 10 });
      vagas--;
    }
    return sairam;
  }

  /** Dá o empurrão em quem acabou de se soltar, e vê se algum bloco acertou alguém. */
  cuidaDosDestrocos() {
    const { vivos } = this;
    const meio = arena.em(0, 5, 0);
    for (const bloco of this.dim.getEntities({ type: "minecraft:falling_block", location: meio, maxDistance: 90 })) {
      const onde = bloco.location;
      if (!this.voando.has(bloco.id)) {
        this.voando.set(bloco.id, bloco);
        // ele já pode ter caído um pouquinho
        const casa = bloquinho(onde);
        for (const de of [casa, { ...casa, y: casa.y + 1 }]) {
          const solto = this.soltos.get(chave(de));
          if (!solto) continue;
          this.soltos.delete(chave(de));
          bloco.applyImpulse(solto.empurra(onde));
          break;
        }
        continue;
      }
      const { x, y, z } = arena.aqui(onde);
      if (y < arena.MAR || Math.hypot(x, z) > arena.RAIO - 2) {
        bloco.remove();
        continue;
      }
      const atingido = vivos.find(({ jogador }) => distancia(onde, { ...jogador.location, y: jogador.location.y + 0.9 }) < 1.3);
      if (atingido && distancia(bloco.getVelocity(), { x: 0, y: 0, z: 0 }) > 0.3) this.fere(atingido, 12, true);
    }
    for (const [id, bloco] of this.voando) if (!bloco.isValid) this.voando.delete(id);
    for (const [onde, { ate }] of this.soltos) if (ate < this.tick) this.soltos.delete(onde);
  }

  /**
   * @param {Vector3} centro
   * @param {number} raio
   * @param {number} dano em quem estiver bem no meio
   * @param {number} voam
   */
  explode(centro, raio, dano, voam) {
    this.arranca(
      this.bola(centro, raio),
      (onde) => {
        const longe = Math.max(distancia(onde, centro), 0.5);
        const forca = sorteia(0.2, 0.6);
        return {
          x: ((onde.x - centro.x) / longe) * forca,
          y: sorteia(0.35, 0.85),
          z: ((onde.z - centro.z) / longe) * forca,
        };
      },
      voam,
    );
    particulas(this.dim, "minecraft:huge_explosion_emitter", centro);
    som(this.dim, "random.explode", centro, 5, sorteia(0.65, 0.9));
    const alcance = raio * 2.2;
    for (const p of this.vivos) {
      const longe = distancia(p.jogador.location, centro);
      tremeTela(p.jogador, limita(1.5 - longe / 18, 0.15, 1.4), 0.5);
      if (longe >= alcance) continue;
      this.empurra(p, centro, 1.4 * (1 - longe / alcance), 0.45);
      this.fere(p, dano * (1 - longe / alcance), true);
    }
  }

  /**
   * Acende um foguinho em cima do que tiver naquele lugar.
   * @param {number} x
   * @param {number} z
   */
  acende(x, z) {
    const topo = this.topo(x, z);
    if (!topo) return;
    const onde = arena.em(topo.x, topo.y + 1, topo.z);
    tenta(() => {
      if (this.dim.getBlock(onde)?.isAir) this.dim.setBlockType(onde, "minecraft:fire");
    });
  }
}
