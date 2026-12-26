import { ACTIONS_BY_CODE } from './bindings';
import type { DeviceHooks } from './devices';

/** Keys typed into a text field belong to the field. */
const typing = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  return el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable === true;
};

export class Keyboard {
  /** Codes held right now: the axes read them. */
  readonly held = new Set<string>();

  constructor(private target: EventTarget, private hooks: DeviceHooks) {
    target.addEventListener('keydown', this.down);
    target.addEventListener('keyup', this.up);
  }
  private down = (event: Event): void => {
    const e = event as KeyboardEvent;
    const ids = ACTIONS_BY_CODE.get(e.code);
    if (!ids || e.ctrlKey || e.metaKey || typing(e.target)) return;
    // Menus keep the browser's own focus navigation.
    if (this.hooks.context() !== 'menu') e.preventDefault();
    this.hooks.used('keyboard');
    if (e.repeat) return;
    this.held.add(e.code);
    for (const id of ids) this.hooks.actions.press(id, `key:${e.code}`);
  };
  private up = (event: Event): void => {
    const e = event as KeyboardEvent;
    if (!this.held.delete(e.code)) return;
    for (const id of ACTIONS_BY_CODE.get(e.code) ?? []) this.hooks.actions.release(id, `key:${e.code}`);
  };
  /** The window lost focus: the key-up events will never come. */
  reset(): void { this.held.clear(); this.hooks.actions.releaseAll('key:'); }
  dispose(): void {
    this.target.removeEventListener('keydown', this.down);
    this.target.removeEventListener('keyup', this.up);
    this.reset();
  }
}
