// A chegada: o ícone do Roblox aparece na frente do jogador e espera 10 segundos.
// Quem tocar nele vai pro Natural Disaster; pra quem não quiser ele explode, e a história segue.
import { ENTRADA } from "./config.js";
import { caminhoLivre, distancia, distanciaPlana, estaVivo, frente, particulas, som, tenta } from "./mundo.js";

/**
 * @typedef {import("@minecraft/server").Entity} Entity
 * @typedef {import("@minecraft/server").Player} Player
 * @typedef {import("@minecraft/server").Vector3} Vector3
 */

export const ICONE = "desconhecido:icone";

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
  /** De onde o jogador viu o ícone aparecer. @type {Vector3 | undefined} */
  viuDe = undefined;
  tocado = false;
  /** Se ele está indo atrás do olhar ou parado esperando um toque. */
  seguindo = true;
  desistiu = false;

  /** @param {Player} jogador */
  constructor(jogador) {
    this.jogador = jogador;
  }

  /**
   * Roda a cada tick. No fim o ícone explode, e isso devolve
   * "tocou" se o jogador quis ir pra ilha ou "sumiu" se o tempo acabou.
   */
  passo() {
    if (!estaVivo(this.jogador)) return undefined;
    this.ticks++;
    if (!this.centro) {
      if (this.mundoAbriu()) this.mostraIcone();
      return undefined;
    }
    if (!this.tocado && this.ticks < ENTRADA.duracaoIcone) {
      this.acompanhaOlhar(this.centro);
      this.conta(this.centro);
      return undefined;
    }
    this.explode(this.centro);
    return this.tocado ? "tocou" : "sumiu";
  }

  /** Alguém tocou ou bateu num ícone. @param {Entity} icone */
  toque(icone) {
    if (icone.id === this.icone?.id) this.tocado = true;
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
    const { dimension, location } = this.jogador;
    const centro = this.lugarNaTela();
    this.ticks = 0;
    this.centro = centro;
    this.viuDe = location;
    this.icone = tenta(() => dimension.spawnEntity(ICONE, pe(centro)));
    this.viraPraMim(centro);
    som(dimension, "beacon.activate", centro, 1, 1.6);
    this.jogador.sendMessage(
      "§bToca no ícone§r pra ir pro §lNatural Disaster§r! §7Se não quiser, é só esperar que ele vai embora.",
    );
  }

  /** Bem no meio da tela, mais perto se tiver parede na frente. */
  lugarNaTela() {
    const olhos = this.jogador.getHeadLocation();
    const direcao = frente(this.jogador, 25);
    const folga = 1;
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
   * Volta pra frente do jogador quando sai do meio da tela, e aí fica parado, que é mais fácil de tocar.
   * Quem vai andando pra longe não quer ir: pra esse ele não corre atrás.
   * @param {Vector3} antes
   */
  acompanhaOlhar(antes) {
    const { icone, jogador } = this;
    const { dimension } = jogador;
    if (!icone?.isValid) return;
    const alvo = this.lugarNaTela();
    const falta = distancia(antes, alvo);
    if (this.viuDe && distanciaPlana(jogador.location, this.viuDe) > ENTRADA.desistencia) this.desistiu = true;
    if (this.ticks < 20 || falta > 1.4) this.seguindo = true;
    else if (falta < 0.15) this.seguindo = false;
    const pressa = this.seguindo && !this.desistiu ? 0.35 : 0;
    const passo = { x: (alvo.x - antes.x) * pressa, y: (alvo.y - antes.y) * pressa, z: (alvo.z - antes.z) * pressa };
    // empurrado ele desliza macio na tela; com teleporte andaria aos trancos
    icone.clearVelocity();
    icone.applyImpulse(passo);
    this.centro = { x: antes.x + passo.x, y: antes.y + passo.y, z: antes.z + passo.z };
    this.viraPraMim(this.centro);
    if (this.ticks % 5 === 0) particulas(dimension, "desconhecido:brilho", this.centro);
    if (this.ticks % 8 === 0 && this.ticks <= 48) som(dimension, "random.orb", this.centro, 0.5, 0.7 + this.ticks / 50);
  }

  /** @param {Vector3} centro */
  viraPraMim(centro) {
    const { x, z } = this.jogador.location;
    const giro = (Math.atan2(centro.x - x, z - centro.z) * 180) / Math.PI;
    tenta(() => this.icone?.setRotation({ x: 0, y: giro }));
  }

  /** Quantos segundos ainda dá pra tocar. @param {Vector3} centro */
  conta(centro) {
    if (this.ticks % 20 !== 1) return;
    const falta = Math.ceil((ENTRADA.duracaoIcone - this.ticks) / 20);
    tenta(() =>
      this.jogador.onScreenDisplay.setActionBar(`§bToca no ícone§r pra ir pro §lNatural Disaster§r §7· §f${falta}s`),
    );
    if (falta <= 3) som(this.jogador.dimension, "note.pling", centro, 0.7, 1.4);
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
