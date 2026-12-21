// Joga a história inteira num Minecraft de mentira. Rodar com: node --test testes/*.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTRADA } from "../BP/scripts/config.js";
import { corre, ICONE, longe, mundoNovo, NPC } from "./jogo.mjs";

test("o ícone espera 10 segundos na frente do jogador, explode e ele surge, se apresenta e pergunta o nome", async () => {
  const jogo = await mundoNovo();
  const ana = jogo.jogador("Ana");
  ana.rotacao = { x: 0, y: 90 }; // olhando pra -X
  ana.aoVerJanela = () => "meu nome é ana";
  const quando = await jogo.passa(200, () => jogo.corpos(ICONE).length > 0);
  assert.ok(quando >= 50 && quando <= 120, `ícone no tick ${quando}`);
  await jogo.passa(20);
  const [icone] = jogo.corpos(ICONE);
  const naFrente = ana.location.x - icone.location.x;
  assert.ok(Math.abs(naFrente - ENTRADA.distancia) < 0.2 && Math.abs(icone.location.z - 0.5) < 0.2, "ícone na frente");
  assert.ok(Math.abs(icone.location.y + 1 - (64 + 1.62)) < 0.2, "ícone na altura dos olhos");
  assert.equal(jogo.corpos().length, 0);
  // vira a câmera: o ícone acompanha
  ana.rotacao = { x: 0, y: 0 };
  await jogo.passa(20);
  assert.ok(icone.location.z > 3 && Math.abs(icone.location.x - 0.5) < 0.3, "ícone acompanha o olhar");
  // mira um pouquinho pro lado, pra tocar nele: ele fica quieto
  const parado = icone.location;
  ana.rotacao = { x: 5, y: 15 };
  await jogo.passa(20);
  assert.deepEqual(icone.location, parado, "não foge do dedo");
  const sumiu = await jogo.passa(200, () => jogo.corpos(ICONE).length === 0);
  assert.equal(20 + 20 + 20 + sumiu, 200, "dez segundos na tela");
  assert.deepEqual(
    ana.barras.map((barra) => /(\d+)s$/.exec(barra)[1]),
    ["10", "9", "8", "7", "6", "5", "4", "3", "2", "1"],
  );
  assert.ok(ana.mensagens[0].includes("Toca no ícone"));
  assert.equal(jogo.corpos().length, 1, "ele apareceu");
  const npc = jogo.npc();
  assert.ok(npc.location.z > 2 && npc.location.z < 5 && npc.location.y === 64, "no chão, na frente do jogador");
  assert.ok(!jogo.ceu.areas.size && ana.location.y === 64, "ninguém foi pra ilha");
  assert.equal(jogo.prop("gesto"), "surgir");
  await jogo.passa(30);
  assert.deepEqual(jogo.vozes(), ["ola"]);
  assert.equal(jogo.prop("gesto"), "acenar");
  assert.equal(jogo.prop("falando"), true);
  assert.equal(ana.janelas.length, 0, "espera ele terminar de falar");
  await jogo.passa(70);
  assert.equal(jogo.prop("falando"), false);
  assert.equal(ana.janelas[0].campos[0].pergunta, "Olá, prazer! Sou Desconhecido. Qual seu nome?");
  await jogo.passa(25);
  assert.deepEqual(jogo.vozes(), ["ola", "nome_lindo"]);
  assert.ok(ana.mensagens.includes("<Ana> meu nome é ana"));
  assert.ok(ana.mensagens.some((m) => m.includes("Nossa! Esse nome é lindo!")));
  await jogo.passa(60);
  assert.ok(npc.grupos.has("desconhecido:livre") && npc.dono === ana, "segue o jogador");
  jogo.semErros();
});

test("quem sai andando não é perseguido pelo ícone", async () => {
  const jogo = await mundoNovo();
  const ana = jogo.jogador("Ana");
  await jogo.passa(200, () => jogo.corpos(ICONE).length > 0);
  ana.aCadaTick = corre(4.3);
  await jogo.passa(60);
  const [icone] = jogo.corpos(ICONE);
  const parado = icone.location;
  await jogo.passa(60);
  assert.deepEqual(icone.location, parado);
  ana.aCadaTick = () => {};
  await jogo.passa(120);
  assert.ok(longe(jogo.npc(), ana) < 6, "ele aparece perto do jogador, e não onde o ícone ficou");
  jogo.semErros();
});

test("com o nome Thomas ele reconhece o criador e nunca vira monstro", async () => {
  for (const resposta of ["thomas", "Thomas!", "meu nome é THOMAS"]) {
    const jogo = await mundoNovo();
    const thomas = await jogo.apresenta("Player123", resposta);
    assert.deepEqual(jogo.vozes(), ["ola", "thomas"]);
    assert.ok(thomas.mensagens.some((m) => m.includes("Thomas? Meu criador?")));
    assert.ok(jogo.mundo.registro.some((r) => r.nome === "desconhecido:gesto" && r.valor === "reverencia"));
    await jogo.bate(thomas, 60);
    for (let i = 0; i < 12; i++) await jogo.menu(thomas, "Chamar de feio");
    for (let i = 0; i < 12; i++) await jogo.menu(thomas, "Trolar", "Torta");
    assert.ok(!jogo.mundo.registro.some((r) => r.nome === "desconhecido:forma"), "nunca mudou de forma");
    assert.ok(jogo.vozes().includes("criador_limite"));
    assert.equal(thomas.etiquetas.size, 0);
    jogo.semErros();
  }
});

test("bater dá 5%, trolar 10% e chamar de feio 25%", async () => {
  const jogo = await mundoNovo();
  const leo = await jogo.apresenta("Leo");
  await jogo.bate(leo, 1);
  assert.equal(jogo.prop("raiva"), 5);
  assert.equal(jogo.npc().nameTag, "Desconhecido\n§cRaiva: 5%");
  assert.match(leo.barras.at(-1), /5%$/);
  await jogo.menu(leo, "Trolar", "Susto de creeper");
  assert.equal(jogo.prop("raiva"), 15);
  await jogo.menu(leo, "Chamar de feio");
  assert.equal(jogo.prop("raiva"), 40);
  await jogo.menu(leo, "Falar", "você é muito feio kkkk");
  assert.equal(jogo.prop("raiva"), 65);
  assert.ok(jogo.vozes().includes("aviso_50"));
  await jogo.menu(leo, "Falar", "você é bobo");
  assert.equal(jogo.prop("raiva"), 75);
  assert.ok(jogo.vozes().includes("aviso_75"));
  await jogo.menu(leo, "Falar", "desculpa");
  assert.equal(jogo.prop("raiva"), 65);
  // bola de neve é trolagem, flecha é pancada
  const joga = (typeId) =>
    jogo.world.afterEvents.projectileHitEntity.dispara({
      projectile: { typeId },
      source: leo,
      getEntityHit: () => ({ entity: jogo.npc() }),
    });
  joga("minecraft:snowball");
  await jogo.passa(25);
  assert.equal(jogo.prop("raiva"), 75);
  joga("minecraft:arrow");
  await jogo.passa(25);
  assert.equal(jogo.prop("raiva"), 80);
  // balde de água em cima dele
  const { x, y, z } = jogo.npc().location;
  jogo.world.afterEvents.playerInteractWithBlock.dispara({
    player: leo,
    block: jogo.ceu.getBlock({ x, y: y - 1, z }),
    beforeItemStack: { typeId: "minecraft:water_bucket" },
  });
  await jogo.passa(25);
  assert.equal(jogo.prop("raiva"), 90);
  // explosão de creeper não é culpa do jogador, TNT é
  jogo.npc().applyDamage(30, { cause: "entityExplosion", damagingEntity: { typeId: "minecraft:creeper" } });
  await jogo.passa(5);
  assert.equal(jogo.prop("raiva"), 90);
  assert.equal(jogo.npc().vida, 2000, "se recupera sozinho");
  jogo.semErros();
});

test("com 100% ele se transforma, corre mais que o jogador, pega e volta ao normal", async () => {
  for (const atritoAntes of [false, true]) {
    for (const spawnEventSozinho of [false, true]) {
      const jogo = await mundoNovo({ atritoAntes, spawnEventSozinho });
      const leo = await jogo.apresenta("Leo");
      await jogo.bate(leo, 20);
      assert.equal(jogo.prop("forma"), "transformando");
      assert.equal(jogo.vozes().at(-1), "limite");
      assert.equal(leo.titulos.length, 0);
      leo.aCadaTick = corre(5.6); // correndo desde que ele começou a se transformar
      await jogo.passa(80);
      assert.equal(jogo.prop("forma"), "monstro");
      assert.equal(jogo.corpos().length, 1);
      assert.deepEqual([...jogo.npc().grupos].sort(), ["desconhecido:chefe", "desconhecido:monstro", "desconhecido:sem_dono"]);
      assert.equal(leo.titulos[0], "§4§lCORRE!");
      const pegou = await jogo.passa(900, () => !leo.vivo);
      assert.notEqual(pegou, -1, "alcançou o jogador correndo");
      await jogo.passa(5);
      assert.equal(jogo.vozes().at(-1), "monstro_pegou");
      await jogo.passa(80);
      assert.equal(jogo.prop("forma"), "normal");
      assert.equal(jogo.prop("raiva"), 0);
      assert.equal(leo.etiquetas.size, 0);
      leo.aCadaTick = () => {};
      leo.renasce({ x: 0.5, y: 64, z: 0.5 });
      await jogo.passa(60);
      assert.equal(jogo.vozes().at(-1), "calmo");
      assert.ok(longe(jogo.npc(), leo) < 8, "voltou pra perto");
      assert.equal(jogo.corpos().length, 1);
      jogo.semErros();
    }
  }
});

test("ele é sempre mais rápido que o jogador, com ou sem poção", async () => {
  for (const atritoAntes of [false, true]) {
    for (const velocidade of [4.3, 5.6, 7.1, 9.5, 12]) {
      const jogo = await mundoNovo({ atritoAntes });
      const leo = await jogo.apresenta("Leo");
      await jogo.viraMonstro(leo);
      leo.poe({ x: 0.5, y: 64, z: jogo.npc().location.z + 24 });
      leo.aCadaTick = corre(velocidade);
      await jogo.passa(20);
      const antes = longe(jogo.npc(), leo);
      const andou = jogo.npc().location.z;
      await jogo.passa(20);
      const ritmo = jogo.npc().location.z - andou;
      assert.ok(longe(jogo.npc(), leo) < antes, `a ${velocidade} ele chega mais perto`);
      assert.ok(ritmo > velocidade * 1.1 && ritmo < 21, `jogador a ${velocidade}, monstro a ${ritmo.toFixed(1)}`);
      assert.notEqual(await jogo.passa(600, () => !leo.vivo), -1, `alcança quem foge a ${velocidade}`);
      jogo.semErros();
    }
  }
});

test("mesmo se o cérebro do bicho falhar ele alcança e ataca", async () => {
  const jogo = await mundoNovo({ cerebro: false });
  const leo = await jogo.apresenta("Leo");
  await jogo.viraMonstro(leo);
  leo.poe({ x: 14, y: 64, z: 18 });
  assert.notEqual(await jogo.passa(400, () => !leo.vivo), -1);
  jogo.semErros();
});

test("no criativo e no pacífico ele pega no susto, sem machucar", async () => {
  for (const cerebro of [true, false]) {
    for (const pacifico of [true, false]) {
      const jogo = await mundoNovo({ cerebro, dificuldade: pacifico ? "Peaceful" : "Normal" });
      const leo = await jogo.apresenta("Leo");
      if (!pacifico) leo.modo = "Creative";
      await jogo.viraMonstro(leo);
      leo.poe({ x: 0.5, y: 64, z: 22 });
      leo.aCadaTick = corre(5.6);
      assert.notEqual(await jogo.passa(900, () => leo.titulos.includes("§4§lTE PEGUEI!")), -1);
      assert.equal(leo.vida, 20);
      await jogo.passa(150);
      assert.equal(jogo.prop("forma"), "normal");
      assert.equal(jogo.vozes().at(-1), "calmo");
      jogo.semErros();
    }
  }
});

test("não adianta subir numa torre, se trancar, voar baixinho ou trocar de mundo", async () => {
  const lugares = {
    torre: (jogo, leo) => {
      for (let y = 64; y < 70; y++) jogo.ceu.poe(20, y, 20);
      leo.poe({ x: 20.5, y: 70, z: 20.5 });
    },
    casinha: (jogo, leo) => {
      for (let x = 18; x <= 22; x++)
        for (let z = 18; z <= 22; z++)
          for (let y = 64; y <= 67; y++) if (x % 4 === 2 || z % 4 === 2 || y === 67) jogo.ceu.poe(x, y, z);
      leo.poe({ x: 20.5, y: 64, z: 20.5 });
    },
    voando: (jogo, leo) => {
      leo.modo = "Creative";
      leo.poe({ x: 12, y: 71, z: 12 });
    },
    nether: (jogo, leo) => leo.poe({ x: 3, y: 64, z: 3 }, jogo.dimensoes.nether),
    longe: (jogo, leo) => leo.poe({ x: 300, y: 64, z: 300 }),
    muro: (jogo, leo) => {
      for (let x = -40; x < 40; x++) for (let y = 64; y < 69; y++) jogo.ceu.poe(x, y, 12);
      leo.poe({ x: 0.5, y: 64, z: 16 });
    },
  };
  for (const [nome, foge] of Object.entries(lugares)) {
    const jogo = await mundoNovo();
    const leo = await jogo.apresenta("Leo");
    await jogo.viraMonstro(leo);
    foge(jogo, leo);
    const pegou = await jogo.passa(1200, () => !leo.vivo || leo.titulos.includes("§4§lTE PEGUEI!"));
    assert.notEqual(pegou, -1, nome);
    assert.equal(jogo.corpos().length, 1, nome);
    jogo.semErros();
  }
});

test("se o jogador derrotar o monstro ele volta e se rende", async () => {
  const jogo = await mundoNovo();
  const leo = await jogo.apresenta("Leo");
  await jogo.viraMonstro(leo);
  leo.vida = 1e9;
  while (jogo.corpos().length && jogo.prop("forma") === "monstro") {
    leo.bate(jogo.npc(), 30);
    await jogo.passa(5);
  }
  await jogo.passa(90);
  assert.equal(jogo.prop("forma"), "normal");
  assert.equal(jogo.prop("raiva"), 0);
  assert.equal(jogo.vozes().at(-1), "derrotado");
  assert.ok(jogo.npc().grupos.has("desconhecido:livre"));
  jogo.semErros();
});

test("sem responder o nome ele cobra, pergunta de novo e depois dá pra dizer no menu", async () => {
  const jogo = await mundoNovo();
  const leo = jogo.jogador("Leo");
  leo.ocupadoAte = 430; // chat aberto ou mundo carregando
  await jogo.passa(900);
  assert.deepEqual(jogo.vozes(), ["ola", "sem_nome", "sem_nome"]);
  assert.equal(leo.janelas.length, 2);
  await jogo.menu(leo, "Dizer meu nome", "Léo");
  assert.equal(jogo.vozes().at(-1), "nome_lindo");
  await jogo.passa(60);
  await jogo.menu(leo, undefined);
  assert.ok(!leo.janelas.at(-1).botoes.includes("Dizer meu nome"), "já sabe o nome");
  assert.match(leo.janelas.at(-1).corpo, /Léo, o que você quer fazer/);
  // muda de nome conversando
  await jogo.menu(leo, "Falar", "na verdade eu sou o thomas");
  assert.equal(jogo.vozes().at(-1), "thomas");
  jogo.semErros();
});

test("se responder com ofensa ele fica bravo em vez de achar o nome lindo", async () => {
  const jogo = await mundoNovo();
  await jogo.apresenta("Leo", "seu feio");
  await jogo.passa(5);
  assert.deepEqual(jogo.vozes(), ["ola", "feio_1"]);
  assert.equal(jogo.prop("raiva"), 25);
  jogo.semErros();
});

test("amigo provocando o Desconhecido do Thomas vira o alvo, e o Thomas não", async () => {
  const jogo = await mundoNovo();
  const thomas = await jogo.apresenta("Thomas");
  const npc = jogo.npc();
  const bia = jogo.jogador("Bia", { x: 6, y: 64, z: 0.5 });
  bia.aoVerJanela = () => "Bia";
  await jogo.conhece(bia);
  assert.equal(jogo.corpos().length, 2, "cada um tem o seu");
  for (let i = 0; i < 20; i++) {
    bia.bate(npc);
    await jogo.passa(10);
  }
  assert.equal(npc.propriedades["desconhecido:forma"], "transformando");
  assert.notEqual(await jogo.passa(600, () => !bia.vivo), -1);
  assert.ok(thomas.vivo && thomas.vida === 20 && thomas.etiquetas.size === 0);
  await jogo.passa(120);
  assert.equal(jogo.corpos().length, 2);
  assert.ok(jogo.corpos().every((um) => um.propriedades["desconhecido:forma"] === "normal"));
  jogo.semErros();
});

test("sair e voltar em qualquer momento não deixa sobra nem duplica", async () => {
  for (const espera of [5, 70, 130, 280, 330, 370, 415, 450, 600]) {
    const jogo = await mundoNovo();
    const leo = jogo.jogador("Leo");
    leo.aoVerJanela = () => "Leo";
    await jogo.passa(espera);
    leo.sai();
    await jogo.passa(3);
    assert.equal(jogo.corpos().length + jogo.corpos(ICONE).length, 0, `saiu no tick ${espera}`);
    await jogo.apresenta("Leo");
    assert.equal(jogo.corpos().length, 1);
    jogo.semErros();
  }
  // saindo no meio da perseguição
  const jogo = await mundoNovo();
  const leo = await jogo.apresenta("Leo");
  await jogo.viraMonstro(leo);
  leo.sai();
  await jogo.passa(5);
  assert.equal(jogo.corpos().length, 0);
  jogo.semErros();
});

test("se o corpo sumir, ficar pra trás ou alguém usar o ovo, continua sendo um só", async () => {
  const jogo = await mundoNovo();
  const leo = await jogo.apresenta("Leo");
  await jogo.bate(leo, 3);
  jogo.npc().morre(); // /kill
  await jogo.passa(60);
  assert.equal(jogo.corpos().length, 1);
  assert.equal(jogo.prop("raiva"), 15, "não esquece da raiva");
  leo.poe({ x: 500, y: 64, z: 500 });
  await jogo.passa(30);
  assert.ok(longe(jogo.npc(), leo) < 8, "veio junto");
  leo.poe({ x: 10, y: 64, z: 10 }, jogo.dimensoes.nether);
  await jogo.passa(30);
  assert.equal(jogo.npc().dimension, jogo.dimensoes.nether);
  // o pedaço do mapa onde ele estava fechou
  jogo.dimensoes.nether.carregado = (x) => x > 100;
  leo.poe({ x: 200, y: 64, z: 10 });
  await jogo.passa(80);
  assert.equal(jogo.corpos().length, 1);
  assert.ok(longe(jogo.npc(), leo) < 8);
  jogo.dimensoes.nether.spawnEntity(NPC, { x: 206, y: 64, z: 12 });
  await jogo.passa(5);
  assert.equal(jogo.corpos().length, 1);
  assert.ok(Math.abs(jogo.npc().location.x - 206) < 1, "foi pra onde usaram o ovo");
  jogo.semErros();
});

test("morrer durante a apresentação recomeça a chegada", async () => {
  const jogo = await mundoNovo();
  const leo = jogo.jogador("Leo");
  leo.aoVerJanela = () => "Leo";
  await jogo.passa(130);
  assert.equal(jogo.corpos(ICONE).length, 1);
  leo.applyDamage(50, { cause: "lava" });
  await jogo.passa(40);
  leo.renasce({ x: 30, y: 64, z: 30 });
  await jogo.passa(5);
  assert.equal(jogo.corpos(ICONE).length, 0);
  assert.notEqual(await jogo.passa(600, () => jogo.vozes().includes("nome_lindo")), -1);
  assert.ok(longe(jogo.npc(), leo) < 8);
  jogo.semErros();
});

test("aparece mesmo na água, na caverna apertada e na beira do abismo", async () => {
  const lugares = {
    mar: (ceu) => (ceu.tipoDoBloco = (x, y) => (y < 50 ? "minecraft:stone" : y < 64 ? "minecraft:water" : "minecraft:air")),
    caverna: (ceu) =>
      (ceu.tipoDoBloco = (x, y, z) => (x === 0 && z >= 0 && z < 3 && y >= 64 && y < 66 ? "minecraft:air" : "minecraft:stone")),
    abismo: (ceu) => (ceu.tipoDoBloco = (x, y, z) => (y < 64 && z < 1 ? "minecraft:stone" : "minecraft:air")),
  };
  for (const [nome, monta] of Object.entries(lugares)) {
    const jogo = await mundoNovo();
    monta(jogo.ceu);
    const leo = await jogo.apresenta("Leo");
    assert.equal(jogo.corpos().length, 1, nome);
    assert.ok(longe(jogo.npc(), leo) < 6, nome);
    jogo.semErros();
  }
});

test("bagunça aleatória não quebra nada", async () => {
  let viagens = 0;
  for (let semente = 1; semente <= Number(process.env.SEMENTES ?? 6); semente++) {
    let estado = semente * 7919;
    const sorte = (ate) => (estado = (estado * 48271) % 2147483647) % ate;
    const jogo = await mundoNovo({ cerebro: semente % 3 !== 0, atritoAntes: semente % 2 === 0 });
    const nomes = ["Leo", "Bia", "Thomas"].slice(0, 1 + (semente % 3));
    let gente = nomes.map((nome, i) => jogo.jogador(nome, { x: i * 5, y: 64, z: 0 }));
    const textos = ["feio", "oi", "", "quem é você", "seu bobo", "desculpa", "você é legal", "🙂", "eu gosto de pizza"];
    const historico = [];
    for (const um of gente) {
      um.demora = 1 + sorte(40);
      um.aoVerJanela = (janela) => {
        if (sorte(6) === 0) return undefined;
        if (janela.tipo === "ActionFormData") return janela.botoes[sorte(janela.botoes.length)].slice(0, 8);
        return janela.enviar === "Responder" ? um.name : textos[sorte(textos.length)];
      };
    }
    for (let volta = 0; volta < 500; volta++) {
      const quem = gente[sorte(gente.length)];
      const alvos = jogo.corpos();
      const alvo = alvos[sorte(Math.max(alvos.length, 1))];
      const o = sorte(24);
      if (!quem.vivo) quem.renasce({ x: sorte(60), y: 64, z: sorte(60) });
      else if (o < 9 && alvo) quem.bate(alvo, 1 + sorte(30));
      else if (o < 13 && alvo) quem.toca(alvo);
      else if (o === 13) quem.aCadaTick = corre(sorte(12), { x: Math.sin(volta), z: Math.cos(volta) });
      else if (o === 14) quem.aCadaTick = () => {};
      else if (o === 15) quem.modo = ["Creative", "Survival", "Survival", "Spectator"][sorte(4)];
      else if (o === 16) jogo.mundo.dificuldade = ["Peaceful", "Normal", "Hard"][sorte(3)];
      else if (o === 17 && alvo && sorte(3) === 0) alvo.morre();
      else if (o === 18 && sorte(4) === 0) quem.poe({ x: 0, y: 64, z: 0 }, Object.values(jogo.dimensoes)[sorte(2)]);
      else if (o === 19 && sorte(4) === 0) quem.applyDamage(100);
      else if (o === 20 && sorte(6) === 0) {
        quem.sai();
        const de_volta = jogo.jogador(quem.name);
        Object.assign(de_volta, { demora: quem.demora, aoVerJanela: quem.aoVerJanela });
        gente = gente.map((um) => (um === quem ? de_volta : um));
      } else if (o === 21) quem.poe({ x: sorte(200), y: 64, z: sorte(200) });
      await jogo.passa(1 + sorte(30));
      assert.ok(jogo.corpos().length <= gente.length, "um pra cada, no máximo");
      historico.push(...jogo.mundo.registro.splice(0));
      if (alvo && gente.some((um) => um.isValid && um.location.x > 19000)) viagens++;
      const thomas = gente.find((um) => um.name === "Thomas");
      const jaDisse = historico.some((r) => r.tipo === "voz" && r.id === "thomas");
      assert.ok(!(jaDisse && thomas?.etiquetas.size), "depois de dizer o nome, o Thomas nunca é alvo");
      jogo.semErros();
    }
    // no fim das contas todo mundo volta ao normal
    for (const um of gente) {
      if (!um.vivo) um.renasce({ x: 0, y: 64, z: 0 });
      um.modo = "Creative";
      um.aCadaTick = () => {};
      um.aoVerJanela = () => um.name;
    }
    assert.notEqual(
      await jogo.passa(3000, () => {
        const corpos = jogo.corpos();
        return corpos.length === gente.length && corpos.every((c) => c.grupos.has("desconhecido:livre"));
      }),
      -1,
      `semente ${semente}: ${jogo.corpos().map((c) => c.propriedades["desconhecido:forma"])}`,
    );
    jogo.semErros();
  }
  assert.ok(viagens > 100, `passou pela ilha em ${viagens} voltas`);
});

test("lembra do nome: na próxima vez já vem escrito, e o criador segue protegido se fechar a janela", async () => {
  const jogo = await mundoNovo();
  const thomas = await jogo.apresenta("Player123", "sou o Thomas");
  assert.equal(thomas.janelas[0].campos[0].pronto, undefined);
  thomas.sai();
  await jogo.passa(5);
  const denovo = jogo.jogador("Player123");
  await jogo.passa(900);
  assert.equal(denovo.janelas[0].campos[0].pronto, "Thomas");
  await jogo.bate(denovo, 25);
  assert.equal(jogo.prop("forma"), "normal");
  assert.ok(jogo.vozes().includes("criador_limite"));
  jogo.semErros();
});
