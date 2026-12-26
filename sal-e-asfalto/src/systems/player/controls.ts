import type { Character, GameContext, Vehicle, VehicleControls } from '../../contracts';
import type { Buttons } from './buttons';
import { SteerFilter } from './steering';

const LIGHTS: Vehicle['lights'][] = ['auto', 'on', 'high', 'off'];

/** Turns the player's input into what the body wants to do, on foot or at the wheel. */
export class Controls {
  private steer = new SteerFilter();
  private crouch = false;
  /** Movement held when a door was opened must not call off getting in. */
  private holdBoarding = false;

  constructor(private ctx: GameContext, private buttons: Buttons) {}

  /** Call when getting into a vehicle starts. */
  boarding(): void { this.holdBoarding = true; }

  walk(c: Character): void {
    const input = this.ctx.tryGet('input'), camera = this.ctx.tryGet('camera');
    if (!input) return;
    const x = input.axis('move_x'), y = input.axis('move_y');
    const tilt = Math.min(1, Math.hypot(x, y));
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    const forward = camera?.forward, right = camera?.right;
    let moveX = ((right?.x ?? -1) * x + (forward?.x ?? 0) * y) * scale;
    let moveZ = ((right?.z ?? 0) * x + (forward?.z ?? 1) * y) * scale;
    if (c.state === 'entering') {
      // Only a fresh push of the stick means "never mind".
      if (tilt < 0.2) this.holdBoarding = false;
      if (this.holdBoarding || tilt < 0.6) moveX = moveZ = 0;
    } else this.holdBoarding = false;

    const sprint = this.buttons.down('sprint');
    const pace = input.down('walk') || tilt < 0.55 ? 0 : sprint ? 2 : 1;
    const jump = this.buttons.pressed('jump');
    let stoodUp = false;
    if (this.buttons.pressed('crouch')) this.crouch = !this.crouch;
    else if (this.crouch && (jump || (pace === 2 && tilt > 0.5))) { this.crouch = false; stoodUp = true; }

    const i = c.intent;
    i.moveX = moveX; i.moveZ = moveZ; i.pace = pace;
    i.jump = jump && !stoodUp && !this.crouch;
    i.crouch = this.crouch;
    i.aim = this.buttons.down('aim');
    i.fire = this.buttons.down('fire');
    // Bare hands: the attack button is a punch.
    i.melee = this.buttons.pressed('melee') || (c.weapon === 'fists' && this.buttons.pressed('fire'));
    i.reload = this.buttons.pressed('reload');
    if (i.aim || i.fire) {
      const a = camera?.aim;
      i.lookX = a?.x ?? Math.sin(c.heading); i.lookY = a?.y ?? 0; i.lookZ = a?.z ?? Math.cos(c.heading);
    }
  }

  drive(v: Vehicle, dt: number): void {
    const input = this.ctx.tryGet('input');
    if (!input) return;
    const sim = v.spec.sim, c: VehicleControls = v.controls, heli = sim === 'heli';
    const assist = this.ctx.tryGet('settings')?.data.driveAssist ?? 0.5;
    c.throttle = heli ? 0 : input.axis('throttle');
    c.brake = 0;
    c.steer = this.steer.step(input.axis('steer'), input.device, sim, v.speed, assist, dt);
    c.handbrake = this.buttons.down('handbrake') && !heli ? 1 : 0;
    c.horn = this.buttons.down('horn');
    c.pitch = sim === 'bike' || heli ? input.axis('pitch') : 0;
    c.roll = heli ? input.axis('roll') : 0;
    c.lift = heli ? input.axis('lift') : 0;
    if (this.buttons.pressed('lights')) v.lights = LIGHTS[(LIGHTS.indexOf(v.lights) + 1) % LIGHTS.length];
    if (this.buttons.pressed('siren') && v.spec.siren) v.siren = !v.siren;
  }

  /** Lets go of everything: control was taken away or moved to someone else. */
  release(c: Character): void {
    const i = c.intent;
    i.moveX = i.moveZ = 0;
    i.jump = i.melee = i.reload = i.crouch = i.aim = i.fire = false;
    this.crouch = this.holdBoarding = false;
    this.steer.reset();
    const v = c.vehicle;
    if (!v || v.driver !== c) return;
    const moving = Math.abs(v.speed) > 0.5, k = v.controls;
    k.throttle = k.steer = k.pitch = k.roll = k.lift = 0;
    k.brake = moving ? 1 : 0;
    k.handbrake = moving ? 0 : 1;
    k.horn = false;
  }
}
