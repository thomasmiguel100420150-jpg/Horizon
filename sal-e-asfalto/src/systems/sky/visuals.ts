import * as THREE from 'three';
import type { GameContext, RenderService } from '../../contracts';
import { angleDelta, clamp, clamp01, lerp, smoothstep } from '../../core/math';
import { gameSun, moonElongation, moonPosition } from './astro';
import type { Clock } from './clock';
import { createDome, createSkyUniforms } from './dome';
import { SkyEnvironment } from './environment';
import { SkyLights } from './lights';
import { createNoiseTexture } from './noise';
import { applyWeather, createLook, sampleLook } from './palette';

const MOONLIGHT = new THREE.Color(0xa6beff);
/** Street lamps bounce amber off the ground and into the low sky. */
const SODIUM_BOUNCE = new THREE.Color(0x70462a);
const CITY_GLOW = new THREE.Color(0x3c2214);
const SUNSET_DISC = new THREE.Color(0xffc466);
const NOON_DISC = new THREE.Color(0xfffcf0);
const CALM = new THREE.Vector3(2.4, 0, 1.1);
const DEFAULT_CLOUDS = 0.34;
const grey = new THREE.Color();
/** Palette entries the dome shows as they are, with the uniform each one fills. */
const SKY_COLOURS = [
  ['zenith', 'uZenith'], ['mid', 'uMid'], ['horizonSun', 'uHorizonSun'], ['horizonAway', 'uHorizonAway'], ['glow', 'uGlow'],
  ['belt', 'uBelt'], ['cloudLit', 'uCloudLit'], ['cloudShade', 'uCloudShade'], ['cirrus', 'uCirrus'],
] as const;

/** Everything the eye sees of the hour and the weather: dome, lights, shadows, reflections and fog. */
export class SkyVisuals {
  private readonly look = createLook();
  private readonly noise = createNoiseTexture();
  private readonly uniforms = createSkyUniforms(this.noise);
  private readonly dome = createDome(this.uniforms);
  private readonly env = new SkyEnvironment(this.uniforms);
  private readonly lights: SkyLights;
  private readonly fog = new THREE.Fog(0xffffff, 100, 1000);
  private readonly sun = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private readonly undo: (() => void)[] = [];
  private mist = 0;
  private lit = { alt: 1e9, azimuth: 0, clouds: 0, mist: 0, dark: false, at: -1e9 };

  constructor(private readonly ctx: GameContext, private readonly clock: Clock, private readonly render: RenderService) {
    const { scene } = ctx;
    this.lights = new SkyLights(scene);
    this.lights.setQuality(render.quality);
    this.undo.push(render.onQuality((q) => this.lights.setQuality(q)));
    scene.add(this.dome);
    scene.fog = this.fog;
    scene.background = null;
    scene.environment = this.env.texture;
    // Runs inside render(), once the camera is final for the frame and before shadows are drawn.
    const before = scene.onBeforeRender;
    scene.onBeforeRender = (...args) => {
      before.apply(scene, args);
      if (args[2] === render.camera) this.follow();
    };
    this.undo.push(() => { scene.onBeforeRender = before; });
  }

  update(dt: number): void {
    const { ctx, clock, render, look, uniforms: u } = this;
    const renderer = render.renderer!;
    const weather = ctx.tryGet('weather');
    const clouds = weather?.clouds ?? DEFAULT_CLOUDS;
    const rain = weather?.rain ?? 0;
    this.mist = weather?.fog ?? 0;
    const overcast = smoothstep(0.55, 1, clouds);
    const alt = clock.sunAltitude;
    const lamps = clock.blackout ? 0 : clock.night;
    applyWeather(sampleLook(alt, look), clouds, rain);
    gameSun(clock.hours, this.sun);

    u.uSunDir.value.copy(this.sun);
    for (const [name, uniform] of SKY_COLOURS) u[uniform].value.copy(look[name]);
    u.uCityGlow.value.copy(CITY_GLOW).multiplyScalar(lamps);
    const ground = u.uGround.value.copy(look.hemiGround).multiplyScalar(0.42);
    const bounce = 0.028 * look.sunIntensity * Math.max(0, this.sun.y);
    ground.r += look.sunLight.r * bounce + SODIUM_BOUNCE.r * lamps * 0.3;
    ground.g += look.sunLight.g * bounce + SODIUM_BOUNCE.g * lamps * 0.3;
    ground.b += look.sunLight.b * bounce + SODIUM_BOUNCE.b * lamps * 0.3;
    u.uCover.value = clouds;
    u.uCirrusAmount.value = 0.9 * (1 - overcast) * (1 - 0.72 * clock.night);
    u.uHazeHeight.value = lerp(0.04, 0.35, this.mist) + 0.02 * rain;
    u.uStars.value = smoothstep(-3.5, -10, alt) * (1 - smoothstep(0.35, 0.95, clouds)) * (clock.blackout ? 1.2 : 0.8);
    u.uMilky.value = clock.blackout ? 1 : 0.35;
    u.uSunDisc.value.copy(SUNSET_DISC).lerp(NOON_DISC, smoothstep(0, 24, alt)).multiplyScalar(1.6);
    u.uSunVisible.value = smoothstep(-3, -1, alt) * (1 - smoothstep(0.6, 0.95, clouds));

    const elongation = moonElongation(clock.day, clock.hours);
    const phase = (1 - Math.cos(elongation)) / 2;
    moonPosition(clock.day, clock.hours, u.uMoonDir.value);
    // Seen from the southern hemisphere the waxing moon is lit on its left.
    u.uMoonLight.value.set(-Math.sin(elongation), 0.1, -Math.cos(elongation)).normalize();
    u.uMoonAlpha.value = lerp(0.4, 1, clock.night) * (1 - smoothstep(0.5, 0.95, clouds));
    u.uMoonGlow.value = clock.night * phase * (1 - overcast);
    u.uTime.value = ctx.clock.time;
    u.uExposure.value = render.screen.exposure;
    this.drift(weather?.wind ?? CALM, dt);

    const { key, fill } = this.lights;
    if (alt > -3) {
      key.color.copy(look.sunLight);
      key.intensity = look.sunIntensity * smoothstep(-3, 1, alt);
    } else {
      key.color.copy(MOONLIGHT);
      key.intensity = 0.95 * (0.6 + 0.4 * phase) * smoothstep(-3, -9, alt) * (1 - 0.6 * overcast);
    }
    fill.color.copy(look.hemiSky);
    fill.groundColor.copy(look.hemiGround).lerp(SODIUM_BOUNCE, lamps * 0.6);
    fill.intensity = look.hemiIntensity * (clock.blackout ? 1 - 0.12 * clock.night : 1);
    ctx.scene.environmentIntensity = look.envIntensity;
    renderer.toneMappingExposure = look.exposure;

    const far = render.quality.drawDistance;
    this.fog.near = lerp(far * 0.16, 6, this.mist);
    this.fog.far = lerp(far, Math.max(110, far * 0.14), this.mist) * (1 - 0.25 * rain);

    const shared = render.uniforms;
    shared.uNight.value = clock.night;
    shared.uSunDir.value.copy(clock.sunDir);
    shared.uSunColor.value.copy(key.color).multiplyScalar(clamp01(key.intensity / 3));

    this.refreshEnvironment(renderer, alt, clouds);
  }

  private drift(wind: THREE.Vector3, dt: number): void {
    const a = this.uniforms.uWindA.value, b = this.uniforms.uWindB.value;
    a.set((a.x - wind.x * dt * 0.0007) % 1, (a.y - wind.z * dt * 0.0007) % 1);
    b.set((b.x - wind.x * dt * 0.0003) % 1, (b.y - wind.z * dt * 0.0003) % 1);
  }

  /** The reflections are redrawn only when the sky has visibly moved on. */
  private refreshEnvironment(renderer: THREE.WebGLRenderer, alt: number, clouds: number): void {
    const last = this.lit;
    const now = this.ctx.clock.realTime;
    const azimuth = Math.atan2(this.sun.x, this.sun.z);
    const dark = this.clock.blackout;
    const moved = Math.abs(alt - last.alt) > 0.6 || Math.abs(angleDelta(last.azimuth, azimuth)) > 0.08
      || Math.abs(clouds - last.clouds) > 0.04 || Math.abs(this.mist - last.mist) > 0.05 || dark !== last.dark;
    if (now - last.at < (moved ? 0.2 : 4)) return;
    Object.assign(last, { alt, azimuth, clouds, mist: this.mist, dark, at: now });
    // Reflections must not depend on where the camera looked at that moment: use the average horizon.
    this.uniforms.uHaze.value.copy(this.look.horizonAway).lerp(this.look.horizonSun, 0.3);
    this.env.render(renderer);
  }

  /** Camera-dependent work: the haze takes the colour of the horizon ahead and the shadows follow. */
  private follow(): void {
    const camera = this.render.camera;
    const ahead = camera.getWorldDirection(this.ahead).setY(0);
    if (ahead.lengthSq() < 1e-4) ahead.set(0, 0, 1);
    ahead.normalize();
    this.tintHaze(ahead);

    const half = this.lights.half;
    const focus = this.focus.copy(camera.position).addScaledVector(ahead, half * 0.6);
    const ground = this.ctx.tryGet('world')?.groundHeight(focus.x, focus.z) ?? 0;
    const player = this.ctx.tryGet('player');
    focus.y = clamp(player ? player.position.y : camera.position.y - 4, ground, ground + half * 0.6);
    this.lights.follow(focus, this.clock.sunDir);
  }

  /** Same formula as the dome at the horizon. */
  private tintHaze(ahead: THREE.Vector3): void {
    const { look, sun } = this;
    const flat = Math.hypot(sun.x, sun.z) || 1;
    const toward = 0.5 + (0.5 * (ahead.x * sun.x + ahead.z * sun.z)) / flat;
    const color = this.fog.color.copy(look.horizonAway).lerp(look.horizonSun, toward * toward * toward);
    const c = Math.max(0, ahead.x * sun.x + ahead.z * sun.z);
    const glow = 0.1 * c ** 4 + 0.2 * c ** 24;
    const city = this.uniforms.uCityGlow.value;
    color.r += look.glow.r * glow + city.r * 0.6;
    color.g += look.glow.g * glow + city.g * 0.6;
    color.b += look.glow.b * glow + city.b * 0.6;
    const luma = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
    color.lerp(grey.setRGB(luma * 1.05, luma * 1.08, luma * 1.12), this.mist * 0.7);
    this.uniforms.uHaze.value.copy(color);
    this.render.uniforms.uFogColor.value.copy(color);
  }

  dispose(): void {
    for (const fn of this.undo) fn();
    const { scene } = this.ctx;
    scene.remove(this.dome);
    scene.fog = null;
    scene.environment = null;
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.env.dispose();
    this.lights.dispose();
    this.noise.dispose();
  }
}
