import type { GameContext, Json, SaveService, SaveSlotInfo } from '../../contracts';
import { tr } from '../../core/i18n';

export type Store = Pick<Storage, 'getItem' | 'setItem'>;
export const SAVE_KEY = 'sal-e-asfalto:save:';
/** Slot 0 is the autosave. */
export const SLOTS = 4;
/** Seconds between autosaves when nothing else happens. */
const PERIOD = 60;

interface Part { save(): Json; load(data: Json | undefined): void }
interface SaveFile { v: 1; meta: Omit<SaveSlotInfo, 'slot'>; parts: Record<string, Json> }

export const memoryStore = (): Store => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

const toCode = (text: string): string => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(''));
const fromCode = (code: string): string => new TextDecoder().decode(Uint8Array.from(atob(code.trim()), (c) => c.charCodeAt(0)));
const parse = (raw: string | null): SaveFile | null => {
  try {
    const file = JSON.parse(raw ?? 'null') as SaveFile | null;
    return file?.v === 1 && file.meta && file.parts && typeof file.parts === 'object' ? file : null;
  } catch { return null; }
};

export class Saves implements SaveService {
  private parts = new Map<string, Part>();
  /** A game is under way, so there is something to keep. */
  private armed = false;
  private due = Infinity;
  private quiet = 0;

  constructor(private ctx: GameContext, private store: Store | null) {}

  register(key: string, part: Part): void { this.parts.set(key, part); }

  save(slot: number): boolean {
    try {
      if (!this.store) return false;
      this.store.setItem(SAVE_KEY + slot, JSON.stringify(this.snapshot()));
    } catch { return false; }
    this.ctx.events.emit('save:done', { slot });
    return true;
  }

  load(slot: number): boolean {
    const file = this.read(slot);
    if (file) this.apply(file.parts, slot);
    return !!file;
  }

  newGame(): void {
    this.apply({}, null);
    // Soon, so that "Continuar" exists even if the page closes in the first minute.
    this.touch(2);
  }

  slots(): (SaveSlotInfo | null)[] {
    return Array.from({ length: SLOTS }, (_, slot) => {
      const file = this.read(slot);
      return file && { slot, ...file.meta };
    });
  }

  exportCode(slot: number): string | null {
    const file = this.read(slot);
    return file && toCode(JSON.stringify(file));
  }

  importCode(slot: number, code: string): boolean {
    try {
      const file = parse(fromCode(code));
      if (!file || !this.store) return false;
      this.store.setItem(SAVE_KEY + slot, JSON.stringify(file));
      return true;
    } catch { return false; }
  }

  /** Autosave soon: something worth keeping happened. */
  touch(seconds = 0.5): void { this.due = Math.min(this.due, this.ctx.clock.time + seconds); }

  step(dt: number): void {
    if (!this.armed || this.ctx.flow.state !== 'playing') return;
    if ((this.quiet += dt) > PERIOD) this.touch(0);
    if (this.ctx.clock.time < this.due) return;
    this.due = Infinity;
    this.quiet = 0;
    this.save(0);
  }

  /** The page is going away: keep what there is. */
  flush(): void {
    const state = this.ctx.flow.state;
    if (this.armed && state !== 'title' && state !== 'boot') this.save(0);
  }

  private read(slot: number): SaveFile | null {
    try { return parse(this.store?.getItem(SAVE_KEY + slot) ?? null); } catch { return null; }
  }

  private apply(parts: Record<string, Json>, slot: number | null): void {
    for (const [key, part] of this.parts) {
      try { part.load(parts[key]); } catch (err) { this.ctx.reportError(err, `load ${key}`); }
    }
    this.armed = true;
    this.due = Infinity;
    this.quiet = 0;
    this.ctx.events.emit('save:loaded', { slot });
  }

  private snapshot(): SaveFile {
    const missions = this.ctx.tryGet('missions'), progress = this.ctx.tryGet('progress'), time = this.ctx.tryGet('time');
    const current = missions?.active ?? missions?.available().find((m) => m.kind === 'story');
    return {
      v: 1,
      meta: {
        when: time ? tr(time.dateLabel()) : '', mission: current ? tr(current.title) : '',
        completion: progress?.completion() ?? 0, cash: this.ctx.tryGet('economy')?.cash ?? 0, playtime: Math.round(progress?.stat('time_played') ?? 0),
      },
      parts: Object.fromEntries([...this.parts].map(([key, part]) => [key, part.save()])),
    };
  }
}
