import type { GameContext, InputService, MenuDef, MenuItem } from '../../contracts';
import { tr } from '../../core/i18n';
import { fill } from './glyphs';
import type { Screen, UiRuntime } from './service';

export interface MenuOptions {
  /** A dialog over everything, its choices side by side. */
  dialog?: boolean;
  selected?: number;
}
const VALUE_EVERY = 0.25;

/** One poster with a list of choices. Selection and callbacks work headless; the DOM only mirrors them. */
export class MenuScreen implements Screen {
  readonly el: HTMLElement | null = null;
  selected: number;
  private items: MenuItem[];
  private rows: HTMLElement[] = [];
  private since = 0;
  private gone = false;

  constructor(private ctx: GameContext, private ui: UiRuntime, readonly def: MenuDef, private opts: MenuOptions = {}) {
    this.items = this.read();
    this.selected = opts.selected ?? this.next(-1, 1);
    if (!ctx.headless) this.el = this.build();
    this.run(this.items[this.selected]?.onFocus);
  }
  get id(): string { return this.def.id; }

  // Callbacks belong to other systems: one that throws must not freeze the menu.
  private run(fn: (() => void) | undefined): void {
    try { fn?.(); } catch (err) { this.ctx.reportError(err, `menu ${this.def.id}`); }
  }
  private read(): MenuItem[] {
    try { return typeof this.def.items === 'function' ? this.def.items() : this.def.items; } catch (err) { this.ctx.reportError(err, `menu ${this.def.id}`); return []; }
  }
  private off(item: MenuItem): boolean {
    try { return item.disabled?.() ?? false; } catch { return true; }
  }
  private valueOf(item: MenuItem): string {
    try { return item.value?.() ?? ''; } catch (err) { this.ctx.reportError(err, `menu ${this.def.id}`); return ''; }
  }
  /** The next item that can be chosen, going round. */
  private next(from: number, dir: number): number {
    const n = this.items.length;
    for (let k = 1; k <= n; k++) {
      const i = (((from + dir * k) % n) + n) % n;
      if (!this.off(this.items[i])) return i;
    }
    return Math.max(0, from);
  }

  input(input: InputService): void {
    if (input.tapped('back')) { this.back(); return; }
    const down = input.tapped('down') ? 1 : input.tapped('up') ? -1 : 0;
    const right = input.tapped('right') ? 1 : input.tapped('left') ? -1 : 0;
    if (down) this.select(this.next(this.selected, down));
    else if (right) {
      if (this.opts.dialog) this.select(this.next(this.selected, right));
      else this.adjust(this.selected, right as 1 | -1);
    }
    if (input.tapped('confirm')) this.activate(this.selected);
  }

  select(i: number): void {
    if (i === this.selected || !this.items[i]) return;
    this.selected = i;
    this.mark();
    this.run(this.items[i].onFocus);
  }
  adjust(i: number, dir: 1 | -1): void {
    const item = this.items[i];
    if (!item?.onAdjust || this.off(item)) return;
    this.run(() => item.onAdjust!(dir));
    this.refresh();
  }
  activate(i: number): void {
    const item = this.items[i];
    if (!item || this.off(item)) return;
    this.select(i);
    if (item.onSelect) this.run(() => item.onSelect!());
    else if (item.onAdjust) this.run(() => item.onAdjust!(1));
    this.refresh();
  }
  back(): void { this.ui.close(this.def.id); }
  closed(): void {
    this.gone = true;
    this.el?.remove();
    this.run(this.def.onClose);
  }

  /** Items, labels and values may all have changed. */
  refresh(): void {
    if (this.gone) return;
    this.items = this.read();
    if (this.selected >= this.items.length) this.selected = this.next(this.items.length, -1);
    this.render();
  }

  frame(dt: number): void {
    if ((this.since += dt) < VALUE_EVERY || !this.el) return;
    this.since = 0;
    this.rows.forEach((row, i) => {
      const item = this.items[i], value = row.querySelector('.sa-val');
      row.classList.toggle('off', this.off(item));
      if (value && value.textContent !== this.valueOf(item)) value.textContent = this.valueOf(item);
    });
  }

  private build(): HTMLElement {
    const el = document.createElement('div');
    el.className = `sa-screen ${this.def.side ?? 'center'}${this.opts.dialog ? ' dialog' : ''}`;
    el.innerHTML = '<div class="sa-poster"><div class="sa-paper"><header><h2></h2><p></p></header><div class="sa-items" role="menu"></div></div></div>';
    if (!this.opts.dialog) {
      const close = el.querySelector('.sa-poster')!.appendChild(document.createElement('button'));
      close.className = 'sa-x';
      close.textContent = '✕';
      close.setAttribute('aria-label', tr({ pt: 'Fechar', en: 'Close' }));
      close.addEventListener('click', () => this.back());
    }
    this.ui.layer(this.opts.dialog ? 'modal' : 'menu')!.appendChild(el);
    this.render(el);
    return el;
  }

  render(el: HTMLElement | null = this.el): void {
    if (!el) return;
    const input = this.ctx.tryGet('input');
    el.querySelector('h2')!.textContent = tr(this.def.title);
    el.querySelector('header p')!.textContent = this.def.sub ? tr(this.def.sub) : '';
    this.rows = this.items.map((item, i) => {
      const row = document.createElement('div');
      const info = !item.onSelect && !item.onAdjust && !item.value;
      row.className = `sa-item${info ? ' info' : ''}${this.off(item) ? ' off' : ''}`;
      row.setAttribute('role', 'menuitem');
      const head = row.appendChild(document.createElement('div'));
      head.className = 'sa-row';
      fill(head.appendChild(document.createElement('span')), tr(item.label), input);
      if (item.value) {
        const box = head.appendChild(document.createElement('span'));
        box.className = 'sa-pick';
        const arrow = (text: string, dir: 1 | -1): void => {
          const b = box.appendChild(document.createElement('button'));
          b.textContent = text;
          b.addEventListener('click', (e) => { e.stopPropagation(); this.select(i); this.adjust(i, dir); });
        };
        if (item.onAdjust) arrow('◀', -1);
        const value = box.appendChild(document.createElement('span'));
        value.className = 'sa-val';
        value.textContent = this.valueOf(item);
        if (item.onAdjust) arrow('▶', 1);
      }
      if (item.note) {
        const note = row.appendChild(document.createElement('div'));
        note.className = 'sa-note';
        fill(note, tr(item.note), input);
      }
      row.addEventListener('click', () => this.activate(i));
      row.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') this.select(i); });
      return row;
    });
    el.querySelector('.sa-items')!.replaceChildren(...this.rows);
    this.mark();
  }

  private mark(): void {
    this.rows.forEach((row, i) => {
      const on = i === this.selected;
      row.classList.toggle('sel', on);
      row.setAttribute('aria-current', String(on));
      if (on) row.scrollIntoView?.({ block: 'nearest' });
    });
  }
}
