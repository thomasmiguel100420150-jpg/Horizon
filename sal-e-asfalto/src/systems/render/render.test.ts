import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import { Governor } from './governor';
import { autoTier } from './tiers';

describe('quality', () => {
  it('picks a tier that suits the device', () => {
    const tier = (mobile: boolean, cores: number, memory: number, gpu: string) => autoTier({ mobile, cores, memory, gpu });
    expect(tier(false, 8, 8, 'ANGLE (Intel Iris Xe)')).toBe('high');
    expect(tier(true, 8, 8, 'Adreno (TM) 650')).toBe('medium');
    expect(tier(true, 6, 8, 'Apple GPU')).toBe('medium');
    expect(tier(true, 8, 4, 'Mali-G52')).toBe('low');
    expect(tier(true, 4, 2, 'Adreno (TM) 506')).toBe('low');
    expect(tier(false, 16, 8, 'Google SwiftShader')).toBe('low');
  });

  it('cuts the resolution while frames run long and gives it back when they recover', () => {
    const governor = new Governor();
    const run = (ms: number, seconds: number) => { for (let t = 0; t < seconds * 1000; t += ms) governor.update(ms, 1000 / 60); };
    run(16.7, 10);
    expect(governor.scale).toBe(1);
    run(40, 60);
    expect(governor.scale).toBeCloseTo(0.6, 5);
    run(16.7, 90);
    expect(governor.scale).toBe(1);
  });

  it('tells listeners when the tier changes, headless too', async () => {
    const game = await createTestGame({ only: ['render'] });
    const render = game.get('render');
    const seen: string[] = [];
    render.onQuality((q) => seen.push(q.tier));
    render.setTier('low');
    render.setTier('low');
    expect(seen).toEqual(['low']);
    expect(render.quality.shadows).toBe(false);
    expect(render.renderer).toBeNull();
    game.advance(0.5);
    render.render();
    expect(game.errors).toEqual([]);
  });
});
