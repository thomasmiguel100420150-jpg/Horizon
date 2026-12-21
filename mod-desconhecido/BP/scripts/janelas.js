// As janelinhas de responder, conversar e trolar.
import { system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import { RAIVA } from "./config.js";

/** @typedef {import("@minecraft/server").Player} Player */

/**
 * Mostra a janela e espera a resposta. Enquanto o mundo abre ou o chat está aberto
 * o jogo responde "ocupado": insiste por uns 30 segundos.
 * @template {import("@minecraft/server-ui").FormResponse} T
 * @param {() => Promise<T>} mostra
 * @returns {Promise<T | undefined>}
 */
async function insiste(mostra) {
  try {
    for (let vez = 0; vez < 60; vez++) {
      const resposta = await mostra();
      if (!resposta.canceled) return resposta;
      if (resposta.cancelationReason !== FormCancelationReason.UserBusy) return undefined;
      await system.waitTicks(10);
    }
  } catch {
    // o jogador saiu do mundo com a janela aberta
  }
  return undefined;
}

/**
 * @param {Player} jogador
 * @param {string} pergunta
 * @param {string} exemplo
 * @param {string} botao
 * @param {string} [pronto] o que já vem escrito
 */
async function escreve(jogador, pergunta, exemplo, botao, pronto) {
  const janela = new ModalFormData()
    .title("Desconhecido")
    .textField(pergunta, exemplo, { defaultValue: pronto })
    .submitButton(botao);
  const resposta = await insiste(() => janela.show(jogador));
  return resposta && String(resposta.formValues?.[0] ?? "");
}

/**
 * O texto que o jogador mandou, ou undefined se ele fechou a janela.
 * @param {Player} jogador
 * @param {string} [antes] o nome que ele disse da outra vez, que já vem escrito
 */
export const perguntaNome = (jogador, antes) =>
  escreve(jogador, "Olá, prazer! Sou Desconhecido. Qual seu nome?", "Escreve seu nome aqui", "Responder", antes);

/** @param {Player} jogador */
export const conversa = (jogador) =>
  escreve(jogador, "O que você quer falar pra ele?", "Escreve aqui", "Falar");

/** @param {number} raiva */
export function barraDeRaiva(raiva) {
  const cheias = Math.round(raiva / 5);
  return `§cRaiva §4${"|".repeat(cheias)}§8${"|".repeat(20 - cheias)} §c${raiva}%`;
}

/**
 * @param {Player} jogador
 * @param {string} texto
 * @param {{ id: string, botao: string }[]} opcoes
 */
async function escolhe(jogador, texto, opcoes) {
  const janela = new ActionFormData().title("Desconhecido").body(texto);
  for (const opcao of opcoes) janela.button(opcao.botao);
  const resposta = await insiste(() => janela.show(jogador));
  return resposta?.selection === undefined ? undefined : opcoes[resposta.selection].id;
}

/**
 * Devolve "falar", "trolar", "feio", "ilha", "volta" ou "nome".
 * @param {Player} jogador
 * @param {number} raiva
 * @param {string | undefined} nome
 * @param {boolean} naIlha
 */
export function menu(jogador, raiva, nome, naIlha) {
  const opcoes = [
    { id: "falar", botao: "Falar com ele" },
    { id: "trolar", botao: `Trolar ele\n§4+${RAIVA.trolar}% de raiva` },
    { id: "feio", botao: `Chamar de feio\n§4+${RAIVA.feio}% de raiva` },
    naIlha
      ? { id: "volta", botao: "Voltar pro meu mundo" }
      : { id: "ilha", botao: "Ir pro Natural Disaster\n§1Sobreviver aos desastres" },
  ];
  if (!nome) opcoes.push({ id: "nome", botao: "Dizer meu nome" });
  return escolhe(jogador, `${barraDeRaiva(raiva)}\n\n§r${nome ? `${nome}, o` : "O"} que você quer fazer?\n\n`, opcoes);
}

/**
 * Devolve "torta", "creeper", "agua" ou "chifre".
 * @param {Player} jogador
 */
export const escolheTrolagem = (jogador) =>
  escolhe(jogador, "Qual vai ser a trolagem?\n\n", [
    { id: "torta", botao: "Torta na cara" },
    { id: "creeper", botao: "Susto de creeper" },
    { id: "agua", botao: "Balde de água" },
    { id: "chifre", botao: "Puxar o chifre" },
  ]);
