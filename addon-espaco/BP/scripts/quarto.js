// O cenário da quarta parede: um quarto gigante "fora do jogo". Você sai pela tela de um notebook e dá de cara com
// quem está jogando. Só dados, sem API do Minecraft, pra dar pra conferir o desenho fora do jogo.

const M = (n) => `minecraft:${n}`;
const PISO = 64, MESA = 90; // y do chão do quarto e do tampo da mesa

// Tela do notebook: 32x18 "pixels" (1 bloco cada), do canto de cima à esquerda.
const TELA_X = -16, TELA_Y = 110, TELA_Z = -19;
const CORES_TELA = {
  a: "light_blue_concrete", w: "white_concrete", y: "yellow_concrete", g: "lime_concrete", G: "green_concrete", d: "brown_concrete",
  k: "sculk", o: "shroomlight", p: "magenta_concrete", c: "white_wool", t: "oak_log", h: "red_concrete", n: "orange_concrete", b: "gray_concrete", s: "light_gray_concrete",
};
const DESENHO_TELA = [
  "aaaaaaaaaaaaaaaaaaaaacaaaacaaaaa",
  "aayyyaaaaaaaaaaaaaaaaacaaacaaaca",
  "aayyyaaaawwwwaaaaaacaapppppaacaa",
  "aayyyaawwwwwwwaaaaaacpooooopcaaa",
  "aaaaaaaaaaaaaaaaaaaapookkkoopaaa",
  "aaaaaaaaaaaaaaaaaaacpokkkkkopcca",
  "aaaaaaaaaaaaaaaaaaaapookkkoopaaa",
  "aaaaaGGGaaaaaaawaaaacpooooopcaaa",
  "aaaaGGGGGaaaaawwwaaacapppppacaaa",
  "aaaaGGGGGaaaaaawaaacaaacaacaacaa",
  "aaaaaGGGaaaaaaaaaacaaacaaacaacaa",
  "aaaaaataaaaaaaaaaaaaacaaaaacaaaa",
  "gggaaataaaaaaaagggggcaaaaaaaaagg",
  "ggggggtgggaaagggggggggggaaaagggg",
  "ddggggggggggggggggggggggggggggdd",
  "ddddghghghghghdddddnGnGnGnGdddgg",
  "ddddddbbbbbbbbbbbbbbbbbbbbdddddd",
  "ddddddbsbsbsbwwbsbsbsbsbsbdddddd",
];

// Rosto de quem está jogando: 16x16, de boca aberta porque um bonequinho acabou de sair da tela.
const ROSTO_X = 7, ROSTO_Y = 121, ROSTO_Z = 18; // a coluna 0 fica no x maior: a gente olha o rosto de frente
const CORES_ROSTO = { c: "purple_concrete", h: "brown_concrete", s: "packed_mud", w: "white_concrete", k: "black_concrete", n: "brown_terracotta", m: "red_concrete", M: "black_wool" };
const DESENHO_ROSTO = [
  "cccccccccccccccc",
  "cccccccccccccccc",
  "cchhhhhhhhhhhhcc",
  "cchhhshhhhhshhcc",
  "ccsssssssssssscc",
  "ccshhhsssshhhscc",
  "ccsssssssssssscc",
  "ccswwwsssswwwscc",
  "ccswkwsssswkwscc",
  "ccswwwsssswwwscc",
  "ccsssssnnssssscc",
  "ccsssssnnssssscc",
  "ccssssmMMmsssscc",
  "ccssssmMMmsssscc",
  "ccsssssmmssssscc",
  "cccccccccccccccc",
];
/** Centro de cada olho e plano do rosto: os olhos seguem o jogador. */
export const OLHOS = { z: ROSTO_Z, y: ROSTO_Y - 8, xs: [ROSTO_X - 4, ROSTO_X - 11], branco: M("white_concrete"), preto: M("black_concrete"), palpebra: M("packed_mud") };

// Onde o jogador aparece (em cima do teclado, olhando pro rosto) e onde encosta pra voltar pro jogo.
export const CHEGADA = { x: 0.5, y: MESA + 2, z: -13.5 };
export const TELA = { x1: TELA_X - 1, x2: TELA_X + 33, y1: MESA + 1, y2: TELA_Y + 2, z: TELA_Z + 1 };
export const LIMITES = [{ x: -49, y: PISO, z: -33 }, { x: 49, y: 137, z: 65 }];

const POSTER = ["gGgggGgg", "gggGgggG", "gkkggkkg", "GkkggkkG", "gggkkggg", "ggkkkkgg", "Ggkkkkgg", "ggkggkgG"];

/** Todas as peças, em caixas [x1, y1, z1, x2, y2, z2, bloco]. Quem vem depois fica por cima. */
export function* pecasDoQuarto() {
  const cx = (x1, y1, z1, x2, y2, z2, b) => [x1, y1, z1, x2, y2, z2, M(b)];
  const [a, b] = LIMITES;

  // --- quarto
  yield cx(a.x, PISO, a.z, b.x, PISO, b.z, "spruce_planks");
  yield cx(a.x, b.y, a.z, b.x, b.y, b.z, "white_concrete");
  for (const [y1, y2, cor] of [[PISO + 1, PISO + 3, "white_concrete"], [PISO + 4, 100, "light_blue_wool"], [101, 101, "white_concrete"], [102, b.y - 1, "white_wool"]]) {
    yield cx(a.x, y1, a.z, b.x, y2, a.z, cor); yield cx(a.x, y1, b.z, b.x, y2, b.z, cor);
    yield cx(a.x, y1, a.z, a.x, y2, b.z, cor); yield cx(b.x, y1, a.z, b.x, y2, b.z, cor);
  }
  yield cx(-22, PISO + 1, 6, 22, PISO + 1, 48, "purple_carpet"); // tapete
  yield cx(-20, PISO + 1, 8, 20, PISO + 1, 46, "magenta_carpet");
  yield cx(-10, b.y - 2, 8, 10, b.y - 1, 28, "white_concrete"); // lustre
  yield cx(-9, b.y - 3, 9, 9, b.y - 2, 27, "sea_lantern");

  // --- janela de noite (parede da esquerda de quem chega é +x)
  yield cx(b.x, 92, 4, b.x, 122, 36, "white_concrete");
  yield cx(b.x, 94, 6, b.x, 120, 34, "blue_concrete");
  for (const [y, z] of [[97, 9], [101, 30], [104, 12], [108, 26], [110, 8], [113, 31], [117, 11], [118, 23], [99, 23]]) yield cx(b.x, y, z, b.x, y, z, "sea_lantern");
  yield cx(b.x, 111, 13, b.x, 116, 18, "white_concrete"); // lua
  yield cx(b.x, 94, 20, b.x, 120, 20, "white_concrete"); yield cx(b.x, 107, 6, b.x, 107, 34, "white_concrete");

  // --- pôster e porta na parede do fundo, prateleira de livros atrás do notebook
  yield cx(-41, 95, b.z - 1, -22, 114, b.z - 1, "black_concrete");
  for (let i = 0; i < 64; i++) {
    const x = -23 - (i % 8) * 2 - 1, y = 112 - (i >> 3) * 2;
    yield cx(x - 1, y, b.z - 1, x, y + 1, b.z - 1, { g: "lime_concrete", G: "green_concrete", k: "black_concrete" }[POSTER[i >> 3][i % 8]]);
  }
  yield cx(24, PISO + 1, b.z - 1, 45, 111, b.z - 1, "dark_oak_planks");
  yield cx(26, PISO + 1, b.z - 1, 43, 109, b.z - 1, "oak_planks");
  yield cx(27, 86, b.z - 2, 28, 87, b.z - 2, "gold_block");
  yield cx(-40, 116, a.z + 1, 40, 117, a.z + 7, "dark_oak_planks");
  const livros = ["red", "blue", "green", "yellow", "purple", "orange", "cyan", "white", "lime", "magenta"];
  for (let x = -38, i = 0; x < 34; i++) {
    const larg = 2 + ((i * 7) % 3), alt = 9 + ((i * 5) % 5);
    if (i % 9 !== 7) yield cx(x, 118, a.z + 1, x + larg - 1, 117 + alt, a.z + 5, `${livros[(i * 3) % 10]}_concrete`);
    x += larg;
  }

  // --- cama
  yield cx(-46, PISO + 1, 20, -24, PISO + 6, 62, "dark_oak_planks");
  yield cx(-45, PISO + 7, 21, -25, PISO + 10, 61, "white_wool");
  yield cx(-46, PISO + 9, 21, -24, PISO + 11, 46, "blue_wool");
  yield cx(-42, PISO + 11, 51, -28, PISO + 13, 60, "white_concrete");
  yield cx(-47, PISO + 1, 62, -23, PISO + 20, 63, "dark_oak_planks");

  // --- mesa
  yield cx(-36, MESA - 1, -30, 36, MESA, 4, "oak_planks");
  for (const x of [-36, 34]) for (const z of [-30, 2]) yield cx(x, PISO + 1, z, x + 2, MESA - 2, z + 2, "dark_oak_planks");

  // --- notebook: base com teclado (tapetes, pra andar em cima) e tela
  yield cx(-17, MESA + 1, -18, 16, MESA + 1, 2, "gray_concrete");
  for (let l = 0; l < 4; l++) for (let c = 0; c < 10; c++) {
    const wasd = (l === 1 && c === 2) || (l === 2 && c >= 1 && c <= 3);
    yield cx(-15 + c * 3, MESA + 2, -16 + l * 3, -14 + c * 3, MESA + 2, -15 + l * 3, wasd ? "orange_carpet" : "white_carpet");
  }
  yield cx(-8, MESA + 2, -4, 7, MESA + 2, -3, "white_carpet"); // barra de espaço
  yield cx(-5, MESA + 2, -1, 4, MESA + 2, 1, "light_gray_carpet"); // touchpad
  yield cx(-17, MESA + 2, -21, 16, TELA_Y + 1, -20, "black_concrete");
  yield cx(-17, MESA + 2, TELA_Z, 16, TELA_Y + 1, TELA_Z, "black_concrete");
  for (let y = 0; y < 18; y++) for (let x = 0; x < 32;) { // junta pixels iguais numa caixa só
    const l = DESENHO_TELA[y];
    let f = x;
    while (f + 1 < 32 && l[f + 1] === l[x]) f++;
    yield cx(TELA_X + x, TELA_Y - y, TELA_Z, TELA_X + f, TELA_Y - y, TELA_Z, CORES_TELA[l[x]]);
    x = f + 1;
  }
  for (const [x, z] of [[-6, -15], [4, -14], [7, -11], [-3, -11], [9, -16], [-9, -13]]) yield cx(x, MESA + 3, z, x, MESA + 3, z, "white_stained_glass_pane"); // cacos da tela

  // --- em cima da mesa: mouse, caneca, celular e luminária
  yield cx(21, MESA + 1, -8, 26, MESA + 2, 0, "black_concrete"); yield cx(22, MESA + 3, -7, 25, MESA + 3, -1, "black_concrete");
  yield cx(23, MESA + 3, -7, 24, MESA + 4, -5, "shroomlight");
  for (let y = 1; y <= 8; y++) for (const [x1, z1, x2, z2] of [[-31, -13, -26, -4], [-33, -11, -24, -6], [-32, -12, -25, -5]]) yield cx(x1, MESA + y, z1, x2, MESA + y, z2, "red_concrete");
  for (const [x1, z1, x2, z2] of [[-30, -12, -27, -5], [-32, -10, -25, -7], [-31, -11, -26, -6]]) yield cx(x1, MESA + 7, z1, x2, MESA + 8, z2, "air"), yield cx(x1, MESA + 6, z1, x2, MESA + 6, z2, "brown_concrete");
  yield cx(-23, MESA + 3, -9, -21, MESA + 3, -8, "red_concrete"); yield cx(-23, MESA + 6, -9, -21, MESA + 6, -8, "red_concrete"); yield cx(-21, MESA + 3, -9, -21, MESA + 6, -8, "red_concrete");
  yield cx(20, MESA + 1, -25, 28, MESA + 1, -12, "black_concrete"); yield cx(21, MESA + 1, -24, 27, MESA + 1, -13, "cyan_concrete");
  yield cx(29, MESA + 1, -28, 35, MESA + 1, -22, "gray_concrete"); yield cx(32, MESA + 2, -25, 32, MESA + 24, -25, "gray_concrete");
  yield cx(24, MESA + 24, -25, 32, MESA + 24, -25, "gray_concrete"); yield cx(20, MESA + 21, -29, 28, MESA + 23, -21, "red_concrete"); yield cx(21, MESA + 21, -28, 27, MESA + 21, -22, "sea_lantern");

  // --- cadeira
  yield cx(-9, PISO + 1, 25, 8, PISO + 2, 26, "black_concrete"); yield cx(-1, PISO + 1, 17, 0, PISO + 2, 34, "black_concrete");
  yield cx(-2, PISO + 3, 24, 1, 77, 27, "gray_concrete");
  yield cx(-12, 78, 15, 11, 81, 35, "black_concrete"); yield cx(-12, 78, 16, -12, 81, 34, "red_concrete"); yield cx(11, 78, 16, 11, 81, 34, "red_concrete");
  yield cx(-11, 82, 33, 10, 105, 35, "black_concrete"); yield cx(-11, 84, 33, -10, 103, 33, "red_concrete"); yield cx(9, 84, 33, 10, 103, 33, "red_concrete");

  // --- quem está jogando (proporção de personagem do Minecraft, 2 blocos por pixel)
  yield cx(-8, 82, 6, -1, 89, 29, "blue_concrete"); yield cx(0, 82, 6, 7, 89, 29, "blue_wool"); // coxas
  yield cx(-8, PISO + 3, 6, -1, 81, 13, "blue_concrete"); yield cx(0, PISO + 3, 6, 7, 81, 13, "blue_wool"); // canelas
  yield cx(-8, PISO + 1, 4, -1, PISO + 4, 13, "white_concrete"); yield cx(0, PISO + 1, 4, 7, PISO + 4, 13, "light_gray_concrete"); // tênis
  yield cx(-8, 82, 22, 7, 105, 29, "purple_concrete"); // moletom
  yield cx(-5, 84, 21, 4, 89, 21, "purple_wool");
  for (const [x1, y1, x2, y2] of [[-3, 94, -2, 100], [1, 94, 2, 100], [-1, 97, 0, 97]]) yield cx(x1, y1, 21, x2, y2, 21, "white_concrete"); // H
  for (let k = 0; k < 26; k++) { // braços descendo até o teclado e o mouse
    const z = 25 - k, y = 98 - Math.floor(k / 4.4), cor = k < 20 ? "purple_concrete" : "packed_mud";
    const esq = -16 + Math.floor(k / 5), dir = 8 + Math.floor(k / 2.1);
    if (k < 24) yield cx(esq, y, z, esq + 7, y + 7, z, cor);
    yield cx(dir, y, z, dir + 7, y + 7, z, cor);
  }
  yield cx(-8, 106, 18, 7, 121, 33, "purple_concrete"); // cabeça com capuz
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) yield cx(ROSTO_X - x, ROSTO_Y - y, ROSTO_Z, ROSTO_X - x, ROSTO_Y - y, ROSTO_Z, CORES_ROSTO[DESENHO_ROSTO[y][x]]);
  yield cx(-10, 109, 21, -9, 117, 29, "black_concrete"); yield cx(8, 109, 21, 9, 117, 29, "black_concrete"); // headset
  yield cx(-11, 111, 23, -11, 115, 27, "shroomlight"); yield cx(10, 111, 23, 10, 115, 27, "shroomlight");
  yield cx(-10, 118, 24, -9, 123, 26, "black_concrete"); yield cx(8, 118, 24, 9, 123, 26, "black_concrete"); yield cx(-10, 122, 24, 9, 123, 26, "black_concrete");

  // --- luz invisível espalhada: clareia tudo e não deixa nascer monstro. Mais longe que isso já sobra canto com luz 0
  for (let x = a.x + 2; x < b.x; x += 5) for (let z = a.z + 2; z < b.z; z += 5) for (let y = a.y + 2; y < b.y; y += 6) yield ["luz", x, y, z];
}

// Coisas que precisam de orientação: escada pra subir na mesa e placas com texto (giro: 0 = sul, 4 = oeste, 8 = norte).
export const ESCADA = { x: -35, z: 5, y1: PISO + 1, y2: MESA };
export const PLACAS = [
  { x: 24, y: MESA + 2, z: -18, giro: 3, texto: "1 mensagem nova\nMãe: SAI DESSE\nJOGO E VEM\nJANTAR" },
  { x: 11, y: MESA + 2, z: 0, giro: 6, texto: "CTRL+Z não\nfunciona em\nburaco negro" },
];
