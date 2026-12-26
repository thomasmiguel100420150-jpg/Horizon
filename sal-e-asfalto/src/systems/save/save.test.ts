import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import { SYSTEMS, bot } from '../missions/testkit';
import { createSaveSystem } from '.';
import { memoryStore } from './saves';

describe('saving', () => {
  it('carries a game, mid mission, into another session', async () => {
    const store = memoryStore();
    const open = () => createTestGame({ only: SYSTEMS, flat: false, extra: [createSaveSystem(store)] });

    const first = await open();
    const save = first.get('save');
    expect(save.slots()).toEqual([null, null, null, null]);
    save.newGame();
    const b = bot(first);
    b.missions.complete('m01_entrega');
    first.get('economy').add(1234, 'x');
    first.get('progress').set('secret');
    first.get('pager').message('cida', { pt: 'Oi', en: 'Hi' });
    expect(b.missions.start('m02_ferro')).toBe(true);
    expect(b.until(() => b.missions.stage === 'sucata' && b.missions.task?.kind === 'goto')).toBe(true);
    first.advance(2);
    // Nobody asked: the autosave did it.
    const slot = save.slots()[0]!;
    expect(slot.cash).toBe(150 + 300 + 1234);
    expect(slot.mission).toBe('Ferro-Velho');
    const code = save.exportCode(0)!;
    const day = first.get('time').day, unread = first.get('pager').unread;
    expect(first.errors).toEqual([]);
    first.dispose();

    const second = await open();
    expect(second.get('save').load(0)).toBe(true);
    second.advance(0.5);
    const missions = second.get('missions');
    expect(second.get('economy').cash).toBe(slot.cash);
    expect(second.get('progress').has('secret')).toBe(true);
    expect(second.get('pager').unread).toBe(unread);
    expect(missions.done('m01_entrega')).toBe(true);
    expect([missions.active?.id, missions.stage]).toEqual(['m02_ferro', 'sucata']);
    expect(second.get('time').day).toBe(day);
    // The part starts again where it starts.
    expect(second.get('player').position.distanceTo(second.get('world').poi('ferro_velho').pos)).toBeLessThan(5);
    expect(bot(second).until(() => missions.done('m02_ferro'))).toBe(true);

    expect(second.get('save').importCode(1, code)).toBe(true);
    expect(second.get('save').importCode(2, 'not a save')).toBe(false);
    expect(second.get('save').slots()[1]?.cash).toBe(slot.cash);

    second.get('save').newGame();
    second.advance(0.5);
    const home = second.get('world').poi('casa_jo').pos;
    expect(second.get('economy').cash).toBe(150);
    expect(missions.active).toBeNull();
    expect(missions.done('m02_ferro')).toBe(false);
    expect([second.get('time').day, Math.round(second.get('time').hours)]).toEqual([0, 17]);
    expect(Math.hypot(second.get('player').position.x - home.x, second.get('player').position.z - home.z)).toBeLessThan(3);
    expect(second.errors).toEqual([]);
    second.dispose();
  }, 120_000);
});
