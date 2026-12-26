import type { CastId, GameContext, InputService, Line, UiLayer } from '../../contracts';
import { tr, type LText } from '../../core/i18n';
import { clamp, clamp01, moveTowards } from '../../core/math';
import { fill, plain } from './glyphs';

export const SPEAKERS: Readonly<Record<CastId, LText>> = {
  lucia: 'Lúcia', jason: 'Jason', valvula: 'Válvula', bigorna: 'Bigorna', iara: 'Iara', cida: 'Dona Cida', pardal: 'Pardal',
  marlene: 'Marlene', anselmo: { pt: 'Delegado Anselmo', en: 'Chief Anselmo' }, tarrafa: 'DJ Tarrafa',
  crab: { pt: 'Caranguejo', en: 'Crab' }, firma: { pt: 'Segurança', en: 'Guard' }, cop: { pt: 'Polícia', en: 'Police' },
  civil: '', radio: { pt: 'Rádio', en: 'Radio' },
};
const HOLD_RING = 2 * Math.PI * 17;
const TOASTS = 3;

interface Toast { el: HTMLElement | null; left: number }
type Layer = (id: UiLayer) => HTMLElement | null;

/** Everything the game says to the player outside menus. State works headless; elements exist only on screen. */
export class Messages {
  private toasts: Toast[] = [];
  private helping: { text: LText; left: number; device: string } | null = null;
  private goal: LText | null = null;
  private goalShown = '';
  private subLeft = 0;
  private bannerLeft = 0;
  private asked = '';
  private dark = 0;
  private darkTo = 0;
  private darkRate = 0;
  private els: Record<'stack' | 'corner' | 'goal' | 'help' | 'sub' | 'banner' | 'prompt' | 'fade', HTMLElement> | null = null;

  constructor(private ctx: GameContext, private note: (kind: string, text: string) => void) {}

  mount(layer: Layer): void {
    const add = (to: UiLayer, className: string): HTMLElement => {
      const el = document.createElement('div');
      el.className = className;
      layer(to)!.appendChild(el);
      return el;
    };
    const goal = add('hud', 'sa-goal'), sub = add('subtitle', 'sa-sub'), banner = add('panel', 'sa-banner');
    const prompt = add('panel', 'sa-prompt'), corner = add('panel', 'sa-corner'), stack = add('toast', 'sa-stack'), fade = add('fade', 'sa-fade');
    const help = document.createElement('div');
    help.className = 'sa-help';
    for (const el of [goal, sub, banner, prompt, help, fade]) el.hidden = true;
    this.els = { stack, corner, goal, help, sub, banner, prompt, fade };
  }

  private get input(): InputService | undefined { return this.ctx.tryGet('input'); }

  toast(text: LText, opts: { icon?: string; seconds?: number } = {}): void {
    const said = tr(text);
    this.note('toast', plain(said, this.input));
    let el: HTMLElement | null = null;
    if (this.els) {
      el = document.createElement('div');
      el.className = 'sa-toast';
      if (opts.icon) el.appendChild(document.createElement('b')).textContent = opts.icon;
      fill(el.appendChild(document.createElement('span')), said, this.input);
      this.els.stack.appendChild(el);
    }
    this.toasts.push({ el, left: opts.seconds ?? 3 });
    while (this.toasts.length > TOASTS) this.toasts.shift()!.el?.remove();
  }

  help(text: LText, seconds = 8): void {
    this.note('help', plain(tr(text), this.input));
    this.helping = { text, left: seconds, device: '' };
    this.drawHelp();
  }
  private drawHelp(): void {
    if (!this.els || !this.helping) return;
    const device = this.input?.device ?? 'keyboard';
    this.helping.device = device;
    fill(this.els.help, tr(this.helping.text), this.input);
    this.els.help.hidden = false;
    // A phone's bottom corners belong to the thumbs: there the box hangs under the objective.
    const home = device === 'touch' ? this.els.stack : this.els.corner;
    if (this.els.help.parentElement !== home) home.prepend(this.els.help);
  }

  objective(text: LText | null): void {
    this.goal = text;
    const said = text ? tr(text) : '';
    if (said === this.goalShown) return;
    this.goalShown = said;
    if (said) this.note('objective', plain(said, this.input));
    this.drawGoal();
  }
  private drawGoal(): void {
    if (!this.els) return;
    this.els.goal.hidden = !this.goal;
    if (this.goal) fill(this.els.goal.appendChild(this.els.goal.firstElementChild ?? document.createElement('span')) as HTMLElement, tr(this.goal), this.input);
  }

  subtitle(line: Line | null, seconds?: number): void {
    if (!line) { this.subLeft = 0; if (this.els) this.els.sub.hidden = true; return; }
    const said = tr(line.text);
    this.note('subtitle', said);
    this.subLeft = seconds ?? line.seconds ?? clamp(1.6 + said.length * 0.06, 2.2, 8);
    if (!this.els) return;
    this.els.sub.hidden = this.ctx.tryGet('settings')?.data.subtitles === false;
    const box = document.createElement('p');
    const who = tr(SPEAKERS[line.who]);
    if (who) box.appendChild(document.createElement('b')).textContent = who;
    box.appendChild(document.createElement('span')).textContent = said;
    this.els.sub.replaceChildren(box);
  }

  banner(title: LText, sub?: LText, tone: 'good' | 'bad' | 'info' = 'info', seconds = 4): void {
    this.note('banner', sub ? `${tr(title)} · ${tr(sub)}` : tr(title));
    this.bannerLeft = seconds;
    if (!this.els) return;
    const poster = document.createElement('div');
    poster.className = `sa-bill ${tone}`;
    const paper = poster.appendChild(document.createElement('div'));
    paper.appendChild(document.createElement('h1')).textContent = tr(title);
    if (sub) fill(paper.appendChild(document.createElement('p')), tr(sub), this.input);
    this.els.banner.replaceChildren(poster);
    this.els.banner.hidden = false;
  }

  prompt(text: LText | null, action = 'interact', progress?: number): void {
    const said = text ? tr(text) : '';
    const device = this.input?.device ?? 'keyboard';
    const key = text ? `${action}|${device}|${said}` : '';
    if (key !== this.asked) {
      this.asked = key;
      if (said) this.note('prompt', plain(said, this.input));
      this.drawPrompt(said, action);
    }
    this.els?.prompt.style.setProperty('--hold', String(HOLD_RING * (1 - clamp01(progress ?? 0))));
    this.els?.prompt.classList.toggle('holding', progress !== undefined);
  }
  private drawPrompt(said: string, action: string): void {
    if (!this.els) return;
    this.els.prompt.hidden = !said;
    if (!said) return;
    const box = document.createElement('div');
    const cap = box.appendChild(document.createElement('i'));
    cap.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/></svg>';
    fill(cap.appendChild(document.createElement('span')), `{action:${action}}`, this.input);
    fill(box.appendChild(document.createElement('p')), said, this.input);
    this.els.prompt.replaceChildren(box);
  }

  fade(to: number, seconds: number): void {
    this.darkTo = clamp01(to);
    this.darkRate = seconds > 0 ? Math.abs(this.darkTo - this.dark) / seconds : Infinity;
    if (!(seconds > 0)) this.drawFade(this.darkTo);
  }
  private drawFade(value: number): void {
    this.dark = value;
    if (!this.els) return;
    this.els.fade.hidden = value <= 0;
    this.els.fade.style.opacity = value.toFixed(3);
  }

  /** Language changed: what stays on screen is rewritten. */
  relabel(): void {
    this.goalShown = this.goal ? tr(this.goal) : '';
    this.drawGoal();
    this.drawHelp();
    this.asked = '';
  }

  /** Story texts wait while the game is paused; interface feedback does not. */
  frame(simDt: number, realDt: number): void {
    if (this.dark !== this.darkTo) this.drawFade(moveTowards(this.dark, this.darkTo, this.darkRate * realDt));
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      if ((this.toasts[i].left -= realDt) <= 0) this.toasts.splice(i, 1)[0].el?.remove();
    }
    if (this.helping) {
      if ((this.helping.left -= simDt) <= 0) { this.helping = null; if (this.els) this.els.help.hidden = true; }
      else if (this.els && this.helping.device !== (this.input?.device ?? 'keyboard')) this.drawHelp();
    }
    if (this.subLeft > 0 && (this.subLeft -= simDt) <= 0 && this.els) this.els.sub.hidden = true;
    if (this.bannerLeft > 0 && (this.bannerLeft -= simDt) <= 0 && this.els) this.els.banner.hidden = true;
  }
}
