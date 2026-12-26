import * as THREE from 'three';
import type { GameContext, QualitySettings, QualityTier, RenderService, ScreenEffects } from '../../contracts';
import { Governor } from './governor';
import { ScreenOverlay } from './overlay';
import { TIERS, autoTier, deviceInfo, isMobile, isTier } from './tiers';

export class GameRenderer implements RenderService {
  readonly renderer: THREE.WebGLRenderer | null = null;
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 4000);
  readonly screen: ScreenEffects = {
    damage: 0, flash: 0, blackout: 0, saturation: 1, contrast: 1, vignette: 0.2, radialBlur: 0, chroma: 0,
    letterbox: 0, underwater: 0, exposure: 1, tint: new THREE.Color(1, 1, 1),
  };
  readonly uniforms = {
    uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 },
    uWind: { value: new THREE.Vector3(1, 0, 0) }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uSunColor: { value: new THREE.Color(1, 0.95, 0.85) }, uFogColor: { value: new THREE.Color(0.7, 0.8, 0.9) },
  };
  readonly stats = { fps: 60, calls: 0, triangles: 0, frameMs: 1000 / 60 };
  private current: QualitySettings;
  private readonly listeners = new Set<(q: QualitySettings) => void>();
  private readonly governor = new Governor();
  private readonly overlay: ScreenOverlay | null = null;
  private readonly budgetMs: number = 1000 / 60;
  private saturation = 1;
  private contrast = 1;
  private readonly onResize = (): void => this.resize();

  constructor(private readonly ctx: GameContext) {
    const asked = ctx.params.get('q');
    this.current = { ...TIERS[isTier(asked) ? asked : ctx.headless ? 'high' : autoTier(deviceInfo())] };
    this.camera.position.set(8, 5, 12);
    this.camera.lookAt(0, 1, 0);
    if (ctx.headless) return;
    if (isMobile()) this.budgetMs = 1000 / 30;
    const canvas = document.getElementById('view') as HTMLCanvasElement;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: this.current.antialias !== 'none', powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Reset by hand, so the figures describe the scene and not the screen effects drawn after it.
    renderer.info.autoReset = false;
    this.renderer = renderer;
    this.overlay = new ScreenOverlay();
    this.apply();
    addEventListener('resize', this.onResize);
  }

  get quality(): Readonly<QualitySettings> { return this.current; }

  setTier(tier: QualityTier | 'auto'): void {
    const next = tier !== 'auto' ? tier : this.ctx.headless ? 'high' : autoTier(deviceInfo());
    if (next === this.current.tier) return;
    this.current = { ...TIERS[next] };
    this.apply();
    for (const fn of this.listeners) fn(this.current);
  }
  onQuality(fn: (q: QualitySettings) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private apply(): void {
    const { renderer, current: q } = this;
    this.camera.far = Math.max(600, q.drawDistance * 1.2);
    if (renderer) {
      if (renderer.shadowMap.enabled !== q.shadows) {
        renderer.shadowMap.enabled = q.shadows;
        // Shadow support is compiled into each material.
        this.ctx.scene.traverse((o) => {
          const m = (o as Partial<THREE.Mesh>).material;
          if (m) for (const material of Array.isArray(m) ? m : [m]) material.needsUpdate = true;
        });
      }
      this.resize();
    } else this.camera.updateProjectionMatrix();
  }

  private resize(): void {
    const renderer = this.renderer!;
    renderer.setPixelRatio(Math.min(devicePixelRatio, this.current.maxPixelRatio) * this.governor.scale);
    renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
  }

  /** Frame bookkeeping: statistics and the resolution governor. */
  frame(seconds: number): void {
    const ms = seconds * 1000;
    // Long gaps are loading or a hidden tab, not slow drawing.
    if (ms <= 0 || ms > 250) return;
    this.stats.frameMs += (ms - this.stats.frameMs) * 0.05;
    this.stats.fps = 1000 / this.stats.frameMs;
    if (this.renderer && !this.ctx.testMode && this.governor.update(ms, this.budgetMs)) this.resize();
  }

  render(): void {
    const renderer = this.renderer;
    if (!renderer) return;
    renderer.info.reset();
    const exposure = renderer.toneMappingExposure;
    renderer.toneMappingExposure = exposure * this.screen.exposure;
    renderer.render(this.ctx.scene, this.camera);
    renderer.toneMappingExposure = exposure;
    this.stats.calls = renderer.info.render.calls;
    this.stats.triangles = renderer.info.render.triangles;
    this.overlay!.draw(renderer, this.screen, this.current.postfx, this.ctx.clock.realTime, this.camera.aspect);
    this.colourGrade(renderer.domElement);
  }

  /** Saturation and contrast are left to the compositor: they are rare, and a filter costs nothing while unused. */
  private colourGrade(canvas: HTMLCanvasElement): void {
    const { saturation, contrast } = this.screen;
    if (saturation === this.saturation && contrast === this.contrast) return;
    this.saturation = saturation;
    this.contrast = contrast;
    canvas.style.filter = saturation === 1 && contrast === 1 ? '' : `saturate(${saturation}) contrast(${contrast})`;
  }

  capture(width?: number, height?: number): string | null {
    const renderer = this.renderer;
    if (!renderer) return null;
    // The drawing buffer is only readable right after drawing.
    this.render();
    const source = renderer.domElement;
    if (!width && !height) return source.toDataURL('image/png');
    const out = document.createElement('canvas');
    out.width = width ?? Math.round((height! * source.width) / source.height);
    out.height = height ?? Math.round((out.width * source.height) / source.width);
    out.getContext('2d')?.drawImage(source, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }

  dispose(): void {
    if (!this.renderer) return;
    removeEventListener('resize', this.onResize);
    this.overlay?.dispose();
    this.renderer.dispose();
  }
}
