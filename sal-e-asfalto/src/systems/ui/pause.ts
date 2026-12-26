import type { FlowState, GameContext, InputService } from '../../contracts';
import { pauseMenu } from './menus';
import type { UiRuntime } from './service';

/** The full-screen map, when the map service can show one. */
export interface FullMap { openFull(): void }

/** Freezes the game for the pause menu and the map, and lets it go when the last screen closes. */
export class Pause {
  private from: FlowState | null = null;
  private muffled = 0;
  private offs: Array<() => void> = [];

  constructor(private ctx: GameContext, private ui: UiRuntime) {
    ui.onIdle = (input) => this.idle(input);
    ui.onEmpty = () => this.resume();
  }

  /** Android keeps the page alive in the background: come back to a paused game. */
  watch(): void {
    if (this.ctx.headless) return;
    const hidden = (): void => { if (document.hidden && !this.ui.menuOpen) this.open(); };
    document.addEventListener('visibilitychange', hidden);
    this.offs.push(() => document.removeEventListener('visibilitychange', hidden));
  }

  private idle(input: InputService): void {
    if (input.tapped('pause')) this.open();
    else if (input.tapped('map') && this.ctx.flow.state === 'playing') this.map();
  }

  open(): void {
    if (this.freeze()) this.ui.open(pauseMenu(this.ctx, this.ui, () => this.fullMap()?.openFull()));
  }
  private map(): void {
    const map = this.fullMap();
    if (map && this.freeze()) map.openFull();
  }
  private fullMap(): FullMap | undefined {
    const map = this.ctx.tryGet('map');
    return map && 'openFull' in map ? (map as unknown as FullMap) : undefined;
  }

  private freeze(): boolean {
    const state = this.ctx.flow.state;
    if (state !== 'playing' && state !== 'cutscene') return false;
    this.from = state;
    const audio = this.ctx.tryGet('audio');
    if (audio) { this.muffled = audio.muffle; audio.muffle = Math.max(audio.muffle, 0.7); }
    this.ctx.flow.to('paused');
    return true;
  }
  private resume(): void {
    if (!this.from) return;
    const audio = this.ctx.tryGet('audio');
    if (audio) audio.muffle = this.muffled;
    if (this.ctx.flow.state === 'paused') this.ctx.flow.to(this.from);
    this.from = null;
  }

  dispose(): void {
    this.offs.forEach((off) => off());
  }
}
