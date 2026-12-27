/** The hand-drawn plan of Santa Maré: main roads by anchors, district grids on a gently warped lattice. */
import type { RoadKind, SurfaceKind } from '../../contracts/world';
import { ISLAND, MORRO, MOUNTAIN_ROAD, MOUNTAIN_SHORTCUT, naturalHeight } from './natural';

export interface Style {
  kind: RoadKind; lanes: number; laneWidth: number; median: number; width: number; sidewalk: number;
  speed: number; surface: SurfaceKind; maxGrade: number;
}
const style = (kind: RoadKind, lanes: number, laneWidth: number, median: number, width: number, sidewalk: number,
  speed: number, surface: SurfaceKind = 'asphalt', maxGrade = 0.09): Style =>
  ({ kind, lanes, laneWidth, median, width, sidewalk, speed, surface, maxGrade });

const STYLE = {
  beira: style('avenue', 2, 3.3, 3, 20.6, 4, 19, 'asphalt', 0.05),
  avenue: style('avenue', 2, 3.3, 1.4, 19, 3.6, 18, 'asphalt', 0.05),
  highway: style('highway', 2, 3.6, 1.2, 16.6, 0, 27, 'asphalt', 0.09),
  ramp: style('ramp', 1, 4.2, 0, 6.8, 0, 16, 'asphalt', 0.1),
  bridge: style('bridge', 2, 3.4, 1, 15.8, 1.8, 23, 'asphalt', 0.11),
  wide: style('street', 2, 3.1, 0, 16.6, 4, 14),
  street: style('street', 1, 3.3, 0, 10.4, 2.6, 13),
  old: style('street', 1, 3.4, 0, 7.4, 2.2, 11),
  cobbled: style('street', 1, 3.4, 0, 7.4, 2.2, 10, 'cobble'),
  alley: style('alley', 1, 2.6, 0, 5.4, 0, 8, 'cobble'),
  port: style('street', 1, 4.2, 0, 11, 0, 17, 'concrete'),
  mountain: style('mountain', 1, 3.5, 0, 7.8, 0, 15, 'asphalt', 0.12),
  dirt: style('dirt', 1, 3.1, 0, 7, 0, 14, 'dirt', 0.12),
  runway: style('runway', 1, 12, 0, 28, 0, 35),
};

/** How an elevated road gets its height: up from the ground, level, down, between deck and ground, or over the water. */
export type Elevation = 'rise' | 'deck' | 'fall' | 'ramp' | 'bridge';
export type ControlPoint = readonly [x: number, z: number, y?: number];
export interface RoadDef {
  name: string;
  style: Style;
  /** A third value fixes the road height at that point. */
  pts: ControlPoint[];
  /** Smooth curve through the points instead of straight segments. */
  curve: boolean;
  oneWay: boolean;
  elevated?: Elevation;
  /** Dead ends of this road are part of the design. */
  keep: boolean;
  /** Crests that throw a fast car into the air: position, height, half length. */
  jumps: ReadonlyArray<readonly [x: number, z: number, h: number, half: number]>;
}

/** Height of the Via Expressa deck. */
export const DECK_Y = 13;
export const JUNCTION_SOUTH: ControlPoint = [405, 432];

const road = (name: string, s: Style, pts: ControlPoint[], extra: Partial<RoadDef> = {}): RoadDef =>
  ({ name, style: s, pts, curve: true, oneWay: false, keep: false, jumps: [], ...extra });

/** Bends a straight street line so that no district is a perfect chessboard. */
const lattice = (amp: number, wave: number, phase: number) =>
  (name: string, s: Style, x0: number, z0: number, x1: number, z1: number, extra: Partial<RoadDef> = {}): RoadDef => {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 12));
    const pts: ControlPoint[] = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
      pts.push([
        x + amp * Math.sin(z / wave + phase) + amp * 0.35 * Math.sin((x + z) / (wave * 0.55)),
        z + amp * Math.sin(x / wave + phase * 1.7) + amp * 0.35 * Math.sin((x - z) / (wave * 0.6)),
      ]);
    }
    return road(name, s, pts, { curve: false, ...extra });
  };

const centroGrid = (): RoadDef[] => {
  const g = lattice(5.5, 62, 0.6), out: RoadDef[] = [];
  const north = ['Rua do Ourives', 'Rua das Válvulas', 'Rua do Tabelião'], south = ['Rua dos Lampiões', 'Rua do Carrilhão', 'Rua da Moenda'];
  [-485, -315, -165].forEach((x, i) => out.push(g(north[i], x === -315 ? STYLE.cobbled : STYLE.old, x, 344, x, -12, { oneWay: true })));
  [-400, -245, -85].forEach((x, i) => out.push(g(south[i], x === -245 ? STYLE.cobbled : STYLE.old, x, -12, x, 344, { oneWay: true })));
  out.push(
    g('Rua do Sal Grosso', STYLE.old, 12, 75, -574, 75, { oneWay: true }),
    // The main square takes the middle of this street.
    g('Rua do Azulejo', STYLE.cobbled, -574, 140, -308, 140, { oneWay: true }),
    g('Rua do Azulejo', STYLE.cobbled, -252, 140, 12, 140, { oneWay: true }),
    g('Rua da Salga', STYLE.cobbled, 12, 205, -574, 205, { oneWay: true }),
    g('Rua Dona Zulmira', STYLE.old, -574, 270, 12, 270, { oneWay: true }),
    g('Beco do Anzol', STYLE.alley, -400, 205, -315, 270),
    g('Beco das Redes', STYLE.alley, -165, 75, -85, 140),
  );
  return out;
};

const torresGrid = (): RoadDef[] => {
  const g = lattice(2.5, 90, 2.1), orla = lattice(3, 70, 0.9);
  return [
    g('Rua do Prumo', STYLE.wide, 105, -12, 105, 330),
    g('Alameda das Cifras', STYLE.wide, 210, -12, 210, 330),
    g('Rua da Balança', STYLE.wide, 315, -12, 315, 330),
    g('Rua do Cofre', STYLE.street, 362, -12, 362, 330),
    g('Rua do Cristal', STYLE.wide, -12, 110, 372, 110),
    g('Avenida do Comércio', STYLE.wide, -12, 220, 706, 220),
    orla('Rua do Prumo', STYLE.street, 105, 330, 105, 484),
    orla('Rua das Cifras', STYLE.street, 210, 330, 210, 478),
    orla('Rua da Balança', STYLE.street, 315, 330, 315, 462),
    orla('Rua do Cofre', STYLE.street, 362, 330, 362, 450),
    orla('Rua do Veleiro', STYLE.street, -485, 318, -485, 496),
    orla('Rua da Espuma', STYLE.street, -315, 318, -315, 496),
    orla('Rua do Mirim', STYLE.street, -165, 318, -165, 496),
    orla('Rua dos Hotéis', STYLE.street, -572, 402, 372, 394),
  ];
};

const operariaGrid = (): RoadDef[] => {
  const g = lattice(4, 80, 4);
  return [
    g('Rua do Torno', STYLE.street, 100, -418, 100, 12),
    g('Rua dos Teares', STYLE.street, 200, -418, 200, 12),
    g('Rua da Caldeira', STYLE.street, 300, -416, 300, 12),
    g('Rua do Trilho', STYLE.street, 362, -416, 362, 12),
    g('Rua da Fornalha', STYLE.street, -12, -130, 374, -130),
    g('Rua da Bigorna', STYLE.street, -12, -260, 496, -260),
  ];
};

const bromeliaGrid = (): RoadDef[] => {
  const g = lattice(10, 85, 1.4);
  const names = ['Rua das Samambaias', 'Rua do Manacá', 'Rua das Orquídeas', 'Rua do Jacarandá', 'Rua dos Ipês'];
  return [
    ...[-450, -360, -270, -180, -90].map((x, i) => g(names[i], STYLE.street, x, -430, x, 12)),
    g('Rua do Flamboyant', STYLE.street, -572, -80, 12, -80),
    g('Rua da Jaqueira', STYLE.street, -572, -180, 12, -180),
    g('Rua do Sabiá', STYLE.street, -572, -290, 12, -290),
  ];
};

const arterials = (): RoadDef[] => [
  road('Avenida Beira-Sal', STYLE.beira, [[-800, 430], [-680, 452], [-540, 474], [-400, 481], [-200, 480], [0, 476], [190, 463], [300, 447], [362, 435], JUNCTION_SOUTH], { keep: true }),
  road('Avenida dos Navegantes', STYLE.avenue, [[0, 476], [-3, 390], [-4, 290], [0, 165], [3, 40], [2, 0], [0, -110], [-2, -260], [0, -408]]),
  road('Avenida Salineira', STYLE.avenue, [[-560, 0], [-420, 3], [-280, 4], [-140, 1], [0, 0], [140, -3], [280, -2], [392, 0], [448, 0], [560, 2], [700, 1], [776, 0]], { keep: true }),
  road('Avenida do Poente', STYLE.street, [[-560, -420], [-556, -300], [-562, -150], [-560, 0], [-562, 120], [-560, 200], [-556, 320], [-548, 420], [-545, 492]]),
  road('Avenida do Contorno', STYLE.street, [[-570, -420], [-440, -417], [-300, -424], [-150, -414], [0, -408], [140, -402], [280, -398], [372, -404], [420, -420]]),
  road('Rua das Barcas', STYLE.street, [[-572, 330], [-400, 333], [-200, 328], [0, 330], [200, 333], [362, 330], [418, 313], [470, 328], [520, 327], [706, 330]]),
];

const expressway = (): RoadDef[] => {
  const ramp = (pts: ControlPoint[]): RoadDef => road('Via Expressa', STYLE.ramp, pts, { elevated: 'ramp', oneWay: true });
  return [
    road('Via Expressa', STYLE.highway, [JUNCTION_SOUTH, [416, 414], [420, 385], [420, 300], [420, 150]], { elevated: 'rise' }),
    road('Via Expressa', STYLE.highway, [[420, 150], [420, 0], [420, -150]], { elevated: 'deck', curve: false }),
    road('Via Expressa', STYLE.highway, [[420, -150], [420, -290], [420, -420]], { elevated: 'fall', curve: false }),
    // Diamond interchange with the Salineira: traffic keeps right, so northbound ramps are on the east side.
    ramp([[420, 150], [424, 133], [436, 110], [446, 82], [448, 40], [448, 0]]),
    ramp([[448, 0], [448, -40], [446, -82], [436, -110], [424, -133], [420, -150]]),
    ramp([[420, -150], [416, -133], [404, -110], [394, -82], [392, -40], [392, 0]]),
    ramp([[392, 0], [392, 40], [394, 82], [404, 110], [416, 133], [420, 150]]),
    road('Ponte das Garças', STYLE.bridge, [JUNCTION_SOUTH, [428, 447], [466, 477], [540, 541], [618, 601], [690, 656], [752, 705]], { elevated: 'bridge' }),
  ];
};

const island = (): RoadDef[] => {
  const ring = (from: number, to: number): ControlPoint[] => Array.from({ length: 9 }, (_, i) => {
    const a = ((from + ((to - from) * i) / 8) * Math.PI) / 180;
    return [ISLAND.x + 180 * Math.cos(a), ISLAND.z + 135 * Math.sin(a)];
  });
  const north = ring(225, 405), south = ring(45, 225);
  north[0] = south[8] = [752, 705];
  return [
    road('Anel da Coroa', STYLE.street, north),
    road('Anel da Coroa', STYLE.street, south),
    road('Alameda do Cassino', STYLE.street, [[849, 933], [866, 896], [898, 878], [930, 896], [942, 928]]),
    road('Cais da Marina', STYLE.port, [[700, 800], [705, 838], [708, 872]], { keep: true }),
  ];
};

const mountains = (): RoadDef[] => {
  const spiral: ControlPoint[] = [[-560, 200, naturalHeight(-560, 200)], [-574, 201]];
  const r0 = 248, r1 = 48, a0 = 0.25, a1 = 10.35, k = Math.log(r0 / r1) / (a1 - a0);
  const steps = 52;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps, r = r0 * Math.exp(-k * (a - a0));
    const x = MORRO.x + r * Math.cos(a), z = MORRO.z + r * Math.sin(a);
    spiral.push(i === steps ? [x, z, naturalHeight(x, z)] : [x, z]);
  }
  return [
    road('Ladeira do Farol', STYLE.mountain, spiral, { keep: true }),
    road('Estrada da Mata', STYLE.mountain, [...MOUNTAIN_ROAD]),
    road('Atalho da Mata', STYLE.dirt, [...MOUNTAIN_SHORTCUT]),
    road('Estrada do Poente', STYLE.dirt, [[-1086, 490], [-1112, 430], [-1122, 300], [-1112, 140], [-1082, 0], [-1002, -132], [-882, -232], [-762, -330], [-640, -392], [-560, -420]]),
    road('Caminho do Pesqueiro', STYLE.dirt, [[-800, 430], [-862, 464], [-940, 520], [-1010, 538], [-1060, 512], [-1086, 490]], { jumps: [[-902, 492, 0.9, 11]] }),
  ];
};

const salinas = (): RoadDef[] => {
  const track = (name: string, pts: ControlPoint[], extra: Partial<RoadDef> = {}): RoadDef => road(name, STYLE.dirt, pts, extra);
  return [
    road('Estrada das Salinas', STYLE.street, [[420, -420], [421, -520], [420, -640], [420, -760], [421, -820], [436, -882], [498, -922], [600, -958], [700, -1010], [800, -1070], [866, -1108]], { keep: true }),
    road('Acesso do Aeroclube', STYLE.port, [[866, -1108], [874, -1134], [884, -1166]]),
    road('Pista do Aeroclube', STYLE.runway, [[760, -1166], [884, -1166], [1124, -1166]], { keep: true, curve: false }),
    track('Dique da Garça', [[420, -520], [560, -524], [690, -518], [840, -522], [1000, -520]]),
    track('Dique Rosa', [[420, -684], [560, -678], [690, -684], [840, -678], [990, -683], [1110, -676], [1150, -678]], { jumps: [[915, -680, 1.3, 12]] }),
    track('Dique do Vento', [[560, -842], [690, -838], [840, -846], [990, -838], [1110, -844], [1190, -842]], { jumps: [[765, -842, 1.2, 12]] }),
    track('Dique do Sol', [[690, -992], [840, -986], [990, -996], [1110, -990], [1200, -994]]),
    track('Trilha do Coqueiro', [[560, -520], [556, -680], [564, -842], [558, -972]]),
    track('Trilha do Moinho', [[690, -430], [694, -520], [688, -680], [692, -842], [690, -1020]]),
    track('Trilha do Flamingo', [[840, -430], [838, -520], [846, -680], [838, -840], [842, -986], [840, -1108]]),
    track('Trilha do Montículo', [[990, -520], [996, -680], [986, -840], [990, -992]], { jumps: [[993, -600, 1.3, 12]] }),
    track('Trilha da Lagoa', [[1110, -676], [1106, -842], [1112, -990], [1108, -1166]]),
  ];
};

const port = (): RoadDef[] => {
  const lane = (name: string, pts: ControlPoint[], keep = false): RoadDef => road(name, STYLE.port, pts, { keep, curve: false });
  return [
    lane('Pista do Contêiner', [JUNCTION_SOUTH, [442, 422], [490, 420], [690, 420], [752, 417]], true),
    lane('Pista do Guindaste', [[490, -520], [490, -430], [490, 0], [490, 220], [490, 330], [490, 420]]),
    lane('Pista da Âncora', [[690, -430], [690, -320], [690, 0], [690, 420]]),
    lane('Pista do Estaleiro', [[490, -320], [726, -320]], true),
    lane('Pista do Rebocador', [[490, -200], [726, -200]], true),
    lane('Pista do Guincho', [[490, -60], [762, -60]], true),
  ];
};

export const roadDefs = (): RoadDef[] => [
  ...arterials(), ...expressway(), ...centroGrid(), ...torresGrid(), ...operariaGrid(), ...bromeliaGrid(),
  ...port(), ...salinas(), ...mountains(), ...island(),
];
