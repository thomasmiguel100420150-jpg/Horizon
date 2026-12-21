// Os oito desastres. Cada um roda até o tempo dele acabar: quem conta o tempo é o jogo.js.
import { particulas, som, tenta } from "../mundo.js";
import * as arena from "./arena.js";
import { sorteia } from "./cena.js";

/**
 * @typedef {import("@minecraft/server").Vector3} Vector3
 * @typedef {import("@minecraft/server").VectorXZ} VectorXZ
 * @typedef {import("./arena.js").Acao} Acao
 * @typedef {import("./cena.js").Cena} Cena
 *
 * @typedef {object} Desastre
 * @property {string} nome
 * @property {string} dica aparece embaixo do nome quando ele começa
 * @property {import("../voz.js").Fala} fala o que o Desconhecido grita
 * @property {string} nevoa uma das névoas de RP/fogs
 * @property {(cena: Cena) => Acao} acontece
 */

const VOLTA = 2 * Math.PI;

/** Onde fica a casa, contando o telhado. */
const daCasa = () => ({ x: sorteia(-14, 16), z: sorteia(-10, 7) });

// ---------------------------------------------------------------- meteoros

/** Pedras pegando fogo que caem na diagonal, todas do mesmo lado, igual na imagem do ícone. @param {Cena} cena */
function* meteoros(cena) {
  const lado = sorteia(0, VOLTA);
  for (;;) {
    cena.comeca(meteoro(cena, Math.random() < 0.55 ? cena.pertoDeAlguem(5) : cena.qualquerLugar(), lado));
    yield* arena.pausa(sorteia(26, 40) - 16 * cena.progresso);
  }
}

/** Quantos ticks o meteoro leva pra chegar: é o tempo de sair de cima do círculo. */
const QUEDA = 36;

/**
 * @param {Cena} cena
 * @param {VectorXZ} onde
 * @param {number} lado
 */
function* meteoro(cena, { x, z }, lado) {
  const topo = cena.topo(x, z);
  if (!topo) return;
  const alvo = arena.em(x, topo.y + 1, z);
  const passo = { x: (-Math.cos(lado) * 24) / QUEDA, y: -40 / QUEDA, z: (-Math.sin(lado) * 24) / QUEDA };
  const inicio = { x: alvo.x - passo.x * QUEDA, y: alvo.y + 40, z: alvo.z - passo.z * QUEDA };
  som(cena.dim, "mob.ghast.fireball", alvo, 3, 0.5);
  yield* cena.comCoisa("desconhecido:meteoro", inicio, function* (pedra) {
    for (let i = 0; i < QUEDA; i++) {
      cena.anda(pedra, passo);
      if (i % 9 === 0) particulas(cena.dim, "desconhecido:alvo", { ...alvo, y: alvo.y + 0.08 });
      yield;
    }
  });
  cena.explode(alvo, 3.1, 90, 14);
  for (let i = 0; i < 3; i++) cena.acende(x + sorteia(-4, 4), z + sorteia(-4, 4));
}

// ---------------------------------------------------------------- água

/** A água sobe devagar até cobrir o primeiro andar inteiro. @param {Cena} cena */
function* enchente(cena) {
  cena.comeca(naAgua(cena, 6));
  for (let y = arena.MAR + 1; y <= 5; y++) {
    yield* arena.andarDeAgua(y, true);
    for (const { jogador } of cena.vivos) tenta(() => jogador.playSound("liquid.water", { volume: 0.8, pitch: 0.7 }));
    yield* arena.pausa(38);
  }
}

/** Ficar na água vai tirando vida. @param {Cena} cena @param {number} dano */
function* naAgua(cena, dano) {
  for (;;) {
    for (const p of cena.vivos) if (p.jogador.isInWater) cena.fere(p, dano);
    yield* arena.pausa(10);
  }
}

/** Duas ondas gigantes: a segunda vem do outro lado e é mais alta. @param {Cena} cena */
function* tsunami(cena) {
  const lado = Math.floor(sorteia(0, 4));
  cena.comeca(naAgua(cena, 9));
  cena.comeca(cena.ambiente("elytra.loop", 200, 0.5, 0.5));
  yield* arena.pausa(60);
  yield* onda(cena, lado, 6);
  yield* arena.pausa(30);
  yield* onda(cena, lado ^ 2, 8);
}

/**
 * Atravessa o mar de ponta a ponta levando tudo.
 * @param {Cena} cena
 * @param {number} lado 0 e 2 vão pelo x, 1 e 3 vão pelo z; 0 e 1 vão, 2 e 3 vêm
 * @param {number} alto
 */
function* onda(cena, lado, alto) {
  const sentido = lado < 2 ? 1 : -1;
  const peloX = lado % 2 === 0;
  // a altura da água em cada fatia, da ponta da onda até o rabo dela
  const fatias = [alto - 7, alto - 3, alto - 1, alto, alto, alto - 2, alto - 5, alto - 9].map((y) => Math.max(y, arena.MAR));
  /** @type {(k: number, de: number, ate: number, agua: boolean) => void} */
  const muda = (k, de, ate, agua) => {
    const meia = Math.floor(Math.sqrt(arena.RAIO ** 2 - k * k));
    const fixo = k * sentido;
    arena.fatiaDeAgua(peloX ? [fixo, de, -meia] : [-meia, de, fixo], peloX ? [fixo, ate, meia] : [meia, ate, fixo], agua);
  };
  for (let ponta = -arena.RAIO; ponta <= arena.RAIO + fatias.length; ponta++) {
    for (let i = 0; i <= fatias.length; i++) {
      if (Math.abs(ponta - i) > arena.RAIO) continue;
      const antes = fatias[i - 1] ?? arena.MAR;
      const agora = fatias[i] ?? arena.MAR;
      if (agora > antes) muda(ponta - i, antes + 1, agora, true);
      else if (agora < antes) muda(ponta - i, agora + 1, antes, false);
    }
    levaTudo(cena, { peloX, sentido, ponta, alto, grossa: fatias.length });
    yield* arena.pausa(3);
  }
}

/**
 * A ponta da onda quebra a casa, e quem está dentro da água vai junto.
 * @param {Cena} cena
 * @param {{ peloX: boolean, sentido: number, ponta: number, alto: number, grossa: number }} onda
 */
function levaTudo(cena, { peloX, sentido, ponta, alto, grossa }) {
  const rumo = peloX ? { x: sentido, z: 0 } : { x: 0, z: sentido };
  const fixo = ponta * sentido;
  if (Math.abs(fixo) < 17) {
    const pontos = [];
    for (let i = 0; i < 34; i++) {
      const y = Math.floor(sorteia(1, alto + 1));
      pontos.push(peloX ? arena.em(fixo, y, Math.floor(sorteia(-10, 8))) : arena.em(Math.floor(sorteia(-14, 17)), y, fixo));
    }
    const empurra = () => ({ x: rumo.x * sorteia(0.2, 0.5), y: sorteia(0.2, 0.5), z: rumo.z * sorteia(0.2, 0.5) });
    if (cena.arranca(pontos, empurra, 3)) som(cena.dim, "random.explode", pontos[0], 1.5, 0.6);
  }
  const crista = peloX ? arena.em(fixo, alto, sorteia(-30, 30)) : arena.em(sorteia(-30, 30), alto, fixo);
  particulas(cena.dim, "desconhecido:espuma", crista, 2, 3);
  for (const p of cena.vivos) {
    const { x, z } = arena.aqui(p.jogador.location);
    const atras = ponta - (peloX ? x : z) * sentido;
    if (atras < -1 || atras > grossa || !p.jogador.isInWater) continue;
    tenta(() => p.jogador.applyKnockback({ x: rumo.x * 0.6, z: rumo.z * 0.6 }, 0.25));
  }
}

// ---------------------------------------------------------------- terremoto

/** A ilha treme, a casa vai caindo aos pedaços e o chão abre. @param {Cena} cena */
function* terremoto(cena) {
  for (let i = 0; ; i++) {
    if (i % 20 === 0) cena.treme(0.3 + 0.45 * cena.progresso, 1.2);
    if (i % 14 === 0) som(cena.dim, "random.explode", arena.em(sorteia(-20, 20), 0, sorteia(-16, 16)), 1.2, 0.5);
    if (i % 130 === 40) cena.comeca(rachadura(cena));
    if (i % 6 === 0) desaba(cena);
    yield;
  }
}

/** Um pedaço da casa se solta e cai. @param {Cena} cena */
function desaba(cena) {
  const { x, z } = daCasa();
  const topo = cena.topo(x, z);
  if (!topo || topo.y < 1) return;
  const onde = arena.em(topo.x, topo.y, topo.z);
  const cai = () => ({ x: sorteia(-0.2, 0.2), y: sorteia(0, 0.2), z: sorteia(-0.2, 0.2) });
  if (cena.arranca(cena.bola(onde, sorteia(1, 2)), cai, 8)) som(cena.dim, "dig.stone", onde, 2, 0.6);
}

/** O chão abre em zigue-zague de uma ponta à outra. Uma poeira avisa onde vai abrir. @param {Cena} cena */
function* rachadura(cena) {
  const rumo = sorteia(0, VOLTA);
  const caminho = [];
  let x = -Math.cos(rumo) * 21;
  let z = -Math.sin(rumo) * 17;
  for (let i = 0; i < 42; i++) {
    caminho.push({ x: Math.floor(x), z: Math.floor(z) });
    const desvio = rumo + sorteia(-0.9, 0.9);
    x += Math.cos(desvio);
    z += Math.sin(desvio);
  }
  const AVISO = 8;
  for (let i = -AVISO; i < caminho.length; i++) {
    const logo = caminho[i + AVISO];
    if (logo) particulas(cena.dim, "desconhecido:poeira", arena.em(logo.x + 0.5, 1.1, logo.z + 0.5));
    const agora = caminho[i];
    if (agora) {
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1]]) arena.abreChao(agora.x + dx, agora.z + dz);
      if (i % 3 === 0) som(cena.dim, "dig.gravel", arena.em(agora.x, 0, agora.z), 2, 0.5);
    }
    yield* arena.pausa(3);
  }
}

// ---------------------------------------------------------------- tornado

/** Passeia pela ilha chupando a casa, os blocos soltos e quem chegar perto. @param {Cena} cena */
function* tornado(cena) {
  const lado = sorteia(0, VOLTA);
  cena.comeca(cena.ambiente("elytra.loop", 200, 0.9, 0.6));
  yield* cena.comCoisa("desconhecido:tornado", arena.em(Math.cos(lado) * 32, 0, Math.sin(lado) * 28), function* (funil) {
    let alvo = cena.qualquerLugar();
    const ritmo = { x: 0, z: 0 };
    for (let i = 0; ; i++) {
      const { x, z } = arena.aqui(funil.location);
      const longe = Math.max(Math.hypot(alvo.x - x, alvo.z - z), 0.1);
      if (longe < 2 || i % 120 === 119) alvo = Math.random() < 0.5 ? cena.pertoDeAlguem(3) : daCasa();
      const pressa = 0.14 + 0.05 * cena.progresso;
      ritmo.x += (((alvo.x - x) / longe) * pressa - ritmo.x) * 0.1;
      ritmo.z += (((alvo.z - z) / longe) * pressa - ritmo.z) * 0.1;
      cena.anda(funil, { ...ritmo, y: 0 });
      const centro = funil.location;
      if (i % 2 === 0) roda(cena, centro);
      if (i % 3 === 0) suga(cena, centro);
      yield;
    }
  });
}

/**
 * A velocidade de quem está rodando em volta do funil.
 * @param {Vector3} onde
 * @param {Vector3} centro
 */
function rodopio(onde, centro, forca = 1) {
  const [x, z] = [onde.x - centro.x, onde.z - centro.z];
  const longe = Math.max(Math.hypot(x, z), 0.5);
  return { x: ((-z - x * 0.35) / longe) * forca, z: ((x - z * 0.35) / longe) * forca };
}

/** @param {Cena} cena @param {Vector3} centro */
function suga(cena, centro) {
  const { x, z } = arena.aqui(centro);
  const angulo = sorteia(0, VOLTA);
  const longe = sorteia(0, 4.5);
  const topo = cena.topo(x + Math.cos(angulo) * longe, z + Math.sin(angulo) * longe);
  // do gramado ele arranca só um pouquinho
  if (!topo || (topo.y < 1 && Math.random() < 0.85)) return;
  const y = Math.random() < 0.6 ? topo.y : Math.max(topo.y - sorteia(0, 6), Math.min(topo.y, 1));
  const onde = arena.em(topo.x, Math.floor(y), topo.z);
  const sobe = (/** @type {Vector3} */ bloco) => ({ ...rodopio(bloco, centro, 0.45), y: sorteia(0.5, 0.9) });
  if (cena.arranca(cena.bola(onde, topo.y < 1 ? 1 : 1.6), sobe, 6)) som(cena.dim, "dig.stone", onde, 1.5, 0.7);
}

/** Os blocos soltos ficam girando no ar, e as pessoas são puxadas. @param {Cena} cena @param {Vector3} centro */
function roda(cena, centro) {
  for (const bloco of cena.voando.values()) {
    if (!bloco.isValid) continue;
    const onde = bloco.location;
    const longe = Math.hypot(onde.x - centro.x, onde.z - centro.z);
    const alto = onde.y - centro.y;
    if (longe > 9 || alto > 19) continue;
    bloco.applyImpulse({ ...rodopio(onde, centro, 0.07 + longe * 0.006), y: alto < 14 ? 0.1 : 0.04 });
  }
  for (const p of cena.vivos) {
    const onde = p.jogador.location;
    const longe = Math.hypot(onde.x - centro.x, onde.z - centro.z);
    if (longe > 9) continue;
    if (longe < 2.8) {
      tenta(() => p.jogador.applyKnockback(rodopio(onde, centro, 1.1), onde.y - centro.y < 9 ? 0.75 : 0.1));
      cena.fere(p, 16, true);
    } else if (cena.tick % 4 === 0 && p.jogador.isOnGround) {
      cena.empurra(p, centro, -0.16 - 0.3 * (1 - longe / 9), 0);
    }
  }
}

// ---------------------------------------------------------------- tempo ruim

/** @param {Cena} cena @param {string} gota */
function* chove(cena, gota) {
  for (;;) {
    cena.clima(gota);
    for (const { jogador } of cena.vivos) {
      tenta(() => jogador.playSound("ambient.weather.rain", { volume: 0.35, pitch: sorteia(0.9, 1.1) }));
    }
    yield* arena.pausa(8);
  }
}

/** Quem está sem teto em cima vai perdendo vida. @param {Cena} cena @param {number} dano */
function* aoRelento(cena, dano) {
  for (;;) {
    for (const p of cena.vivos) if (!cena.abrigado(p)) cena.fere(p, dano);
    yield* arena.pausa(10);
  }
}

/** Raio procura gente do lado de fora e o ponto mais alto da casa. @param {Cena} cena */
function* raios(cena) {
  cena.comeca(chove(cena, "desconhecido:chuva"));
  for (;;) {
    cena.comeca(raio(cena, Math.random() < 0.6 ? cena.pertoDeAlguem(3) : cena.qualquerLugar()));
    yield* arena.pausa(sorteia(36, 52) - 14 * cena.progresso);
  }
}

/** @param {Cena} cena @param {VectorXZ} onde */
function* raio(cena, { x, z }) {
  const topo = cena.topo(x, z);
  if (!topo) return;
  const alvo = arena.em(x, topo.y + 1, z);
  // as faíscas avisam onde ele vai cair
  for (let i = 0; i < 6; i++) {
    particulas(cena.dim, "desconhecido:faisca", alvo);
    if (i % 2 === 0) som(cena.dim, "power.on.sculk_sensor", alvo, 1, 1.4 + i / 10);
    yield* arena.pausa(4);
  }
  tenta(() => cena.dim.spawnEntity("minecraft:lightning_bolt", alvo));
  cena.explode(alvo, 1.7, 80, 5);
  cena.acende(x + sorteia(-2, 2), z + sorteia(-2, 2));
}

/** A chuva come tudo que pega: primeiro o telhado, depois o que estava embaixo dele. @param {Cena} cena */
function* chuvaAcida(cena) {
  cena.comeca(chove(cena, "desconhecido:chuva_acida"));
  cena.comeca(aoRelento(cena, 5));
  for (;;) {
    const { x, z } = daCasa();
    const topo = Math.random() < 0.6 + cena.progresso ? cena.topo(x, z) : undefined;
    if (topo && topo.y >= 1) {
      const onde = arena.em(topo.x, topo.y, topo.z);
      cena.dim.setBlockType(onde, "minecraft:air");
      particulas(cena.dim, "desconhecido:acido", { x: onde.x + 0.5, y: onde.y + 0.6, z: onde.z + 0.5 });
      if (Math.random() < 0.2) som(cena.dim, "random.fizz", onde, 0.8, sorteia(0.7, 1.2));
    }
    yield;
  }
}

/** Frio de verdade: só dentro da casa dá pra aguentar, e o vento vai levando o telhado. @param {Cena} cena */
function* nevasca(cena) {
  const vento = sorteia(0, VOLTA);
  cena.comeca(chove(cena, "desconhecido:neve"));
  cena.comeca(cena.ambiente("elytra.loop", 200, 0.7, 1.1));
  cena.comeca(aoRelento(cena, 4));
  for (let i = 0; ; i++) {
    for (let n = 0; n < 5; n++) junta(cena);
    if (i % 80 === 50) rajada(cena, vento);
    yield;
  }
}

/** Um montinho de neve no chão. @param {Cena} cena */
function junta(cena) {
  const { x, z } = cena.qualquerLugar();
  const topo = cena.topo(x, z);
  if (!topo || topo.y > 0) return;
  const onde = arena.em(topo.x, topo.y + 1, topo.z);
  tenta(() => {
    if (cena.dim.getBlock(onde)?.isAir) cena.dim.setBlockType(onde, "minecraft:snow_layer");
  });
}

/** @param {Cena} cena @param {number} vento */
function rajada(cena, vento) {
  const [x, z] = [Math.cos(vento), Math.sin(vento)];
  for (const p of cena.vivos) {
    tenta(() => p.jogador.playSound("wind_charge.burst", { volume: 1, pitch: 0.6 }));
    if (!cena.abrigado(p)) tenta(() => p.jogador.applyKnockback({ x: x * 0.8, z: z * 0.8 }, 0.25));
  }
  const voa = () => {
    const forca = sorteia(0.4, 0.8);
    return { x: x * forca, y: sorteia(0.25, 0.6), z: z * forca };
  };
  for (let i = 0; i < 2 + 3 * cena.progresso; i++) {
    const canto = daCasa();
    const topo = cena.topo(canto.x, canto.z);
    if (topo && topo.y > 5) cena.arranca(cena.bola(arena.em(topo.x, topo.y, topo.z), 1.7), voa, 8);
  }
}

// ---------------------------------------------------------------- a lista

/** @type {Record<string, Desastre>} */
export const DESASTRES = {
  meteoros: {
    nome: "§6CHUVA DE METEOROS",
    dica: "Foge dos círculos vermelhos!",
    fala: "desastre_meteoros",
    nevoa: "desconhecido:fogo",
    acontece: meteoros,
  },
  enchente: {
    nome: "§9ENCHENTE",
    dica: "Sobe pro segundo andar!",
    fala: "desastre_enchente",
    nevoa: "desconhecido:tempestade",
    acontece: enchente,
  },
  terremoto: {
    nome: "§eTERREMOTO",
    dica: "Sai de perto da casa e olha onde pisa!",
    fala: "desastre_terremoto",
    nevoa: "desconhecido:ventania",
    acontece: terremoto,
  },
  tornado: {
    nome: "§7TORNADO",
    dica: "Corre pra longe dele!",
    fala: "desastre_tornado",
    nevoa: "desconhecido:tempestade",
    acontece: tornado,
  },
  raios: {
    nome: "§dTEMPESTADE DE RAIOS",
    dica: "Entra na casa e foge das faíscas!",
    fala: "desastre_raios",
    nevoa: "desconhecido:tempestade",
    acontece: raios,
  },
  acida: {
    nome: "§aCHUVA ÁCIDA",
    dica: "Fica debaixo de um teto!",
    fala: "desastre_acida",
    nevoa: "desconhecido:acida",
    acontece: chuvaAcida,
  },
  nevasca: {
    nome: "§bNEVASCA",
    dica: "Entra na casa ou você congela!",
    fala: "desastre_nevasca",
    nevoa: "desconhecido:nevasca",
    acontece: nevasca,
  },
  tsunami: {
    nome: "§3TSUNAMI",
    dica: "Corre pro telhado!",
    fala: "desastre_tsunami",
    nevoa: "desconhecido:tempestade",
    acontece: tsunami,
  },
};
