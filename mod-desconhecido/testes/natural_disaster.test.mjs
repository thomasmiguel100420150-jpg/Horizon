// Joga o Natural Disaster num Minecraft de mentira. Rodar com: node --test testes/*.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { ICONE, longe, mundoNovo } from "./jogo.mjs";

const { DESASTRES } = await import("../BP/scripts/natural_disaster/desastres.js");
const SAIDA = "desconhecido:volta";
const PROTECAO = ["minecraft:resistance", "minecraft:fire_resistance", "minecraft:water_breathing"];
const CASA = { x: 0.5, y: 64, z: 0.5 };

/** Um mundo com umas ajudas a mais, pra jogar na ilha. */
async function mundoComIlha() {
  const jogo = await mundoNovo();
  const { em, aqui } = await import(`../BP/scripts/natural_disaster/arena.js?v=${jogo.vez}`);
  const { ILHA } = await import(`../BP/scripts/config.js?v=${jogo.vez}`);
  Object.assign(jogo, {
    em,
    ILHA,
    onde: (quem) => aqui(quem.location),
    naTorre: (quem) => jogo.onde(quem).y > 15 && jogo.onde(quem).y < 30,
    naIlha: (quem) => Math.abs(jogo.onde(quem).y) < 15,
    viu: (quem, titulo) => quem.titulos.some((um) => um.includes(titulo)),
    escolhe: (desastre) =>
      jogo.system.afterEvents.scriptEventReceive.dispara({ id: "desconhecido:desastre", message: desastre }),
    async ate(oQue, ticks, porque) {
      assert.notEqual(await jogo.passa(ticks, oQue), -1, porque);
    },
    /** Entra no mundo e toca no ícone assim que ele aparece. */
    async tocaNoIcone(nome, jeito = "toca") {
      const novo = jogo.jogador(nome);
      novo.aoVerJanela = () => nome;
      const antes = jogo.corpos(ICONE).length;
      await jogo.ate(() => jogo.corpos(ICONE).length > antes, 200, "o ícone apareceu");
      await jogo.passa(20);
      novo[jeito](jogo.corpos(ICONE).at(-1));
      return novo;
    },
    /** Vai pra ilha e espera a rodada começar. */
    async jogaRodada(nome, desastre) {
      jogo.escolhe(desastre);
      const novo = await jogo.tocaNoIcone(nome);
      await jogo.ate(() => jogo.viu(novo, "§l§"), 1200, "a rodada começou");
      return novo;
    },
    blocos: () => new Map(jogo.ceu.blocos),
    coisas: () => jogo.ceu.entidades.filter((um) => /meteoro|tornado|onda|falling_block|item/.test(um.typeId)).length,
  });
  return jogo;
}

test("tocar ou bater no ícone leva pra torre, e lá ele se apresenta e começa a rodada", async () => {
  for (const jeito of ["toca", "bate"]) {
    const jogo = await mundoComIlha();
    const ana = await jogo.tocaNoIcone("Ana", jeito);
    await jogo.ate(() => jogo.naTorre(ana), 200, "chegou na torre");
    assert.equal(ana.modo, "Adventure");
    assert.equal(jogo.corpos(ICONE).length, 0);
    assert.ok(jogo.viu(ana, "NATURAL DISASTER"));
    await jogo.passa(20);
    assert.equal(jogo.corpos(SAIDA).length, 1, "tem como voltar");
    assert.ok(jogo.ceu.solido(ana.location.x, ana.location.y - 0.5, ana.location.z), "tem chão embaixo");
    await jogo.conhece(ana);
    assert.ok(longe(jogo.npc(), ana) < 8, "ele foi junto");
    await jogo.ate(() => jogo.naIlha(ana), 300, "foi pra ilha");
    assert.ok(jogo.ceu.solido(ana.location.x, ana.location.y - 0.5, ana.location.z), "caiu no gramado");
    await jogo.ate(() => jogo.viu(ana, "§l§"), 200, "o desastre começou");
    assert.deepEqual(jogo.vozes().slice(0, 4), ["ola", "nome_lindo", "ilha_chegou", "ilha_comeca"]);
    assert.match(jogo.vozes()[4], /^desastre_/);
    jogo.semErros();
  }
});

test("cada desastre roda inteiro, para quando acaba e a ilha volta a ser como era", async () => {
  for (const [id, { nome, fala }] of Object.entries(DESASTRES)) {
    const jogo = await mundoComIlha();
    jogo.escolhe(id);
    const ana = await jogo.tocaNoIcone("Ana");
    await jogo.ate(() => jogo.naIlha(ana), 1200, id);
    const antes = jogo.blocos();
    await jogo.ate(() => jogo.viu(ana, `§l${nome}`), 200, id);
    assert.equal(jogo.vozes().at(-1), fala);
    ana.aCadaTick = () => (jogo.system.currentTick % 50 ? undefined : ana.poe(jogo.em(8, 12, -2))); // no telhado
    let mudou = 0;
    const fim = () => {
      if (jogo.system.currentTick % 40 === 0) {
        mudou = Math.max(mudou, [...antes].filter(([lugar, tipo]) => jogo.ceu.blocos.get(lugar) !== tipo).length);
      }
      return /SOBREVIVEU|PERDEU/.test(ana.titulos.at(-1));
    };
    await jogo.ate(fim, jogo.ILHA.desastre + 10, id);
    if (id !== "enchente") assert.ok(mudou > 20, `${id} estragou ${mudou} blocos`);
    ana.aCadaTick = () => {};
    await jogo.ate(() => jogo.naTorre(ana), 200, id);
    await jogo.passa(150);
    assert.equal(jogo.coisas(), 0, `${id} não deixou nada pra trás`);
    assert.deepEqual([...jogo.blocos()].sort(), [...antes].sort(), id);
    jogo.semErros();
  }
});

test("quem se protege ganha, e quem fica no lugar errado perde e volta pra torre", async () => {
  const lugares = {
    enchente: { certo: [-2, 7, 0], errado: [-2, 1, 12] },
    nevasca: { certo: [-2, 1, 0], errado: [-2, 1, 12] },
    tsunami: { certo: [-4, 18, -3], errado: [-2, 1, 12] },
  };
  for (const [id, { certo, errado }] of Object.entries(lugares)) {
    const jogo = await mundoComIlha();
    const ana = await jogo.jogaRodada("Ana", id);
    ana.poe(jogo.em(...certo));
    await jogo.ate(() => jogo.viu(ana, "SOBREVIVEU"), jogo.ILHA.desastre + 10, `${id}: ganhou`);
    assert.match(jogo.vozes().at(-1), /^ilha_ganhou/);
    jogo.escolhe(id);
    await jogo.ate(() => jogo.vozes().filter((voz) => voz === DESASTRES[id].fala).length === 2, 900, "outra rodada");
    ana.poe(jogo.em(...errado));
    await jogo.ate(() => jogo.viu(ana, "PERDEU"), jogo.ILHA.desastre, `${id}: perdeu`);
    await jogo.passa(60);
    assert.ok(jogo.naTorre(ana) && ana.vivo && ana.vida === 20, "inteiro na torre");
    assert.match(jogo.vozes().at(-1), /^ilha_perdeu/);
    jogo.semErros();
  }
});

test("voltar pra casa devolve o lugar, o modo, a vida e os efeitos", async () => {
  const jeitos = {
    icone: async (jogo, ana) => ana.toca(jogo.corpos(SAIDA)[0]),
    menu: async (jogo, ana) => jogo.menu(ana, "Voltar"),
  };
  for (const [nome, volta] of Object.entries(jeitos)) {
    const jogo = await mundoComIlha();
    const ana = jogo.jogador("Ana");
    Object.assign(ana, { modo: "Creative", vida: 13, aoVerJanela: () => "Ana" });
    ana.addEffect("minecraft:fire_resistance", 900);
    await jogo.ate(() => jogo.corpos(ICONE).length, 200);
    ana.toca(jogo.corpos(ICONE)[0]);
    await jogo.conhece(ana);
    assert.equal(ana.modo, "Adventure");
    await volta(jogo, ana);
    await jogo.ate(() => ana.location.y === 64, 200, nome);
    await jogo.passa(20);
    assert.deepEqual(ana.location, CASA);
    assert.deepEqual([ana.modo, ana.vida], ["Creative", 13]);
    assert.equal(ana.efeitos.get("minecraft:fire_resistance").duration, 900);
    assert.ok(!ana.efeitos.has("minecraft:water_breathing"));
    assert.ok(longe(jogo.npc(), ana) < 8, "ele voltou junto");
    assert.deepEqual([jogo.ceu.areas.size, jogo.corpos(SAIDA).length], [0, 0], "a ilha desligou");
    // e dá pra ir de novo pelo menu
    await jogo.menu(ana, "Ir pro Natural Disaster");
    await jogo.ate(() => jogo.naTorre(ana), 400, "foi de novo");
    await jogo.ate(() => jogo.viu(ana, "§l§"), 600, "outra rodada");
    jogo.semErros();
  }
});

test("quem sai do mundo no meio do jogo acorda em casa", async () => {
  for (const espera of [2, 30, 60, 120, 400, 700, 1000]) {
    const jogo = await mundoComIlha();
    const ana = await jogo.tocaNoIcone("Ana");
    await jogo.passa(espera);
    const onde = ana.location;
    ana.sai();
    await jogo.passa(5);
    assert.equal(jogo.ceu.areas.size, 0, "a ilha desligou");
    assert.equal(jogo.ceu.entidades.length, 0, `não sobrou nada (${espera})`);
    const denovo = jogo.jogador("Ana", onde);
    Object.assign(denovo, { modo: ana.modo, efeitos: ana.efeitos, aoVerJanela: () => "Ana" });
    await jogo.passa(5);
    assert.deepEqual(denovo.location, CASA);
    assert.equal(denovo.modo, "Survival");
    assert.deepEqual([...denovo.efeitos.keys()].filter((efeito) => PROTECAO.includes(efeito)), espera > 1 ? ["minecraft:resistance"] : []);
    await jogo.conhece(denovo);
    jogo.semErros();
  }
});

test("se o mapa da ilha não abrir, ele desiste, devolve a pessoa e dá pra tentar depois", async () => {
  const jogo = await mundoComIlha();
  jogo.ceu.carregado = (x) => x < 1000;
  const ana = await jogo.tocaNoIcone("Ana");
  await jogo.ate(() => ana.mensagens.some((m) => /Não deu pra abrir/.test(m)), 1200, "avisou");
  await jogo.passa(2);
  assert.deepEqual(ana.location, CASA);
  assert.equal(jogo.ceu.areas.size, 0);
  await jogo.conhece(ana);
  jogo.ceu.carregado = () => true;
  await jogo.menu(ana, "Ir pro Natural Disaster");
  await jogo.ate(() => jogo.naTorre(ana), 400, "da segunda vez foi");
  jogo.semErros();
});

test("dois jogadores: um perde, o outro ganha, e cada um tem o seu Desconhecido", async () => {
  const jogo = await mundoComIlha();
  const ana = await jogo.jogaRodada("Ana", "enchente");
  const bia = await jogo.tocaNoIcone("Bia");
  await jogo.conhece(bia);
  assert.ok(jogo.naTorre(bia) && jogo.naIlha(ana), "quem chega no meio espera na torre");
  assert.equal(jogo.corpos().length, 2);
  ana.poe(jogo.em(-2, 7, 0));
  await jogo.ate(() => jogo.viu(ana, "SOBREVIVEU"), jogo.ILHA.desastre, "ganhou sozinha");
  jogo.escolhe("enchente");
  await jogo.ate(() => jogo.naIlha(ana) && jogo.naIlha(bia), 900, "as duas na próxima");
  await jogo.ate(() => jogo.viu(bia, "§l§"), 200);
  await jogo.passa(20);
  assert.match(ana.barras.at(-1), /Vivos: 2$/);
  ana.poe(jogo.em(-2, 7, 0));
  await jogo.ate(() => jogo.viu(bia, "PERDEU"), jogo.ILHA.desastre);
  await jogo.ate(() => ana.titulos.filter((um) => /SOBREVIVEU/.test(um)).length === 2, jogo.ILHA.desastre);
  assert.ok(!jogo.viu(ana, "PERDEU") && !jogo.viu(bia, "SOBREVIVEU"));
  // uma vai embora e a outra continua
  await jogo.ate(() => jogo.naTorre(ana), 200);
  await jogo.passa(30);
  ana.toca(jogo.corpos(SAIDA)[0]);
  await jogo.passa(80);
  assert.equal(ana.location.y, 64);
  assert.ok(jogo.naTorre(bia) && jogo.ceu.areas.size === 1);
  bia.sai();
  await jogo.passa(5);
  assert.equal(jogo.ceu.areas.size, 0);
  jogo.semErros();
});

test("cair no mar, voar pra fora, usar /tp e /kill", async () => {
  const jogo = await mundoComIlha();
  const ana = await jogo.jogaRodada("Ana", "enchente");
  ana.poe(jogo.em(30, -5, 0));
  await jogo.passa(3);
  assert.ok(jogo.viu(ana, "PERDEU"), "caiu no mar, perdeu");
  await jogo.ate(() => jogo.naTorre(ana), 60);
  await jogo.passa(20);
  ana.poe(jogo.em(90, 40, 0));
  await jogo.passa(3);
  assert.ok(jogo.naTorre(ana), "voou por cima da parede, voltou pra torre");
  await jogo.ate(() => jogo.naIlha(ana), 900);
  // morreu com itens: eles vão atrás dela quando ela renascer
  jogo.solta(jogo.ceu, "minecraft:item", jogo.em(1, 1, 12), "minecraft:diamond");
  jogo.solta(jogo.ceu, "minecraft:item", jogo.em(1, 1, 12), "minecraft:gray_concrete_powder");
  ana.morre("none");
  await jogo.passa(30);
  ana.renasce({ x: 9, y: 64, z: 9 });
  await jogo.passa(5);
  assert.deepEqual([ana.location.x, ana.modo], [9, "Survival"]);
  const itens = jogo.ceu.entidades.filter((um) => um.typeId === "minecraft:item");
  assert.deepEqual(itens.map((um) => [um.item, um.location.x]), [["minecraft:diamond", 9]]);
  // foi pra outro lugar com comando: devolve as coisas dela e deixa ela lá
  await jogo.passa(60);
  await jogo.menu(ana, "Ir pro Natural Disaster");
  await jogo.ate(() => jogo.naTorre(ana), 400);
  await jogo.passa(60);
  ana.poe({ x: 700, y: 64, z: 700 });
  await jogo.passa(5);
  assert.deepEqual([ana.location.x, ana.modo, jogo.ceu.areas.size], [700, "Survival", 0]);
  jogo.semErros();
});

test("na ilha ele também fica bravo, mas o monstro só assusta", async () => {
  const jogo = await mundoComIlha();
  jogo.ILHA.espera = 1e6; // fica na torre
  const leo = await jogo.tocaNoIcone("Leo");
  await jogo.conhece(leo);
  await jogo.passa(60);
  await jogo.viraMonstro(leo);
  await jogo.ate(() => jogo.viu(leo, "TE PEGUEI!"), 900, "pegou no susto");
  assert.ok(leo.vivo && leo.vida === 20);
  await jogo.passa(150);
  assert.equal(jogo.prop("forma"), "normal");
  jogo.semErros();
});
