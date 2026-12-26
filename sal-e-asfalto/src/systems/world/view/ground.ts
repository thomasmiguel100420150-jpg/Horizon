/** The terrain in chunks with four levels of detail, coloured per vertex and painted with streets by its shader. */
import * as THREE from 'three';
import type { RenderService } from '../../../contracts/presentation';
import type { DistrictId, SurfaceKind } from '../../../contracts/world';
import { hash2, smoothstep } from '../../../core/math';
import type { City } from '../generate';
import { CELL, COUNT, ORIGIN } from '../terrain';
import { paintRoads } from './paint';

const CHUNK = 131;
const STEPS = [1, 2, 4, 8];
const SKIRT = 5;

/** Colour and shader pattern of each kind of ground. */
const GROUND: Partial<Record<SurfaceKind, [hex: number, pattern: number]>> = {
  sand: [0xe9d3a0, 1], wetsand: [0xb99a6b, 1], grass: [0x74994a, 2], dirt: [0xae7650, 3], rock: [0x8c8175, 4], salt: [0xf1ece6, 5],
  mud: [0xe8a1a8, 0], cobble: [0xb9a58c, 6], asphalt: [0x55545a, 6], concrete: [0xb3a996, 6], sidewalk: [0xcfc6b4, 6],
};
const PAVED: Partial<Record<DistrictId, number>> = { centro: 0xbcae94, torres: 0xa39c90, operaria: 0xa48f7c, cais: 0x928c82, orla: 0xc4b9a2 };
const WILD: Partial<Record<DistrictId, Partial<Record<SurfaceKind, number>>>> = {
  mata: { grass: 0x4c7a38, dirt: 0xa5563a },
  morro: { grass: 0x7d9150, dirt: 0xb07a52 },
};

const lin = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

const HEAD = /* glsl */ `
uniform sampler2D uPaint;
uniform float uWet;
varying vec3 vGround;
varying float vSurf;
float gPaved;
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + 1.0), f.x), f.y);
}
/* 1 on the joints of a grid with the given cell, fading out before it can shimmer. */
float joints(vec2 p, vec2 cell, float width) {
  vec2 q = p / cell, d = min(fract(q), 1.0 - fract(q)) * cell, aa = fwidth(p);
  vec2 line = 1.0 - smoothstep(vec2(width), vec2(width) + aa, d);
  return max(line.x, line.y) * (1.0 - smoothstep(0.08, 0.3, max(aa.x, aa.y) / min(cell.x, cell.y)));
}
vec3 cobbles(vec2 p, vec3 base) {
  vec2 cell = vec2(0.55, 0.42);
  p.x += step(1.0, mod(p.y / cell.y, 2.0)) * cell.x * 0.5;
  float far = smoothstep(0.1, 0.4, fwidth(p.x));
  vec3 stone = base * mix(0.82 + 0.34 * hash12(floor(p / cell)), 1.0, far);
  return mix(stone, base * 0.55, joints(p, cell, 0.035));
}
`;

const PAINT = /* glsl */ `
{
  vec2 p = vGround.xz;
  vec3 col = diffuseColor.rgb;
  float broad = noise2(p * 0.09), fine = noise2(p * 1.7);
  float near = 1.0 - smoothstep(0.15, 0.6, fwidth(p.x));
  col *= 0.9 + 0.2 * broad;
  int surf = int(vSurf + 0.5);
  if (surf == 1) col *= 1.0 + near * (0.07 * sin(p.y * 5.0 + noise2(p * 0.7) * 6.0) + 0.08 * (fine - 0.5));
  else if (surf == 2) col *= 1.0 + 0.3 * (noise2(p * 0.55) - 0.5) + near * 0.35 * (noise2(p * 3.1) - 0.5);
  else if (surf == 3) col *= 1.0 + 0.2 * (noise2(p * 0.4) - 0.5) + near * 0.25 * (fine - 0.5);
  else if (surf == 4) col *= 0.85 + 0.3 * noise2(vec2(p.x * 0.25 + p.y * 0.1, vGround.y * 0.8));
  else if (surf == 5) col *= 1.0 - 0.16 * joints(p + 3.0 * vec2(noise2(p * 0.25), noise2(p * 0.25 + 7.0)), vec2(5.0), 0.04);
  else if (surf == 6) col *= 1.0 + near * 0.16 * (fine - 0.5);

  vec2 uv = (p + 1300.0) / 2600.0;
  vec4 paint = texture2D(uPaint, uv);
  int kind = int(texelFetch(uPaint, ivec2(clamp(uv, 0.0, 0.9999) * ${2048}.0), 0).a * 255.0 + 0.5);
  vec3 soft = min(fwidth(paint.rgb) * 0.75 + 0.02, 0.45);
  float car = smoothstep(0.5 - soft.r, 0.5 + soft.r, paint.r);
  float walk = smoothstep(0.5 - soft.g, 0.5 + soft.g, paint.g);
  float square = smoothstep(0.5 - soft.b, 0.5 + soft.b, paint.b);
  if (square > 0.0) col = mix(col, cobbles(p, ${lin(0xc2ad90)}), square);
  if (walk > 0.0) {
    vec3 slab;
    if (kind >= 16) {
      /* Fish scales in two colours of stone, in slow waves along the beach. */
      vec2 q = vec2(p.x, p.y + 0.9 * sin(p.x * 0.21)) / vec2(2.2, 1.1);
      float row = floor(q.y);
      vec2 f = vec2(fract(q.x + 0.5 * mod(row, 2.0)) - 0.5, fract(q.y));
      float r = length(vec2(f.x * 2.0, f.y));
      float rim = smoothstep(0.62, 0.7, r) * (1.0 - smoothstep(0.96, 1.04, r));
      float far = smoothstep(0.15, 0.6, fwidth(p.x));
      slab = mix(mix(${lin(0xeee4cc)}, ${lin(0x3f7f86)}, rim), ${lin(0xccceb8)}, far);
      slab *= 0.94 + 0.12 * fine * near;
    } else {
      slab = ${lin(0xcdc3b0)} * (0.9 + 0.2 * mix(0.5, hash12(floor(p / 1.2)), near));
      slab *= 1.0 - 0.22 * joints(p, vec2(1.2), 0.02);
    }
    col = mix(col, slab, walk);
  }
  /* The kerb: a pale stone just outside the carriageway. */
  float kerb = walk * smoothstep(0.5 - 0.17, 0.5 - 0.14, paint.r) * (1.0 - car);
  col = mix(col, ${lin(0xe6dfcd)}, kerb * (kind < 16 ? near : 0.0));
  if (car > 0.0) {
    int road = kind - (kind / 16) * 16;
    vec3 top;
    if (road == 2) top = cobbles(p, ${lin(0x93826f)});
    else if (road == 3) top = ${lin(0xa97e58)} * (0.85 + 0.3 * noise2(p * 0.8) + near * 0.2 * (fine - 0.5));
    else if (road == 1) top = ${lin(0x98948a)} * (0.94 + 0.12 * broad) * (1.0 - 0.3 * joints(p, vec2(4.0), 0.03));
    else {
      float mended = step(0.72, noise2(p * vec2(0.16, 0.13) + 11.0));
      top = ${lin(0x4b4a50)} * (0.92 + 0.16 * noise2(p * 0.33)) * (1.0 - 0.14 * mended) * (1.0 + near * 0.3 * (noise2(p * 6.0) - 0.5));
    }
    col = mix(col, top, car);
  }
  gPaved = max(max(car, walk), square);
  col *= 1.0 - uWet * (0.16 + 0.2 * gPaved);
  diffuseColor.rgb = col;
}
`;

const material = (paint: THREE.Texture, wet: { value: number }): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPaint = { value: paint };
    shader.uniforms.uWet = wet;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float surf;\nvarying vec3 vGround;\nvarying float vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;\nvSurf = surf;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, uWet * gPaved);');
  };
  m.customProgramCacheKey = () => 'world-ground';
  return m;
};

/** Colour and pattern of every height vertex. */
const colourise = (city: City): { color: Uint8Array; surf: Uint8Array } => {
  const color = new Uint8Array(COUNT * COUNT * 3), surf = new Uint8Array(COUNT * COUNT);
  const cache = new Map<number, THREE.Color>();
  const shade = (hex: number): THREE.Color => cache.get(hex) ?? cache.set(hex, new THREE.Color(hex)).get(hex)!;
  const deep = new THREE.Color(0x2f5f55), tone = new THREE.Color();
  const { terrain, surface, districtAt } = city;
  for (let i = 0; i < COUNT; i++) {
    for (let j = 0; j < COUNT; j++) {
      const k = i * COUNT + j, x = ORIGIN + j * CELL, z = ORIGIN + i * CELL, h = terrain.heights[k];
      let kind = surface.naturalAt(x, z);
      if (kind === 'water') kind = 'sand';
      const district = districtAt(x, z).id;
      const [hex, pattern] = GROUND[kind] ?? GROUND.concrete!;
      tone.copy(shade(WILD[district]?.[kind] ?? (kind === 'concrete' ? PAVED[district] ?? hex : hex)));
      tone.multiplyScalar(0.93 + 0.14 * hash2(j, i, 31));
      if (h < 0) tone.lerp(deep, smoothstep(0, 9, -h));
      color[k * 3] = Math.min(255, tone.r * 255);
      color[k * 3 + 1] = Math.min(255, tone.g * 255);
      color[k * 3 + 2] = Math.min(255, tone.b * 255);
      surf[k] = pattern;
    }
  }
  return { color, surf };
};

/** Grid vertex numbers sampled every `step`, always including the last. */
const samples = (size: number, step: number): number[] => {
  const out: number[] = [];
  for (let v = 0; v < size - 1; v += step) out.push(v);
  out.push(size - 1);
  return out;
};

/** Indices for a w × h vertex grid followed by its skirt ring (north, south, west, east). */
const indices = (w: number, h: number, step: number): THREE.BufferAttribute => {
  const xs = samples(w, step), zs = samples(h, step), out: number[] = [];
  for (let r = 0; r + 1 < zs.length; r++) {
    for (let c = 0; c + 1 < xs.length; c++) {
      const a = zs[r] * w + xs[c], b = zs[r] * w + xs[c + 1], d = zs[r + 1] * w + xs[c], e = zs[r + 1] * w + xs[c + 1];
      out.push(a, d, b, b, d, e);
    }
  }
  const base = w * h;
  const wall = (list: number[], top: (v: number) => number, low: number, flip: boolean): void => {
    for (let n = 0; n + 1 < list.length; n++) {
      const a = top(list[n]), b = top(list[n + 1]), c = low + list[n + 1], d = low + list[n];
      if (flip) out.push(a, c, b, a, d, c);
      else out.push(a, b, c, a, c, d);
    }
  };
  wall(xs, (x) => x, base, false);
  wall(xs, (x) => (h - 1) * w + x, base + w, true);
  wall(zs, (z) => z * w, base + 2 * w, true);
  wall(zs, (z) => z * w + w - 1, base + 2 * w + h, false);
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
};

interface Chunk { mesh: THREE.Mesh; levels: THREE.BufferGeometry[]; box: THREE.Box3 }

export class Ground {
  readonly group = new THREE.Group();
  private readonly chunks: Chunk[] = [];
  private readonly texture: THREE.DataTexture;
  private readonly material: THREE.MeshStandardMaterial;

  constructor(city: City, uniforms: RenderService['uniforms']) {
    this.texture = paintRoads(city);
    this.material = material(this.texture, uniforms.uWet);
    const { color, surf } = colourise(city);
    const shared = new Map<string, THREE.BufferAttribute>();
    const h = city.terrain.heights;
    const height = (i: number, j: number): number => h[Math.min(COUNT - 1, Math.max(0, i)) * COUNT + Math.min(COUNT - 1, Math.max(0, j))];
    for (let i0 = 0; i0 < COUNT - 1; i0 += CHUNK) {
      for (let j0 = 0; j0 < COUNT - 1; j0 += CHUNK) {
        const w = Math.min(CHUNK, COUNT - 1 - j0) + 1, d = Math.min(CHUNK, COUNT - 1 - i0) + 1;
        const total = w * d + 2 * w + 2 * d;
        const position = new Float32Array(total * 3), normal = new Int8Array(total * 3);
        const tint = new Uint8Array(total * 3), pattern = new Uint8Array(total);
        const put = (v: number, i: number, j: number, drop: number): void => {
          const nx = height(i, j - 1) - height(i, j + 1), nz = height(i - 1, j) - height(i + 1, j), ny = 2 * CELL;
          const len = Math.hypot(nx, ny, nz);
          position.set([ORIGIN + j * CELL, height(i, j) - drop, ORIGIN + i * CELL], v * 3);
          normal.set([(nx / len) * 127, (ny / len) * 127, (nz / len) * 127], v * 3);
          const k = i * COUNT + j;
          tint.set(color.subarray(k * 3, k * 3 + 3), v * 3);
          pattern[v] = surf[k];
        };
        for (let r = 0; r < d; r++) for (let c = 0; c < w; c++) put(r * w + c, i0 + r, j0 + c, 0);
        for (let c = 0; c < w; c++) { put(w * d + c, i0, j0 + c, SKIRT); put(w * d + w + c, i0 + d - 1, j0 + c, SKIRT); }
        for (let r = 0; r < d; r++) { put(w * d + 2 * w + r, i0 + r, j0, SKIRT); put(w * d + 2 * w + d + r, i0 + r, j0 + w - 1, SKIRT); }
        const attributes = {
          position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 3, true),
          color: new THREE.BufferAttribute(tint, 3, true), surf: new THREE.BufferAttribute(pattern, 1),
        };
        const box = new THREE.Box3().setFromBufferAttribute(attributes.position);
        const levels = STEPS.map((step) => {
          const key = `${w},${d},${step}`;
          let index = shared.get(key);
          if (!index) shared.set(key, (index = indices(w, d, step)));
          const g = new THREE.BufferGeometry();
          for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a);
          g.setIndex(index);
          g.boundingBox = box;
          g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
          return g;
        });
        const mesh = new THREE.Mesh(levels[3], this.material);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.chunks.push({ mesh, levels, box });
      }
    }
  }

  /** Picks each chunk's detail from how far the camera is from it. */
  update(camera: THREE.Vector3, detail: number, draw: number): void {
    for (const c of this.chunks) {
      const d = c.box.distanceToPoint(camera);
      c.mesh.visible = d < draw + 400;
      c.mesh.geometry = c.levels[d < detail * 0.8 ? 0 : d < detail * 2.2 ? 1 : d < detail * 4.5 ? 2 : 3];
    }
  }

  dispose(): void {
    for (const c of this.chunks) for (const g of c.levels) g.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
