import * as THREE from 'three';
import type { GameSystem, QualitySettings, QualityTier, RenderService } from '../../contracts';

/** Starter renderer so other modules can be seen. The render task replaces it. */
const tiers: Record<QualityTier, QualitySettings> = {
  low: { tier: 'low', maxPixelRatio: 1, shadows: false, shadowMap: 512, shadowDistance: 40, drawDistance: 450, detailDistance: 110, postfx: false, bloom: false, ao: false, antialias: 'none', foliage: 0.35, trafficMax: 14, pedMax: 14, particles: 0.4, water: 'simple', lights: 2 },
  medium: { tier: 'medium', maxPixelRatio: 1.25, shadows: true, shadowMap: 1024, shadowDistance: 70, drawDistance: 800, detailDistance: 170, postfx: true, bloom: true, ao: false, antialias: 'fxaa', foliage: 0.65, trafficMax: 22, pedMax: 26, particles: 0.7, water: 'full', lights: 4 },
  high: { tier: 'high', maxPixelRatio: 1.5, shadows: true, shadowMap: 2048, shadowDistance: 110, drawDistance: 1400, detailDistance: 240, postfx: true, bloom: true, ao: false, antialias: 'fxaa', foliage: 1, trafficMax: 30, pedMax: 40, particles: 1, water: 'full', lights: 6 },
  ultra: { tier: 'ultra', maxPixelRatio: 2, shadows: true, shadowMap: 4096, shadowDistance: 160, drawDistance: 2200, detailDistance: 320, postfx: true, bloom: true, ao: true, antialias: 'msaa', foliage: 1.3, trafficMax: 38, pedMax: 54, particles: 1.3, water: 'full', lights: 8 },
};
const system: GameSystem = {
  id: 'render',
  provides: ['render'],
  init(ctx) {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 4000);
    camera.position.set(8, 5, 12); camera.lookAt(0, 1, 0);
    let quality = { ...tiers[(ctx.params.get('q') as QualityTier) ?? 'high'] ?? tiers.high };
    const fns = new Set<(q: QualitySettings) => void>();
    let renderer: THREE.WebGLRenderer | null = null;
    if (!ctx.headless) {
      const canvas = document.getElementById('view') as HTMLCanvasElement;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.shadowMap.enabled = quality.shadows;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const resize = (): void => {
        renderer!.setPixelRatio(Math.min(devicePixelRatio, quality.maxPixelRatio));
        renderer!.setSize(innerWidth, innerHeight, false);
        camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      };
      addEventListener('resize', resize); resize();
    }
    const service: RenderService = {
      renderer, camera,
      get quality() { return quality; },
      setTier(t) { quality = { ...tiers[t === 'auto' ? 'high' : t] }; fns.forEach((f) => f(quality)); },
      onQuality(fn) { fns.add(fn); return () => fns.delete(fn); },
      screen: { damage: 0, flash: 0, blackout: 0, saturation: 1, contrast: 1, vignette: 0.2, radialBlur: 0, chroma: 0, letterbox: 0, underwater: 0, exposure: 1, tint: new THREE.Color(1, 1, 1) },
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uWind: { value: new THREE.Vector3(1, 0, 0) }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uSunColor: { value: new THREE.Color(1, 0.95, 0.85) }, uFogColor: { value: new THREE.Color(0.7, 0.8, 0.9) } },
      render() { renderer?.render(ctx.scene, camera); this.stats.calls = renderer?.info.render.calls ?? 0; this.stats.triangles = renderer?.info.render.triangles ?? 0; },
      capture() { return renderer?.domElement.toDataURL('image/png') ?? null; },
      stats: { fps: 0, calls: 0, triangles: 0, frameMs: 0 },
    };
    ctx.provide('render', service);
  },
  ready(ctx) {
    // Until a sky system provides 'time', light the scene here so nothing renders black.
    if (ctx.headless || ctx.tryGet('time')) return;
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
    sun.position.set(40, 80, 25);
    ctx.scene.add(sun, new THREE.HemisphereLight(0xcfe8ff, 0x8a7a60, 1.3));
    ctx.scene.background = new THREE.Color(0x9fd3e8);
  },
  update(ctx) { ctx.get('render').uniforms.uTime.value = ctx.clock.time; },
};
export default system;
