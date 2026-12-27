/** Street furniture: one instanced mesh per prop type for the whole city, one static collider per instance. */
import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import type { PropDef, PropInstance } from '../../contracts/city';
import { Groups, type PhysicsService } from '../../contracts/physics';
import { props } from '../../contracts/registries';
import { MeshData } from './mesh';
import { Sink, emptyLists, type LampSpec, type PropPlacement } from './sink';
import type { SignAtlas } from './signs';

export interface PropEntry extends PropInstance {
  collider: RAPIER.Collider | null;
  /** Lamps carried by this instance, in world space. */
  lamps: LampSpec[];
}
interface Kind {
  def: PropDef;
  geometry: THREE.BufferGeometry;
  lamps: LampSpec[];
  items: Set<PropEntry>;
  mesh: THREE.InstancedMesh | null;
  dirty: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);

export class PropField {
  private kinds = new Map<string, Kind | null>();
  private byHandle = new Map<number, PropEntry>();
  private nextIndex = 0;
  private lastPos = new THREE.Vector3(Infinity, 0, 0);
  private lastDir = new THREE.Vector3(0, 0, 1);
  private data = new MeshData();

  constructor(
    private physics: PhysicsService,
    /** Null when headless: instances and colliders only. */
    private scene: THREE.Scene | null,
    private material: THREE.Material | null,
    private signs: SignAtlas | null,
  ) {}

  private kind(id: string): Kind | null {
    let kind = this.kinds.get(id);
    if (kind !== undefined) return kind;
    const def = props.tryGet(id);
    if (!def) {
      console.warn(`[city] unknown prop "${id}"`);
      this.kinds.set(id, null);
      return null;
    }
    const lists = emptyLists();
    let geometry = new THREE.BufferGeometry();
    if (this.scene) {
      this.data.reset();
      def.build(new Sink(0, this.data, lists, this.signs));
      geometry = this.data.toGeometry();
    }
    kind = { def, geometry, lamps: lists.lamps, items: new Set(), mesh: null, dirty: false };
    this.kinds.set(id, kind);
    return kind;
  }

  add(at: PropPlacement): PropEntry | null {
    const kind = this.kind(at.id);
    if (!kind) return null;
    const { def } = kind, { x, y, z, heading, scale } = at;
    const c = Math.cos(heading), s = Math.sin(heading);
    const entry: PropEntry = {
      index: this.nextIndex++, def, pos: new THREE.Vector3(x, y, z), heading, scale, hidden: false, collider: null,
      lamps: kind.lamps.map((l) => ({ ...l, x: x + (l.x * c + l.z * s) * scale, y: y + l.y * scale, z: z + (-l.x * s + l.z * c) * scale })),
    };
    const shape = def.collider;
    if (shape) {
      const groups = def.thin ? Groups.THIN : Groups.STATIC;
      if (shape.shape === 'box') {
        const [w, h, d] = shape.size;
        entry.collider = this.physics.addBox(
          { x, y: y + (h * scale) / 2, z }, { x: (w * scale) / 2, y: (h * scale) / 2, z: (d * scale) / 2 },
          { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, { groups },
        );
      } else {
        const half = (shape.height * scale) / 2;
        entry.collider = this.physics.addCylinder({ x, y: y + half, z }, half, shape.radius * scale, { groups });
      }
      // Half the break impulse delivered in one step is enough to be worth reporting.
      if (def.mass) this.physics.watchImpacts(entry.collider, (def.breakImpulse ?? def.mass * 2) * 30);
      this.byHandle.set(entry.collider.handle, entry);
    }
    kind.items.add(entry);
    kind.dirty = true;
    return entry;
  }

  private dropCollider(p: PropEntry): void {
    if (!p.collider) return;
    this.byHandle.delete(p.collider.handle);
    this.physics.removeCollider(p.collider);
    p.collider = null;
  }

  remove(p: PropEntry): void {
    this.dropCollider(p);
    const kind = this.kinds.get(p.def.id);
    if (kind?.items.delete(p)) kind.dirty = true;
  }

  detach(p: PropInstance): void {
    const entry = p as PropEntry;
    if (entry.hidden) return;
    entry.hidden = true;
    this.dropCollider(entry);
    const kind = this.kinds.get(entry.def.id);
    if (kind) kind.dirty = true;
  }

  owner(handle: number): PropEntry | null { return this.byHandle.get(handle) ?? null; }

  standalone(id: string): THREE.Object3D | null {
    const kind = this.scene ? this.kind(id) : null;
    if (!kind || !this.material) return null;
    const mesh = new THREE.Mesh(kind.geometry, this.material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = `prop:${id}`;
    return mesh;
  }

  /** Fills the instance buffers with what is close enough and not behind the camera. */
  update(camera: THREE.Camera, drawScale: number): void {
    if (!this.scene) return;
    const eye = camera.position, dir = camera.getWorldDirection(new THREE.Vector3());
    const moved = eye.distanceToSquared(this.lastPos) > 2.25 || dir.dot(this.lastDir) < 0.99;
    if (moved) { this.lastPos.copy(eye); this.lastDir.copy(dir); }
    const matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (const kind of this.kinds.values()) {
      if (!kind || (!moved && !kind.dirty)) continue;
      kind.dirty = false;
      const reach = (kind.def.drawDistance ?? 120) * drawScale;
      let mesh = kind.mesh;
      if (!mesh || mesh.instanceMatrix.count < kind.items.size) mesh = this.grow(kind);
      let n = 0;
      for (const p of kind.items) {
        const dx = p.pos.x - eye.x, dz = p.pos.z - eye.z, d2 = dx * dx + dz * dz;
        if (p.hidden || d2 > reach * reach || (d2 > 400 && dx * dir.x + dz * dir.z < -0.25 * Math.sqrt(d2))) continue;
        mesh.setMatrixAt(n++, matrix.compose(p.pos, q.setFromAxisAngle(UP, p.heading), s.setScalar(p.scale)));
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private grow(kind: Kind): THREE.InstancedMesh {
    if (kind.mesh) { this.scene!.remove(kind.mesh); kind.mesh.dispose(); }
    const mesh = new THREE.InstancedMesh(kind.geometry, this.material!, Math.max(16, kind.items.size * 2));
    mesh.name = `city-prop:${kind.def.id}`;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene!.add(mesh);
    kind.mesh = mesh;
    return mesh;
  }

  dispose(): void {
    for (const kind of this.kinds.values()) {
      if (!kind) continue;
      for (const p of kind.items) this.dropCollider(p);
      if (kind.mesh) { this.scene?.remove(kind.mesh); kind.mesh.dispose(); }
      kind.geometry.dispose();
    }
    this.kinds.clear();
    this.byHandle.clear();
  }
}
