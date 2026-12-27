/** Every named place of the bible: where it is, which plot it owns, where to stand and where to leave the car. */
import * as THREE from 'three';
import type { Lot, LotUse, ParkingSpot, Poi, PoiKind, RoadEdge } from '../../contracts/world';
import { clamp, headingOf } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Roads } from '../../core/roadgraph';
import type { BlockClaim, Reservation } from './lots';
import { DECK_PLANKS } from './piers';
import type { Flat } from './terrain';

/**
 * lot: the nearest street lot. block: the whole block around the anchor. plot: a parcel of its own.
 * spot: open ground at the anchor. kerb: the sidewalk of the nearest street. road: beside the lane (start lines).
 */
type Mode = 'lot' | 'block' | 'plot' | 'spot' | 'kerb' | 'road';
interface Site {
  id: string; kind: PoiKind; pt: string; en: string; x: number; z: number; mode: Mode;
  use?: LotUse;
  /** Plot size; also reserves ground around a spot. */
  size?: [w: number, d: number];
  plot?: [x: number, z: number];
  /** Where the character faces on a spot. */
  face?: [x: number, z: number];
  /** Block sites: a point inside the block, when the anchor is on its edge. */
  inner?: [x: number, z: number];
}
const s = (id: string, kind: PoiKind, pt: string, en: string, x: number, z: number, mode: Mode, extra: Partial<Site> = {}): Site =>
  ({ id, kind, pt, en, x, z, mode, ...extra });

const phone = (n: number, x: number, z: number): Site => s(`telefone_${n}`, 'phone', 'Orelhão', 'Phone booth', x, z, 'kerb');

export const SITES: Site[] = [
  s('casa_jo', 'home', 'Casa da Lúcia e do Jason', "Lúcia and Jason's place", -300, 250, 'lot', { use: 'house' }),
  s('quiosque_cida', 'mission', 'Quiosque da Dona Cida', "Dona Cida's Kiosk", -250, 512, 'spot', { face: [-250, 600] }),
  s('radio_valvula', 'mission', 'Rádio do Válvula', "Válvula's Radio Repairs", -420, 120, 'lot'),
  s('oficina', 'garage', 'Oficina do Bigorna', "Bigorna's Workshop", 150, -180, 'lot', { use: 'industrial' }),
  s('ferro_velho', 'landmark', 'Ferro-Velho', 'Scrapyard', 330, -310, 'block', { use: 'industrial', inner: [332, -322] }),
  s('farol', 'landmark', 'Farol de Santa Maré', 'Santa Maré Lighthouse', -850, 130, 'spot', { size: [14, 14], face: [-850, 400] }),
  s('laje_pipa', 'activity', 'Laje das Pipas', 'Kite Rooftop', -720, 230, 'lot'),
  s('bondinho_base', 'landmark', 'Estação do Bondinho', 'Cable Car Station', -598, 284, 'plot', { size: [13, 12] }),
  s('bondinho_topo', 'landmark', 'Alto do Bondinho', 'Cable Car Summit', -802, 172, 'plot', { size: [12, 11] }),
  s('cais_pesca', 'dock', 'Praia dos Pescadores', "Fishermen's Beach", -1080, 505, 'spot', { face: [-1080, 600] }),
  s('roda_gigante', 'landmark', 'Roda-Gigante do Píer', 'Pier Ferris Wheel', DECK_PLANKS.wheel[0], DECK_PLANKS.wheel[1], 'spot', { face: [150, 700] }),
  s('praia_altinha', 'activity', 'Roda de Altinha', 'Keepie-Uppie Circle', -520, 548, 'spot', { face: [-520, 640] }),
  s('estacao_barcas', 'landmark', 'Estação das Barcas', 'Ferry Station', 406, 466, 'plot', { size: [22, 13] }),
  s('porto_patio', 'landmark', 'Pátio de Contêineres', 'Container Yard', 640, 150, 'block', { use: 'industrial' }),
  s('porto_galpao', 'mission', 'Galpão 7', 'Warehouse 7', 600, -120, 'block', { use: 'industrial' }),
  s('estaleiro', 'dock', 'Estaleiro Velho', 'Old Shipyard', 760, -260, 'plot', { size: [44, 40], use: 'industrial' }),
  s('banco', 'landmark', 'Banco Salineiro', 'Salineiro Bank', 222, 170, 'block', { use: 'landmark', inner: [262, 165] }),
  s('hospital', 'hospital', 'Hospital das Marés', 'Marés Hospital', 330, 60, 'block', { use: 'landmark', inner: [340, 60] }),
  s('delegacia', 'police', 'Delegacia Central', 'Central Police Station', -120, 90, 'lot', { use: 'landmark' }),
  s('praca_matriz', 'landmark', 'Praça da Matriz', 'Main Square', -280, 140, 'block', { use: 'plaza' }),
  s('mercado', 'shop', 'Mercado do Sal', 'Salt Market', -460, 260, 'lot'),
  s('campo_bola', 'activity', 'Campinho da Bromélia', 'Bromélia Pitch', -408, -232, 'block', { use: 'park' }),
  s('igrejinha', 'landmark', 'Igrejinha do Ipê', 'Little Ipê Chapel', -160, -330, 'lot', { use: 'landmark' }),
  s('mirante', 'landmark', 'Mirante da Mata', 'Forest Lookout', -614, -884, 'spot', { face: [0, 0] }),
  s('torre_radio', 'landmark', 'Torre de Rádio', 'Radio Mast', -801, -1096, 'spot', { face: [-830, -1120] }),
  s('cachoeira', 'landmark', 'Cachoeira do Véu', 'Veil Falls', -181, -794, 'spot', { face: [-205, -810] }),
  s('aeroclube', 'helipad', 'Aeroclube das Salinas', 'Salt Flats Flying Club', 900, -1120, 'spot', { plot: [934, -1122], size: [30, 22], face: [900, -1300] }),
  s('moinhos', 'landmark', 'Moinhos do Sal', 'Salt Windmills', 722, -650, 'spot', { size: [26, 22], plot: [748, -632], face: [760, -620] }),
  s('pista_sal', 'activity', 'Racha no Sal', 'Salt Flats Race', 820, -520, 'road'),
  s('cassino', 'landmark', 'Grande Hotel Miragem', 'Grande Hotel Miragem', 900, 815, 'plot', { size: [92, 58], use: 'landmark' }),
  s('marina', 'dock', 'Marina da Coroa', 'Coroa Marina', 694, 862, 'spot', { face: [600, 862] }),
  s('subestacao_1', 'landmark', 'Subestação Operária', 'Operária Substation', 60, -330, 'lot', { use: 'industrial' }),
  s('subestacao_2', 'landmark', 'Subestação Bromélia', 'Bromélia Substation', -520, -380, 'lot', { use: 'industrial' }),
  s('subestacao_3', 'landmark', 'Subestação do Cais', 'Docks Substation', 462, -300, 'lot', { use: 'industrial' }),
  s('heliponto', 'helipad', 'Heliponto das Torres', 'Torres Helipad', 60, 58, 'spot', { size: [30, 30], face: [60, 0] }),
  s('loja_roupas_1', 'shop', 'Brechó Maré Mansa', 'Brechó Maré Mansa', 100, 400, 'lot'),
  s('loja_roupas_2', 'shop', 'Alfaiataria Prisma', 'Alfaiataria Prisma', 300, 250, 'lot'),
  s('loja_pesca', 'shop', 'Isca & Anzol', 'Isca & Anzol', -600, 430, 'lot'),
  s('loja_caca', 'shop', 'Casa do Caçador Valdo', 'Casa do Caçador Valdo', 240, -90, 'lot'),
  s('lanche_1', 'shop', 'Pastel da Onda', 'Pastel da Onda', -80, 430, 'lot'),
  s('lanche_2', 'shop', 'Caldo do Tião', 'Caldo do Tião', -200, 60, 'lot'),
  s('lanche_3', 'shop', 'Cantina da Bromélia', 'Cantina da Bromélia', -260, -120, 'lot'),
  s('lanche_4', 'shop', 'Lanches do Porto', 'Lanches do Porto', 462, 60, 'lot'),
  s('posto_1', 'shop', 'Posto Bem-Te-Vi', 'Posto Bem-Te-Vi', -60, -250, 'lot'),
  s('posto_2', 'shop', 'Posto Maresia', 'Posto Maresia', 330, 390, 'lot'),
  s('posto_3', 'shop', 'Posto Sal Grosso', 'Posto Sal Grosso', 450, -560, 'plot', { size: [28, 22], use: 'commercial' }),
  s('pintura_1', 'garage', 'Pintura Arco-Íris', 'Pintura Arco-Íris', -520, 60, 'lot'),
  s('pintura_2', 'garage', 'Funilaria Ferrugem', 'Funilaria Ferrugem', 560, 300, 'lot'),
  phone(1, -150, 488), phone(2, -330, 198), phone(3, 150, 214), phone(4, 478, 228),
  phone(5, 110, -136), phone(6, -350, -86), phone(7, -566, 170), phone(8, 426, -570),
  s('largada_centro', 'activity', 'Largada do Centro', 'Downtown Start', -60, 280, 'road'),
  s('largada_orla', 'activity', 'Largada da Orla', 'Seafront Start', -700, 440, 'road'),
  s('largada_serra', 'activity', 'Largada da Serra', 'Mountain Start', -620, -884, 'road'),
  s('largada_mar', 'dock', 'Largada do Mar', 'Sea Start', DECK_PLANKS.start[0], DECK_PLANKS.start[1], 'spot', { face: [250, 700] }),
  s('hospital_orla', 'hospital', 'Pronto-Socorro da Orla', 'Orla Clinic', -480, 420, 'lot', { use: 'landmark' }),
  s('delegacia_cais', 'police', 'Delegacia do Cais', 'Docks Police Station', 460, 210, 'lot', { use: 'landmark' }),
];

export const blockClaims = (): BlockClaim[] =>
  SITES.filter((p) => p.mode === 'block').map((p) => ({ id: p.id, x: p.inner?.[0] ?? p.x, z: p.inner?.[1] ?? p.z, faceX: p.x, faceZ: p.z, use: p.use ?? 'landmark' }));

export const reservations = (): Reservation[] => SITES.filter((p) => p.size && (p.mode === 'plot' || p.mode === 'spot'))
  .map((p) => ({ id: p.id, x: p.plot?.[0] ?? p.x, z: p.plot?.[1] ?? p.z, w: p.size![0], d: p.size![1], use: p.use ?? 'landmark' }));

/** Level ground the places need, outside the roads. */
export const flats = (): Flat[] => [
  { x: -612, z: -882, hw: 12, hd: 9, y: 196 },
  { x: -801, z: -1097, hw: 10, hd: 10, y: 222 },
  { x: 900, z: -1120, hw: 46, hd: 20 },
  { x: -598, z: 284, hw: 9, hd: 9 },
  { x: 900, z: 815, hw: 50, hd: 34 },
];

/** A car pose beside the right-hand kerb of the road nearest to a point, clear of junctions. */
const kerbside = (roads: Roads, x: number, y: number, z: number, out: number): { pos: THREE.Vector3; heading: number; edge: RoadEdge; right: [number, number] } => {
  const hit = roads.nearest({ x, y, z }, 400, (e) => !e.elevated && e.kind !== 'runway')!;
  const e = hit.edge;
  const margin = (node: number): number => Math.min(roads.nodes[node].radius + 4, e.length * 0.4);
  const at = clamp(hit.s, margin(e.a), e.length - margin(e.b));
  const tangent = new THREE.Vector3();
  const p = roads.pointAt(e, at, new THREE.Vector3(), tangent);
  const len = Math.hypot(tangent.x, tangent.z) || 1;
  let fx = tangent.x / len, fz = tangent.z / len;
  // Drive the way that puts the place on the right.
  if (!e.oneWay && (x - p.x) * -fz + (z - p.z) * fx < 0) { fx = -fx; fz = -fz; }
  const off = e.width / 2 + out;
  p.x += -fz * off;
  p.z += fx * off;
  return { pos: p, heading: headingOf(fx, fz), edge: e, right: [-fz, fx] };
};

export interface PlaceContext {
  roads: Roads;
  lots: Lot[];
  height(x: number, y: number, z: number): number;
  districtAt(x: number, z: number): string;
}

const lotFor = (ctx: PlaceContext, site: Site): Lot => {
  if (site.mode !== 'lot') return ctx.lots.find((l) => l.reserved === site.id)!;
  const district = ctx.districtAt(site.x, site.z);
  let best: Lot | null = null, score = Infinity;
  for (const l of ctx.lots) {
    if (l.reserved) continue;
    const d = Math.hypot(l.rect.x - site.x, l.rect.z - site.z);
    if (d > 110) continue;
    // Prefer a roomy plot in the right district over the very closest one.
    const rank = d - Math.min(14, Math.min(l.rect.width, l.rect.depth)) * 2 + (l.district === district ? 0 : 60);
    if (rank < score) { score = rank; best = l; }
  }
  if (!best) throw new Error(`No lot near ${site.id}`);
  best.reserved = site.id;
  best.use = site.use ?? 'commercial';
  return best;
};

export const buildPois = (ctx: PlaceContext): Poi[] => SITES.map((site): Poi => {
  let x = site.x, z = site.z, heading = 0, lot: Lot | undefined;
  const start = ctx.height(x, 500, z);
  if (site.mode === 'lot' || site.mode === 'block' || site.mode === 'plot') {
    lot = lotFor(ctx, site);
    const { a, b, out } = lot.front;
    if (lot.use === 'plaza' || lot.use === 'park') { x = lot.rect.x; z = lot.rect.z; }
    else { x = (a[0] + b[0]) / 2 + out[0] * 0.9; z = (a[1] + b[1]) / 2 + out[1] * 0.9; }
    heading = headingOf(-out[0], -out[1]);
  } else if (site.mode === 'kerb') {
    const k = kerbside(ctx.roads, x, start, z, 0);
    x = k.pos.x + k.right[0] * k.edge.sidewalk * 0.65;
    z = k.pos.z + k.right[1] * k.edge.sidewalk * 0.65;
    heading = headingOf(k.right[0], k.right[1]);
  } else if (site.mode === 'road') {
    const k = kerbside(ctx.roads, x, start, z, -1.2);
    x = k.pos.x; z = k.pos.z; heading = k.heading;
  } else {
    if (site.face) heading = headingOf(site.face[0] - x, site.face[1] - z);
    lot = ctx.lots.find((l) => l.reserved === site.id);
  }
  const pos = new THREE.Vector3(x, ctx.height(x, 500, z), z);
  const park = kerbside(ctx.roads, x, pos.y, z, -1.15);
  return {
    id: site.id, kind: site.kind, name: { pt: site.pt, en: site.en }, pos, heading,
    park: { pos: park.pos, heading: park.heading }, ...(lot ? { lot: lot.id } : {}),
  };
});

/** Curbside spaces on streets wide enough for them, plus the car parks. */
export const buildParking = (roads: Roads, lots: readonly Lot[], height: (x: number, z: number) => number, rng: Rng): ParkingSpot[] => {
  const spots: ParkingSpot[] = [];
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  for (const e of roads.edges) {
    if (e.elevated || (e.kind !== 'street' && e.kind !== 'avenue') || e.surface === 'concrete') continue;
    const laneEdge = e.oneWay ? (e.lanes * e.laneWidth) / 2 : e.median / 2 + e.lanes * e.laneWidth;
    const off = e.width / 2 - 1.05;
    if (off - 0.95 < laneEdge - 0.2) continue;
    const from = roads.nodes[e.a].radius + 6, to = e.length - roads.nodes[e.b].radius - 6;
    for (const side of e.oneWay ? [1] : [1, -1]) {
      for (let at = from; at <= to; at += 6.4) {
        if (!rng.chance(0.3)) continue;
        roads.pointAt(e, at, p, t);
        const len = Math.hypot(t.x, t.z) || 1, fx = (t.x / len) * side, fz = (t.z / len) * side;
        spots.push({ pos: new THREE.Vector3(p.x - fz * off, p.y, p.z + fx * off), heading: headingOf(fx, fz), edge: e.id, lot: null });
      }
    }
  }
  for (const lot of lots) {
    if (lot.use !== 'parking') continue;
    const { a, b, out } = lot.front;
    const width = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / width, uz = (b[1] - a[1]) / width;
    for (let back = 3.4; back < lot.rect.depth - 2.6; back += 7.5) {
      for (let along = 2; along < width - 1.6; along += 3) {
        if (!rng.chance(0.6)) continue;
        const x = a[0] + ux * along - out[0] * back, z = a[1] + uz * along - out[1] * back;
        spots.push({ pos: new THREE.Vector3(x, height(x, z), z), heading: headingOf(out[0], out[1]), edge: null, lot: lot.id });
      }
    }
  }
  return spots;
};
