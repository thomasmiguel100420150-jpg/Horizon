// A voz dele: toca o áudio, escreve no chat e mexe a boca enquanto fala.
import { system } from "@minecraft/server";
import { NPC } from "./config.js";
import { FALAS } from "./falas.js";
import { tenta } from "./mundo.js";

/**
 * @typedef {import("@minecraft/server").Entity} Entity
 * @typedef {import("@minecraft/server").Player} Player
 * @typedef {keyof typeof FALAS} Fala
 */

const FALANDO = "desconhecido:falando";

export class Voz {
  /** @type {{ id: Fala, importancia: number, fim: number } | undefined} */
  atual = undefined;
  /** @type {{ id: Fala, importancia: number } | undefined} */
  depois = undefined;

  /**
   * Fala na hora, cortando o que estiver falando se for menos importante.
   * Importância 0 só sai se ele estiver calado.
   * @param {Entity} npc
   * @param {Fala} id
   * @param {number} importancia
   * @param {Player[]} [ouvintes] sem isso, todo mundo que estiver perto ouve
   * @returns quantos ticks a fala dura, ou 0 se não falou
   */
  fala(npc, id, importancia, ouvintes) {
    if (this.atual && (importancia === 0 || importancia < this.atual.importancia)) return 0;
    this.para(npc);
    const { texto, segundos } = FALAS[id];
    const duracao = Math.ceil(segundos * 20);
    const boca = npc.getHeadLocation();
    ouvintes ??= npc.dimension.getPlayers({ location: npc.location, maxDistance: NPC.alcanceVoz });
    for (const jogador of ouvintes) {
      jogador.playSound(`desconhecido.${id}`, { location: boca });
      jogador.sendMessage(`§e<Desconhecido>§r ${texto}`);
    }
    npc.setProperty(FALANDO, true);
    this.atual = { id, importancia, fim: system.currentTick + duracao };
    return duracao;
  }

  /**
   * Deixa uma fala na fila pra sair assim que ele terminar a de agora.
   * @param {Entity} npc
   * @param {Fala} id
   * @param {number} importancia
   */
  falaDepois(npc, id, importancia) {
    if (this.atual) this.depois = { id, importancia };
    else this.fala(npc, id, importancia);
  }

  /**
   * Roda a cada tick.
   * @param {Entity} npc
   */
  passo(npc) {
    if (!this.atual || system.currentTick < this.atual.fim) return;
    this.atual = undefined;
    npc.setProperty(FALANDO, false);
    if (!this.depois) return;
    const { id, importancia } = this.depois;
    this.depois = undefined;
    this.fala(npc, id, importancia);
  }

  /**
   * Corta a fala de agora no meio.
   * @param {Entity} npc
   */
  para(npc) {
    if (!this.atual) return;
    const { id } = this.atual;
    this.atual = undefined;
    tenta(() => npc.runCommand(`stopsound @a desconhecido.${id}`));
    tenta(() => npc.setProperty(FALANDO, false));
  }

  /**
   * Pra quando o corpo dele troca ou some.
   * @param {Entity | undefined} npc
   */
  cala(npc) {
    if (npc?.isValid) this.para(npc);
    this.atual = undefined;
    this.depois = undefined;
  }
}
