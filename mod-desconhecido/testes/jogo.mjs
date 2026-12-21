// O que os testes usam pra jogar o mod: cria um mundo de mentira com ele instalado e faz as coisas que um jogador faz.
import assert from "node:assert/strict";
import { register } from "node:module";

register("./ganchos.mjs", import.meta.url);

export const NPC = "desconhecido:desconhecido";
export const ICONE = "desconhecido:icone";
let vez = 0;

/** O sorteio do mod sai sempre igual, pro teste não passar num dia e falhar no outro. SEMENTE=2 sorteia outras coisas. */
function semeia(semente) {
  let estado = semente * 7919;
  Math.random = () => (estado = (estado * 48271) % 2147483647) / 2147483647;
}

/** Um mundo novinho com o mod instalado. */
export async function mundoNovo(opcoes = {}) {
  const v = `?v=${++vez}`;
  semeia(Number(process.env.SEMENTE ?? 1) + vez);
  const mc = await import(`./minecraft_falso.mjs${v}`);
  Object.assign(mc.mundo, opcoes);
  console.warn = (...partes) => mc.mundo.erros.push(new Error(partes.join(" ")));
  await import(`../BP/scripts/main.js${v}`);
  mc.world.afterEvents.worldLoad.dispara({});
  const { mundo, dimensoes } = mc;
  const jogo = {
    ...mc,
    vez,
    ceu: dimensoes.overworld,
    corpos: (tipo = NPC) => Object.values(dimensoes).flatMap((d) => d.entidades.filter((e) => e.typeId === tipo)),
    npc: () => jogo.corpos()[0],
    prop: (nome) => jogo.npc()?.propriedades[`desconhecido:${nome}`],
    vozes: () => [...new Map(mundo.registro.filter((r) => r.tipo === "voz").map((r) => [`${r.tick}${r.id}`, r.id])).values()],
    jogador(nome, onde = { x: 0.5, y: 64, z: 0.5 }) {
      const novo = new mc.Player(nome, dimensoes.overworld, onde);
      novo.entra();
      return novo;
    },
    /** Entra no mundo, passa pela apresentação e responde o nome. */
    async apresenta(nome, resposta = nome) {
      const novo = jogo.jogador(nome);
      novo.aoVerJanela = () => resposta;
      await jogo.conhece(novo);
      return novo;
    },
    async conhece(quem) {
      assert.notEqual(await mc.passa(900, () => quem.mensagens.some((m) => /Chega perto/.test(m))), -1, "apresentou");
    },
    /** Toca nele e escolhe no menu. */
    async menu(quem, ...escolhas) {
      quem.aoVerJanela = () => escolhas.shift();
      quem.toca(jogo.npc());
      await mc.passa(quem.demora * 3 + 45);
    },
    async bate(quem, vezes) {
      for (let i = 0; i < vezes; i++) {
        if (jogo.prop("forma") !== "normal") return;
        quem.bate(jogo.npc());
        await mc.passa(10);
      }
    },
    /** Irrita até virar monstro e espera a caçada começar. */
    async viraMonstro(quem) {
      await jogo.bate(quem, 20);
      assert.equal(jogo.prop("forma"), "transformando");
      assert.notEqual(await mc.passa(300, () => jogo.vozes().at(-1) === "monstro_corre"), -1, "começou a caçar");
      assert.equal(jogo.prop("forma"), "monstro");
    },
    semErros() {
      assert.deepEqual(mundo.erros.map((erro) => erro.stack), []);
    },
  };
  return jogo;
}

/** Faz o jogador correr em linha reta, em blocos por segundo. */
export const corre = (velocidade, direcao = { x: 0, z: 1 }) => (jogador) => {
  const { x, y, z } = jogador.location;
  jogador.isSprinting = velocidade > 5;
  jogador.poe({ x: x + (direcao.x * velocidade) / 20, y, z: z + (direcao.z * velocidade) / 20 });
};

export const longe = (a, b) => Math.hypot(a.location.x - b.location.x, a.location.z - b.location.z);
