import type { GameContext, InputContext, InputService, Line, MenuDef, UiLayer, UiService } from '../../contracts';
import { onLangChange, tr, type LText } from '../../core/i18n';
import { MenuScreen } from './menu';
import { Messages } from './messages';
import { TORN, UI_CSS } from './style';

/** Something that takes all input while it is on top: a menu, the full map. */
export interface Screen {
  readonly id: string;
  readonly el: HTMLElement | null;
  input(input: InputService, dt: number): void;
  back(): void;
  /** Removed from the stack. */
  closed(): void;
  /** Once per rendered frame while it is on top. */
  frame?(dt: number): void;
  /** Language changed. */
  render?(): void;
}

/** Bottom to top, as in the UiLayer type. */
const LAYERS: UiLayer[] = ['world', 'hud', 'touch', 'subtitle', 'panel', 'menu', 'modal', 'fade', 'toast'];
/** Screens of the pause: the pause button closes the whole stack above them. */
const PAUSING = ['pause', 'map'];
const LOG_SIZE = 300;

export class UiRuntime implements UiService {
  readonly log: Array<{ kind: string; text: string }> = [];
  /** Input while no screen is open. */
  onIdle?: (input: InputService) => void;
  /** The last screen closed. */
  onEmpty?: () => void;
  private messages: Messages;
  private root: HTMLElement | null = null;
  private layers = new Map<UiLayer, HTMLElement>();
  private styles = new Map<string, HTMLStyleElement>();
  private screens: Array<{ screen: Screen; fresh: boolean }> = [];
  private held: InputContext | null = null;
  private used = false;
  private dialogs = 0;
  private offs: Array<() => void> = [];

  constructor(private ctx: GameContext) {
    this.messages = new Messages(ctx, (kind, text) => this.note(kind, text));
    this.offs.push(onLangChange(() => {
      this.messages.relabel();
      for (const s of this.screens) s.screen.render?.();
    }));
  }

  mount(): void {
    if (this.ctx.headless) return;
    this.root = document.createElement('div');
    this.root.className = 'sa-ui';
    this.root.style.setProperty('--torn', TORN);
    for (const id of LAYERS) {
      const layer = this.root.appendChild(document.createElement('div'));
      layer.className = `sa-layer sa-l-${id}`;
      this.layers.set(id, layer);
    }
    (document.getElementById('ui') ?? document.body).appendChild(this.root);
    this.css('ui', UI_CSS);
    this.messages.mount((id) => this.layer(id));
  }

  private note(kind: string, text: string): void {
    this.log.push({ kind, text });
    if (this.log.length > LOG_SIZE) this.log.shift();
  }

  layer(id: UiLayer): HTMLElement | null { return this.layers.get(id) ?? null; }
  css(id: string, text: string): void {
    if (this.ctx.headless || this.styles.has(id)) return;
    const style = document.head.appendChild(document.createElement('style'));
    style.dataset.ui = id;
    style.textContent = text;
    this.styles.set(id, style);
  }

  toast(text: LText, opts?: { icon?: string; seconds?: number }): void { this.messages.toast(text, opts); }
  help(text: LText, seconds?: number): void { this.messages.help(text, seconds); }
  objective(text: LText | null): void { this.messages.objective(text); }
  subtitle(line: Line | null, seconds?: number): void { this.messages.subtitle(line, seconds); }
  banner(title: LText, sub?: LText, tone?: 'good' | 'bad' | 'info', seconds?: number): void { this.messages.banner(title, sub, tone, seconds); }
  prompt(text: LText | null, action?: string, progress?: number): void { this.messages.prompt(text, action, progress); }
  fade(to: number, seconds: number): void { this.messages.fade(to, seconds); }

  // ───── screens
  get menuOpen(): boolean { return this.screens.length > 0; }
  open(menu: MenuDef): void {
    this.note('menu', tr(menu.title));
    this.push(new MenuScreen(this.ctx, this, menu));
  }
  confirm(text: LText, yes: () => void, no?: () => void): void {
    this.note('confirm', tr(text));
    const id = `confirm:${++this.dialogs}`;
    let answered = false;
    const answer = (then?: () => void): void => {
      if (answered) return;
      answered = true;
      this.close(id);
      try { then?.(); } catch (err) { this.ctx.reportError(err, 'confirm'); }
    };
    // "No" starts chosen: a stray press never does anything that cannot be undone.
    this.push(new MenuScreen(this.ctx, this, {
      id, title: text, onClose: () => answer(no), items: [
        { id: 'yes', label: { pt: 'Sim', en: 'Yes' }, onSelect: () => answer(yes) },
        { id: 'no', label: { pt: 'Não', en: 'No' }, onSelect: () => answer(no) },
      ],
    }, { dialog: true, selected: 1 }));
  }
  push(screen: Screen): void {
    const old = this.screens.findIndex((s) => s.screen.id === screen.id);
    if (old >= 0) this.remove(old);
    this.screens.push({ screen, fresh: true });
    this.sync();
  }
  close(id?: string): void {
    let i = this.screens.length - 1;
    if (id !== undefined) while (i >= 0 && this.screens[i].screen.id !== id) i--;
    if (i >= 0) this.remove(i);
    this.sync();
  }
  closeAll(): void {
    while (this.screens.length) this.remove(this.screens.length - 1);
    this.sync();
  }
  private remove(i: number): void {
    const [{ screen }] = this.screens.splice(i, 1);
    screen.closed();
  }
  /** Only the top screen shows, and the game reads its input as menu input. */
  private sync(): void {
    this.screens.forEach(({ screen }, i) => { if (screen.el) screen.el.hidden = i !== this.screens.length - 1; });
    const input = this.ctx.tryGet('input');
    if (this.screens.length) {
      this.used = true;
      if (input && this.held === null) { this.held = input.context; input.context = 'menu'; }
    } else if (this.held !== null) {
      if (input?.context === 'menu') input.context = this.held;
      this.held = null;
    }
    this.root?.classList.toggle('menu-open', this.screens.length > 0);
  }

  frame(simDt: number): void {
    const input = this.ctx.tryGet('input'), dt = this.ctx.clock.realDt;
    const top = this.screens[this.screens.length - 1];
    if (input) {
      if (!top) this.onIdle?.(input);
      // The press that opened a screen is not also its first order.
      else if (!top.fresh) {
        const pauseKey = input.tapped('pause') && !input.tapped('back');
        if (!pauseKey) top.screen.input(input, dt);
        else if (PAUSING.includes(this.screens[0].screen.id)) this.closeAll();
        else top.screen.back();
      }
    }
    for (const s of this.screens) s.fresh = false;
    this.screens[this.screens.length - 1]?.screen.frame?.(dt);
    this.messages.frame(simDt, dt);
    if (this.used && !this.screens.length) { this.used = false; this.onEmpty?.(); }
    this.classes(input);
  }

  /** The layout follows the device and the moment. */
  private classes(input: InputService | undefined): void {
    if (!this.root) return;
    const flow = this.ctx.flow.state, settings = this.ctx.tryGet('settings')?.data;
    const touch = input?.device === 'touch';
    const thumbs = touch && flow === 'playing' && !this.menuOpen && input.context !== 'none' && input.context !== 'menu';
    const on = (name: string, value: boolean): void => { this.root!.classList.toggle(name, value); };
    on('touch', touch);
    on('thumbs', thumbs);
    on('driving', !!this.ctx.tryGet('player')?.vehicle);
    on('mirror', touch && settings?.touchLayout === 'left');
    on('big', !!settings?.bigText);
    on('calm', !!settings?.reduceFlashes);
    on('scene', flow !== 'playing' && flow !== 'paused');
  }

  dispose(): void {
    this.closeAll();
    this.offs.forEach((off) => off());
    for (const style of this.styles.values()) style.remove();
    this.styles.clear();
    this.root?.remove();
    this.root = null;
    this.layers.clear();
  }
}
