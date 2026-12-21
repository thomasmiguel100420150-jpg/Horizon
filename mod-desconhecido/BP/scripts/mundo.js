// Ajudas pra achar lugar no mundo e mexer nele sem travar.
import { Direction } from "@minecraft/server";

/**
 * @typedef {import("@minecraft/server").Dimension} Dimension
 * @typedef {import("@minecraft/server").Player} Player
 * @typedef {import("@minecraft/server").Vector3} Vector3
 * @typedef {import("@minecraft/server").VectorXZ} VectorXZ
 */

const CIMA = { x: 0, y: 1, z: 0 };
const BAIXO = { x: 0, y: -1, z: 0 };

/** @type {(a: Vector3, b: Vector3) => number} */
export const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** @type {(a: VectorXZ, b: VectorXZ) => number} */
export const distanciaPlana = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** @type {(valor: number, minimo: number, maximo: number) => number} */
export const limita = (valor, minimo, maximo) => Math.min(Math.max(valor, minimo), maximo);

/**
 * Tenta uma coisa que o jogo pode recusar (pedaço do mapa fechado, jogador saindo) sem parar o resto.
 * @template T
 * @param {() => T} acao
 * @returns {T | undefined}
 */
export function tenta(acao) {
  try {
    return acao();
  } catch {
    return undefined;
  }
}

/** Erro no script vai pro registro do jogo, e o resto continua. @param {unknown} erro */
export function reclama(erro) {
  console.warn(`[Desconhecido] ${erro} ${erro instanceof Error ? erro.stack : ""}`);
}

/** @param {Player} jogador */
export function estaVivo(jogador) {
  return jogador.isValid && (jogador.getComponent("minecraft:health")?.currentValue ?? 0) > 0;
}

/**
 * Pra onde o jogador está virado, com o olhar no máximo um tanto pra cima ou pra baixo.
 * @param {Player} jogador
 */
export function frente(jogador, maximoGraus = 90) {
  const { x, y } = jogador.getRotation();
  const inclinacao = (limita(x, -maximoGraus, maximoGraus) * Math.PI) / 180;
  const giro = (y * Math.PI) / 180;
  return {
    x: -Math.sin(giro) * Math.cos(inclinacao),
    y: -Math.sin(inclinacao),
    z: Math.cos(giro) * Math.cos(inclinacao),
  };
}

/**
 * O ponto do mundo onde o raio bateu. O jogo só devolve a parte quebrada da posição:
 * em cima, no leste e no sul do bloco, onde devia vir 1, vem 0.
 * @param {import("@minecraft/server").BlockRaycastHit} batida
 */
function ondeBateu({ block, face, faceLocation }) {
  /** @type {(valor: number, lado: Direction) => number} */
  const arruma = (valor, lado) => (face === lado && valor < 0.01 ? 1 : valor);
  return {
    x: block.x + arruma(faceLocation.x, Direction.East),
    y: block.y + arruma(faceLocation.y, Direction.Up),
    z: block.z + arruma(faceLocation.z, Direction.South),
  };
}

/**
 * Quanto dá pra andar em linha reta antes de bater num bloco.
 * @param {Dimension} dimensao
 * @param {Vector3} de
 * @param {Vector3} direcao
 * @param {number} maximo
 */
export function caminhoLivre(dimensao, de, direcao, maximo) {
  const batida = dimensao.getBlockFromRay(de, direcao, { maxDistance: maximo, includePassableBlocks: false });
  return batida ? Math.min(maximo, distancia(de, ondeBateu(batida))) : maximo;
}

/**
 * Altura do chão mais perto de `y` onde cabe alguém em pé, ou undefined se não tiver.
 * @param {Dimension} dimensao
 * @param {number} x
 * @param {number} y
 * @param {number} z
 */
function achaChao(dimensao, x, y, z) {
  for (const acima of [1.2, 2.2, 3.2, 4.2]) {
    const inicio = { x, y: y + acima, z };
    if (!dimensao.getBlock(inicio)?.isAir) continue;
    const batida = dimensao.getBlockFromRay(inicio, BAIXO, { maxDistance: acima + 6, includePassableBlocks: false });
    if (!batida || batida.face !== Direction.Up) continue;
    const chao = ondeBateu(batida).y;
    // o raio atravessa água e lava
    if ([0.1, 1.1].some((altura) => dimensao.getBlock({ x, y: chao + altura, z })?.isLiquid)) continue;
    if (caminhoLivre(dimensao, { x, y: chao + 0.1, z }, CIMA, 1.9) === 1.9) return chao;
  }
  return undefined;
}

/**
 * Um lugar no chão perto do jogador, de preferência na direção pedida
 * (0 = na frente dele, 180 = nas costas) e sem parede no meio.
 * @param {Player} jogador
 * @param {number} longe
 */
export function lugarPerto(jogador, longe, direcao = 0) {
  return tenta(() => {
    const { dimension, location } = jogador;
    const olhos = jogador.getHeadLocation();
    const giro = jogador.getRotation().y + direcao;
    for (const passo of [longe, longe * 0.7, longe * 1.4]) {
      for (const desvio of [0, 30, -30, 60, -60, 90, -90, 135, -135, 180]) {
        const angulo = ((giro + desvio) * Math.PI) / 180;
        const x = location.x - Math.sin(angulo) * passo;
        const z = location.z + Math.cos(angulo) * passo;
        const y = achaChao(dimension, x, location.y, z);
        if (y === undefined) continue;
        const cabeca = { x, y: y + 1.6, z };
        const ate = distancia(olhos, cabeca);
        const direto = { x: (x - olhos.x) / ate, y: (cabeca.y - olhos.y) / ate, z: (z - olhos.z) / ate };
        if (caminhoLivre(dimension, olhos, direto, ate) === ate) return { x, y, z };
      }
    }
    return undefined;
  });
}

/**
 * Solta partículas espalhadas em volta de um ponto.
 * @param {Dimension} dimensao
 * @param {string} nome
 * @param {Vector3} centro
 */
export function particulas(dimensao, nome, centro, quantas = 1, espalha = 0) {
  tenta(() => {
    for (let i = 0; i < quantas; i++) {
      dimensao.spawnParticle(nome, {
        x: centro.x + (Math.random() - 0.5) * 2 * espalha,
        y: centro.y + (Math.random() - 0.5) * 2 * espalha,
        z: centro.z + (Math.random() - 0.5) * 2 * espalha,
      });
    }
  });
}

/**
 * Toca um som do jogo no lugar onde ele acontece.
 * @param {Dimension} dimensao
 * @param {string} nome
 * @param {Vector3} onde
 */
export function som(dimensao, nome, onde, volume = 1, tom = 1) {
  tenta(() => dimensao.playSound(nome, onde, { volume, pitch: tom }));
}

/**
 * @param {Player} jogador
 * @param {number} forca
 * @param {number} segundos
 */
export function tremeTela(jogador, forca, segundos) {
  tenta(() => jogador.runCommand(`camerashake add @s ${forca.toFixed(2)} ${segundos} positional`));
}

/**
 * Letras grandes no meio da tela.
 * @param {Player} jogador
 * @param {string} texto
 * @param {number} ticks
 * @param {string} [embaixo]
 */
export function titulo(jogador, texto, ticks, embaixo) {
  tenta(() =>
    jogador.onScreenDisplay.setTitle(texto, {
      fadeInDuration: 2,
      stayDuration: ticks,
      fadeOutDuration: 10,
      subtitle: embaixo,
    }),
  );
}

/**
 * Deixa a tela toda de uma cor (preta) e depois clareia. Chamando de novo no meio, ela continua fechada.
 * @param {Player} jogador
 * @param {number} entra segundos até fechar
 * @param {number} segura
 * @param {number} sai
 * @param {import("@minecraft/server").RGB} cor
 */
export function escurece(jogador, entra, segura, sai = 0.8, cor = { red: 0, green: 0, blue: 0 }) {
  tenta(() =>
    jogador.camera.fade({
      fadeColor: cor,
      fadeTime: { fadeInTime: entra, holdTime: segura, fadeOutTime: sai },
    }),
  );
}
