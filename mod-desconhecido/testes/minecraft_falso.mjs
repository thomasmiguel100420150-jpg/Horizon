// @minecraft/server de mentira, só com o que o mod usa. Lê os arquivos de verdade do mod e
// reclama do que o jogo reclamaria: evento, propriedade, som ou partícula que não existe,
// mexer em entidade que já sumiu, mexer no mundo dentro de um beforeEvent...
import fs from "node:fs";

const RAIZ = new URL("../", import.meta.url);
const le = (caminho) => JSON.parse(fs.readFileSync(new URL(caminho, RAIZ), "utf8"));

export const Direction = { Down: "Down", East: "East", North: "North", South: "South", Up: "Up", West: "West" };
export const GameMode = { Adventure: "Adventure", Creative: "Creative", Spectator: "Spectator", Survival: "Survival" };
export const Difficulty = { Easy: "Easy", Hard: "Hard", Normal: "Normal", Peaceful: "Peaceful" };
export const EntityInitializationCause = { Born: "Born", Event: "Event", Loaded: "Loaded", Spawned: "Spawned" };
export const EntityDamageCause = {
  anvil: "anvil",
  blockExplosion: "blockExplosion",
  entityAttack: "entityAttack",
  entityExplosion: "entityExplosion",
  fallingBlock: "fallingBlock",
  lava: "lava",
  projectile: "projectile",
};

// ---------------------------------------------------------------- o que existe de verdade

const DEFINICOES = {};
for (const arquivo of fs.readdirSync(new URL("BP/entities/", RAIZ))) {
  const entidade = le(`BP/entities/${arquivo}`)["minecraft:entity"];
  DEFINICOES[entidade.description.identifier] = entidade;
}
const nomesEm = (pasta, acha) =>
  new Set(fs.readdirSync(new URL(pasta, RAIZ)).map((arquivo) => acha(le(`${pasta}${arquivo}`))));
const BLOCOS_DO_MOD = nomesEm("BP/blocks/", (bloco) => bloco["minecraft:block"].description.identifier);
const NEVOAS_DO_MOD = nomesEm("RP/fogs/", (nevoa) => nevoa["minecraft:fog_settings"].description.identifier);
const SONS_DO_MOD = new Set(Object.keys(le("RP/sounds/sound_definitions.json").sound_definitions));
const PARTICULAS_DO_MOD = nomesEm("RP/particles/", (particula) => particula.particle_effect.description.identifier);

/** O que o mod usou do jogo, pra conferir depois com os arquivos oficiais. */
export const usados = { sons: new Set(), particulas: new Set(), efeitos: new Set() };

let somenteLeitura = false;

/** Erro de quem escreveu o mod: fica anotado mesmo se o script engolir a exceção. */
function bronca(texto) {
  const erro = new Error(texto);
  mundo.erros.push(erro);
  throw erro;
}

export const valida = {
  podeEscrever() {
    if (somenteLeitura) bronca("ReadOnly: mexeu no mundo dentro de um beforeEvent");
  },
  texto(valor) {
    if (typeof valor !== "string") bronca(`esperava texto, veio ${valor}`);
    if (/undefined|NaN|\[object/.test(valor)) bronca(`texto quebrado: ${valor}`);
    return valor;
  },
  numero(valor, nome) {
    if (typeof valor !== "number" || !Number.isFinite(valor)) bronca(`${nome} nao e numero: ${valor}`);
    return valor;
  },
  ponto(valor) {
    for (const eixo of ["x", "y", "z"]) valida.numero(valor?.[eixo], eixo);
    return { x: valor.x, y: valor.y, z: valor.z };
  },
  som(id) {
    if (id.startsWith("desconhecido.") && !SONS_DO_MOD.has(id)) bronca(`som que nao existe: ${id}`);
    if (!id.startsWith("desconhecido.")) usados.sons.add(id);
  },
  particula(id) {
    if (id.startsWith("desconhecido:") && !PARTICULAS_DO_MOD.has(id)) bronca(`particula que nao existe: ${id}`);
    if (!id.startsWith("desconhecido:")) usados.particulas.add(id);
  },
};

// ---------------------------------------------------------------- eventos e relógio

class Sinal {
  constructor(depois) {
    this.depois = depois;
    this.ouvintes = [];
  }
  subscribe(ouvinte, opcoes) {
    this.ouvintes.push({ ouvinte, tipos: opcoes?.entityTypes });
    return ouvinte;
  }
  /** `alvo` é a entidade que o filtro entityTypes olha. */
  dispara(evento, alvo) {
    const roda = () => {
      for (const { ouvinte, tipos } of this.ouvintes) {
        if (!tipos || tipos.includes(alvo?.typeId)) ouvinte(evento);
      }
    };
    if (this.depois) {
      filaDeEventos.push(roda);
      return;
    }
    somenteLeitura = true;
    try {
      roda();
    } finally {
      somenteLeitura = false;
    }
  }
}

const filaDeEventos = [];
const sinais = (depois, nomes) => Object.fromEntries(nomes.map((nome) => [nome, new Sinal(depois)]));

const agenda = [];
let proximoId = 1;

export const system = {
  currentTick: 0,
  afterEvents: sinais(true, ["scriptEventReceive"]),
  runTimeout(acao, ticks = 1) {
    valida.numero(ticks, "ticks");
    agenda.push({ id: proximoId, quando: system.currentTick + Math.max(1, Math.ceil(ticks)), acao });
    return proximoId++;
  },
  run: (acao) => system.runTimeout(acao, 1),
  runInterval(acao, ticks = 1) {
    agenda.push({ id: proximoId, quando: system.currentTick + ticks, acao, repete: ticks });
    return proximoId++;
  },
  waitTicks: (ticks) => new Promise((pronto) => system.runTimeout(pronto, ticks)),
};

export const world = {
  afterEvents: sinais(true, [
    "playerSpawn", "playerLeave", "worldLoad", "playerInteractWithEntity", "playerInteractWithBlock",
    "entityHitEntity", "projectileHitEntity", "entityHurt", "entityDie", "entitySpawn", "entityLoad",
  ]),
  beforeEvents: sinais(false, ["playerInteractWithEntity"]),
  getAllPlayers: () => mundo.jogadores.filter((jogador) => jogador.isValid),
  getDifficulty: () => mundo.dificuldade,
  getDimension: (id) => dimensoes[id.replace("minecraft:", "")] ?? bronca(`dimensao que nao existe: ${id}`),
  getDynamicProperty: (nome) => guardados.get(nome),
  setDynamicProperty(nome, valor) {
    valida.podeEscrever();
    guardados.set(nome, valor);
  },
  structureManager: {
    place(id, dimensao, onde) {
      valida.podeEscrever();
      const canto = valida.ponto(onde);
      for (const [x, y, z, tipo] of construcao(id)) dimensao.poe(canto.x + x, canto.y + y, canto.z + z, tipo);
    },
  },
};

// ---------------------------------------------------------------- o mundo

/** Botões do teste: como o jogo falso se comporta. */
export const mundo = {
  jogadores: [],
  dificuldade: Difficulty.Normal,
  /** false = o cérebro dos bichos não funciona, pra ver se o plano B dos scripts dá conta. */
  cerebro: true,
  /** O atrito pode valer antes ou depois de andar: não dá pra saber qual o jogo usa, então testa os dois. */
  atritoAntes: false,
  /** Se o spawnEvent roda junto com o minecraft:entity_spawned ou no lugar dele. */
  spawnEventSozinho: false,
  erros: [],
  registro: [],
};

const registra = (tipo, dados) => mundo.registro.push({ tick: system.currentTick, tipo, ...dados });

/** Cada bloco do mundo num número só. */
const lugar = (x, y, z) => ((x + 65536) * 131072 + z + 65536) * 512 + y + 64;

/** Pó de concreto que vai cair se não tiver nada embaixo. */
const caindo = [];

class Bloco {
  constructor(dimension, x, y, z) {
    Object.assign(this, { dimension, x, y, z });
    this.typeId = dimension.tipoDoBloco(x, y, z);
  }
  get location() {
    return { x: this.x, y: this.y, z: this.z };
  }
  get isAir() {
    return this.typeId === "minecraft:air";
  }
  get isLiquid() {
    return ["minecraft:water", "minecraft:flowing_water", "minecraft:lava"].includes(this.typeId);
  }
  setType(tipo) {
    this.dimension.setBlockType(this, tipo);
  }
}

/** Dá pra passar por dentro destes. */
const VAZADOS = new Set([
  "minecraft:air",
  "minecraft:water",
  "minecraft:flowing_water",
  "minecraft:lava",
  "minecraft:short_grass",
  "minecraft:snow_layer",
  "minecraft:fire",
  "minecraft:ladder",
  "minecraft:light_block_14",
]);
/** O getTopmostBlock do jogo não conta estes. */
const NAO_E_TOPO = new Set([...VAZADOS, "minecraft:azalea_leaves"]);

export class BlockVolume {
  constructor(de, ate) {
    [this.de, this.ate] = [valida.ponto(de), valida.ponto(ate)];
  }
  /** Cantos em ordem, menor e maior. */
  get cantos() {
    const lado = (qual) => Object.fromEntries(["x", "y", "z"].map((eixo) => [eixo, Math.floor(qual(this.de[eixo], this.ate[eixo]))]));
    return [lado(Math.min), lado(Math.max)];
  }
}

/** Os blocos de um arquivo de BP/structures. O formato é o NBT do Bedrock, com os números de trás pra frente. */
function construcao(id) {
  if (construcoes.has(id)) return construcoes.get(id);
  const arquivo = new URL(`BP/structures/${id.replace(":", "/")}.mcstructure`, RAIZ);
  if (!fs.existsSync(arquivo)) bronca(`construcao que nao existe: ${id}`);
  const dados = fs.readFileSync(arquivo);
  let i = 0;
  const anda = (quanto) => (i += quanto) - quanto;
  const nome = () => {
    const tamanho = dados.readUInt16LE(anda(2));
    return dados.toString("utf8", anda(tamanho), i);
  };
  const lista = () => {
    const tipo = dados.readUInt8(anda(1));
    return Array.from({ length: dados.readInt32LE(anda(4)) }, () => valor[tipo]());
  };
  const objeto = () => {
    const feito = {};
    for (let tipo; (tipo = dados.readUInt8(anda(1))); ) feito[nome()] = valor[tipo]();
    return feito;
  };
  const valor = {
    1: () => dados.readInt8(anda(1)),
    2: () => dados.readInt16LE(anda(2)),
    3: () => dados.readInt32LE(anda(4)),
    8: nome,
    9: lista,
    10: objeto,
  };
  anda(1);
  nome();
  const { size, structure } = objeto();
  const paleta = structure.palette.default.block_palette;
  const blocos = [];
  for (const [n, qual] of structure.block_indices[0].entries()) {
    if (qual < 0) continue;
    const z = n % size[2];
    const y = Math.floor(n / size[2]) % size[1];
    blocos.push([Math.floor(n / size[2] / size[1]), y, z, paleta[qual].name]);
  }
  construcoes.set(id, blocos);
  return blocos;
}
const construcoes = new Map();

export class Dimension {
  constructor(id) {
    this.id = id;
    this.chao = 64;
    this.blocos = new Map();
    this.entidades = [];
    this.carregado = () => true;
    /** As áreas que alguém pediu pra deixar ligadas. */
    this.areas = new Set();
  }
  poe(x, y, z, tipo = "minecraft:stone") {
    const natural = y < this.chao ? "minecraft:stone" : "minecraft:air";
    if (tipo === natural) this.blocos.delete(lugar(x, y, z));
    else this.blocos.set(lugar(x, y, z), tipo);
    if (tipo.endsWith("_concrete_powder")) caindo.push({ dimensao: this, x, y, z, quando: system.currentTick + 2 });
  }
  tipoDoBloco(x, y, z) {
    return this.blocos.get(lugar(x, y, z)) ?? (y < this.chao ? "minecraft:stone" : "minecraft:air");
  }
  solido(x, y, z) {
    return !VAZADOS.has(this.tipoDoBloco(Math.floor(x), Math.floor(y), Math.floor(z)));
  }
  setBlockType(ponto, tipo) {
    valida.podeEscrever();
    const { x, y, z } = valida.ponto(ponto);
    if (!this.carregado(x, z)) throw new Error("LocationInUnloadedChunkError");
    if (/undefined/.test(tipo)) bronca(`bloco que nao existe: ${tipo}`);
    if (tipo.startsWith("desconhecido:") && !BLOCOS_DO_MOD.has(tipo)) bronca(`bloco que nao existe: ${tipo}`);
    this.poe(Math.floor(x), Math.floor(y), Math.floor(z), tipo);
  }
  fillBlocks(volume, tipo, { blockFilter: { includeTypes, excludeTypes } = {} } = {}) {
    valida.podeEscrever();
    const [de, ate] = volume.cantos;
    const quantos = (ate.x - de.x + 1) * (ate.y - de.y + 1) * (ate.z - de.z + 1);
    if (quantos > 32768) bronca(`fillBlocks com ${quantos} blocos`);
    if (!this.carregado(de.x, de.z) || !this.carregado(ate.x, ate.z)) throw new Error("UnloadedChunksError");
    for (let x = de.x; x <= ate.x; x++) {
      for (let z = de.z; z <= ate.z; z++) {
        for (let y = de.y; y <= ate.y; y++) {
          const antes = this.tipoDoBloco(x, y, z);
          if (antes === tipo || excludeTypes?.includes(antes) || (includeTypes && !includeTypes.includes(antes))) continue;
          this.poe(x, y, z, tipo);
        }
      }
    }
  }
  getTopmostBlock(onde) {
    const [x, z] = [Math.floor(valida.numero(onde.x, "x")), Math.floor(valida.numero(onde.z, "z"))];
    if (!this.carregado(x, z)) throw new Error("LocationInUnloadedChunkError");
    let y = 319;
    while (y > -64 && NAO_E_TOPO.has(this.tipoDoBloco(x, y, z))) y--;
    return new Bloco(this, x, y, z);
  }
  getEntities({ location, maxDistance = Infinity, type, families } = {}) {
    if (location) valida.ponto(location);
    return [...this.entidades].filter((um) => {
      if (type && um.typeId !== type) return false;
      const familia = um.componente("minecraft:type_family")?.family ?? [];
      if (families && !families.every((nome) => familia.includes(nome))) return false;
      const onde = um.location;
      return !location || Math.hypot(onde.x - location.x, onde.y - location.y, onde.z - location.z) <= maxDistance;
    });
  }
  runCommand(comando) {
    valida.podeEscrever();
    const [, acao, nome] = /^tickingarea (add|remove) (?:-?\d+ \d+ -?\d+ -?\d+ \d+ -?\d+ )?([a-z_]+)(?: true)?$/.exec(comando) ?? [];
    if (!acao) bronca(`comando estranho: ${comando}`);
    if (acao === "remove") return { successCount: Number(this.areas.delete(nome)) };
    this.areas.add(nome);
    return { successCount: 1 };
  }
  getBlock(ponto) {
    const { x, y, z } = valida.ponto(ponto);
    if (!this.carregado(x, z)) return undefined;
    return new Bloco(this, Math.floor(x), Math.floor(y), Math.floor(z));
  }
  getBlockFromRay(de, direcao, opcoes = {}) {
    const { x, y, z } = valida.ponto(de);
    const d = valida.ponto(direcao);
    const tamanho = Math.hypot(d.x, d.y, d.z);
    if (Math.abs(tamanho - 1) > 0.01) bronca(`direcao com tamanho ${tamanho}`);
    if (!this.carregado(x, z)) throw new Error("LocationInUnloadedChunkError");
    const maximo = opcoes.maxDistance ?? 64;
    let bloco = [Math.floor(x), Math.floor(y), Math.floor(z)];
    let face;
    for (let andou = 0; andou <= maximo; ) {
      const atual = new Bloco(this, ...bloco);
      // no jogo de verdade, pedir líquido não adianta se includePassableBlocks for false
      const agua = opcoes.includeLiquidBlocks && opcoes.includePassableBlocks !== false && atual.isLiquid;
      const para = this.solido(...bloco) || agua;
      const onde = { x: x + d.x * andou, y: y + d.y * andou, z: z + d.z * andou };
      if (para) {
        // igual ao jogo de verdade: só a parte quebrada, então o topo do bloco vem como 0 e não como 1
        const quebrado = (valor) => (valor + 1e-9 - Math.floor(valor + 1e-9));
        const faceLocation = { x: quebrado(onde.x), y: quebrado(onde.y), z: quebrado(onde.z) };
        return { block: atual, face: face ?? Direction.Up, faceLocation };
      }
      // anda até a próxima borda de bloco
      let menor = Infinity;
      for (const [i, eixo] of ["x", "y", "z"].entries()) {
        if (Math.abs(d[eixo]) < 1e-9) continue;
        const borda = d[eixo] > 0 ? bloco[i] + 1 : bloco[i];
        const ate = (borda - de[eixo]) / d[eixo];
        if (ate < menor) [menor, face] = [ate, i];
      }
      const passo = Math.sign(d[["x", "y", "z"][face]]);
      bloco = bloco.with(face, bloco[face] + passo);
      face = [
        [Direction.East, Direction.West],
        [Direction.Up, Direction.Down],
        [Direction.South, Direction.North],
      ][face][passo > 0 ? 1 : 0];
      andou = Math.max(menor, andou);
      if (menor === Infinity) return undefined;
    }
    return undefined;
  }
  getPlayers({ location, maxDistance = Infinity, closest } = {}) {
    let perto = world.getAllPlayers().filter((jogador) => jogador.dimension === this);
    if (location) {
      const longe = (jogador) => Math.hypot(...["x", "y", "z"].map((eixo) => jogador.location[eixo] - location[eixo]));
      perto = perto.filter((jogador) => longe(jogador) <= maxDistance).sort((a, b) => longe(a) - longe(b));
    }
    return closest ? perto.slice(0, closest) : perto;
  }
  spawnEntity(id, onde, opcoes) {
    valida.podeEscrever();
    const ponto = valida.ponto(onde);
    if (!DEFINICOES[id] && id !== "minecraft:lightning_bolt") bronca(`entidade que nao existe: ${id}`);
    if (!this.carregado(ponto.x, ponto.z)) throw new Error("LocationInUnloadedChunkError");
    const entidade = new Entity(id, this, ponto);
    if (!opcoes?.spawnEvent || !mundo.spawnEventSozinho) entidade.triggerEvent("minecraft:entity_spawned", true);
    if (opcoes?.spawnEvent) entidade.triggerEvent(opcoes.spawnEvent);
    this.entidades.push(entidade);
    world.afterEvents.entitySpawn.dispara({ entity: entidade, cause: EntityInitializationCause.Spawned }, entidade);
    registra("nasceu", { id: entidade.id, tipoDela: id, onde: ponto });
    return entidade;
  }
  spawnParticle(id, onde) {
    valida.podeEscrever();
    valida.particula(id);
    valida.ponto(onde);
    registra("particula", { id });
  }
  playSound(id, onde, opcoes = {}) {
    valida.podeEscrever();
    valida.som(id);
    valida.ponto(onde);
    for (const valor of Object.values(opcoes)) valida.numero(valor, "opcao de som");
    registra("som", { id });
  }
}

const dimensoes = { overworld: new Dimension("minecraft:overworld"), nether: new Dimension("minecraft:nether") };
export { dimensoes };

// ---------------------------------------------------------------- as entidades

let proximaEntidade = 1;

/** As propriedades dinâmicas ficam salvas no mundo: continuam lá quando o jogador sai e volta. */
const guardados = new Map();

export class Entity {
  #valida = true;
  #onde;
  #dimensao;

  constructor(typeId, dimension, location) {
    this.typeId = typeId;
    this.id = String(-1000 - proximaEntidade++);
    this.#dimensao = dimension;
    this.#onde = location;
    this.velocidade = { x: 0, y: 0, z: 0 };
    this.rotacao = { x: 0, y: 0 };
    this.etiquetas = new Set();
    this.isOnGround = true;
    this.definicao = DEFINICOES[typeId];
    this.grupos = new Set();
    this.propriedades = Object.fromEntries(
      Object.entries(this.definicao?.description.properties ?? {}).map(([nome, p]) => [nome, p.default]),
    );
    this.nome = "";
    this.vida = undefined;
    this.cooldown = 0;
    this.efeitos = new Map();
    this.pegandoFogo = false;
  }

  // ------------------------------------------------------------ só pro teste
  componente(nome) {
    let achado = this.definicao?.components[nome];
    for (const grupo of this.grupos) achado = this.definicao.component_groups[grupo][nome] ?? achado;
    return achado;
  }
  some() {
    this.#valida = false;
    const lista = this.#dimensao.entidades;
    if (lista.includes(this)) lista.splice(lista.indexOf(this), 1);
  }
  morre(cause = "none", damagingEntity) {
    world.afterEvents.entityDie.dispara({ deadEntity: this, damageSource: { cause, damagingEntity } }, this);
    registra("morreu", { id: this.id });
    this.some();
  }
  poe(onde, dimension = this.#dimensao) {
    this.#onde = { ...onde };
    this.#dimensao = dimension;
  }
  confere() {
    if (!this.#valida) throw new Error(`InvalidEntityError: ${this.typeId} ${this.id}`);
  }

  // ------------------------------------------------------------ a API
  get isValid() {
    return this.#valida;
  }
  get location() {
    this.confere();
    return { ...this.#onde };
  }
  get dimension() {
    this.confere();
    return this.#dimensao;
  }
  get isInWater() {
    this.confere();
    const { x, y, z } = this.#onde;
    return this.#dimensao.tipoDoBloco(Math.floor(x), Math.floor(y + 0.4), Math.floor(z)) === "minecraft:water";
  }
  get nameTag() {
    this.confere();
    return this.nome;
  }
  set nameTag(texto) {
    this.confere();
    valida.podeEscrever();
    this.nome = valida.texto(texto);
  }
  getHeadLocation() {
    const { x, y, z } = this.location;
    return { x, y: y + 1.62, z };
  }
  getRotation() {
    this.confere();
    return { ...this.rotacao };
  }
  setRotation({ x, y }) {
    this.confere();
    valida.podeEscrever();
    this.rotacao = { x: valida.numero(x, "x"), y: valida.numero(y, "y") };
  }
  getVelocity() {
    this.confere();
    return { ...this.velocidade };
  }
  clearVelocity() {
    this.confere();
    valida.podeEscrever();
    this.velocidade = { x: 0, y: 0, z: 0 };
  }
  applyImpulse(vetor) {
    this.confere();
    valida.podeEscrever();
    if (this instanceof Player) bronca("applyImpulse nao funciona em jogador");
    const { x, y, z } = valida.ponto(vetor);
    this.velocidade.x += x;
    this.velocidade.y += y;
    this.velocidade.z += z;
  }
  applyKnockback(horizontal, vertical) {
    this.confere();
    valida.podeEscrever();
    valida.numero(horizontal.x, "x");
    valida.numero(horizontal.z, "z");
    valida.numero(vertical, "vertical");
    registra("empurrao", { quem: this.id });
  }
  teleport(onde, { dimension = this.#dimensao, facingLocation, rotation } = {}) {
    this.confere();
    valida.podeEscrever();
    const ponto = valida.ponto(onde);
    if (!dimension.carregado(ponto.x, ponto.z)) throw new Error("LocationInUnloadedChunkError");
    if (facingLocation) valida.ponto(facingLocation);
    if (rotation) this.setRotation(rotation);
    if (dimension !== this.#dimensao && !(this instanceof Player)) {
      this.#dimensao.entidades.splice(this.#dimensao.entidades.indexOf(this), 1);
      dimension.entidades.push(this);
    }
    this.#onde = ponto;
    this.#dimensao = dimension;
    this.velocidade = { x: 0, y: 0, z: 0 };
    registra("teleporte", { id: this.id, onde: ponto });
  }
  triggerEvent(nome, podeFaltar = false) {
    this.confere();
    valida.podeEscrever();
    const evento = this.definicao.events?.[nome];
    if (!evento) {
      if (podeFaltar) return;
      bronca(`${this.typeId} nao tem o evento ${nome}`);
    }
    const existe = (grupo) => {
      if (!this.definicao.component_groups?.[grupo]) bronca(`grupo que nao existe: ${grupo}`);
      return grupo;
    };
    for (const grupo of evento.remove?.component_groups ?? []) this.grupos.delete(existe(grupo));
    for (const grupo of evento.add?.component_groups ?? []) {
      this.grupos.add(existe(grupo));
      const vida = this.definicao.component_groups[grupo]["minecraft:health"];
      if (vida) this.vida = vida.value;
    }
    for (const [propriedade, valor] of Object.entries(evento.set_property ?? {})) this.setProperty(propriedade, valor);
    registra("evento", { id: this.id, nome });
  }
  setProperty(nome, valor) {
    this.confere();
    valida.podeEscrever();
    const regra = this.definicao.description.properties?.[nome];
    if (!regra) bronca(`propriedade que nao existe: ${nome}`);
    if (regra.type === "enum" && !regra.values.includes(valor)) bronca(`${nome} nao aceita ${valor}`);
    if (regra.type === "bool" && typeof valor !== "boolean") bronca(`${nome} nao aceita ${valor}`);
    if (regra.type === "int" && !(Number.isInteger(valor) && valor >= regra.range[0] && valor <= regra.range[1])) {
      bronca(`${nome} nao aceita ${valor}`);
    }
    if (this.propriedades[nome] !== valor) registra("propriedade", { id: this.id, nome, valor });
    this.propriedades[nome] = valor;
  }
  getComponent(nome) {
    this.confere();
    const entidade = this;
    if (nome === "minecraft:item") return this.item && { itemStack: { typeId: this.item } };
    if (nome === "minecraft:onfire") return this.pegandoFogo ? { onFireTicksRemaining: 20 } : undefined;
    const regra = this instanceof Player ? { max: 20 } : this.componente(nome);
    if (!regra) return undefined;
    if (nome === "minecraft:health") {
      return {
        effectiveMax: regra.max,
        get currentValue() {
          return entidade.vida;
        },
        setCurrentValue(valor) {
          valida.podeEscrever();
          entidade.vida = valida.numero(valor, "vida");
        },
        resetToMaxValue: () => (entidade.vida = regra.max),
      };
    }
    if (nome === "minecraft:tameable") {
      return {
        tame(jogador) {
          valida.podeEscrever();
          entidade.dono = jogador;
          entidade.triggerEvent(regra.tame_event.event);
          return true;
        },
      };
    }
    bronca(`componente que o teste nao conhece: ${nome}`);
  }
  addTag(nome) {
    this.confere();
    valida.podeEscrever();
    this.etiquetas.add(nome);
    return true;
  }
  removeTag(nome) {
    this.confere();
    valida.podeEscrever();
    return this.etiquetas.delete(nome);
  }
  addEffect(id, duration, { amplifier = 0 } = {}) {
    this.confere();
    valida.podeEscrever();
    valida.numero(duration, "duracao do efeito");
    usados.efeitos.add(id);
    this.efeitos.set(id, { typeId: id, duration, amplifier });
  }
  getEffects() {
    this.confere();
    return [...this.efeitos.values()];
  }
  removeEffect(id) {
    this.confere();
    valida.podeEscrever();
    return this.efeitos.delete(id);
  }
  getDynamicProperty(nome) {
    this.confere();
    return guardados.get(`${this.name} ${nome}`);
  }
  setDynamicProperty(nome, valor) {
    this.confere();
    valida.podeEscrever();
    if (typeof valor === "string") valida.texto(valor);
    guardados.set(`${this.name} ${nome}`, valor);
  }
  extinguishFire() {
    this.confere();
    valida.podeEscrever();
    this.pegandoFogo = false;
    return true;
  }
  applyDamage(quanto, { cause = "none", damagingEntity } = {}) {
    this.confere();
    valida.podeEscrever();
    if (this instanceof Player) {
      const protegido = this.modo === GameMode.Creative || this.modo === GameMode.Spectator;
      const pacifico = world.getDifficulty() === Difficulty.Peaceful && damagingEntity;
      if (!this.vivo || protegido || pacifico) return false;
    } else {
      const { triggers = [] } = this.componente("minecraft:damage_sensor") ?? {};
      if (triggers.some((regra) => ["all", cause].includes(regra.cause) && regra.deals_damage === "no")) return false;
    }
    this.vida -= quanto;
    world.afterEvents.entityHurt.dispara(
      { hurtEntity: this, damage: quanto, damageSource: { cause, damagingEntity } },
      this,
    );
    if (this.vida <= 0) this.morre(cause, damagingEntity);
    return true;
  }
  remove() {
    this.confere();
    valida.podeEscrever();
    if (this instanceof Player) bronca("nao da pra remover jogador");
    registra("removeu", { id: this.id, tipoDela: this.typeId });
    this.some();
  }
  runCommand(comando) {
    this.confere();
    valida.podeEscrever();
    const som = /^stopsound @[as] (\S+)$/.exec(comando);
    const nevoa = /^fog @s (?:push (\S+)|remove) desconhecido_[a-z]+$/.exec(comando);
    if (som) valida.som(som[1]);
    else if (nevoa) {
      if (nevoa[1] && !NEVOAS_DO_MOD.has(nevoa[1])) bronca(`nevoa que nao existe: ${nevoa[1]}`);
    } else if (!/^camerashake add @s \d+\.\d+ \d+(\.\d+)? (positional|rotational)$/.test(comando)) {
      bronca(`comando estranho: ${comando}`);
    }
    registra("comando", { comando });
    return { successCount: 1 };
  }
}

export class Player extends Entity {
  modo = GameMode.Survival;
  vivo = true;
  vida = 20;
  isSprinting = false;
  isClimbing = false;
  mensagens = [];
  titulos = [];
  barras = [];
  janelas = [];
  ocupadoAte = 0;
  /** Quantos ticks leva pra responder uma janela. */
  demora = 20;
  aoVerJanela = () => undefined;
  aCadaTick = () => {};
  onScreenDisplay = {
    setTitle: (texto, opcoes) => {
      for (const nome of ["fadeInDuration", "stayDuration", "fadeOutDuration"]) valida.numero(opcoes[nome], nome);
      if (opcoes.subtitle !== undefined) valida.texto(opcoes.subtitle);
      this.titulos.push(valida.texto(texto));
    },
    setActionBar: (texto) => this.barras.push(valida.texto(texto)),
  };
  camera = {
    fade: ({ fadeColor, fadeTime }) => {
      for (const [nome, valor] of Object.entries({ ...fadeColor, ...fadeTime })) valida.numero(valor, nome);
    },
  };

  constructor(name, dimension, location) {
    super("minecraft:player", dimension, location);
    this.name = name;
  }
  getGameMode() {
    this.confere();
    return this.modo;
  }
  setGameMode(modo) {
    this.confere();
    valida.podeEscrever();
    if (!GameMode[modo]) bronca(`modo que nao existe: ${modo}`);
    this.modo = modo;
  }
  spawnParticle(id, onde) {
    this.confere();
    this.dimension.spawnParticle(id, onde);
  }
  sendMessage(texto) {
    this.confere();
    this.mensagens.push(valida.texto(texto));
  }
  playSound(id, opcoes = {}) {
    this.confere();
    valida.podeEscrever();
    valida.som(id);
    if (opcoes.location) valida.ponto(opcoes.location);
    if (opcoes.volume !== undefined) valida.numero(opcoes.volume, "volume");
    if (id.startsWith("desconhecido.")) registra("voz", { id: id.slice(13), ouvinte: this.name });
  }

  // ------------------------------------------------------------ só pro teste
  morre(cause, damagingEntity) {
    this.vivo = false;
    this.vida = 0;
    world.afterEvents.entityDie.dispara({ deadEntity: this, damageSource: { cause, damagingEntity } }, this);
    registra("morreu", { id: this.id });
  }
  renasce(onde) {
    this.vivo = true;
    this.vida = 20;
    this.poe(onde);
    world.afterEvents.playerSpawn.dispara({ player: this, initialSpawn: false });
  }
  bate(entidade, dano = 1) {
    world.afterEvents.entityHitEntity.dispara({ damagingEntity: this, hitEntity: entidade });
    entidade.applyDamage(dano, { cause: "entityAttack", damagingEntity: this });
  }
  toca(entidade) {
    const evento = { player: this, target: entidade };
    world.beforeEvents.playerInteractWithEntity.dispara(evento);
    world.afterEvents.playerInteractWithEntity.dispara(evento);
  }
  entra() {
    mundo.jogadores.push(this);
    world.afterEvents.playerSpawn.dispara({ player: this, initialSpawn: true });
  }
  sai() {
    this.some();
    mundo.jogadores.splice(mundo.jogadores.indexOf(this), 1);
    world.afterEvents.playerLeave.dispara({ playerId: this.id, playerName: this.name });
  }
}

// ---------------------------------------------------------------- a física e o cérebro dos bichos

const blocosPorTick = (movimento) => (44 * movimento ** 2) / 20;

/** Pra onde o bicho quer andar agora, na velocidade que o jogo daria. */
function vontade(bicho) {
  if (!mundo.cerebro) return undefined;
  const movimento = bicho.componente("minecraft:movement")?.value ?? 0;
  const { x, z } = bicho.location;
  const vaiAte = (alvo, multiplicador, para) => {
    const longe = Math.hypot(alvo.location.x - x, alvo.location.z - z);
    if (longe <= para) return undefined;
    const ritmo = blocosPorTick(movimento * multiplicador);
    return { x: ((alvo.location.x - x) / longe) * ritmo, z: ((alvo.location.z - z) / longe) * ritmo };
  };
  const mira = bicho.componente("minecraft:behavior.nearest_attackable_target");
  if (mira) {
    const etiqueta = mira.entity_types[0].filters.all_of.find((filtro) => filtro.test === "has_tag").value;
    const alvo = bicho.dimension
      .getPlayers({ location: bicho.location, maxDistance: mira.entity_types[0].max_dist })
      .find((um) => um.etiquetas.has(etiqueta) && um.vivo && um.modo !== GameMode.Creative && um.modo !== "Spectator");
    if (alvo && mundo.dificuldade !== Difficulty.Peaceful) {
      const ataque = bicho.componente("minecraft:behavior.melee_box_attack");
      const longe = Math.hypot(alvo.location.x - x, alvo.location.z - z);
      if (longe < 1.55 && Math.abs(alvo.location.y - bicho.location.y) < 1.9 && bicho.cooldown <= 0) {
        bicho.cooldown = ataque.cooldown_time * 20;
        world.afterEvents.entityHitEntity.dispara({ damagingEntity: bicho, hitEntity: alvo });
        alvo.applyDamage(bicho.componente("minecraft:attack").damage, { cause: "entityAttack", damagingEntity: bicho });
      }
      return vaiAte(alvo, ataque.speed_multiplier, 0.4);
    }
  }
  const segue = bicho.componente("minecraft:behavior.follow_owner");
  if (segue && bicho.dono?.isValid && bicho.componente("minecraft:is_tamed") && bicho.dono.dimension === bicho.dimension) {
    const longe = Math.hypot(bicho.dono.location.x - x, bicho.dono.location.z - z);
    if (longe > segue.start_distance) bicho.seguindo = true;
    if (longe <= segue.stop_distance) bicho.seguindo = false;
    if (bicho.seguindo) return vaiAte(bicho.dono, segue.speed_multiplier, segue.stop_distance);
  }
  return undefined;
}

/** Bloco caindo: vai com o empurrão que levou, e vira bloco de novo (ou item) onde pousar. */
function cai(bloco) {
  const { dimension, velocidade: v } = bloco;
  const onde = bloco.location;
  for (const eixo of ["x", "z"]) {
    const novo = { ...onde, [eixo]: onde[eixo] + v[eixo] };
    if (dimension.solido(novo.x, novo.y, novo.z)) v[eixo] = 0;
    else onde[eixo] = novo[eixo];
    v[eixo] *= 0.98;
  }
  v.y = (v.y - 0.04) * 0.98;
  if (!dimension.solido(onde.x, onde.y + v.y, onde.z)) {
    bloco.poe({ ...onde, y: onde.y + v.y });
    return;
  }
  const casa = [onde.x, onde.y, onde.z].map(Math.floor);
  bloco.some();
  if (dimension.tipoDoBloco(...casa) === "minecraft:air") dimension.poe(...casa, bloco.item);
  else solta(dimension, "minecraft:item", onde, bloco.item);
}

/** Item ou bloco caindo: o jogo é que cria, sem passar pelo spawnEntity. */
export function solta(dimensao, tipo, onde, item) {
  const coisa = Object.assign(new Entity(tipo, dimensao, onde), { item });
  dimensao.entidades.push(coisa);
  world.afterEvents.entitySpawn.dispara({ entity: coisa, cause: EntityInitializationCause.Spawned }, coisa);
}

function soltaBlocos() {
  for (const { dimensao, x, y, z } of caindo.splice(0, caindo.findLastIndex((um) => um.quando <= system.currentTick) + 1)) {
    const tipo = dimensao.tipoDoBloco(x, y, z);
    if (!tipo.endsWith("_concrete_powder") || dimensao.solido(x, y - 1, z)) continue;
    dimensao.poe(x, y, z, "minecraft:air");
    solta(dimensao, "minecraft:falling_block", { x: x + 0.5, y, z: z + 0.5 }, tipo);
  }
}

function move(bicho) {
  if (bicho.typeId === "minecraft:falling_block") return cai(bicho);
  const fisica = bicho.componente("minecraft:physics");
  if (!fisica) return;
  if (fisica.has_gravity === false) {
    const { location, velocidade } = bicho;
    bicho.poe({ x: location.x + velocidade.x, y: location.y + velocidade.y, z: location.z + velocidade.z });
    return;
  }
  bicho.cooldown--;
  const { dimension } = bicho;
  const v = bicho.velocidade;
  const noChao = bicho.isOnGround;
  const atrito = noChao ? 0.546 : 0.91;
  const quer = vontade(bicho);
  if (quer) {
    const forca = noChao ? 1 - 0.546 : 0.02;
    if (!mundo.atritoAntes) {
      v.x += quer.x * forca;
      v.z += quer.z * forca;
    }
    bicho.rotacao = { x: 0, y: (Math.atan2(-quer.x, quer.z) * 180) / Math.PI };
  }
  if (mundo.atritoAntes) {
    v.x = v.x * atrito + (quer ? quer.x * (noChao ? 1 - 0.546 : 0.02) : 0);
    v.z = v.z * atrito + (quer ? quer.z * (noChao ? 1 - 0.546 : 0.02) : 0);
  }
  const onde = bicho.location;
  const degrau = bicho.componente("minecraft:variable_max_auto_step")?.base_value ?? 0.5625;
  const alto = 1.9;
  const cabe = (x, y, z) => !dimension.solido(x, y + 0.01, z) && !dimension.solido(x, y + 1, z) && !dimension.solido(x, y + alto - 0.05, z);
  for (const eixo of ["x", "z"]) {
    const novo = { ...onde, [eixo]: onde[eixo] + v[eixo] };
    if (cabe(novo.x, novo.y, novo.z)) onde[eixo] = novo[eixo];
    else if (noChao && degrau >= 1 && cabe(novo.x, novo.y + 1, novo.z)) {
      onde[eixo] = novo[eixo];
      onde.y = Math.floor(onde.y) + 1;
    } else v[eixo] = 0;
  }
  let y = onde.y + v.y;
  if (v.y <= 0) {
    let piso = Math.floor(onde.y + 0.001);
    while (piso > y - 1 && !dimension.solido(onde.x, piso - 0.5, onde.z)) piso--;
    if (dimension.solido(onde.x, piso - 0.5, onde.z) && y <= piso) {
      y = piso;
      v.y = 0;
    }
  } else if (dimension.solido(onde.x, y + alto, onde.z)) {
    y = onde.y;
    v.y = 0;
  }
  onde.y = y;
  bicho.isOnGround = v.y === 0 && dimension.solido(onde.x, onde.y - 0.05, onde.z);
  v.y = bicho.isOnGround ? 0 : (v.y - 0.08) * 0.98;
  if (!mundo.atritoAntes) {
    v.x *= atrito;
    v.z *= atrito;
  }
  bicho.poe(onde);
}

/** Passa o tempo: jogadores, bichos, eventos e scripts, um tick de cada vez. */
export async function passa(ticks, ateQue) {
  for (let i = 0; i < ticks; i++) {
    system.currentTick++;
    for (const jogador of [...mundo.jogadores]) if (jogador.isValid && jogador.vivo) jogador.aCadaTick(jogador);
    for (const dimensao of Object.values(dimensoes)) {
      // pedaço do mapa que fecha leva embora os bichos "transient"
      for (const bicho of [...dimensao.entidades]) {
        if (dimensao.carregado(bicho.location.x, bicho.location.z)) move(bicho);
        else bicho.some();
      }
    }
    soltaBlocos();
    for (const acao of filaDeEventos.splice(0)) roda(acao);
    const agora = agenda.filter((um) => um.quando <= system.currentTick);
    for (const um of agora) {
      if (um.repete) um.quando = system.currentTick + um.repete;
      else agenda.splice(agenda.indexOf(um), 1);
      roda(um.acao);
    }
    await new Promise(setImmediate);
    if (ateQue?.()) return i + 1;
  }
  return ateQue ? -1 : ticks;
}

function roda(acao) {
  try {
    acao();
  } catch (erro) {
    mundo.erros.push(erro);
  }
}
