import type { ActionId } from '../../contracts';
import { onLangChange, tr, type LText } from '../../core/i18n';
import type { DeviceHooks } from './devices';
import { ICONS } from './touch-style';

/** Which set of thumb buttons is on screen. */
export type TouchMode = 'off' | 'foot' | 'vehicle' | 'heli' | 'minigame' | 'scene';
export interface TouchState {
  mode: TouchMode;
  nearVehicle: boolean;
  interact: boolean;
  armed: boolean;
  weapons: boolean;
  siren: boolean;
  /** There is a partner to switch to. */
  swap: boolean;
  mirrored: boolean;
}
export interface TouchHooks extends DeviceHooks {
  /** Pixels dragged on the look side. */
  look(dx: number, dy: number): void;
}

type Pedal = 'gas' | 'brake' | 'up' | 'down';
interface Def {
  id: string;
  icon: keyof typeof ICONS;
  modes: readonly TouchMode[];
  action?: ActionId;
  pedal?: Pedal;
  label?: LText;
  /** Stays on until tapped again. */
  toggle?: boolean;
  /** Dragging on it also looks around: needed to aim while shooting with one thumb. */
  looks?: boolean;
  top?: boolean;
  when?(s: TouchState): boolean;
}
const BUTTONS: readonly Def[] = [
  { id: 'jump', icon: 'jump', action: 'jump', label: { pt: 'PULO', en: 'JUMP' }, modes: ['foot', 'minigame'] },
  { id: 'attack', icon: 'fist', action: 'fire', looks: true, modes: ['foot', 'minigame'] },
  { id: 'aim', icon: 'aim', action: 'aim', toggle: true, looks: true, modes: ['foot'], when: (s) => s.armed },
  { id: 'sprint', icon: 'run', action: 'sprint', toggle: true, label: { pt: 'CORRE', en: 'RUN' }, modes: ['foot'] },
  { id: 'crouch', icon: 'crouch', action: 'crouch', modes: ['foot'] },
  { id: 'reload', icon: 'reload', action: 'reload', modes: ['foot'], when: (s) => s.armed },
  { id: 'weapon', icon: 'weapon', action: 'weapon_next', modes: ['foot'], when: (s) => s.weapons },
  { id: 'enter', icon: 'car', action: 'enter', label: { pt: 'ENTRAR', en: 'GET IN' }, modes: ['foot'], when: (s) => s.nearVehicle },
  { id: 'interact', icon: 'hand', action: 'interact', label: { pt: 'USAR', en: 'USE' }, modes: ['foot', 'vehicle', 'minigame'], when: (s) => s.interact },
  { id: 'swap', icon: 'swap', action: 'special', label: { pt: 'TROCAR', en: 'SWAP' }, modes: ['foot'], when: (s) => s.swap },
  { id: 'gas', icon: 'up', pedal: 'gas', label: { pt: 'ACELERA', en: 'GAS' }, modes: ['vehicle'] },
  { id: 'brake', icon: 'down', pedal: 'brake', label: { pt: 'FREIO · RÉ', en: 'BRAKE · R' }, modes: ['vehicle'] },
  { id: 'handbrake', icon: 'handbrake', action: 'handbrake', label: { pt: 'DE MÃO', en: 'DRIFT' }, modes: ['vehicle'] },
  { id: 'horn', icon: 'horn', action: 'horn', modes: ['vehicle'] },
  { id: 'exit', icon: 'exit', action: 'enter', label: { pt: 'SAIR', en: 'EXIT' }, modes: ['vehicle', 'heli'] },
  { id: 'lookback', icon: 'uturn', action: 'lookback', modes: ['vehicle'] },
  { id: 'radio', icon: 'radio', action: 'radio_next', modes: ['vehicle'] },
  { id: 'siren', icon: 'siren', action: 'siren', modes: ['vehicle'], when: (s) => s.siren },
  { id: 'up', icon: 'up', pedal: 'up', label: { pt: 'SOBE', en: 'UP' }, modes: ['heli'] },
  { id: 'down', icon: 'down', pedal: 'down', label: { pt: 'DESCE', en: 'DOWN' }, modes: ['heli'] },
  { id: 'camera', icon: 'camera', action: 'camera', top: true, modes: ['foot', 'vehicle', 'heli'] },
  { id: 'map', icon: 'map', action: 'map', top: true, modes: ['foot', 'vehicle', 'heli'] },
  { id: 'pause', icon: 'pause', action: 'pause', top: true, modes: ['foot', 'vehicle', 'heli', 'minigame'] },
  { id: 'skip', icon: 'skip', action: 'skip', label: { pt: 'PULAR', en: 'SKIP' }, modes: ['scene'] },
];

/** Thumb travel of the stick at scale 1. */
const RADIUS = 54;
interface Finger { kind: 'stick' | 'look' | 'button'; def?: Def; x: number; y: number }

/** Floating stick on one side, drag-to-look on the other, contextual buttons under the thumb. */
export class Touch {
  /** Stick: x right, y forward, -1..1. */
  x = 0; y = 0;
  readonly pedals: Record<Pedal, number> = { gas: 0, brake: 0, up: 0, down: 0 };
  private root: HTMLDivElement;
  private stick: HTMLDivElement;
  private knob: HTMLElement;
  private els = new Map<Def, HTMLDivElement>();
  private fingers = new Map<number, Finger>();
  private toggled = new Set<Def>();
  private origin = { x: 0, y: 0 };
  private state: TouchState = { mode: 'off', nearVehicle: false, interact: false, armed: false, weapons: false, siren: false, swap: false, mirrored: false };
  private offs: Array<() => void> = [];

  constructor(layer: HTMLElement, private canvas: HTMLElement, private hooks: TouchHooks) {
    const doc = layer.ownerDocument;
    this.root = doc.createElement('div');
    this.root.className = 'tc';
    this.root.hidden = true;
    this.stick = doc.createElement('div');
    this.stick.className = 'tc-stick idle';
    this.knob = this.stick.appendChild(doc.createElement('i'));
    this.root.appendChild(this.stick);
    for (const def of BUTTONS) {
      const el = doc.createElement('div');
      el.className = `tc-b tc-${def.id}${def.pedal ? ' tc-pedal' : ''}${def.top ? ' tc-top' : ''}${def.label ? ' named' : ''}`;
      el.dataset.id = def.id;
      el.setAttribute('role', 'button');
      this.els.set(def, el);
      this.root.appendChild(el);
    }
    this.label();
    layer.appendChild(this.root);
    this.offs.push(onLangChange(() => this.label()));
    const on = (t: EventTarget, type: string, fn: (e: PointerEvent) => void, opts?: AddEventListenerOptions): void => {
      t.addEventListener(type, fn as EventListener, opts);
      this.offs.push(() => t.removeEventListener(type, fn as EventListener, opts));
    };
    for (const t of [canvas, this.root]) {
      on(t, 'pointerdown', (e) => this.down(e));
      on(t, 'pointermove', (e) => this.move(e));
      on(t, 'pointerup', (e) => this.up(e));
      on(t, 'pointercancel', (e) => this.up(e));
      on(t, 'lostpointercapture', (e) => this.up(e));
      // iOS ignores user-scalable=no: stop scroll, zoom and the long-press callout at the source.
      on(t, 'touchstart', (e) => e.preventDefault(), { passive: false });
      on(t, 'touchmove', (e) => e.preventDefault(), { passive: false });
      on(t, 'contextmenu', (e) => e.preventDefault());
    }
    on(doc, 'gesturestart', (e) => e.preventDefault());
    const win = doc.defaultView!;
    const resize = (): void => {
      this.root.style.setProperty('--k', String(Math.min(1.3, Math.max(0.8, Math.min(win.innerWidth, win.innerHeight) / 390))));
      this.home();
    };
    on(win, 'resize', resize);
    resize();
  }

  private label(): void {
    for (const [def, el] of this.els) {
      el.innerHTML = ICONS[def.icon] + (def.label ? `<span>${tr(def.label)}</span>` : '');
      el.setAttribute('aria-label', def.label ? tr(def.label) : def.id);
    }
  }

  /** Shows the buttons that fit the situation. Cheap to call every frame: it only touches what changed. */
  show(next: TouchState): void {
    const prev = this.state;
    if ((Object.keys(next) as (keyof TouchState)[]).every((k) => prev[k] === next[k])) return;
    this.state = { ...next };
    if (next.mode === 'off') this.reset();
    this.root.hidden = next.mode === 'off';
    this.root.dataset.mode = next.mode;
    this.root.classList.toggle('mirror', next.mirrored);
    for (const [def, el] of this.els) {
      const visible = def.modes.includes(next.mode) && (def.when?.(next) ?? true);
      el.hidden = !visible;
      if (!visible) this.drop(def);
    }
    const walking = next.mode !== 'scene';
    this.stick.hidden = !walking;
    if (!walking) this.releaseStick();
    if (prev.mirrored !== next.mirrored || prev.mode === 'off') this.home();
  }

  /** The faint resting stick shows newcomers where to put the thumb. */
  private home(): void {
    if ([...this.fingers.values()].some((f) => f.kind === 'stick')) return;
    const win = this.root.ownerDocument.defaultView!;
    const k = Number(this.root.style.getPropertyValue('--k')) || 1;
    this.place(this.state.mirrored ? win.innerWidth - 100 * k : 100 * k, win.innerHeight - 112 * k);
  }
  private place(x: number, y: number): void {
    this.origin.x = x; this.origin.y = y;
    this.stick.style.left = `${x}px`; this.stick.style.top = `${y}px`;
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'mouse') return;
    this.hooks.used('touch');
    e.preventDefault();
    if (this.state.mode === 'off') return;
    const def = this.defAt(e.target);
    let finger: Finger;
    if (def) {
      finger = { kind: 'button', def, x: e.clientX, y: e.clientY };
      this.press(def, e.pointerId);
    } else {
      const w = this.root.ownerDocument.defaultView!.innerWidth;
      const moveSide = this.state.mirrored ? e.clientX > w * 0.55 : e.clientX < w * 0.45;
      const free = ![...this.fingers.values()].some((f) => f.kind === 'stick');
      finger = { kind: moveSide && free && this.state.mode !== 'scene' ? 'stick' : 'look', x: e.clientX, y: e.clientY };
      if (finger.kind === 'stick') { this.place(e.clientX, e.clientY); this.stick.classList.remove('idle'); }
    }
    this.fingers.set(e.pointerId, finger);
    // Capture keeps the finger ours when it slides off. Synthetic events cannot be captured.
    try { (e.target as Element).setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  }

  private move(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    if (f.kind === 'stick') this.steer(e.clientX, e.clientY);
    else if (f.kind === 'look' || f.def?.looks) this.hooks.look(dx, dy);
    else if (f.def?.pedal) this.slide(f, e.pointerId, e.clientX, e.clientY);
  }

  private steer(px: number, py: number): void {
    const R = RADIUS * (Number(this.root.style.getPropertyValue('--k')) || 1);
    let dx = px - this.origin.x, dy = py - this.origin.y;
    let len = Math.hypot(dx, dy);
    // The base follows a thumb that wanders far, so turning back answers at once.
    if (len > R * 1.7) {
      const extra = (len - R * 1.7) / len;
      this.place(this.origin.x + dx * extra, this.origin.y + dy * extra);
      dx = px - this.origin.x; dy = py - this.origin.y; len = R * 1.7;
    }
    const s = len > R ? R / len : 1;
    this.x = (dx * s) / R; this.y = -(dy * s) / R;
    this.knob.style.transform = `translate(${dx * s}px, ${dy * s}px)`;
    // Pushing past the rim sprints.
    const over = len > R * 1.32 && this.state.mode === 'foot';
    this.stick.classList.toggle('over', over);
    if (over) this.hooks.actions.press('sprint', 'touch:rim'); else this.hooks.actions.release('sprint', 'touch:rim');
  }

  /** A thumb may roll from one pedal to the other without lifting. */
  private slide(f: Finger, id: number, x: number, y: number): void {
    const under = this.defAt(this.root.ownerDocument.elementFromPoint(x, y));
    if (!under?.pedal || under === f.def) return;
    this.release(f.def!, id);
    f.def = under;
    this.press(under, id);
  }

  private defAt(target: EventTarget | null): Def | undefined {
    const id = (target as Element | null)?.closest?.('.tc-b')?.getAttribute('data-id');
    return id ? BUTTONS.find((d) => d.id === id) : undefined;
  }

  private press(def: Def, pointer: number): void {
    const el = this.els.get(def)!;
    this.root.ownerDocument.defaultView?.navigator.vibrate?.(8);
    if (def.toggle) {
      if (this.toggled.delete(def)) { this.hooks.actions.release(def.action!, `touch:${def.id}`); el.classList.remove('on'); }
      else { this.toggled.add(def); this.hooks.actions.press(def.action!, `touch:${def.id}`); el.classList.add('on'); }
      return;
    }
    el.classList.add('on');
    if (def.pedal) this.pedals[def.pedal] = 1;
    if (def.action) this.hooks.actions.press(def.action, `touch:${pointer}`);
  }
  private release(def: Def, pointer: number): void {
    if (def.toggle) return;
    if (def.action) this.hooks.actions.release(def.action, `touch:${pointer}`);
    if ([...this.fingers].some(([id, f]) => id !== pointer && f.def === def)) return;
    this.els.get(def)!.classList.remove('on');
    if (def.pedal) this.pedals[def.pedal] = 0;
  }
  /** A button that disappears lets go of whatever it held. */
  private drop(def: Def): void {
    for (const [id, f] of this.fingers) if (f.def === def) { this.release(def, id); this.fingers.delete(id); }
    if (this.toggled.delete(def)) this.hooks.actions.release(def.action!, `touch:${def.id}`);
    this.els.get(def)!.classList.remove('on');
  }

  private up(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.kind === 'stick') this.releaseStick();
    else if (f.def) this.release(f.def, e.pointerId);
  }
  private releaseStick(): void {
    for (const [id, f] of this.fingers) if (f.kind === 'stick') this.fingers.delete(id);
    this.x = this.y = 0;
    this.knob.style.transform = '';
    this.stick.classList.remove('over');
    this.stick.classList.add('idle');
    this.hooks.actions.release('sprint', 'touch:rim');
    // A tapped-on sprint ends when you stop walking.
    const sprint = BUTTONS.find((d) => d.id === 'sprint')!;
    if (this.toggled.has(sprint)) this.drop(sprint);
    this.home();
  }

  reset(): void {
    this.fingers.clear();
    this.toggled.clear();
    this.x = this.y = 0;
    this.pedals.gas = this.pedals.brake = this.pedals.up = this.pedals.down = 0;
    for (const el of this.els.values()) el.classList.remove('on');
    this.knob.style.transform = '';
    this.stick.classList.remove('over');
    this.stick.classList.add('idle');
    this.hooks.actions.releaseAll('touch:');
  }
  dispose(): void {
    this.reset();
    this.offs.forEach((off) => off());
    this.root.remove();
  }
}
