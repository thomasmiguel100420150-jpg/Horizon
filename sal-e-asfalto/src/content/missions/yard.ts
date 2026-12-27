/** The crabs' corner of the container yard: cover, guards with visible sight cones and the alert they raise. */
import * as THREE from 'three';
import { FIXED_DT, Mask, type Character } from '../../contracts';
import { canvasTexture } from '../../core/canvas';
import { dist2 } from '../../core/math';
import type { ChapterApi } from '../../systems/missions/types';

const RANGE = 13, LOW_RANGE = 7, FOV = Math.PI / 2;
/** x, z and whether the long side runs along z. */
const COVER: ReadonlyArray<readonly [number, number, boolean, number]> = [
  [652, 148, true, 0x2f5f8f], [652, 168, true, 0xd0702c], [638, 138, false, 0x3f7a55], [640, 158, false, 0xd0702c],
  [638, 178, false, 0x2f5f8f], [628, 148, true, 0x3f7a55], [628, 170, true, 0xa4492b],
];
export const KEY_SPOT = { x: 621, y: 0, z: 159 };
const BEATS: ReadonlyArray<readonly [ax: number, az: number, bx: number, bz: number]> = [[659, 140, 659, 162], [646, 152, 646, 174], [633, 151, 633, 167]];

const ridges = (color: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({
  roughness: 0.7, metalness: 0.2,
  map: canvasTexture(128, 64, (g, w, h) => {
    g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 10) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, 0, 4, h); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + 4, 0, 2, h); }
    g.fillStyle = 'rgba(20,32,43,.5)';
    g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  }),
});

const scenery = (m: ChapterApi, floor: number): void => {
  const phys = m.ctx.get('physics'), group = new THREE.Group();
  const colliders = COVER.map(([x, z, alongZ]) => phys.addBox({ x, y: floor + 1.3, z }, alongZ ? { x: 1.22, y: 1.3, z: 3.05 } : { x: 3.05, y: 1.3, z: 1.22 }));
  const geo: THREE.BufferGeometry[] = [], mats: THREE.MeshStandardMaterial[] = [];
  if (!m.ctx.headless) {
    const box = new THREE.BoxGeometry(2.44, 2.6, 6.1), crate = new THREE.BoxGeometry(0.9, 0.7, 0.9);
    geo.push(box, crate);
    for (const [x, z, alongZ, color] of COVER) {
      const mat = ridges(color), mesh = new THREE.Mesh(box, mat);
      mats.push(mat);
      mesh.position.set(x, floor + 1.3, z);
      mesh.rotation.y = alongZ ? 0 : Math.PI / 2;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a6b3c, roughness: 0.9 });
    mats.push(wood);
    const table = new THREE.Mesh(crate, wood);
    table.position.set(KEY_SPOT.x - 0.9, floor + 0.35, KEY_SPOT.z);
    group.add(table);
    m.ctx.scene.add(group);
  }
  m.onCleanup(() => {
    colliders.forEach((c) => phys.removeCollider(c));
    m.ctx.scene.remove(group);
    geo.forEach((g) => g.dispose());
    mats.forEach((mat) => { mat.map?.dispose(); mat.dispose(); });
  });
};

export interface Yard {
  guards: Character[];
  /** 0 calm .. 1 seen. */
  readonly alert: number;
  /** Would any guard notice someone standing here now? */
  watched(x: number, z: number): boolean;
  stop(): void;
}

export const buildYard = (m: ChapterApi): Yard => {
  const world = m.ctx.get('world'), phys = m.ctx.get('physics'), player = m.ctx.get('player');
  const floor = world.surfaceHeight(640, 6, 158);
  scenery(m, floor);
  const guards = BEATS.map(([ax, az, bx, bz]) => {
    const g = m.npc('crab', { x: ax, y: floor, z: az });
    m.think(g, { kind: 'patrol', points: [{ x: bx, y: floor, z: bz }, { x: ax, y: floor, z: az }], sight: 0 });
    return g;
  });
  const cones: THREE.Mesh[] = [];
  const paint = new THREE.MeshBasicMaterial({ color: 0xf2b632, transparent: true, opacity: 0.24, depthWrite: false });
  if (!m.ctx.headless) {
    const wedge = new THREE.CircleGeometry(RANGE, 20, -Math.PI / 2 - FOV / 2, FOV).rotateX(-Math.PI / 2);
    for (let i = 0; i < guards.length; i++) cones.push(new THREE.Mesh(wedge, paint));
    m.ctx.scene.add(...cones);
    m.onCleanup(() => { cones.forEach((c) => m.ctx.scene.remove(c)); wedge.dispose(); paint.dispose(); });
  }
  const eye = new THREE.Vector3(), chest = new THREE.Vector3();
  const inView = (g: Character, x: number, z: number, range: number, fov: number): boolean => {
    const dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz);
    if (d > range) return false;
    return d < 1.8 || (dx * Math.sin(g.heading) + dz * Math.cos(g.heading)) / d > Math.cos(fov / 2);
  };
  let alert = 0;
  const sees = (g: Character): boolean => {
    const who = player.character, p = player.position, low = who.crouching;
    if (!inView(g, p.x, p.z, low ? LOW_RANGE : RANGE, FOV)) return false;
    g.eye(eye);
    chest.copy(p).y += low ? 0.7 : 1.3;
    return !phys.blocked(eye, chest, { mask: Mask.SIGHT });
  };
  const watch = (): boolean => {
    let nearest = Infinity;
    for (const g of guards) if (g.alive && sees(g)) nearest = Math.min(nearest, dist2(g.position, player.position));
    alert = Math.max(0, Math.min(1, alert + (nearest < Infinity ? FIXED_DT / (0.45 + nearest / 16) : -FIXED_DT * 0.5)));
    paint.color.setHex(alert > 0.35 ? 0xd8382b : 0xf2b632);
    cones.forEach((c, i) => { c.position.copy(guards[i].position).y += 0.06; c.rotation.y = guards[i].heading; });
    return alert >= 1;
  };
  const stop = m.failIf(watch, { pt: 'Os Caranguejos te viram.', en: 'The Crabs saw you.' });
  return {
    guards,
    get alert() { return alert; },
    watched: (x, z) => guards.some((g) => inView(g, x, z, RANGE + 1.5, FOV * 1.4)),
    stop: () => { stop(); cones.forEach((c) => { c.visible = false; }); },
  };
};
