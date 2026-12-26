import type { ActionId, AxisId, GameContext, InputContext, InputService } from '../../contracts';
import { clamp } from '../../core/math';
import { glyphFor, keyAxis } from './bindings';
import type { Device, DeviceHooks } from './devices';
import { Pad, type PadLike } from './gamepad';
import { Keyboard } from './keyboard';
import { Mouse } from './mouse';
import { Actions } from './state';
import { Touch, type TouchMode, type TouchState } from './touch';
import { TOUCH_CSS } from './touch-style';

/** Radians per pixel of mouse and thumb, and per second of a fully tilted right stick. */
const MOUSE_LOOK = 0.0022, TOUCH_LOOK = { x: 0.0062, y: 0.0048 }, STICK_LOOK = { x: 3.1, y: 2.1 };
const NEAR_EVERY = 0.15;

const larger = (a: number, b: number): number => (Math.abs(b) > Math.abs(a) ? b : a);
const curve = (v: number): number => Math.sign(v) * Math.abs(v) ** 1.6;
/** Bike lean needs a clear push, so that plain steering does not pop wheelies. */
const lean = (v: number): number => (Math.abs(v) < 0.5 ? 0 : (v - Math.sign(v) * 0.5) * 2);

export class InputRuntime implements InputService {
  device: Device = 'keyboard';
  context: InputContext = 'foot';
  readonly look = { x: 0, y: 0 };
  private actions = new Actions();
  private hooks: DeviceHooks;
  private pad = new Pad();
  private keyboard: Keyboard | null = null;
  private mouse: Mouse | null = null;
  private touch: Touch | null = null;
  private drag = { x: 0, y: 0 };
  private fakeAxes: Partial<Record<AxisId, number>> = {};
  private faked: ActionId[] = [];
  private fakeLook = { x: 0, y: 0 };
  private near = { at: -1, vehicle: false };
  private touchState: TouchState = { mode: 'off', nearVehicle: false, interact: false, armed: false, weapons: false, siren: false, swap: false, mirrored: false };
  private offs: Array<() => void> = [];

  constructor(private ctx: GameContext) {
    this.hooks = { actions: this.actions, context: () => this.context, used: (d) => { this.device = d; } };
  }

  /** Browser devices. Headless games are driven by fake() alone. */
  attach(): void {
    if (this.ctx.headless || typeof window === 'undefined') return;
    if (window.matchMedia?.('(pointer: coarse)').matches) this.device = 'touch';
    this.keyboard = new Keyboard(window, this.hooks);
    const canvas = this.canvas();
    if (canvas) this.mouse = new Mouse(canvas, document, { ...this.hooks, playing: () => this.playing() });
    const lost = (): void => this.releaseDevices();
    const hidden = (): void => { if (document.hidden) this.releaseDevices(); };
    window.addEventListener('blur', lost);
    document.addEventListener('visibilitychange', hidden);
    this.offs.push(() => window.removeEventListener('blur', lost), () => document.removeEventListener('visibilitychange', hidden));
  }
  /** Thumb controls live in the UI's touch layer when there is a UI. */
  attachTouch(): void {
    if (this.ctx.headless || typeof document === 'undefined') return;
    const ui = this.ctx.tryGet('ui');
    const layer = ui?.layer('touch') ?? document.getElementById('ui');
    const canvas = this.canvas();
    if (!layer || !canvas) return;
    if (ui) ui.css('input-touch', TOUCH_CSS);
    else {
      const style = document.head.appendChild(document.createElement('style'));
      style.textContent = TOUCH_CSS;
      this.offs.push(() => style.remove());
    }
    this.touch = new Touch(layer, canvas, { ...this.hooks, look: (dx, dy) => { this.drag.x += dx; this.drag.y += dy; } });
  }
  private canvas(): HTMLElement | null { return this.ctx.tryGet('render')?.renderer?.domElement ?? document.getElementById('view'); }
  private playing(): boolean { return this.ctx.flow.state === 'playing' && this.context !== 'menu' && !this.ctx.tryGet('ui')?.menuOpen; }

  // ───── service
  axis(id: AxisId): number {
    const fake = this.fakeAxes[id];
    if (fake !== undefined) return clamp(fake, -1, 1);
    let v = this.keyboard ? keyAxis(this.keyboard.held, id, this.context) : 0;
    v = larger(v, this.padAxis(id));
    return larger(v, this.touchAxis(id));
  }
  private padAxis(id: AxisId): number {
    const p = this.pad, heli = this.context === 'heli';
    switch (id) {
      case 'move_x': case 'roll': return p.lx;
      case 'move_y': return -p.ly;
      case 'throttle': case 'lift': return p.rt - p.lt;
      case 'steer': return heli ? p.rb - p.lb : p.lx;
      case 'pitch': return heli ? -p.ly : lean(-p.ly);
    }
  }
  private touchAxis(id: AxisId): number {
    const t = this.touch;
    if (!t) return 0;
    switch (id) {
      case 'move_x': case 'steer': case 'roll': return t.x;
      case 'move_y': return t.y;
      case 'throttle': return t.pedals.gas - t.pedals.brake;
      case 'lift': return t.pedals.up - t.pedals.down;
      case 'pitch': return this.context === 'heli' ? t.y : lean(t.y);
    }
  }
  down(id: ActionId): boolean { return this.actions.down(id); }
  pressed(id: ActionId): boolean { return this.actions.pressed(id); }
  released(id: ActionId): boolean { return this.actions.released(id); }
  tapped(id: ActionId): boolean { return this.actions.tapped(id); }
  glyph(id: ActionId): string { return glyphFor(id, this.device, this.context); }
  rumble(strong: number, weak: number, ms: number): void {
    if (this.ctx.headless || typeof navigator === 'undefined') return;
    if (this.device === 'touch') { if (strong > 0.25) navigator.vibrate?.(Math.min(80, ms)); return; }
    if (this.device !== 'gamepad') return;
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    pad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {});
  }
  fake(state: Parameters<InputService['fake']>[0]): void {
    const down = state?.down ?? [];
    for (const id of this.faked) if (!down.includes(id)) this.actions.release(id, 'fake');
    for (const id of down) this.actions.press(id, 'fake');
    this.faked = [...down];
    this.fakeAxes = { ...state?.axes };
    // A look is a movement, not a held value: it applies to one frame.
    this.fakeLook.x = state?.look?.x ?? 0;
    this.fakeLook.y = state?.look?.y ?? 0;
  }
  capturePointer(on: boolean): void { if (on) this.mouse?.requestLock(); else this.mouse?.exitLock(); }

  // ───── loop
  step(): void {
    this.pollPad();
    this.actions.beginStep();
  }
  frame(): void {
    this.pollPad();
    this.mouse?.tick();
    // Presses made in a paused menu must not reach the game when it resumes.
    if (this.ctx.clock.paused) this.actions.dropSteps();
    this.actions.beginFrame();
    this.readLook();
    const flow = this.ctx.flow.state;
    if (flow === 'paused' || flow === 'title' || this.context === 'menu' || this.ctx.tryGet('ui')?.menuOpen) this.mouse?.exitLock();
    this.showTouch();
  }
  private pollPad(): void {
    if (this.ctx.headless || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    this.pad.poll(this.hooks, navigator.getGamepads() as ReadonlyArray<PadLike | null>);
  }
  private readLook(): void {
    const s = this.ctx.tryGet('settings')?.data;
    const dt = Math.min(0.1, this.ctx.clock.realDt);
    const mouse = MOUSE_LOOK * (s?.sensMouse ?? 1), touch = s?.sensTouch ?? 1, stick = (s?.sensPad ?? 1) * dt;
    const mx = this.mouse?.dx ?? 0, my = this.mouse?.dy ?? 0;
    this.look.x = mx * mouse + this.drag.x * TOUCH_LOOK.x * touch + curve(this.pad.rx) * STICK_LOOK.x * stick + this.fakeLook.x;
    const up = -(my * mouse + this.drag.y * TOUCH_LOOK.y * touch + curve(this.pad.ry) * STICK_LOOK.y * stick) + this.fakeLook.y;
    this.look.y = s?.invertY ? -up : up;
    if (this.mouse) this.mouse.dx = this.mouse.dy = 0;
    this.drag.x = this.drag.y = this.fakeLook.x = this.fakeLook.y = 0;
  }
  private touchMode(): TouchMode {
    if (this.device !== 'touch' || this.ctx.tryGet('ui')?.menuOpen) return 'off';
    if (this.ctx.flow.state === 'cutscene') return 'scene';
    if (this.ctx.flow.state !== 'playing') return 'off';
    switch (this.context) {
      case 'foot': return 'foot';
      case 'vehicle': case 'boat': return 'vehicle';
      case 'heli': return 'heli';
      case 'minigame': return 'minigame';
      default: return 'off';
    }
  }
  private showTouch(): void {
    if (!this.touch) return;
    const t = this.touchState, player = this.ctx.tryGet('player');
    t.mode = this.touchMode();
    const now = this.ctx.clock.realTime;
    if (now - this.near.at > NEAR_EVERY) { this.near.at = now; this.near.vehicle = t.mode === 'foot' && this.vehicleInReach(); }
    t.nearVehicle = this.near.vehicle;
    t.interact = !!this.ctx.tryGet('interact')?.current;
    t.armed = !!player && player.character.weapon !== 'fists';
    t.weapons = !!player && player.character.ammo.size > 0;
    t.siren = !!player?.vehicle?.spec.siren;
    t.swap = !!player?.controllable;
    t.mirrored = this.ctx.tryGet('settings')?.data.touchLayout === 'left';
    this.touch.show(t);
  }
  private vehicleInReach(): boolean {
    const p = this.ctx.tryGet('player')?.position;
    if (!p) return false;
    return !!this.ctx.tryGet('vehicles')?.list().some((v) =>
      !v.wrecked && Math.abs(v.speed) < 8 && Math.hypot(v.position.x - p.x, v.position.z - p.z) < v.spec.size.length / 2 + 2.2);
  }
  private releaseDevices(): void {
    this.keyboard?.reset();
    this.mouse?.reset();
    this.touch?.reset();
    this.pad.reset(this.hooks);
  }
  dispose(): void {
    this.offs.forEach((off) => off());
    this.offs = [];
    this.keyboard?.dispose();
    this.mouse?.dispose();
    this.touch?.dispose();
    this.pad.reset(this.hooks);
  }
}
