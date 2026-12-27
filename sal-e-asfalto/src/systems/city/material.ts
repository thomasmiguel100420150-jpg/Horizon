/**
 * The one material of the city: a standard material whose fragment shader draws every surface pattern
 * from vertex attributes (surface coordinates in metres, colours, pattern id), so a chunk is one draw call.
 */
import * as THREE from 'three';
import { PATTERNS, PAT_DOT, PAT_NEON, PAT_SIGN } from './surfaces';

export interface CityUniforms {
  uCityNight: { value: number };
  /** Street lamps and shop tubes, 0..1 (0 in a blackout). */
  uCityLamps: { value: number };
  /** 1 during a blackout: windows go dark too. */
  uCityDark: { value: number };
  uCityWet: { value: number };
  /** Horizon colour, mirrored by glass. */
  uCitySky: { value: THREE.Color };
  uCityAtlas: { value: THREE.Texture | null };
}

export const cityUniforms = (): CityUniforms => ({
  uCityNight: { value: 0 }, uCityLamps: { value: 0 }, uCityDark: { value: 0 }, uCityWet: { value: 0 },
  uCitySky: { value: new THREE.Color(0.62, 0.74, 0.86) }, uCityAtlas: { value: null },
});

const id = (name: (typeof PATTERNS)[number]): number => PATTERNS.indexOf(name);
const DEFINES = `
${PATTERNS.map((p, i) => `#define P_${p.toUpperCase()} ${i}`).join('\n')}
#define P_SIGN ${PAT_SIGN}
#define P_NEON ${PAT_NEON}
#define P_DOT ${PAT_DOT}
#define P_FIRST_WINDOW ${id('win_colonial')}
#define P_LAST_WINDOW ${id('win_factory')}
`;

const VARYINGS = `
flat varying vec4 vcColor;
flat varying vec4 vcAccent;
flat varying vec4 vcParam;
flat varying vec4 vcParam2;
varying vec4 vcFace;
varying vec4 vcWorld;
`;

const VERTEX_PARS = `
attribute vec4 cColor;
attribute vec4 cAccent;
attribute vec4 cFace;
attribute vec4 cParam;
attribute vec4 cParam2;
attribute float cGround;
${VARYINGS}
vec3 cityLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
`;

const VERTEX_MAIN = `
vcColor = vec4(cityLinear(cColor.rgb), cColor.a);
vcAccent = vec4(cityLinear(cAccent.rgb), cAccent.a);
vcParam = cParam;
vcParam2 = cParam2;
vcFace = cFace;
vec4 cityPos = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  cityPos = batchingMatrix * cityPos;
#endif
#ifdef USE_INSTANCING
  cityPos = instanceMatrix * cityPos;
#endif
cityPos = modelMatrix * cityPos;
// Height above the ground under this piece; chunk and prop vertices are both in ground-relative spaces.
vcWorld = vec4(cityPos.xyz, position.y - cGround);
`;

const FRAGMENT_PARS = `
${DEFINES}
${VARYINGS}
uniform float uCityNight;
uniform float uCityLamps;
uniform float uCityDark;
uniform float uCityWet;
uniform vec3 uCitySky;
uniform sampler2D uCityAtlas;

struct CitySurface { vec3 albedo; float rough; float metal; vec3 emissive; };

float cHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float cNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Noise that fades to its mean once a cell is smaller than a couple of pixels. */
float cGrain(vec2 p, float px) { return mix(cNoise(p), 0.5, smoothstep(0.25, 0.8, px)); }
float cBand(float x, float a, float b, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
float cRect(vec2 p, vec2 lo, vec2 hi, vec2 w) { return cBand(p.x, lo.x, hi.x, w.x) * cBand(p.y, lo.y, hi.y, w.y); }
/** Lines of width t every period (centred on multiples of period), box filtered and averaged when too fine. */
float cLines(float x, float period, float t, float w) {
  float q = abs(fract(x / period + 0.5) - 0.5) * period;
  float line = clamp((t * 0.5 - q) / w + 0.5, 0.0, 1.0);
  return mix(line, t / period, smoothstep(0.3, 0.7, w / period));
}

/** Night light of one window or tube. h is a random number of that window. */
vec3 cityLit(float h, float share, bool cool) {
  float on = step(h, share * min(1.0, uCityNight * 1.2)) * (1.0 - uCityDark);
  if (on < 0.5) return vec3(0.0);
  float k = fract(h * 7.31);
  vec3 warm = mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.72, 0.36), k);
  if (fract(h * 13.7) > 0.9) warm = vec3(0.26, 0.42, 0.9);
  if (cool) warm = mix(vec3(0.62, 0.9, 0.78), vec3(1.0, 0.68, 0.34), step(0.55, fract(h * 3.1)));
  return warm * (0.45 + 0.75 * fract(h * 5.77));
}

/** Glass: dark by day with the sky in it, lit or dark at night. */
void cityGlass(inout CitySurface s, float mask, vec2 p, vec2 size, vec3 light, float tint) {
  if (mask <= 0.0) return;
  float sheen = smoothstep(0.1, 0.9, p.y / max(size.y, 0.1) * 0.75 + p.x / max(size.x, 0.1) * 0.25);
  vec3 day = vec3(0.016, 0.028, 0.038) + uCitySky * (0.035 + 0.13 * sheen) * (0.7 + 0.6 * tint);
  s.albedo = mix(s.albedo, day * (1.0 - 0.6 * uCityNight), mask);
  s.rough = mix(s.rough, 0.1, mask);
  s.metal = mix(s.metal, 0.1, mask);
  s.emissive += mask * light * 1.5;
  s.emissive += mask * uCitySky * sheen * 0.05 * (1.0 - uCityNight);
}

/** Wall surfaces. uv in metres, w = metres per pixel. */
void cityWall(inout CitySurface s, int pat, vec2 uv, vec2 w, vec3 c, vec3 a, float scale, float wear, float seed) {
  float px = max(w.x, w.y);
  vec2 wp = vec2(vcWorld.x + vcWorld.z, vcWorld.y);
  s.albedo = c;
#ifdef CITY_LOW
  if (pat == P_AZULEJO) s.albedo = mix(c, a, 0.3);
  else if (pat == P_ROOFTILE || pat == P_CORRUGATED || pat == P_CONTAINER) s.albedo = c * 0.9;
  else if (pat == P_FABRIC) s.albedo = mix(c, a, step(0.5, fract(uv.x * 1.6)));
  return;
#endif
  if (pat == P_PLAIN) {
    s.albedo *= 0.96 + 0.08 * cGrain(wp * 0.6, px * 0.6);
  } else if (pat == P_PLASTER) {
    float n = cNoise(uv * 0.9 / scale + seed * 7.0);
    s.albedo *= 0.9 + 0.14 * n + 0.08 * (cGrain(uv * 7.0, px * 7.0) - 0.5);
    float crack = 1.0 - smoothstep(0.0, 0.012 + px * 0.6, abs(cNoise(uv * 1.1 + seed * 31.0) - 0.5));
    s.albedo *= 1.0 - 0.22 * crack * smoothstep(0.55, 0.9, cNoise(uv * 0.33 + 3.0)) * wear * (1.0 - smoothstep(0.02, 0.06, px));
  } else if (pat == P_CONCRETE) {
    s.albedo *= 0.9 + 0.16 * cNoise(uv * 1.6 / scale) + 0.1 * (cGrain(uv * 18.0, px * 18.0) - 0.5);
    s.albedo *= 1.0 - 0.2 * max(cLines(uv.x, 2.4, 0.025, w.x), cLines(uv.y, 1.2, 0.018, w.y));
  } else if (pat == P_BRICK || pat == P_BLOCK) {
    vec2 size = (pat == P_BRICK ? vec2(0.26, 0.09) : vec2(0.42, 0.21)) * scale;
    float row = floor(uv.y / size.y);
    float x = uv.x + mod(row, 2.0) * size.x * 0.5;
    float tone = mix(cHash(vec2(floor(x / size.x), row) + seed), 0.5, smoothstep(0.35, 0.8, px / size.y));
    float joint = max(cLines(x, size.x, 0.014 * scale, w.x), cLines(uv.y, size.y, 0.014 * scale, w.y));
    s.albedo = mix(c * (0.74 + 0.5 * tone), a, joint * 0.8);
    s.albedo *= 0.92 + 0.14 * cNoise(uv * 1.3);
  } else if (pat == P_AZULEJO) {
    float t = 0.22 * scale;
    vec2 p = fract(uv / t) - 0.5;
    float e = px / t;
    float corner = length(abs(p) - 0.5);
    float ring = 1.0 - smoothstep(0.045 - e, 0.045 + e, abs(corner - 0.33));
    float diamond = 1.0 - smoothstep(0.2 - e, 0.2 + e, abs(p.x) + abs(p.y));
    float dot_ = 1.0 - smoothstep(0.07 - e, 0.07 + e, length(p));
    float ink = mix(clamp(ring + diamond - dot_, 0.0, 1.0), 0.3, smoothstep(0.2, 0.55, e));
    s.albedo = mix(c, a, ink);
    s.albedo *= 0.93 + 0.12 * mix(cHash(floor(uv / t)), 0.5, smoothstep(0.3, 0.8, e));
    s.albedo *= 1.0 - 0.25 * max(cLines(uv.x, t, 0.008, w.x), cLines(uv.y, t, 0.008, w.y));
  } else if (pat == P_STONE) {
    float h = 0.36 * scale;
    float row = floor(uv.y / h);
    float len = 0.72 * scale;
    float x = uv.x + cHash(vec2(row, seed)) * len;
    float tone = mix(cHash(vec2(floor(x / len), row)), 0.5, smoothstep(0.3, 0.7, px / h));
    s.albedo = c * (0.78 + 0.4 * tone) * (0.9 + 0.2 * cGrain(uv * 6.0, px * 6.0));
    s.albedo = mix(s.albedo, a, 0.75 * max(cLines(x, len, 0.02, w.x), cLines(uv.y, h, 0.02, w.y)));
  } else if (pat == P_CORRUGATED) {
    float period = 0.14 * scale;
    float rib = mix(sin(uv.x / period * 6.2832), 0.0, smoothstep(0.2, 0.55, w.x / period));
    float rust = smoothstep(0.62 - 0.3 * wear, 0.85, cNoise(vec2(uv.x * 1.6, uv.y * 0.45) + seed * 11.0) * 0.75 + cNoise(uv * 4.0) * 0.25);
    s.albedo = mix(c, a, rust * min(1.0, wear * 1.6)) * (0.88 + 0.2 * rib);
    s.albedo *= 1.0 - 0.28 * cLines(uv.y, 2.2 * scale, 0.035, w.y);
    s.rough = mix(s.rough, 0.85, rust);
    s.metal *= 1.0 - rust;
  } else if (pat == P_METAL) {
    s.albedo *= 0.92 + 0.14 * cGrain(vec2(uv.x * 0.8, uv.y * 9.0), px * 9.0);
  } else if (pat == P_WOOD || pat == P_PLANKS) {
    vec2 q = pat == P_WOOD ? uv : uv.yx;
    vec2 qw = pat == P_WOOD ? w : w.yx;
    float board = 0.17 * scale;
    float tone = mix(cHash(vec2(floor(q.x / board), seed)), 0.5, smoothstep(0.3, 0.7, qw.x / board));
    s.albedo = c * (0.8 + 0.36 * tone) * (0.88 + 0.24 * cGrain(vec2(q.x * 26.0, q.y * 1.8), qw.x * 26.0));
    s.albedo = mix(s.albedo, a, 0.8 * cLines(q.x, board, 0.014, qw.x));
  } else if (pat == P_ROOFTILE) {
    vec2 size = vec2(0.26, 0.36) * scale;
    float row = floor(uv.y / size.y);
    float x = uv.x + mod(row, 2.0) * size.x * 0.5;
    float fade = smoothstep(0.25, 0.65, w.x / size.x);
    float tone = mix(cHash(vec2(floor(x / size.x), row) + seed), 0.5, max(fade, smoothstep(0.3, 0.7, w.y / size.y)));
    float curve = mix(0.62 + 0.55 * sin(fract(x / size.x) * 3.1416), 0.97, fade);
    float lip = cBand(fract(uv.y / size.y), 0.82, 1.0, w.y / size.y);
    lip = mix(lip, 0.18, smoothstep(0.3, 0.7, w.y / size.y));
    s.albedo = mix(c, a, smoothstep(0.55, 0.9, tone)) * (0.84 + 0.32 * tone) * curve * (1.0 - 0.42 * lip);
    s.albedo = mix(s.albedo, s.albedo * vec3(0.55, 0.62, 0.5), smoothstep(0.6, 0.85, cNoise(wp * 0.45)) * wear);
  } else if (pat == P_FABRIC) {
    float period = 0.55 * scale;
    float stripe = cLines(uv.x, period, period * 0.5, w.x);
    s.albedo = mix(c, a, stripe) * (0.92 + 0.14 * cNoise(uv * 3.0));
  } else if (pat == P_TILES) {
    float t = 0.42 * scale;
    vec2 cell = floor(uv / t);
    float tone = mix(cHash(cell), 0.5, smoothstep(0.3, 0.7, px / t));
    s.albedo = c * (0.86 + 0.26 * tone) * (0.93 + 0.1 * mod(cell.x + cell.y, 2.0));
    s.albedo = mix(s.albedo, a, 0.8 * max(cLines(uv.x, t, 0.012, w.x), cLines(uv.y, t, 0.012, w.y)));
  } else if (pat == P_GRAVEL) {
    s.albedo *= 0.72 + 0.56 * cGrain(uv * 14.0, px * 14.0) * 0.7 + 0.16 * cNoise(uv * 1.7);
  } else if (pat == P_RUST) {
    float n = cNoise(uv * 1.3 + seed * 5.0) * 0.65 + cNoise(uv * 4.7) * 0.35;
    s.albedo = mix(c, a, smoothstep(0.36, 0.62, n)) * (0.82 + 0.34 * cGrain(uv * 11.0, px * 11.0));
  } else if (pat == P_CONTAINER) {
    float period = 0.3 * scale;
    float f = fract(uv.x / period);
    float rib = mix(smoothstep(0.1, 0.3, f) - smoothstep(0.6, 0.8, f), 0.5, smoothstep(0.2, 0.55, w.x / period));
    s.albedo = c * (0.72 + 0.4 * rib);
    float frame = 1.0 - cRect(uv, vec2(0.12, 0.14), vcFace.zw - vec2(0.12, 0.14), w);
    s.albedo = mix(s.albedo, c * 0.55, frame);
    float rust = smoothstep(0.66, 0.84, cNoise(uv * vec2(0.9, 1.7) + seed * 9.0));
    s.albedo = mix(s.albedo, vec3(0.16, 0.055, 0.02), rust * wear);
  } else if (pat == P_FOLIAGE) {
    float n = cNoise(wp * 3.2 + vcWorld.xz * 1.7);
    float m = cGrain(vcWorld.xz * 9.0 + vcWorld.y * 7.0, px * 9.0);
    s.albedo = mix(a, c, smoothstep(0.3, 0.7, n)) * (0.66 + 0.7 * m);
  }
}

/** Windows of every win_* façade, fitted to the face so none is cut in half. */
void cityWindows(inout CitySurface s, int pat, vec2 uv, vec2 w, vec3 wall, vec3 a, float share, float seed, float wear) {
  vec2 face = vcFace.zw;
  vec2 want = max(vcParam.zw / 20.0, vec2(0.8));
  float margin = pat == P_WIN_CURTAIN ? 0.06 : 0.25;
  float usable = face.x - 2.0 * margin;
  float nx = floor(usable / want.x + 0.4);
  float ny = pat == P_WIN_SHOP ? 1.0 : floor(face.y / want.y + 0.35);
  if (nx < 1.0 || ny < 1.0 || face.y < 1.8) return;
  vec2 size = vec2(usable / nx, face.y / ny);
  vec2 p = vec2(uv.x - margin, uv.y);
  vec2 cell = floor(p / size);
  if (cell.x < 0.0 || cell.x >= nx) return;
  cell.y = clamp(cell.y, 0.0, ny - 1.0);
  vec2 q = p - cell * size;
  float h = cHash(cell + vec2(seed * 41.0, seed * 17.0));
  float h2 = fract(h * 91.7);
  bool cool = pat == P_WIN_OFFICE || pat == P_WIN_STRIP || pat == P_WIN_CURTAIN || pat == P_WIN_SHOP;
  // Far away a window is a flat square that is either lit or not; farther still, an average.
  float tiny = smoothstep(0.3, 0.6, max(w.x / size.x, w.y / size.y));
  vec3 light = cityLit(h, share, cool);
  if (pat == P_WIN_STRIP) light = cityLit(cHash(vec2(floor(cell.x / 4.0), cell.y) + seed * 13.0), share, true);
  vec3 average = vec3(0.9, 0.55, 0.26) * share * min(1.0, uCityNight * 1.2) * (1.0 - uCityDark) * 0.7;
  if (tiny > 0.99) {
    float area = pat == P_WIN_CURTAIN ? 0.85 : pat == P_WIN_STRIP ? 0.6 : 0.32;
    s.albedo = mix(s.albedo, vec3(0.02, 0.035, 0.05) + uCitySky * 0.09, area);
    s.rough = mix(s.rough, 0.25, area);
    s.emissive += average * area * 1.5;
    return;
  }
  float detail = 1.0 - smoothstep(0.03, 0.09, max(w.x, w.y));
  float mid = size.x * 0.5;
  light *= 0.75 + 0.35 * (1.0 - q.y / size.y);
  light = mix(light, average, tiny);

  if (pat == P_WIN_COLONIAL) {
    float ow = min(1.15, size.x * 0.54), oh = min(2.2, size.y * 0.68);
    vec2 lo = vec2(mid - ow * 0.5, size.y * 0.12), hi = vec2(mid + ow * 0.5, size.y * 0.12 + oh);
    float spring = hi.y - ow * 0.5;
    float r = length(q - vec2(mid, spring));
    float arch = 1.0 - smoothstep(-w.x, w.x, r - ow * 0.5);
    float open = max(cRect(q, lo, vec2(hi.x, spring), w), arch * step(spring, q.y));
    float stone = max(cRect(q, lo - vec2(0.13, 0.0), vec2(hi.x + 0.13, spring), w), (1.0 - smoothstep(-w.x, w.x, r - ow * 0.5 - 0.13)) * step(spring, q.y));
    s.albedo = mix(s.albedo, mix(wall, vec3(0.78, 0.72, 0.6), 0.75), stone * (1.0 - open));
    bool shut = h2 < 0.2;
    float sw = ow * 0.48;
    vec2 slo = vec2(lo.x - 0.13 - sw, lo.y), shi = vec2(lo.x - 0.13, spring);
    float leaves = shut ? open : max(cRect(q, slo, shi, w), cRect(q, vec2(hi.x + 0.13, lo.y), vec2(hi.x + 0.13 + sw, spring), w));
    float slats = 1.0 - 0.35 * cLines(q.y, 0.1, 0.035, w.y) * detail;
    s.albedo = mix(s.albedo, a * slats, leaves);
    s.albedo = mix(s.albedo, a * 0.55, cBand(q.x, mid - 0.02, mid + 0.02, w.x) * (shut ? open : 0.0) * detail);
    if (!shut) {
      cityGlass(s, open, q - lo, hi - lo, light, h2);
      float frame = open * (1.0 - cRect(q, lo + 0.08, vec2(hi.x - 0.08, spring + ow * 0.36), w));
      frame = max(frame, open * max(cBand(q.x, mid - 0.03, mid + 0.03, w.x), cBand(q.y, spring - 0.03, spring + 0.03, w.y)));
      s.albedo = mix(s.albedo, vec3(0.8, 0.76, 0.66), frame * detail);
      s.emissive *= 1.0 - frame * detail;
    }
    float sill = cRect(q, vec2(lo.x - 0.22, lo.y - 0.11), vec2(hi.x + 0.22, lo.y), w);
    float shade = cRect(q, vec2(lo.x - 0.18, lo.y - 0.27), vec2(hi.x + 0.18, lo.y - 0.11), w);
    s.albedo *= 1.0 - 0.42 * shade;
    s.albedo = mix(s.albedo, vec3(0.75, 0.7, 0.6), sill);
    float drip = cRect(q, vec2(lo.x - 0.1, 0.0), vec2(hi.x + 0.1, lo.y - 0.27), w) * cNoise(vec2(q.x * 9.0, q.y * 0.8 + h * 9.0));
    s.albedo *= 1.0 - drip * wear * 0.45;
  } else if (pat == P_WIN_FLAT) {
    float ow = min(1.4, size.x * 0.6), oh = min(1.45, size.y * 0.52);
    vec2 lo = vec2(mid - ow * 0.5, size.y * 0.27), hi = lo + vec2(ow, oh);
    float open = cRect(q, lo, hi, w);
    cityGlass(s, open, q - lo, hi - lo, light * (h2 > 0.55 && q.y > hi.y - oh * (h2 - 0.4) ? 0.45 : 1.0), h2);
    if (h2 > 0.55) s.albedo = mix(s.albedo, a * 0.55, open * step(hi.y - oh * (h2 - 0.4), q.y) * 0.85);
    float frame = cRect(q, lo - 0.07, hi + 0.07, w) - cRect(q, lo + 0.04, hi - 0.04, w);
    frame = max(frame, open * max(cBand(q.x, mid - 0.025, mid + 0.025, w.x), cBand(q.y, hi.y - oh * 0.34, hi.y - oh * 0.34 + 0.05, w.y) * detail));
    s.albedo = mix(s.albedo, a, clamp(frame, 0.0, 1.0));
    s.emissive *= 1.0 - clamp(frame, 0.0, 1.0);
    s.albedo *= 1.0 - 0.4 * cRect(q, vec2(lo.x - 0.12, lo.y - 0.26), vec2(hi.x + 0.12, lo.y - 0.1), w);
    s.albedo = mix(s.albedo, wall * 1.35 + 0.08, cRect(q, vec2(lo.x - 0.16, lo.y - 0.1), vec2(hi.x + 0.16, lo.y - 0.01), w));
    s.albedo *= 1.0 - wear * 0.4 * cRect(q, vec2(lo.x, 0.0), vec2(hi.x, lo.y - 0.26), w) * cNoise(vec2(q.x * 8.0, q.y * 0.7 + h * 7.0));
  } else if (pat == P_WIN_BALCONY) {
    float ow = min(1.5, size.x * 0.52), oh = min(2.3, size.y * 0.76);
    vec2 lo = vec2(mid - ow * 0.5, 0.14), hi = lo + vec2(ow, oh);
    float open = cRect(q, lo, hi, w);
    cityGlass(s, open, q - lo, hi - lo, light, h2);
    float frame = cRect(q, lo - 0.08, hi + 0.08, w) - cRect(q, lo + 0.04, hi - 0.04, w);
    frame = max(frame, open * cBand(q.x, mid - 0.03, mid + 0.03, w.x));
    s.albedo = mix(s.albedo, vec3(0.82, 0.8, 0.74), clamp(frame, 0.0, 1.0));
    if (h2 < 0.3) s.albedo = mix(s.albedo, a * 0.7 + 0.1, cRect(q, lo, vec2(mid - 0.05, hi.y), w) * (1.0 - 0.3 * cLines(q.y, 0.11, 0.04, w.y)));
    // The balcony above throws its shadow on the top of this floor; the slab and iron railing close the bottom.
    float span = cBand(q.x, lo.x - 0.55, hi.x + 0.55, w.x);
    s.albedo *= 1.0 - 0.45 * span * cBand(q.y, size.y - 0.32, size.y, w.y);
    float rail = span * max(cBand(q.y, 1.0, 1.08, w.y), cLines(q.x, 0.14, 0.03, w.x) * cBand(q.y, 0.14, 1.0, w.y) * detail);
    rail = max(rail, span * 0.25 * (1.0 - detail) * cBand(q.y, 0.14, 1.04, w.y));
    s.albedo = mix(s.albedo, a, rail);
    s.emissive *= 1.0 - rail * 0.7;
    s.albedo = mix(s.albedo, wall * 1.2 + 0.1, span * cBand(q.y, 0.0, 0.14, w.y));
  } else if (pat == P_WIN_OFFICE) {
    vec2 lo = vec2(0.07, 0.95), hi = vec2(size.x - 0.07, size.y - 0.14);
    s.albedo *= 1.0 - 0.14 * cBand(q.y, 0.0, lo.y, w.y);
    float open = cRect(q, lo, hi, w);
    cityGlass(s, open, q - lo, hi - lo, light * 0.8, h2);
    float frame = open * max(cBand(q.x, mid - 0.025, mid + 0.025, w.x), cBand(q.y, hi.y - 0.62, hi.y - 0.56, w.y));
    s.albedo = mix(s.albedo, a, frame * detail);
    s.albedo = mix(s.albedo, a, (cRect(q, lo - 0.06, hi + 0.06, w) - open) * 0.9);
    s.albedo = mix(s.albedo, wall * 1.25, cBand(q.y, size.y - 0.1, size.y, w.y));
  } else if (pat == P_WIN_STRIP) {
    float open = cBand(q.y, 1.05, size.y - 0.4, w.y);
    cityGlass(s, open, vec2(q.x, q.y - 1.05), vec2(size.x, size.y - 1.45), light * 0.85, h2);
    float frame = open * max(1.0 - cBand(q.x, 0.04, size.x - 0.04, w.x), cBand(q.y, size.y - 0.78, size.y - 0.73, w.y) * detail);
    s.albedo = mix(s.albedo, a, frame);
    s.albedo *= 1.0 - 0.35 * cBand(q.y, size.y - 0.4, size.y - 0.24, w.y);
    s.albedo = mix(s.albedo, wall * 1.3, cBand(q.y, 0.96, 1.05, w.y));
  } else if (pat == P_WIN_CURTAIN) {
    float open = cRect(q, vec2(0.035, 0.06), vec2(size.x - 0.035, size.y), w);
    float spandrel = cBand(q.y, 0.0, 0.7, w.y);
    cityGlass(s, open, p, face, light * 0.75 * (1.0 - spandrel), h2);
    s.albedo = mix(s.albedo, s.albedo + wall * (0.2 + 0.08 * h2), open);
    s.albedo = mix(s.albedo, wall * 0.5, spandrel * open * 0.8);
    s.albedo = mix(s.albedo, a * 0.8, 1.0 - open);
    s.rough = mix(0.45, s.rough, open);
    s.metal = mix(0.6, 0.45, open);
  } else if (pat == P_WIN_SHOP) {
    float top = face.y - 0.72;
    float door = floor(cHash(vec2(seed * 7.0, 3.0)) * nx);
    bool isDoor = abs(cell.x - door) < 0.5;
    vec2 lo = isDoor ? vec2(mid - 0.62, 0.0) : vec2(0.18, 0.46), hi = isDoor ? vec2(mid + 0.62, min(2.5, top)) : vec2(size.x - 0.18, top);
    s.albedo *= 1.0 - 0.3 * cBand(q.y, 0.0, 0.4, w.y);
    float open = cRect(q, lo, hi, w);
    vec3 tube = cityLit(cHash(vec2(cell.x, seed * 29.0)) * 0.9, share, true);
    // Inside: a lit ceiling over dimmer, uneven stock, so it reads as a room and not as a light box.
    float ceiling_ = smoothstep(top - 0.6, top - 0.2, q.y);
    vec2 room = vec2(q.x * 1.3 + seed * 17.0, q.y * 1.9);
    float inside = mix(0.12 + 0.34 * mix(cNoise(room), 0.5, tiny), 0.55, ceiling_) * (1.0 - 0.45 * cBand(q.y, 0.0, 0.95 + 0.3 * step(0.5, fract(h2 * 3.0)), w.y));
    cityGlass(s, open, q - lo, hi - lo, tube * inside * 0.62, h2);
    s.emissive += open * tube * cBand(q.y, top - 0.17, top - 0.09, w.y) * 1.1;
    if (!isDoor) {
      // Goods on shelves, seen through the glass.
      float shelf = cLines(q.y - 0.95, 0.55, 0.06, w.y);
      // One family of colours per shop, muted, in stacks of uneven height with gaps.
      vec2 slot = floor(vec2(q.x / 0.3, (q.y - 0.95) / 0.55));
      float pick = cHash(slot + seed);
      vec3 goods = 0.5 + 0.5 * cos(6.2832 * (seed * 3.7 + 0.22 * pick + vec3(0.0, 0.33, 0.67)));
      goods = mix(vec3(0.5), goods, 0.6) * (0.6 + 0.6 * fract(pick * 7.0));
      float item = open * (1.0 - shelf) * step(q.y, top - 0.35) * step(0.22, fract(pick * 13.0)) * detail
        * cBand(fract((q.y - 0.95) / 0.55), 0.05, 0.25 + 0.5 * fract(pick * 3.0), w.y / 0.55) * cBand(fract(q.x / 0.3), 0.12, 0.88, w.x / 0.3);
      s.albedo = mix(s.albedo, goods * 0.14, item * 0.8);
      s.emissive *= mix(vec3(1.0), 0.45 + goods, item * 0.7);
      s.albedo = mix(s.albedo, wall * 0.5, open * shelf * detail);
    }
    float mullion = open * cLines(q.x - lo.x, max((hi.x - lo.x) / 2.0, 0.5), 0.05, w.x);
    s.albedo = mix(s.albedo, a * 0.6, mullion);
    s.emissive *= 1.0 - mullion * 0.85;
    float frame = cRect(q, lo - 0.08, hi + 0.08, w) - cRect(q, lo + 0.03, hi - 0.03, w);
    s.albedo = mix(s.albedo, a * 0.7, clamp(frame, 0.0, 1.0));
    s.emissive *= 1.0 - clamp(frame, 0.0, 1.0);
    float fascia = cBand(uv.y, face.y - 0.6, face.y - 0.1, w.y);
    s.albedo = mix(s.albedo, a, fascia);
    s.albedo *= 1.0 - 0.4 * cBand(uv.y, face.y - 0.74, face.y - 0.6, w.y);
  } else if (pat == P_WIN_HOUSE) {
    float ow = min(1.0, size.x * 0.44), oh = min(1.1, size.y * 0.42);
    bool isDoor = cell.y < 0.5 && abs(cell.x - floor(cHash(vec2(seed * 3.0, 1.0)) * nx)) < 0.5;
    if (isDoor) {
      vec2 lo = vec2(mid - 0.5, 0.0), hi = vec2(mid + 0.5, min(2.15, size.y - 0.3));
      s.albedo = mix(s.albedo, vec3(0.72, 0.68, 0.58), cRect(q, lo - 0.12, hi + 0.12, w));
      float leaf = cRect(q, lo, hi, w);
      float panel = max(cRect(q, lo + vec2(0.16, 0.2), vec2(hi.x - 0.16, 0.95), w), cRect(q, vec2(lo.x + 0.16, 1.15), hi - 0.16, w));
      s.albedo = mix(s.albedo, a * (0.85 - 0.25 * panel * detail), leaf);
      s.rough = mix(s.rough, 0.65, leaf);
    } else if (h2 < 0.82 || nx < 2.0) {
      vec2 lo = vec2(mid - ow * 0.5, size.y * 0.35), hi = lo + vec2(ow, oh);
      float open = cRect(q, lo, hi, w);
      cityGlass(s, open, q - lo, hi - lo, light, h2);
      float frame = cRect(q, lo - 0.08, hi + 0.08, w) - cRect(q, lo + 0.04, hi - 0.04, w);
      frame = max(frame, open * max(cBand(q.x, mid - 0.025, mid + 0.025, w.x), cBand(q.y, lo.y + oh * 0.6, lo.y + oh * 0.6 + 0.05, w.y) * detail));
      s.albedo = mix(s.albedo, vec3(0.8, 0.76, 0.66), clamp(frame, 0.0, 1.0));
      s.emissive *= 1.0 - clamp(frame, 0.0, 1.0);
      if (fract(h2 * 5.0) < 0.55) {
        float sw = ow * 0.5;
        float leaves = max(cRect(q, vec2(lo.x - 0.1 - sw, lo.y), vec2(lo.x - 0.1, hi.y), w), cRect(q, vec2(hi.x + 0.1, lo.y), vec2(hi.x + 0.1 + sw, hi.y), w));
        s.albedo = mix(s.albedo, a * (1.0 - 0.3 * cLines(q.y, 0.09, 0.03, w.y) * detail), leaves);
      }
      s.albedo *= 1.0 - 0.4 * cRect(q, vec2(lo.x - 0.12, lo.y - 0.26), vec2(hi.x + 0.12, lo.y - 0.11), w);
      s.albedo = mix(s.albedo, vec3(0.7, 0.66, 0.57), cRect(q, vec2(lo.x - 0.16, lo.y - 0.11), vec2(hi.x + 0.16, lo.y - 0.01), w));
    }
  } else if (pat == P_WIN_FACTORY) {
    vec2 lo = vec2(0.2, min(1.0, size.y * 0.3)), hi = vec2(size.x - 0.2, size.y - 0.4);
    float open = cRect(q, lo, hi, w);
    vec2 pane = floor((q - lo) / max((hi - lo) / vec2(4.0, 3.0), vec2(0.1)));
    float hp = cHash(pane + cell * 7.0 + seed);
    cityGlass(s, open, q - lo, hi - lo, light * (0.5 + 0.6 * hp) * 0.7, hp);
    s.albedo = mix(s.albedo, s.albedo * 0.35 + wall * 0.15, open * step(0.86, hp));
    s.emissive *= 1.0 - open * step(0.86, hp);
    float bars = open * max(cLines(q.x - lo.x, (hi.x - lo.x) / 4.0, 0.035, w.x), cLines(q.y - lo.y, (hi.y - lo.y) / 3.0, 0.035, w.y));
    bars = max(bars, cRect(q, lo - 0.08, hi + 0.08, w) - open);
    s.albedo = mix(s.albedo, a, clamp(bars, 0.0, 1.0));
    s.emissive *= 1.0 - clamp(bars, 0.0, 1.0);
    s.albedo = mix(s.albedo, wall * 0.6 + 0.12, cRect(q, vec2(lo.x - 0.12, lo.y - 0.16), vec2(hi.x + 0.12, lo.y - 0.06), w));
  }
}

CitySurface citySurface() {
  vec2 uv = vcFace.xy;
  vec2 w = max(fwidth(vcFace.xy), vec2(1e-4));
  vec2 dx = dFdx(vcFace.xy), dy = dFdy(vcFace.xy);
  int pat = int(vcParam.x + 0.5);
  float scale = max(vcParam.y / 32.0, 0.1);
  vec3 c = vcColor.rgb, a = vcAccent.rgb;
  float wear = vcColor.a, glow = vcAccent.a, seed = vcParam2.z / 255.0;
  float height = vcWorld.w;
  float night = uCityNight * (1.0 - uCityDark);
  float lamps = uCityLamps;
  CitySurface s = CitySurface(c, vcParam2.x / 255.0, vcParam2.y / 255.0, vec3(0.0));

  if (pat == P_SIGN || pat == P_NEON) {
    vec3 tex = textureGrad(uCityAtlas, uv, dx, dy).rgb;
    s.albedo = tex;
    // Neon glows from its own tubes; painted boards are lit by the shop tube above them.
    if (pat == P_NEON) { s.albedo = tex * 0.55; s.emissive = tex * (tex * 2.2 + 0.25) * (0.2 + 2.2 * night) * (1.0 - uCityDark); }
    else s.emissive = tex * 0.34 * lamps;
    return s;
  }
  if (pat == P_DOT) {
    s.albedo = vec3(0.05);
    s.emissive = c * 5.0 * lamps;
    return s;
  }
  if (pat == P_EMISSIVE) {
    s.albedo = c * 0.55;
    s.emissive = c * glow * (0.12 + 2.6 * night) * (1.0 - uCityDark);
    return s;
  }

  bool window = pat >= P_FIRST_WINDOW && pat <= P_LAST_WINDOW;
  int base = pat;
  if (window) base = pat == P_WIN_FACTORY ? P_BRICK : pat == P_WIN_CURTAIN ? P_METAL : (pat == P_WIN_OFFICE || pat == P_WIN_STRIP) ? P_CONCRETE : P_PLASTER;
  cityWall(s, base, uv, w, c, base == P_BRICK ? vec3(0.45, 0.4, 0.33) : a, window ? 1.0 : scale, wear, seed);
  vec3 wall = c;

#ifndef CITY_LOW
  if (pat != P_GLASS && pat != P_FOLIAGE) {
    // Salt and rain: splashed dirt at the foot, dark runs down from the top, broad blotches.
    float n = cNoise(uv * vec2(0.55, 0.4) + seed * 23.0);
    float splash = smoothstep(1.3, 0.0, height - n * 0.9);
    float run = smoothstep(0.45, 0.85, cNoise(vec2(uv.x * 2.6 + seed * 9.0, uv.y * 0.22))) * smoothstep(2.4, 0.0, vcFace.w - uv.y) * step(0.5, vcFace.w);
    s.albedo *= 1.0 - wear * (0.42 * splash + 0.36 * run + 0.22 * smoothstep(0.5, 0.8, n));
  }
#endif

  if (window) cityWindows(s, pat, uv, w, wall, a, glow, seed, wear);
  else if (pat == P_GLASS) {
    float h = cHash(vec2(seed * 19.0, 5.0));
    cityGlass(s, 1.0, uv, max(vcFace.zw, vec2(0.5)), cityLit(h, glow, false), h);
    s.albedo += c * 0.12;
  }

  float up = smoothstep(0.55, 0.9, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
  s.albedo *= 1.0 - 0.22 * (1.0 - up) * smoothstep(0.7, 0.0, height);
  // Sodium light bouncing off the pavement onto the lower walls.
  s.emissive += s.albedo * vec3(1.0, 0.5, 0.17) * lamps * 0.42 * exp(-max(height, 0.0) / 3.2) * (1.0 - up * 0.6);
  s.albedo *= 1.0 - uCityWet * mix(0.12, 0.3, up);
  s.rough = mix(s.rough, 0.12, uCityWet * up * 0.75);
  return s;
}
`;

export const createCityMaterial = (uniforms: CityUniforms, low: boolean): THREE.MeshStandardMaterial => {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  material.name = 'city';
  setLowDetail(material, low);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${VERTEX_PARS}\nvoid main() {`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n${VERTEX_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${FRAGMENT_PARS}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nCitySurface city = citySurface();\ndiffuseColor.rgb = city.albedo;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = city.rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = city.metal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = city.emissive;');
  };
  material.customProgramCacheKey = () => 'city-surfaces';
  return material;
};

export const setLowDetail = (material: THREE.MeshStandardMaterial, low: boolean): void => {
  const defines = material.defines ?? (material.defines = {});
  if (low === ('CITY_LOW' in defines)) return;
  if (low) defines.CITY_LOW = '';
  else delete defines.CITY_LOW;
  material.needsUpdate = true;
};
