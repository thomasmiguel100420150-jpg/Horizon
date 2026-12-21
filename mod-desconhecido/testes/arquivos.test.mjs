// Confere se um arquivo do mod não aponta pra coisa que não existe (o jogo não avisa: só some o boneco ou a voz).
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const texto = (...partes) => readFileSync(join(RAIZ, ...partes), "utf8");
const json = (...partes) => JSON.parse(texto(...partes));
const lista = (pasta) =>
  readdirSync(join(RAIZ, pasta), { recursive: true })
    .map((nome) => join(pasta, nome))
    .filter((nome) => statSync(join(RAIZ, nome)).isFile());

const corpo = json("BP/entities/desconhecido.json")["minecraft:entity"];
const visuais = lista("RP/entity").map((nome) => json(nome)["minecraft:client_entity"].description);
const scripts = lista("BP/scripts").map((nome) => texto(nome)).join("\n");

const ossos = {};
for (const nome of lista("RP/models")) {
  for (const modelo of json(nome)["minecraft:geometry"]) {
    ossos[modelo.description.identifier] = new Set(modelo.bones.map((osso) => osso.name));
  }
}
const animacoes = Object.assign({}, ...lista("RP/animations").map((nome) => json(nome).animations));
const controles = Object.assign(
  {},
  ...lista("RP/animation_controllers").map((nome) => json(nome).animation_controllers),
);
const desenhos = Object.assign({}, ...lista("RP/render_controllers").map((nome) => json(nome).render_controllers));
const identificador = (nome, tipo) => json(nome)[tipo].description.identifier;
const particulas = new Set(lista("RP/particles").map((nome) => identificador(nome, "particle_effect")));
const blocos = lista("BP/blocks").map((nome) => identificador(nome, "minecraft:block"));
const chave = (objeto) => (typeof objeto === "string" ? objeto : Object.keys(objeto)[0]);

test("todo json abre", () => {
  for (const nome of [...lista("BP"), ...lista("RP")]) if (nome.endsWith(".json")) json(nome);
});

test("os dois pacotes se conhecem e nenhum código se repete", () => {
  const bp = json("BP/manifest.json");
  const rp = json("RP/manifest.json");
  const codigos = [bp, rp].flatMap((m) => [m.header.uuid, ...m.modules.map((modulo) => modulo.uuid)]);
  assert.equal(new Set(codigos).size, codigos.length);
  assert.ok(bp.dependencies.some((um) => um.uuid === rp.header.uuid));
  assert.ok(rp.dependencies.some((um) => um.uuid === bp.header.uuid));
  assert.deepEqual(bp.header.version, rp.header.version, "a mesma versão nos dois");
  for (const { version } of [...bp.modules, ...rp.modules]) assert.deepEqual(version, bp.header.version);
  for (const { uuid, version } of [...bp.dependencies, ...rp.dependencies]) {
    if (uuid) assert.deepEqual(version, bp.header.version, "cada um pede a versão nova do outro");
  }
  for (const { entry } of bp.modules) if (entry) assert.ok(existsSync(join(RAIZ, "BP", entry)), entry);
  for (const pacote of ["BP", "RP"]) assert.ok(existsSync(join(RAIZ, pacote, "pack_icon.png")), `${pacote} sem ícone`);
});

test("cada entidade tem visual, e o visual acha modelo, textura e animação", () => {
  const criadas = lista("BP/entities").map((nome) => identificador(nome, "minecraft:entity"));
  assert.deepEqual(criadas.sort(), visuais.map((visual) => visual.identifier).sort());
  for (const visual of visuais) {
    for (const imagem of Object.values(visual.textures)) assert.ok(existsSync(join(RAIZ, "RP", `${imagem}.png`)), imagem);
    for (const modelo of Object.values(visual.geometry)) assert.ok(ossos[modelo], modelo);
    for (const nome of Object.values(visual.animations)) assert.ok(animacoes[nome] ?? controles[nome], nome);
    for (const item of visual.scripts.animate) assert.ok(visual.animations[chave(item)], chave(item));
    for (const particula of Object.values(visual.particle_effects ?? {})) assert.ok(particulas.has(particula), particula);
    const soltas = Object.values(visual.animations).flatMap((nome) =>
      Object.values(controles[nome]?.states ?? {}).flatMap((estado) => estado.particle_effects ?? []),
    );
    for (const { effect } of soltas) assert.ok(visual.particle_effects[effect], effect);
    for (const item of visual.render_controllers) {
      const desenho = desenhos[chave(item)];
      assert.ok(desenho, chave(item));
      const [modelo, imagem] = [desenho.geometry, desenho.textures[0]].map((nome) => nome.split(".")[1]);
      assert.ok(visual.geometry[modelo], modelo);
      assert.ok(visual.textures[imagem], imagem);
      for (const parte of desenho.part_visibility ?? []) {
        if (chave(parte) !== "*") assert.ok(ossos[visual.geometry[modelo]].has(chave(parte)), chave(parte));
      }
    }
  }
});

test("animação só mexe em osso que o modelo tem, e o controlador só usa animação e estado que existem", () => {
  for (const [nome, animacao] of Object.entries(animacoes)) {
    const modelo = nome.split(".")[1].replace("desconhecido_", "desconhecido.");
    for (const osso of Object.keys(animacao.bones ?? {})) {
      assert.ok(ossos[`geometry.${modelo}`].has(osso), `${nome} mexe em ${osso}`);
    }
  }
  const { animations } = visuais.find((visual) => visual.identifier === "desconhecido:desconhecido");
  for (const { states } of Object.values(controles)) {
    for (const estado of Object.values(states)) {
      for (const nome of estado.animations ?? []) assert.ok(animations[chave(nome)], chave(nome));
      for (const troca of estado.transitions ?? []) assert.ok(states[chave(troca)], chave(troca));
    }
  }
});

test("propriedade usada no visual e nos scripts existe na entidade", () => {
  const { properties } = corpo.description;
  const visual = [...lista("RP/entity"), ...lista("RP/animation_controllers")].map((nome) => texto(nome)).join("\n");
  const usos = [...visual.matchAll(/q\.property\('([^']+)'\)(?: [!=]= '([^']+)')?/g)];
  assert.ok(usos.length > 10);
  for (const [, nome, valor] of usos) {
    assert.ok(properties[nome], nome);
    if (valor) assert.ok(properties[nome].values.includes(valor), `${nome} = ${valor}`);
  }
});

test("evento usa grupo que existe, e o script chama evento que existe", () => {
  for (const [nome, evento] of Object.entries(corpo.events)) {
    for (const grupo of [...(evento.add?.component_groups ?? []), ...(evento.remove?.component_groups ?? [])]) {
      assert.ok(corpo.component_groups[grupo], `${nome} usa ${grupo}`);
    }
  }
  const nomes = new Set([
    ...Object.keys(corpo.events),
    ...Object.keys(corpo.description.properties),
    ...visuais.map((visual) => visual.identifier),
    ...particulas,
    ...blocos,
    ...lista("RP/fogs").map((nome) => identificador(nome, "minecraft:fog_settings")),
    ...lista("BP/structures").map((nome) => /([a-z]+)\/([a-z]+)\.mcstructure$/.exec(nome).slice(1).join(":")),
    // o que fica guardado no mundo e nos jogadores
    ...["nome", "arena", "volta", "vitorias"].map((nome) => `desconhecido:${nome}`),
  ]);
  for (const [, nome] of scripts.matchAll(/"(desconhecido:[a-z_]+)"/g)) assert.ok(nomes.has(nome), nome);
});

test("toda fala tem voz gravada, e nenhuma gravação sobra", async () => {
  const { FALAS } = await import("../BP/scripts/falas.js");
  const sons = json("RP/sounds/sound_definitions.json").sound_definitions;
  assert.deepEqual(Object.keys(sons).sort(), Object.keys(FALAS).map((id) => `desconhecido.${id}`).sort());
  const tocados = Object.values(sons).flatMap((som) => som.sounds.map((um) => join("RP", `${um.name}.ogg`)));
  const gravados = lista("RP/sounds").filter((nome) => nome.endsWith(".ogg"));
  assert.deepEqual(tocados.sort(), gravados.sort());
});

test("partícula acha a imagem dela, e o botão tem texto nos dois idiomas", () => {
  for (const nome of lista("RP/particles")) {
    const imagem = json(nome).particle_effect.description.basic_render_parameters.texture;
    assert.ok(existsSync(join(RAIZ, "RP", `${imagem}.png`)), imagem);
  }
  const botoes = lista("BP/entities").flatMap((nome) => [...texto(nome).matchAll(/"interact_text": "([^"]+)"/g)].map(([, id]) => id));
  assert.ok(botoes.length >= 3);
  const nomes = [...blocos.map((id) => `tile.${id}.name`), ...visuais.map((visual) => `entity.${visual.identifier}.name`)];
  for (const idioma of json("RP/texts/languages.json")) {
    const linhas = texto("RP/texts", `${idioma}.lang`);
    for (const falta of [...botoes, ...nomes, "pack.name", "pack.description"]) assert.ok(linhas.includes(`${falta}=`), falta);
  }
});

test("bloco acha a textura dele, e a ilha só usa bloco que existe", () => {
  const texturas = json("RP/textures/terrain_texture.json").texture_data;
  const usadas = new Set(Object.values(texturas).map((um) => join("RP", `${um.textures}.png`)));
  assert.deepEqual([...usadas].sort(), lista("RP/textures/blocks").sort());
  for (const nome of lista("BP/blocks")) {
    const { "minecraft:material_instances": materiais } = json(nome)["minecraft:block"].components;
    for (const { texture } of Object.values(materiais)) assert.ok(texturas[texture], `${nome}: ${texture}`);
  }
  for (const nome of lista("BP/structures")) {
    for (const [bloco] of texto(nome).matchAll(/desconhecido:[a-z_]+/g)) assert.ok(blocos.includes(bloco), bloco);
  }
});
