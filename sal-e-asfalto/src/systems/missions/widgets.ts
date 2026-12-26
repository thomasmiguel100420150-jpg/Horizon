import type { GameContext } from '../../contracts';
import { tr, type LText } from '../../core/i18n';
import { clamp01 } from '../../core/math';

const CSS = `
.w11-meters{position:absolute;top:calc(48px + var(--t));left:50%;translate:-50% 0;display:flex;flex-direction:column;gap:4px;align-items:center}
.sa-stack .w11-meters{position:static;translate:none}
.sa-ui.menu-open .w11-meters,.sa-ui.scene .w11-meters{visibility:hidden}
.w11-meter{display:flex;align-items:center;gap:8px;padding:3px 9px 4px;background:var(--ink);color:var(--paper);font:400 14px 'Anton',Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;box-shadow:3px 3px 0 rgba(20,32,43,.35)}
.w11-meter i{display:block;width:96px;height:9px;background:rgba(244,234,210,.25)}
.w11-meter b{display:block;height:100%;background:var(--yellow);transform-origin:left}
.w11-meter em{font-style:normal;font-size:18px;color:var(--yellow);min-width:3em}
.w11-skip{position:absolute;right:calc(16px + var(--r));top:calc(12px + var(--t));pointer-events:auto;padding:8px 18px;font:400 18px 'Anton',Impact,sans-serif!important;text-transform:uppercase;background:var(--yellow);color:var(--ink);border:3px solid var(--ink);box-shadow:3px 3px 0 rgba(20,32,43,.55)}
`;

interface Row { fill: HTMLElement | null; text: HTMLElement | null; value(): number; say?: () => string }

/** Mission meters (timer, damage, alert) and the skip button. Elements exist only on screen. */
export class Widgets {
  private rows = new Set<Row>();
  private box: HTMLElement | null = null;

  constructor(private ctx: GameContext) {}

  private holder(): HTMLElement | null {
    const ui = this.ctx.tryGet('ui'), layer = ui?.layer('hud');
    if (!this.box && layer) {
      ui!.css('w11-widgets', CSS);
      this.box = document.createElement('div');
      this.box.className = 'w11-meters';
      // At the head of the message column, so hints and toasts queue below instead of covering the meters.
      const column = ui!.layer('toast')?.querySelector('.sa-stack');
      if (column) column.prepend(this.box); else layer.appendChild(this.box);
    }
    return this.box;
  }

  /** `value` is 0..1; `say` adds a figure such as a clock. Returns a function that removes it. */
  meter(label: LText, value: () => number, say?: () => string): () => void {
    const row: Row = { fill: null, text: null, value, say };
    const holder = this.holder();
    let el: HTMLElement | null = null;
    if (holder) {
      el = holder.appendChild(document.createElement('div'));
      el.className = 'w11-meter';
      el.appendChild(document.createElement('span')).textContent = tr(label);
      row.fill = el.appendChild(document.createElement('i')).appendChild(document.createElement('b'));
      if (say) row.text = el.appendChild(document.createElement('em'));
    }
    this.rows.add(row);
    return () => { el?.remove(); this.rows.delete(row); };
  }

  button(label: LText, onClick: () => void): () => void {
    const ui = this.ctx.tryGet('ui'), layer = ui?.layer('panel');
    if (!layer) return () => {};
    ui!.css('w11-widgets', CSS);
    const b = layer.appendChild(document.createElement('button'));
    b.className = 'w11-skip';
    b.textContent = tr(label);
    b.addEventListener('click', onClick);
    return () => b.remove();
  }

  frame(): void {
    for (const row of this.rows) {
      if (row.fill) row.fill.style.transform = `scaleX(${clamp01(row.value())})`;
      if (row.text && row.say) row.text.textContent = row.say();
    }
  }

  dispose(): void { this.box?.remove(); this.box = null; this.rows.clear(); }
}
