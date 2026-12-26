/** GLSL for the sky. The dome draws it on screen; the environment map samples a soft version of the same sky. */

const COMMON = /* glsl */ `
uniform vec3 uSunDir, uZenith, uMid, uHorizonSun, uHorizonAway, uGlow, uBelt, uCloudLit, uCloudShade, uCirrus, uCityGlow, uHaze, uGround;
uniform float uCover, uCirrusAmount, uHazeHeight;
uniform vec2 uWindA, uWindB;
uniform sampler2D uNoise;

vec2 flatDir(vec2 v) { float l = length(v); return l > 1e-4 ? v / l : vec2(0.0, 1.0); }

vec3 skyGradient(vec3 d) {
  float h = max(d.y, 0.0);
  float toward = 0.5 + 0.5 * dot(flatDir(d.xz), flatDir(uSunDir.xz));
  vec3 col = mix(mix(uHorizonAway, uHorizonSun, toward * toward * toward), uMid, smoothstep(0.0, 0.25, h));
  col = mix(col, uZenith, smoothstep(0.1, 0.8, h));
  // Opposite a low sun: a rose band over the blue shadow of the earth.
  float band = (h - 0.13) / 0.08;
  col += uBelt * (exp(-band * band) * (1.0 - toward) * (1.0 - toward));
  float c = max(dot(d, uSunDir), 0.0);
  col += uGlow * (0.12 * pow(c, 4.0) + 0.24 * pow(c, 24.0) + 0.45 * pow(c, 260.0) + 0.6 * pow(c, 1500.0));
  return col + uCityGlow * exp(-h * 8.0);
}

// Two flat cloud sheets seen in perspective. rgb: colour, a: opacity.
vec4 cirrus(vec3 d) {
  vec2 p = d.xz / (max(d.y, 0.0) + 0.32);
  vec2 uv = vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y) * 0.19 + uWindB;
  float patches = smoothstep(0.2, 0.75, NOISE(uv * 0.5 + 0.19).g);
  float a = smoothstep(0.54, 1.0, NOISE(uv).a) * patches * uCirrusAmount * smoothstep(0.03, 0.25, d.y);
  return vec4(uCirrus + uGlow * (0.3 * pow(max(dot(d, uSunDir), 0.0), 6.0)), a);
}

vec4 cumulus(vec3 d) {
  vec2 p = d.xz / (max(d.y, 0.0) + 0.17);
  vec2 uv = p * 0.16 + uWindA;
  float detail = (NOISE(uv * 4.0 + vec2(0.31, 0.77)).b - 0.5) * 0.24;
  float shape = NOISE(uv).r + detail;
  float edge = 1.0 - uCover;
  float dens = smoothstep(edge - 0.02, edge + 0.16, shape) * step(0.001, uCover);
  // Thinner toward the sun than here means this spot faces it.
  float sunward = NOISE(uv + flatDir(uSunDir.xz) * 0.022).r + detail;
  float lit = clamp(0.55 + (shape - sunward) * 4.0, 0.0, 1.0);
  float thick = smoothstep(edge + 0.1, edge + 0.5, shape);
  vec3 col = mix(uCloudShade, uCloudLit, lit * (1.0 - 0.55 * thick));
  col += uGlow * (pow(max(dot(d, uSunDir), 0.0), 10.0) * (1.0 - thick) * 0.55);
  return vec4(col, dens * smoothstep(0.02, 0.16, d.y) * 0.95);
}
`;

export const DOME_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);
  vec4 view = inverse(projectionMatrix) * gl_Position;
  vDir = transpose(mat3(viewMatrix)) * (view.xyz / view.w);
}
`;

export const DOME_FRAGMENT = /* glsl */ `
#define NOISE(uv) texture(uNoise, uv)
${COMMON}
uniform float uExposure, uSunVisible, uStars, uMilky, uMoonGlow, uMoonAlpha, uTime;
uniform vec3 uSunDisc, uMoonDir, uMoonLight;
varying vec3 vDir;

float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

vec3 stars(vec3 d) {
  vec3 p = d * 170.0;
  float pixel = length(fwidth(p)) * 0.6;
  vec3 cell = floor(p);
  float r = hash13(cell);
  if (r < 0.962) return vec3(0.0);
  vec3 centre = cell + 0.25 + 0.5 * vec3(hash13(cell + 17.1), hash13(cell + 41.7), hash13(cell + 5.3));
  float size = 0.14 + 0.2 * fract(r * 91.3);
  float radius = max(size, pixel);
  float shine = (1.0 - smoothstep(radius * 0.35, radius, length(p - centre))) * min(1.0, size * size / (radius * radius) + 0.3);
  float twinkle = 0.75 + 0.25 * sin(uTime * (1.3 + 3.0 * fract(r * 13.7)) + r * 560.0);
  vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.85, 0.62), step(0.7, fract(r * 37.1)));
  float magnitude = fract(r * 53.9);
  return tint * (shine * twinkle * (0.3 + 1.2 * magnitude * magnitude * magnitude));
}

float milkyWay(vec3 d) {
  float off = dot(d, vec3(0.52, 0.44, -0.73));
  float clumps = textureLod(uNoise, d.xz * 1.7 + d.y * 0.9, 1.0).g;
  float dust = textureLod(uNoise, d.zy * 3.9, 0.0).r;
  return exp(-off * off * 24.0) * (0.2 + clumps) * (0.5 + 0.8 * dust) * 0.085;
}

vec4 moon(vec3 d) {
  vec3 right = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, uMoonDir);
  vec2 q = vec2(dot(d, right), dot(d, up)) / 0.021;
  float r2 = dot(q, q);
  float lit = smoothstep(-0.1, 0.16, dot(vec3(q, sqrt(max(0.0, 1.0 - r2))), uMoonLight));
  float seas = textureLod(uNoise, q * 0.2 + vec2(0.37, 0.11), 0.0).g;
  vec3 surface = mix(vec3(0.45, 0.52, 0.68), vec3(0.93, 0.9, 0.82), smoothstep(0.2, 0.65, seas));
  return vec4(surface, (1.0 - smoothstep(0.84, 1.0, r2)) * (0.05 + 0.95 * lit) * uMoonAlpha);
}

void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyGradient(d);
  if (uStars > 0.001) {
    float veil = smoothstep(0.02, 0.28, d.y) * uStars;
    col += (stars(d) + vec3(0.55, 0.6, 0.95) * (milkyWay(d) * uMilky)) * veil;
  }
  float mc = dot(d, uMoonDir);
  col += vec3(0.42, 0.55, 0.9) * ((pow(max(mc, 0.0), 1400.0) * 0.22 + pow(max(mc, 0.0), 90.0) * 0.05) * uMoonGlow);
  if (mc > 0.999) { vec4 m = moon(d); col = mix(col, m.rgb, m.a); }
  vec4 high = cirrus(d);
  col = mix(col, high.rgb, high.a);
  vec4 low = cumulus(d);
  col = mix(col, low.rgb, low.a);
  // Sea haze: the horizon is exactly the fog colour, so the far city melts into the sky.
  col = mix(col, uHaze, exp(-max(d.y, 0.0) / uHazeHeight));
  float disc = smoothstep(0.99962, 0.99973, dot(d, uSunDir));
  col = mix(col, uSunDisc, disc * uSunVisible * smoothstep(-0.004, 0.006, d.y) * (1.0 - 0.85 * low.a));
  if (d.y < 0.0) col = mix(uHaze, uGround, smoothstep(0.0, 0.35, -d.y));
  gl_FragColor = vec4(col * uExposure, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

export const ENV_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const ENV_FRAGMENT = /* glsl */ `
#define NOISE(uv) textureLod(uNoise, uv, 2.0)
${COMMON}
uniform int uSamples;
uniform float uConeCos, uCosine;
varying vec3 vDir;

vec3 surroundings(vec3 d) {
  vec3 col = skyGradient(d);
  vec4 high = cirrus(d);
  col = mix(col, high.rgb, high.a);
  vec4 low = cumulus(d);
  col = mix(col, low.rgb, low.a);
  col = mix(col, uHaze, exp(-max(d.y, 0.0) / uHazeHeight));
  return mix(uGround, col, smoothstep(-0.12, 0.02, d.y));
}

void main() {
  vec3 n = normalize(vDir);
  if (uSamples < 2) { gl_FragColor = vec4(surroundings(n), 1.0); return; }
  vec3 t = normalize(cross(abs(n.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
  vec3 b = cross(n, t);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 48; i++) {
    if (i >= uSamples) break;
    float u = (float(i) + 0.5) / float(uSamples);
    float phi = 2.399963 * float(i);
    float cosT = uCosine > 0.5 ? sqrt(1.0 - u) : mix(1.0, uConeCos, u);
    float sinT = sqrt(max(0.0, 1.0 - cosT * cosT));
    float weight = uCosine > 0.5 ? 1.0 : cosT;
    sum += surroundings((t * cos(phi) + b * sin(phi)) * sinT + n * cosT) * weight;
    total += weight;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}
`;
