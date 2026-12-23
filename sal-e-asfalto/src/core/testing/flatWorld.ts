import * as THREE from 'three';
import { ORDER, type GameSystem } from '../../contracts/core';
import { Groups } from '../../contracts/physics';
import type { District, Poi, RoadEdge, RoadNode, WalkLink, WalkNode, WorldService } from '../../contracts/world';
import { Rng } from '../rng';
import { headingOf } from '../math';
import { Roads, Walks, measureEdge } from '../roadgraph';

const STEP = 120, N = 5, HALF = ((N - 1) * STEP) / 2;

/**
 * Stand-in for the city: a flat asphalt plain with a 5×5 street grid (120 m blocks, signals at crossings),
 * sea south of z = 400. Any POI id works: it gets a stable position on the grid.
 */
export const flatWorldSystem = (): GameSystem => ({
  id: 'world-flat',
  order: ORDER.WORLD,
  provides: ['world', 'signals'],
  init(ctx) {
    const nodes: RoadNode[] = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
      nodes.push({ id: j * N + i, pos: new THREE.Vector3(i * STEP - HALF, 0, j * STEP - HALF), edges: [], radius: 7, signal: i % 2 === 1 && j % 2 === 1 });
    const edges: RoadEdge[] = [];
    const link = (a: number, b: number): void => {
      const p = nodes[a].pos, q = nodes[b].pos;
      const pts = Array.from({ length: 13 }, (_, k) => new THREE.Vector3().lerpVectors(p, q, k / 12));
      const e = measureEdge({
        id: edges.length, a, b, kind: 'street', name: `Rua ${edges.length}`, lanes: 1, oneWay: false, laneWidth: 3.5, median: 0, width: 8,
        sidewalk: 2.5, speed: 13, points: pts, elevated: false, surface: 'asphalt', district: 'centro',
      });
      edges.push(e); nodes[a].edges.push(e.id); nodes[b].edges.push(e.id);
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (i + 1 < N) link(k, k + 1); if (j + 1 < N) link(k, k + N); }
    const wn: WalkNode[] = [], wl: WalkLink[] = [];
    const corner = nodes.map((n) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
      const w: WalkNode = { id: wn.length, pos: new THREE.Vector3(n.pos.x + sx * 5.2, 0, n.pos.z + sz * 5.2), links: [] };
      wn.push(w); return w;
    }));
    const wlink = (a: WalkNode, b: WalkNode, crossing: boolean, roadNode: number | null, roadEdge: number | null): void => {
      const l: WalkLink = { id: wl.length, a: a.id, b: b.id, length: a.pos.distanceTo(b.pos), crossing, roadNode, roadEdge };
      wl.push(l); a.links.push(l.id); b.links.push(l.id);
    };
    for (const n of nodes) for (let k = 0; k < 4; k++) wlink(corner[n.id][k], corner[n.id][(k + 1) % 4], true, n.id, n.edges[k % n.edges.length]);
    for (const e of edges) {
      const horiz = Math.abs(nodes[e.a].pos.z - nodes[e.b].pos.z) < 1;
      if (horiz) { wlink(corner[e.a][1], corner[e.b][0], false, null, e.id); wlink(corner[e.a][2], corner[e.b][3], false, null, e.id); }
      else { wlink(corner[e.a][3], corner[e.b][0], false, null, e.id); wlink(corner[e.a][2], corner[e.b][1], false, null, e.id); }
    }
    const graph = new Roads(nodes, edges), walk = new Walks(wn, wl);
    const R = 2000;
    const district: District = { id: 'centro', name: 'Teste', polygon: [[-R, -R], [R, -R], [R, R], [-R, R]], traffic: 1, peds: 1, wealth: 0.5 };
    const pois = new Map<string, Poi>();
    const poi = (id: string): Poi => {
      let p = pois.get(id);
      if (!p) {
        const r = new Rng(`poi:${id}`); const e = edges[r.int(0, edges.length - 1)];
        const t = new THREE.Vector3(); const pos = graph.pointAt(e, r.range(25, 95), new THREE.Vector3(), t);
        const side = r.sign(); const rx = -t.z, rz = t.x;
        const park = graph.laneAt(e, side as 1 | -1, 0, r.range(30, 90), new THREE.Vector3(), t).clone();
        pos.x += rx * side * 7; pos.z += rz * side * 7;
        p = { id, kind: 'landmark', name: id, pos, heading: headingOf(-rx * side, -rz * side), park: { pos: park, heading: headingOf(t.x, t.z) } };
        pois.set(id, p);
      }
      return p;
    };
    const flat = (_x: number, z: number): number => (z > 400 ? Math.max(-12, (400 - z) * 0.12) : 0);
    const tmp = new THREE.Vector3(), tan = new THREE.Vector3();
    const world: WorldService = {
      layout: { bounds: { minX: -R, maxX: R, minZ: -R, maxZ: R }, districts: [district], lots: [], pois: [], parking: [] },
      graph, walk,
      groundHeight: flat,
      groundNormal: (_x, _z, out) => out.set(0, 1, 0),
      surfaceHeight: (x, _y, z) => flat(x, z),
      surfaceAt: (x, _y, z) => (z > 400 ? 'sand' : graph.nearest({ x, y: 0, z }, 6) ? 'asphalt' : 'concrete'),
      districtAt: () => district,
      isWater: (x, z) => flat(x, z) < -0.05,
      poi, tryPoi: poi, poisOf: () => [],
      randomRoadPose(rng, near, minDist = 0, maxDist = 1e9) {
        for (let i = 0; i < 40; i++) {
          const edge = rng.pick(edges); const dir = rng.sign() as 1 | -1; const s = rng.range(12, edge.length - 12);
          const pos = graph.laneAt(edge, dir, 0, s, new THREE.Vector3(), tan);
          const d = near ? Math.hypot(pos.x - near.x, pos.z - near.z) : 0;
          if (!near || (d >= minDist && d <= maxDist)) return { pos, heading: headingOf(tan.x, tan.z), edge, dir, lane: 0, s };
        }
        return null;
      },
      randomWalkPoint(rng, near, minDist = 0, maxDist = 1e9) {
        for (let i = 0; i < 40; i++) {
          const l = rng.pick(wl.filter((w) => !w.crossing)); tmp.lerpVectors(wn[l.a].pos, wn[l.b].pos, rng.next());
          const d = near ? Math.hypot(tmp.x - near.x, tmp.z - near.z) : 0;
          if (!near || (d >= minDist && d <= maxDist)) return tmp.clone();
        }
        return null;
      },
    };
    ctx.provide('world', world);
    ctx.provide('signals', {
      forCar: (node, edge) => {
        if (!nodes[node].signal) return 'green';
        const horiz = Math.abs(edges[edge].points[0].z - edges[edge].points[1].z) < 0.01;
        const t = ctx.clock.time % 24;
        const mine = horiz ? t : (t + 12) % 24;
        return mine < 9 ? 'green' : mine < 11 ? 'yellow' : 'red';
      },
      walkOpen: (node, edge) => { const c = ctx.get('signals').forCar(node, edge); return !nodes[node].signal || c === 'red'; },
    });
    const phys = ctx.get('physics');
    phys.addBox({ x: 0, y: -0.5, z: 200 - R / 2 }, { x: R, y: 0.5, z: R / 2 + 200 }, undefined, { groups: Groups.TERRAIN, friction: 1 });
    phys.addTrimesh(new Float32Array([-R, 0, 400, R, 0, 400, -R, -12, 500, R, -12, 500, -R, -12, R, R, -12, R]), new Uint32Array([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]));
    if (!ctx.headless) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, 200 + R + 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8b8b86, roughness: 0.95 }));
      g.position.z = 200 - R / 2; g.receiveShadow = true;
      const roads = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3b40, roughness: 0.9 }), edges.length);
      const m = new THREE.Matrix4();
      edges.forEach((e, i) => { const a = e.points[0], b = e.points[12]; const h = a.z === b.z; m.makeScale(h ? 128 : 8, 1, h ? 8 : 128).setPosition((a.x + b.x) / 2, 0.02, (a.z + b.z) / 2); roads.setMatrixAt(i, m); });
      roads.receiveShadow = true;
      ctx.scene.add(g, roads);
    }
  },
});
