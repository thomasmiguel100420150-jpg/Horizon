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
const SONS_DO_MOD = new Set(Object.keys(le("RP/sounds/sound_definitions.json").sound_definitions));
const PARTICULAS_DO_MOD = new Set(
  fs
    .readdirSync(new URL("RP/particles/", RAIZ))
    .map((arquivo) => le(`RP/particles/${arquivo}`).particle_effect.description.identifier),
);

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
    return this.typeId === "minecraft:water" || this.typeId === "minecraft:lava";
  }
}

export class Dimension {
  constructor(id) {
    this.id = id;
    this.chao = 64;
    this.blocos = new Map();
    this.entidades = [];
    this.carregado = () => true;
  }
  poe(x, y, z, tipo = "minecraft:stone") {
    this.blocos.set(`${x},${y},${z}`, tipo);
  }
  tipoDoBloco(x, y, z) {
    return this.blocos.get(`${x},${y},${z}`) ?? (y < this.chao ? "minecraft:stone" : "minecraft:air");
  }
  solido(x, y, z) {
    const tipo = this.tipoDoBloco(Math.floor(x), Math.floor(y), Math.floor(z));
    return !["minecraft:air", "minecraft:water", "minecraft:lava", "minecraft:short_grass"].includes(tipo);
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
    if (!DEFINICOES[id]) bronca(`entidade que nao existe: ${id}`);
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
  teleport(onde, { dimension = this.#dimensao, facingLocation } = {}) {
    this.confere();
    valida.podeEscrever();
    const ponto = valida.ponto(onde);
    if (!dimension.carregado(ponto.x, ponto.z)) throw new Error("LocationInUnloadedChunkError");
    if (facingLocation) valida.ponto(facingLocation);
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
    const regra = this instanceof Player ? { max: 20 } : this.componente(nome);
    if (!regra) return undefined;
    const entidade = this;
    if (nome === "minecraft:health") {
      return {
        get currentValue() {
          return entidade.vida;
        },
        setCurrentValue: (valor) => (entidade.vida = valida.numero(valor, "vida")),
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
  addEffect(id) {
    this.confere();
    valida.podeEscrever();
    usados.efeitos.add(id);
  }
  getDynamicProperty(nome) {
    this.confere();
    return guardados.get(`${this.name} ${nome}`);
  }
  setDynamicProperty(nome, valor) {
    this.confere();
    valida.podeEscrever();
    guardados.set(`${this.name} ${nome}`, valida.texto(valor));
  }
  extinguishFire() {
    this.confere();
    valida.podeEscrever();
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
    const som = /^stopsound @a (\S+)$/.exec(comando);
    if (som) valida.som(som[1]);
    else if (!/^camerashake add @s \d+\.\d+ \d+(\.\d+)? (positional|rotational)$/.test(comando)) {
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
      this.titulos.push(valida.texto(texto));
    },
    setActionBar: (texto) => this.barras.push(valida.texto(texto)),
  };

  constructor(name, dimension, location) {
    super("minecraft:player", dimension, location);
    this.name = name;
  }
  getGameMode() {
    this.confere();
    return this.modo;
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

function move(bicho) {
  const fisica = bicho.componente("minecraft:physics");
  if (!fisica || fisica.has_gravity === false) return;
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
