// Os números do mod ficam todos aqui: dá pra mexer e o resto se ajeita sozinho.
// Tempo é em ticks (20 ticks = 1 segundo) e velocidade é em blocos por segundo.

/** Quem falar esse nome é o criador: com ele o Desconhecido nunca vira monstro. */
export const NOME_CRIADOR = "thomas";

/** Quanto a raiva sobe (em %) a cada coisa que fazem com ele. */
export const RAIVA = {
  bater: 5,
  trolar: 10,
  feio: 25,
  desculpa: -10,
};

/**
 * Com 100% ele vira monstro. Antes disso ele avisa nesses pontos.
 * @type {{ raiva: number, fala: import("./voz.js").Fala }[]}
 */
export const AVISOS = [
  { raiva: 75, fala: "aviso_75" },
  { raiva: 50, fala: "aviso_50" },
];

export const ENTRADA = {
  esperaMinima: 50,
  esperaMaxima: 110,
  /** O ícone espera 10 segundos alguém tocar nele. Tem que bater com a animação dele. */
  duracaoIcone: 200,
  distancia: 2.8,
  /** Quem anda mais que isso não quer ir: o ícone para de ir atrás. */
  desistencia: 4,
};

/** O Natural Disaster. O que cada desastre faz está em natural_disaster/desastres.js. */
export const ILHA = {
  /** Quanto tempo o mapa tem pra abrir antes de desistir da viagem. */
  paciencia: 900,
  /** Na torre, antes de cada rodada. */
  espera: 200,
  /** Já na ilha, sem saber qual vai ser o desastre. */
  suspense: 140,
  desastre: 800,
  /** Comemorando, antes de voltar pra torre. */
  festa: 90,
  /** Quanto da vida (que vai até 100) volta por segundo pra quem não está se machucando. */
  cura: 1,
};

export const NPC = {
  /** Mais longe que isso ele aparece do lado do jogador. */
  longe: 24,
  alcanceVoz: 40,
  /** Quem usar uma coisa da lista ITENS_TROLAGEM a essa distância dele tá trolando. */
  alcanceTrolagem: 1.8,
};

export const MONSTRO = {
  /** O jogador correndo e pulando faz uns 7. */
  velocidadeMinima: 9,
  velocidadeMaxima: 17,
  /** Sempre esse tanto mais rápido que o jogador, mesmo com poção ou cavalo. */
  vantagem: 1.3,
  /** Tempo que o jogador tem pra fugir enquanto ele ruge. */
  vantagemInicial: 44,
  /** Igual ao minecraft:attack de entities/desconhecido.json. */
  dano: 7,
  longe: 32,
};

/** Flechada conta como pancada; o resto que jogarem nele (bola de neve, ovo...) é trolagem. */
export const PROJETEIS_QUE_BATEM = ["minecraft:arrow", "minecraft:thrown_trident", "minecraft:fireball"];

/** Usar isso em cima ou do lado dele é trolagem. */
export const ITENS_TROLAGEM = [
  "minecraft:water_bucket",
  "minecraft:lava_bucket",
  "minecraft:powder_snow_bucket",
  "minecraft:flint_and_steel",
  "minecraft:fire_charge",
  "minecraft:tnt",
  "minecraft:web",
  "minecraft:anvil",
  "minecraft:chipped_anvil",
  "minecraft:damaged_anvil",
];
