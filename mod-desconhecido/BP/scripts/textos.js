// Entende o que o jogador escreveu. Só texto puro aqui, nada de Minecraft.
import { NOME_CRIADOR } from "./config.js";

/** @type {Record<string, string>} */
const ACENTOS = {
  á: "a", à: "a", â: "a", ã: "a", ä: "a",
  é: "e", è: "e", ê: "e", ë: "e",
  í: "i", ì: "i", î: "i", ï: "i",
  ó: "o", ò: "o", ô: "o", õ: "o", ö: "o",
  ú: "u", ù: "u", û: "u", ü: "u",
  ç: "c", ñ: "n",
};

const FEIO = /\b(?:fe+i+[oau]+s?|feios[oa]|feinh[oa]|feiura|feiao|horroros[oa]|horrivel)\b/;
const XINGO = new RegExp(
  "\\b(?:bob[oa]|bobao|boboca|burr[oa]|idiota|chat[oa]|otari[oa]|trouxa|palhac[oa]|noob|lixo|frac[oa]|fedid[oa]|" +
    "fedorent[oa]|babaca|besta|nojent[oa]|ridicul[oa]|cabecud[oa]|chifrud[oa]|tont[oa]|mane|panaca|pateta|imbecil|" +
    "estupid[oa]|inutil|esquisit[oa]|vai embora|cala a boca|te odeio|odeio voce|sem graca|trouxao)\\b",
);
const DESCULPA = /\b(?:desculpas?|desculpe|foi mal|perdao|me perdoa|sinto muito)\b/;
const QUEM = /\bquem (?:e|eh) (?:voce|vc|tu)\b|\bqual (?:e )?(?:o )?(?:seu|teu) nome\b|\bcomo (?:voce|vc|tu) se chama\b/;
const ELOGIO = /\b(?:bonit[oa]|bonitao|lind[oa]|lindao|legal|bacana|maneir[oa]|incrivel|gente boa|top|amig[oa]|da ?hora|massa|estilos[oa]|fera)\b/;
const OI = /^(?:oi+e?|ola|opa|e ?a[ei]|salve|fala|hey|hello|hi)\b|\b(?:bom dia|boa tarde|boa noite|tudo (?:bem|bom)|beleza|blz)\b/;
const DIZ_NOME = /\bmeu nome (?:e|eh) \S|\bme chamo \S|\bme cham(?:a|e|ar) de \S/;
/** "thomas", "é o thomas", "eu sou thomas"... mas não "o thomas é legal", que é falar de outra pessoa. */
const SOU_O_CRIADOR = new RegExp(
  `^(?:(?:e|eh) )?(?:o )?${NOME_CRIADOR}\\w*(?: [a-z]{3,})?$|\\b(?:sou|aqui (?:e|eh)) (?:o )?${NOME_CRIADOR}`,
);

/** Começos de frase que não fazem parte do nome: "meu nome é", "eu sou o"... */
const ANTES_DO_NOME =
  /^(?:.*?\b(?:meu nome (?:é|eh|e)|me chamo|me cham(?:a|e|ar) de|eu sou|sou)|é|eh)\s+(?:(?:o|a)\s+)?/i;

/**
 * Tudo minúsculo, sem acento e sem pontuação, com um espaço só entre as palavras.
 * @param {string} texto
 */
export function normaliza(texto) {
  let limpo = "";
  for (const letra of texto.toLowerCase().replace(/[\u0300-\u036f]/g, "")) limpo += ACENTOS[letra] ?? letra;
  return limpo.replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Tira os códigos de cor (§) e o excesso, pra poder repetir no chat o que o jogador escreveu.
 * @param {string} texto
 */
export function semCores(texto) {
  return texto.replace(/§./g, "").replace(/\s+/g, " ").trim().slice(0, 100);
}

/** @param {string} texto */
export function ehCriador(texto) {
  const palavras = normaliza(texto).split(" ");
  return !palavras.includes("nao") && palavras.some((palavra) => palavra.startsWith(NOME_CRIADOR));
}

/**
 * "meu nome é joão!" vira "João". Devolve "" quando não sobra nome nenhum.
 * @param {string} texto
 */
export function tiraNome(texto) {
  const nome = semCores(texto)
    .replace(ANTES_DO_NOME, "")
    .replace(/^[\s.,;:!?"']+|[\s.,;:!?"']+$/g, "")
    .slice(0, 24)
    .trim();
  return nome && nome[0].toUpperCase() + nome.slice(1);
}

/**
 * Vale quando a ofensa é pra ele: "não é feio" e "eu sou feio" não contam.
 * @param {string} texto
 * @param {RegExp} palavrao
 */
function ofende(texto, palavrao) {
  const achado = palavrao.exec(texto);
  if (!achado) return false;
  const antes = texto.slice(0, achado.index).trim().split(" ").slice(-3).join(" ");
  return !/\bnao\b/.test(antes) && !/\b(?:eu sou|^sou|eu to|eu tava)(?: (?:muito|bem|meio))?$/.test(antes);
}

/**
 * Descobre o assunto da frase.
 * @param {string} texto
 * @returns {"nome" | "feio" | "xingo" | "desculpa" | "quem" | "elogio" | "oi" | "conversa" | "nada"}
 */
export function assunto(texto) {
  const frase = normaliza(texto);
  if (!frase) return "nada";
  if (ofende(frase, FEIO)) return "feio";
  if (ofende(frase, XINGO)) return "xingo";
  if (DIZ_NOME.test(frase) || (SOU_O_CRIADOR.test(frase) && ehCriador(frase))) return "nome";
  if (FEIO.test(frase) || XINGO.test(frase)) return "conversa";
  if (DESCULPA.test(frase)) return "desculpa";
  if (QUEM.test(frase)) return "quem";
  if (ELOGIO.test(frase) && !/\bnao\b/.test(frase)) return "elogio";
  if (OI.test(frase)) return "oi";
  return "conversa";
}
