import type { SettingsData, SettingsService } from '../../contracts';
import { setLang } from '../../core/i18n';
import { clamp } from '../../core/math';

/** Everything the player can choose. `vibration` lives here until the contract carries it. */
export interface Prefs extends SettingsData { vibration: boolean }

export const DEFAULTS: Readonly<Prefs> = Object.freeze({
  lang: 'pt', quality: 'auto',
  volMaster: 1, volMusic: 0.7, volSfx: 0.9, volVoice: 1,
  sensMouse: 1, sensPad: 1, sensTouch: 1, invertY: false,
  aimAssist: 0.5, shake: 1, subtitles: true, bigText: false, colorAssist: false,
  driveAssist: 0.5, units: 'kmh', hud: 'full', reduceFlashes: false, touchLayout: 'right',
  vibration: true,
});

/** A list of choices, a [min, max] range, or a switch. */
type Rule = readonly string[] | readonly [number, number] | 'switch';
const VOLUME: Rule = [0, 1], SENS: Rule = [0.2, 3];
const RULES: { [K in keyof Prefs]: Rule } = {
  lang: ['pt', 'en'], quality: ['auto', 'low', 'medium', 'high', 'ultra'],
  volMaster: VOLUME, volMusic: VOLUME, volSfx: VOLUME, volVoice: VOLUME,
  sensMouse: SENS, sensPad: SENS, sensTouch: SENS, invertY: 'switch',
  aimAssist: VOLUME, shake: VOLUME, subtitles: 'switch', bigText: 'switch', colorAssist: 'switch',
  driveAssist: VOLUME, units: ['kmh', 'mph'], hud: ['full', 'minimal', 'off'], reduceFlashes: 'switch',
  touchLayout: ['right', 'left'], vibration: 'switch',
};

/** The value as it may be stored, or undefined when it makes no sense. */
const accept = <K extends keyof Prefs>(key: K, value: unknown): Prefs[K] | undefined => {
  const rule: Rule = RULES[key];
  if (rule === 'switch') return typeof value === 'boolean' ? (value as Prefs[K]) : undefined;
  const [first, second] = rule;
  if (typeof first === 'number') {
    return typeof value === 'number' && Number.isFinite(value) ? (clamp(value, first, second as number) as Prefs[K]) : undefined;
  }
  return (rule as readonly unknown[]).includes(value) ? (value as Prefs[K]) : undefined;
};

/** Defaults overlaid with whatever in `raw` is valid. Saved data can be old, broken or edited by hand. */
export const sanitize = (raw: unknown): Prefs => {
  const out: Record<string, unknown> = { ...DEFAULTS };
  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(RULES) as (keyof Prefs)[]) {
      const value = accept(key, (raw as Record<string, unknown>)[key]);
      if (value !== undefined) out[key] = value;
    }
  }
  return out as unknown as Prefs;
};

export type Store = Pick<Storage, 'getItem' | 'setItem'>;
export const STORAGE_KEY = 'sal-e-asfalto:settings';

export class Settings implements SettingsService {
  readonly data: Prefs;
  private listeners = new Set<(key: keyof SettingsData) => void>();

  constructor(private store: Store | null) {
    this.data = this.read();
    setLang(this.data.lang);
  }

  set<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
    const next = accept(key, value);
    if (next === undefined || next === this.data[key]) return;
    this.data[key] = next;
    this.write();
    if (key === 'lang') setLang(this.data.lang);
    for (const fn of [...this.listeners]) fn(key as keyof SettingsData);
  }

  onChange(fn: (key: keyof SettingsData) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private read(): Prefs {
    try { return sanitize(JSON.parse(this.store?.getItem(STORAGE_KEY) ?? 'null')); } catch { return { ...DEFAULTS }; }
  }
  /** Private windows and full disks refuse to save: the choice still holds for this session. */
  private write(): void {
    try { this.store?.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch { /* not kept */ }
  }
}
