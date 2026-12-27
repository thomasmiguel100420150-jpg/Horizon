/** Sounds of what happens to people and things: landings, blows, shots, blasts, breaking props and fireworks. */
import { props, weaponSpecs, type GameContext, type PropDef, type Vec3Like, type WeaponClass } from '../../contracts';
import { clamp, clamp01 } from '../../core/math';
import type { AudioEngine } from './service';

const SHOTS: Record<WeaponClass, string> = {
  fists: 'swing', melee: 'swing', thrown: 'swing', tool: 'swing', pistol: 'gun_pistol', smg: 'gun_smg', shotgun: 'gun_shotgun', rifle: 'gun_rifle',
};
const BREAKS: Record<NonNullable<PropDef['onBreak']>, string | null> = {
  none: null, water: 'break_water', sparks: 'break_metal', splinters: 'break_wood', glass: 'break_glass', paper: 'break_soft', fruit: 'break_soft',
};
const SOUND_SPEED = 343;

export const reactions = (ctx: GameContext, audio: AudioEngine): (() => void)[] => {
  const on = ctx.events.on.bind(ctx.events);
  /** Far bangs arrive after their flash. */
  const lag = (at: Vec3Like): number => audio.listener.distance(at) / SOUND_SPEED;
  return [
    // The character system plays the thud; this adds the ground it lands on.
    on('character:landed', ({ character, speed }) => audio.play('char_step', { at: character.position, volume: clamp01(speed / 7), pitch: 0.8 })),
    on('combat:hit', ({ target, info }) => {
      if (info.kind !== 'melee' && info.kind !== 'bullet') return;
      const hard = target.kind === 'vehicle' || target.kind === 'prop';
      audio.play(hard ? 'hit_metal' : info.kind === 'melee' ? 'hit_punch' : 'hit_body', { at: info.point ?? target.position });
    }),
    on('combat:shot', ({ weapon, from }) => audio.play(SHOTS[weaponSpecs.tryGet(weapon)?.class ?? 'fists'], { at: from })),
    on('combat:explosion', ({ pos, radius }) => {
      audio.play('boom', { at: pos, volume: clamp(radius / 8, 0.6, 1), delay: lag(pos) });
      if (audio.listener.distance(pos) < 60) {
        audio.duck('music', 0.6, 1.2);
        audio.duck('ambience', 0.5, 1.5);
      }
    }),
    on('prop:broken', ({ id, pos }) => {
      const sound = BREAKS[props.tryGet(id)?.onBreak ?? 'splinters'];
      if (sound) audio.play(sound, { at: pos });
    }),
    on('fireworks', ({ pos }) => audio.play('firework', { at: pos, delay: lag(pos) })),
  ];
};
