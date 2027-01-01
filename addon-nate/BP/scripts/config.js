export const VERSAO = "1.2.0";
export const DIM = "nate:sala";
export const ITEM = "nate:botao_elevador";
export const GRAVATA = "nate:gravata";
export const Y = 64; // chão da sala
export const PASSO = 64; // distância entre as salas: cada jogador tem a dele

export const GESTOS = [
  { id: 1, nome: "PEDRA", icone: "textures/nate/pedra" },
  { id: 2, nome: "PAPEL", icone: "textures/nate/papel" },
  { id: 3, nome: "TESOURA", icone: "textures/nate/tesoura" },
];
/** O gesto que ganha de `g`. */
export const ganhaDe = (g) => (g % 3) + 1;
/** 1 = jogador ganhou, -1 = Nate ganhou, 0 = empate. */
export const resultado = (jogador, nate) => (jogador === nate ? 0 : jogador === ganhaDe(nate) ? 1 : -1);

export const VITORIAS = 3; // ganha a partida
export const DERROTAS = 2; // perde a partida (e um dedo)
export const DEDOS = 5;

export const FINAIS = {
  recusa: { n: 1, morte: true, nome: "Dever de Biologia", texto: "Você recusou o convite dela.", dica: "Arrume uma desculpa bem esfarrapada." },
  elevador: { n: 2, morte: true, nome: "Abaixo do Térreo", texto: "O elevador não estava subindo.", dica: "Saia da mesa e tente fugir." },
  dedos: { n: 3, morte: true, nome: "Mão Vazia", texto: "Não sobrou dedo pra jogar.", dica: "Perca. Perca muito." },
  fuga: { n: 4, nome: "A Saída", texto: "Ela cumpriu a palavra. Desta vez.", dica: "Ganhe uma partida e peça o óbvio, com educação." },
  pacto: { n: 5, nome: "O Pacto", texto: "Você saiu rico. E acompanhado.", dica: "Ganhe uma partida e seja ganancioso." },
  amiga: { n: 6, nome: "Hora do Chá", texto: "Faz muito tempo que ninguém conversava com ela.", dica: "Deixe ela de ótimo humor e ganhe." },
  loop: { n: 7, nome: "De Novo", texto: "Você já esteve aqui antes.", dica: "Irrite a Nate e ganhe de 3 a 0." },
};
