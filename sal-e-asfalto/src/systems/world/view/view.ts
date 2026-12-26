/** Puts the city's ground and structures in the scene and keeps their level of detail up to date. */
import * as THREE from 'three';
import type { GameContext } from '../../../contracts/core';
import type { City } from '../generate';
import { Builder } from './builder';
import { builtMaterial, buildStructures } from './built';
import { Ground } from './ground';
import { buildMarkings, layMaterial } from './markings';

export interface CityView { update(): void; dispose(): void }

/** Land carrying on past the west and north edges, so the map does not end in mid air. */
const horizon = (city: City): THREE.BufferGeometry => {
  const out = new Builder();
  const reach = 1500, step = 100;
  const at = (x: number, z: number): number => city.terrain.heightAt(x, z);
  for (let v = -1300; v < 1300; v += step) {
    const a = v, b = Math.min(1300, v + step);
    // West edge, land down to the fishing beach.
    if (b <= 400) out.quad([-1300 - reach, 30, a], [-1300 - reach, 30, b], [-1300, at(-1299, b) - 0.3, b], [-1300, at(-1299, a) - 0.3, a], 0x567c42);
    // North edge.
    if (b <= 1200) {
      const hex = a >= 400 ? 0xe9e3d8 : 0x567c42, far = a >= 400 ? 1.2 : 70;
      out.quad([a, far, -1300 - reach], [a, at(a, -1299) - 0.3, -1300], [b, at(b, -1299) - 0.3, -1300], [b, far, -1300 - reach], hex);
    }
  }
  out.quad([-1300 - reach, 30, -1300 - reach], [-1300 - reach, 30, -1300], [-1300, at(-1299, -1299) - 0.3, -1300], [-1300, 70, -1300 - reach], 0x567c42);
  return out.geometry();
};

/** A plain sea, until a water system takes over. */
const sea = (): THREE.Mesh[] => {
  const plane = new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2);
  const surface = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ color: 0x2f93a0, transparent: true, opacity: 0.74, roughness: 0.18, depthWrite: false }));
  const bed = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ color: 0x1c4a52, roughness: 1 }));
  bed.position.y = -14.6;
  surface.renderOrder = 1;
  return [surface, bed];
};

export const createView = (ctx: GameContext, city: City): CityView => {
  const render = ctx.get('render');
  const group = new THREE.Group();
  group.name = 'world';
  const ground = new Ground(city, render.uniforms);
  const reach = { value: render.quality.detailDistance };
  const paint = layMaterial(reach), stone = builtMaterial();
  const marks = buildMarkings(city, paint);
  const backdrop = new THREE.Mesh(horizon(city), stone);
  const water = ctx.tryGet('water') ? [] : sea();
  group.add(ground.group, ...marks, ...buildStructures(city, stone, layMaterial()), backdrop, ...water);
  ctx.scene.add(group);
  return {
    update() {
      const at = render.camera.position, q = render.quality;
      ground.update(at, q.detailDistance, q.drawDistance);
      // Paint is a few centimetres wide: beyond a few hundred metres it is not worth drawing.
      reach.value = q.detailDistance * 1.3;
      for (const m of marks) m.visible = m.geometry.boundingSphere!.distanceToPoint(at) < reach.value;
    },
    dispose() {
      ctx.scene.remove(group);
      ground.dispose();
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
      });
    },
  };
};
