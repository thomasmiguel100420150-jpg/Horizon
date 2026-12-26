import type { Character, DamageInfo, GameContext } from '../../contracts';

export type Fall = 'down' | 'busted';
export interface DownedHost {
  character(): Character;
  block(reason: string): void;
  unblock(reason: string): void;
  respawn(kind: 'hospital' | 'police'): void;
}

/** Seconds: the screen starts to close, then the player wakes up elsewhere. */
const FADE_AT = 1.9, WAKE_AT = 3.4;
const TITLES = {
  down: { title: { pt: 'APAGOU', en: 'OUT COLD' }, sub: { pt: 'Acorda no hospital', en: 'You wake up at the hospital' } },
  busted: { title: { pt: 'EM CANA', en: 'LOCKED UP' }, sub: { pt: 'Passeio até a delegacia', en: 'A ride to the station' } },
} as const;

/**
 * Knocked out or arrested: banner, fade, wake up at the hospital or the station. A mission that moves or
 * revives the player in the meantime has handled it, and then nothing else happens.
 */
export class Downed {
  phase: Fall | null = null;
  private time = 0;
  private faded = false;
  private handled = false;
  private waking = false;
  private offs: Array<() => void>;

  constructor(private ctx: GameContext, private host: DownedHost) {
    const taken = (): void => { if (this.phase && !this.waking) this.handled = true; };
    this.offs = [
      ctx.events.on('entity:died', ({ entity, info }) => { if (entity === host.character()) this.start('down', info); }),
      ctx.events.on('player:down', ({ info }) => this.start('down', info)),
      ctx.events.on('player:busted', () => this.start('busted', null)),
      ctx.events.on('player:respawned', taken),
      ctx.events.on('player:teleported', taken),
    ];
  }

  start(kind: Fall, info: DamageInfo | null): void {
    if (this.phase) return;
    this.phase = kind;
    this.time = 0;
    this.faded = this.handled = false;
    this.host.block(kind);
    const flow = this.ctx.flow.state;
    if (flow === 'playing' || flow === 'cutscene') this.ctx.flow.to(kind);
    if (kind === 'down') this.ctx.events.emit('player:down', { info });
    const t = TITLES[kind];
    this.ctx.tryGet('ui')?.banner(t.title, t.sub, 'bad', WAKE_AT);
  }

  step(dt: number): void {
    const c = this.host.character();
    if (!this.phase) {
      if (!c.alive) this.start('down', null);
      return;
    }
    this.time += dt;
    if (this.phase === 'down' && c.alive && this.time > 0.1) this.handled = true;
    if (this.handled) return this.finish();
    if (this.time >= FADE_AT && !this.faded) { this.faded = true; this.fade(1, 1.2); }
    if (this.time < WAKE_AT) return;
    this.waking = true;
    this.host.respawn(this.phase === 'down' ? 'hospital' : 'police');
    this.waking = false;
    this.finish();
  }

  private finish(): void {
    const kind = this.phase!;
    this.phase = null;
    if (this.faded) this.fade(0, 1.2);
    // Whoever handled it may not have woken the player.
    const c = this.host.character();
    if (!c.alive) c.revive();
    this.host.unblock(kind);
    if (this.ctx.flow.state === kind) this.ctx.flow.to('playing');
  }

  private fade(to: number, seconds: number): void {
    const ui = this.ctx.tryGet('ui');
    if (ui) return ui.fade(to, seconds);
    const screen = this.ctx.tryGet('render')?.screen;
    if (screen) screen.blackout = to;
  }

  dispose(): void { this.offs.forEach((off) => off()); }
}
