import type { QualitySettings, QualityTier } from '../../contracts';

export const TIERS: Record<QualityTier, Readonly<QualitySettings>> = {
  low: {
    tier: 'low', maxPixelRatio: 1, shadows: false, shadowMap: 512, shadowDistance: 40, drawDistance: 450, detailDistance: 110,
    postfx: false, bloom: false, ao: false, antialias: 'none', foliage: 0.35, trafficMax: 14, pedMax: 14, particles: 0.4, water: 'simple', lights: 2,
  },
  medium: {
    tier: 'medium', maxPixelRatio: 1.25, shadows: true, shadowMap: 1024, shadowDistance: 70, drawDistance: 800, detailDistance: 170,
    postfx: true, bloom: false, ao: false, antialias: 'msaa', foliage: 0.65, trafficMax: 22, pedMax: 26, particles: 0.7, water: 'full', lights: 4,
  },
  high: {
    tier: 'high', maxPixelRatio: 1.5, shadows: true, shadowMap: 2048, shadowDistance: 110, drawDistance: 1400, detailDistance: 240,
    postfx: true, bloom: false, ao: false, antialias: 'msaa', foliage: 1, trafficMax: 30, pedMax: 40, particles: 1, water: 'full', lights: 6,
  },
  ultra: {
    tier: 'ultra', maxPixelRatio: 2, shadows: true, shadowMap: 4096, shadowDistance: 160, drawDistance: 2200, detailDistance: 320,
    postfx: true, bloom: false, ao: false, antialias: 'msaa', foliage: 1.3, trafficMax: 38, pedMax: 54, particles: 1.3, water: 'full', lights: 8,
  },
};
export const isTier = (value: unknown): value is QualityTier => typeof value === 'string' && Object.hasOwn(TIERS, value);

export interface DeviceInfo { mobile: boolean; cores: number; memory: number; gpu: string }

const SOFTWARE_GPU = /swiftshader|llvmpipe|software|basic render/i;
const WEAK_GPU = /mali-(4|t\d|g31|g5[12])|adreno \(tm\) [2-5]\d\d|powervr|sgx|videocore/i;

/** A starting point; the frame-time governor trims the resolution from there. */
export const autoTier = ({ mobile, cores, memory, gpu }: DeviceInfo): QualityTier => {
  if (SOFTWARE_GPU.test(gpu)) return 'low';
  if (mobile) return memory < 4 || cores < 6 || WEAK_GPU.test(gpu) ? (/apple/i.test(gpu) ? 'medium' : 'low') : 'medium';
  return memory <= 4 || cores <= 2 ? 'medium' : 'high';
};

export const isMobile = (): boolean =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);

/** Browser only. Reads the GPU name through a throwaway context. */
export const deviceInfo = (): DeviceInfo => {
  const nav = navigator as Navigator & { deviceMemory?: number };
  let gpu = '';
  const gl = document.createElement('canvas').getContext('webgl2');
  if (gl) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info) gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return { mobile: isMobile(), cores: nav.hardwareConcurrency || 4, memory: nav.deviceMemory ?? 8, gpu };
};
