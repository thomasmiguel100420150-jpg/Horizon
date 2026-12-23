import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTestGame } from '../src/core/testing';
import { CoRunner, type Co } from '../src/core/coroutines';
import { compassOf, forwardOf, headingOf, rightOf, wrapAngle } from '../src/core/math';
import { Groups } from '../src/contracts';

describe('core', () => {
  it('keeps the direction conventions', () => {
    expect(forwardOf(0).z).toBeCloseTo(1);
    expect(headingOf(1, 0)).toBeCloseTo(Math.PI / 2);
    // Facing south (+z), the right hand points west (-x).
    expect(rightOf(0).x).toBeCloseTo(-1);
    expect(compassOf(0)).toBeCloseTo(180);
    expect(compassOf(Math.PI / 2)).toBeCloseTo(90);
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI);
  });
  it('drops a body on the flat world and reports the impact and the ray hit', async () => {
    const g = await createTestGame({ only: ['world-flat'] });
    const { R, world } = g.physics;
    const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 5, 0));
    const c = world.createCollider(R.ColliderDesc.cuboid(0.5, 0.5, 0.5).setMass(100).setCollisionGroups(Groups.PROP), b);
    let impact = 0;
    g.physics.watchImpacts(c, 2000);
    g.physics.onImpact((i) => { impact = Math.max(impact, i.impulse); expect(Math.abs(i.normal.y)).toBeGreaterThan(0.9); });
    g.advance(3);
    expect(b.translation().y).toBeCloseTo(0.5, 1);
    expect(impact).toBeGreaterThan(200);
    const hit = g.physics.raycast({ x: 10, y: 3, z: 0 }, { x: 0, y: -1, z: 0 }, 10);
    expect(hit!.distance).toBeCloseTo(3, 2);
    expect(hit!.normal.y).toBeCloseTo(1);
    expect(g.errors).toEqual([]);
    g.dispose();
  });
  it('routes on the road graph and keeps to the right', async () => {
    const g = await createTestGame({ only: ['world-flat'] });
    const w = g.get('world');
    const r = w.graph.route({ x: -240, y: 0, z: -200 }, { x: 230, y: 0, z: 240 })!;
    expect(r.length).toBeGreaterThan(800); expect(r.length).toBeLessThan(1000);
    const e = w.graph.edges.find((x) => Math.abs(x.points[0].x - x.points[12].x) > 1)!; // runs +x (east)
    const t = new THREE.Vector3(); const p = w.graph.laneAt(e, 1, 0, 10, new THREE.Vector3(), t);
    expect(t.x).toBeCloseTo(1); expect(p.z).toBeGreaterThan(e.points[0].z); // right of east is south
    g.dispose();
  });
  it('runs coroutines with waits, conditions and cancel', () => {
    const log: string[] = []; let flag = false;
    const run = new CoRunner();
    const inner = function* (): Co<number> { yield 0.1; return 7; };
    run.start((function* (): Co { log.push('a'); yield 0.5; log.push('b'); yield () => flag; log.push(`c${yield* inner()}`); })());
    for (let i = 0; i < 40; i++) run.update(1 / 60);
    expect(log).toEqual(['a', 'b']);
    flag = true;
    for (let i = 0; i < 20; i++) run.update(1 / 60);
    expect(log).toEqual(['a', 'b', 'c7']);
    let cleaned = false;
    const h = run.start((function* (): Co { try { yield 100; } finally { cleaned = true; } })());
    run.update(1 / 60); h.cancel(); expect(cleaned).toBe(true);
  });
});
