// A chegada: o ícone do Roblox aparece na frente do jogador, gira e explode.
import { ENTRADA } from "./config.js";
import { caminhoLivre, distanciaPlana, estaVivo, frente, particulas, som, tenta } from "./mundo.js";

/**
 * @typedef {import("@minecraft/server").Entity} Entity
 * @typedef {import("@minecraft/server").Player} Player
 * @typedef {import("@minecraft/server").Vector3} Vector3
 */

const ICONE = "desconhecido:icone";

/**
 * O desenho do ícone fica um bloco acima do pé da entidade.
 * @param {Vector3} centro
 */
const pe = (centro) => ({ x: centro.x, y: centro.y - 1, z: centro.z });

export class Entrada {
  ticks = 0;
  /** @type {Entity | undefined} */
  icone = undefined;
  /** Onde o ícone está; só existe depois que ele aparece. @type {Vector3 | undefined} */
  centro = undefined;
  /** Onde o jogador estava e pra onde olhava quando o mapa carregou.
   *  @type {{ location: Vector3, olhar: import("@minecraft/server").Vector2 } | undefined} */
  comecou = undefined;

  /** @param {Player} jogador */
  constructor(jogador) {
    this.jogador = jogador;
  }

  /** Roda a cada tick. Devolve true quando o ícone explode, que é a hora do Desconhecido aparecer. */
  passo() {
    if (!estaVivo(this.jogador)) return false;
    this.ticks++;
    if (!this.centro) {
      if (this.mundoAbriu()) this.mostraIcone();
      return false;
    }
    if (this.ticks < ENTRADA.duracaoIcone) {
      this.acompanhaOlhar(this.centro);
      return false;
    }
    this.explode(this.centro);
    return true;
  }

  /** Espera o mapa carregar e o jogador mexer (ou um tempinho a mais, se ele ficar parado). */
  mundoAbriu() {
    const { dimension, location } = this.jogador;
    if (!tenta(() => dimension.getBlock(location))) return false;
    const olhar = this.jogador.getRotation();
    if (!this.comecou) this.comecou = { location, olhar };
    const mexeu =
      distanciaPlana(location, this.comecou.location) > 0.3 ||
      Math.abs(olhar.x - this.comecou.olhar.x) > 3 ||
      Math.abs(olhar.y - this.comecou.olhar.y) > 3;
    return this.ticks >= (mexeu ? ENTRADA.esperaMinima : ENTRADA.esperaMaxima);
  }

  mostraIcone() {
    const { dimension } = this.jogador;
    const centro = this.lugarNaTela();
    this.ticks = 0;
    this.centro = centro;
    this.icone = tenta(() => dimension.spawnEntity(ICONE, pe(centro)));
    this.poeIcone(centro);
    som(dimension, "beacon.activate", centro, 1, 1.6);
  }

  /** Bem no meio da tela, mais perto se tiver parede na frente. */
  lugarNaTela() {
    const olhos = this.jogador.getHeadLocation();
    const direcao = frente(this.jogador, 25);
    const folga = 0.8;
    const maximo = ENTRADA.distancia + folga;
    const livre = tenta(() => caminhoLivre(this.jogador.dimension, olhos, direcao, maximo)) ?? maximo;
    const longe = Math.max(livre - folga, 1.2);
    return {
      x: olhos.x + direcao.x * longe,
      y: olhos.y + direcao.y * longe,
      z: olhos.z + direcao.z * longe,
    };
  }

  /**
   * Vai atrás do olhar com calma, senão o ícone treme.
   * @param {Vector3} antes
   */
  acompanhaOlhar(antes) {
    const { dimension } = this.jogador;
    const alvo = this.lugarNaTela();
    const centro = {
      x: antes.x + (alvo.x - antes.x) * 0.35,
      y: antes.y + (alvo.y - antes.y) * 0.35,
      z: antes.z + (alvo.z - antes.z) * 0.35,
    };
    this.centro = centro;
    this.poeIcone(centro);
    if (this.ticks % 4 === 0) particulas(dimension, "desconhecido:brilho", centro);
    if (this.ticks % 8 === 0 && this.ticks <= 48) som(dimension, "random.orb", centro, 0.5, 0.7 + this.ticks / 50);
  }

  /** @param {Vector3} centro */
  poeIcone(centro) {
    const { dimension, location } = this.jogador;
    const lugar = pe(centro);
    tenta(() =>
      this.icone?.teleport(lugar, { dimension, facingLocation: { x: location.x, y: lugar.y, z: location.z } }),
    );
  }

  /** @param {Vector3} centro */
  explode(centro) {
    const { dimension } = this.jogador;
    particulas(dimension, "desconhecido:explosao", centro);
    som(dimension, "random.totem", centro, 0.6, 1.2);
    som(dimension, "random.levelup", centro);
    this.tira();
  }

  tira() {
    tenta(() => this.icone?.remove());
    this.icone = undefined;
  }
}
