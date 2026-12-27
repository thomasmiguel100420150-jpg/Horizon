import * as THREE from 'three';
import type { Blip, Vec3Like } from '../../contracts';
import { blipPos } from './map-service';

const YELLOW = 0xf2b632, RED = 0xd8382b;
const HEIGHT = 26;
/** Closer than this the column would sit between the camera and the player, so only the ground ring stays. */
const NEAR = 6;

/** A thin column of light that fades upward: seen over roofs, without hiding what stands in it. */
const column = (): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(0.8, 0.8, HEIGHT, 16, 1, true).translate(0, HEIGHT / 2, 0);
  const p = g.getAttribute('position');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: p.count }, (_, i) => [1, 1, 1, p.getY(i) > 1 ? 0 : 0.6]).flat()), 4));
  return g;
};

/** In-world signs for blips that ask for one and for the player's waypoint. */
export class Markers {
  private made = new Map<string, THREE.Group>();
  private beam = column();
  private ring = new THREE.RingGeometry(1.5, 2.1, 32).rotateX(-Math.PI / 2);
  private paints = new Map<string, THREE.MeshBasicMaterial>();

  constructor(private scene: THREE.Scene) {}

  update(blips: ReadonlyArray<Blip>, waypoint: Vec3Like | null, time: number, player?: Vec3Like): void {
    const want = new Set<string>();
    const pulse = 1 + Math.sin(time * 4) * 0.1;
    const show = (id: string, at: Vec3Like, color: number, radius?: number): void => {
      want.add(id);
      let group = this.made.get(id);
      if (!group) this.made.set(id, (group = this.make(color)));
      group.position.set(at.x, at.y + 0.08, at.z);
      group.children[0].visible = !player || Math.hypot(player.x - at.x, player.z - at.z) > NEAR;
      group.children[1].scale.setScalar(radius ? radius / 2.1 : pulse);
    };
    for (const b of blips) if (b.marker) show(b.id, blipPos(b), b.color ?? YELLOW, b.radius);
    if (waypoint) show('§waypoint', waypoint, RED);
    for (const [id, group] of this.made) {
      if (want.has(id)) continue;
      this.scene.remove(group);
      this.made.delete(id);
    }
  }

  private paint(color: number, fade: boolean): THREE.MeshBasicMaterial {
    const key = `${color}:${fade}`;
    let m = this.paints.get(key);
    if (!m) this.paints.set(key, (m = new THREE.MeshBasicMaterial({ color, vertexColors: fade, transparent: true, opacity: fade ? 1 : 0.8, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    return m;
  }
  private make(color: number): THREE.Group {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(this.beam, this.paint(color, true)), new THREE.Mesh(this.ring, this.paint(color, false)));
    this.scene.add(group);
    return group;
  }

  dispose(): void {
    for (const group of this.made.values()) this.scene.remove(group);
    this.made.clear();
    this.beam.dispose();
    this.ring.dispose();
    for (const m of this.paints.values()) m.dispose();
    this.paints.clear();
  }
}
