/** Everything you hear except the radio: the AudioService, vehicles, people, what happens to them and the air around. */
import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Ambience } from './ambience';
import './beds';
import './sounds';
import { reactions } from './reactions';
import { AudioEngine, type ContextFactory } from './service';
import { VehicleSounds } from './vehicles';

const browserContext: ContextFactory = () => (typeof AudioContext === 'undefined' ? null : new AudioContext({ latencyHint: 'interactive' }));

/** Sound starts at the first touch or key and sleeps while the page is hidden. */
const listenToPage = (audio: AudioEngine): (() => void) => {
  if (typeof window === 'undefined') return () => {};
  const unlock = (): void => audio.resume();
  const visibility = (): void => audio.setHidden(document.hidden);
  // A touch only counts as a gesture when the finger lifts.
  const gestures = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown'] as const;
  for (const g of gestures) window.addEventListener(g, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', visibility);
  return () => {
    for (const g of gestures) window.removeEventListener(g, unlock, { capture: true });
    document.removeEventListener('visibilitychange', visibility);
  };
};

interface Runtime { audio: AudioEngine; vehicles: VehicleSounds; ambience: Ambience; offs: (() => void)[] }

/** `factory` makes the AudioContext; tests pass a fake one. */
export const createAudioSystem = (factory?: ContextFactory): GameSystem => {
  const running = new WeakMap<GameContext, Runtime>();
  return {
    id: 'audio',
    order: ORDER.AUDIO,
    provides: ['audio'],
    uses: ['settings'],
    init(ctx) {
      const audio = new AudioEngine(ctx, factory ?? (ctx.headless ? () => null : browserContext));
      ctx.provide('audio', audio);
      const offs = [
        ctx.events.on('flow:changed', ({ from, to }) => {
          if (to === 'paused') audio.setPaused(true);
          else if (from === 'paused') audio.setPaused(false);
        }),
        ...reactions(ctx, audio),
      ];
      const settings = ctx.tryGet('settings');
      if (settings) {
        audio.setVolumes(settings.data);
        offs.push(settings.onChange(() => audio.setVolumes(settings.data)));
      }
      if (!ctx.headless) offs.push(listenToPage(audio));
      running.set(ctx, { audio, vehicles: new VehicleSounds(ctx, audio), ambience: new Ambience(ctx, audio), offs });
    },
    lateUpdate(ctx, dt) {
      const it = running.get(ctx);
      if (!it) return;
      it.audio.update(ctx.clock.realDt);
      if (ctx.clock.paused) return;
      it.vehicles.update(dt);
      it.ambience.update(dt);
    },
    dispose(ctx) {
      const it = running.get(ctx);
      if (!it) return;
      it.vehicles.dispose();
      it.ambience.dispose();
      it.offs.forEach((off) => off());
      it.audio.dispose();
      running.delete(ctx);
    },
  };
};

export default createAudioSystem();
