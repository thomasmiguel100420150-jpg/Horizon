import type { GameContext } from '../../contracts';
import { formatMoney, tr } from '../../core/i18n';
import { clamp, clamp01, damp, KMH } from '../../core/math';
import type { MapRuntime } from './map-service';
import { Minimap } from './minimap';

const MPH = 2.23694;
/** Metres the compass shows, on foot and at the wheel. */
const FOOT_REACH = 95, CAR_REACH = 150, FAST_REACH = 2.6;
const DISTRICT_SECONDS = 4, DELTA_SECONDS = 2.2, STREET_EVERY = 0.4, MAP_EVERY = 1 / 30;

const icon = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const bar = (kind: string, d: string): string => `<div class="sa-bar ${kind}">${icon(d)}<i><b></b></i></div>`;
const ticks = Array.from({ length: 9 }, (_, i) => `<path d="M60 20v${i % 2 ? 5 : 9}" transform="rotate(${-90 + i * 22.5} 60 70)"/>`).join('');
const GAUGE = `<svg viewBox="0 0 120 80" aria-hidden="true"><path class="face" d="M5 72a55 55 0 0 1 110 0z"/><path class="brass" d="M12 72a48 48 0 0 1 96 0"/>
<g class="ticks">${ticks}</g><path class="needle" d="M57 70 60 19l3 51z"/><rect x="38" y="52" width="44" height="26" rx="4"/><text x="60" y="72"></text></svg><small></small>`;

const HTML = `
<div class="sa-vitals">
 ${bar('hp', 'M12 20S3.5 14.5 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.500 2c0 5.500-8.500 11-8.500 11z')}
 ${bar('armor', 'M12 3l8 3v6c0 4.500-3.500 7.500-8 9-4.500-1.500-8-4.500-8-9V6z')}
 ${bar('wind', 'M13 3 5 13.500h5L9 21l8-10.500h-5z')}
</div>
<div class="sa-place"><p></p><p></p></div>
<div class="sa-wallet"><p class="sa-cash"></p><p class="sa-delta"></p><div class="sa-heat"><u></u><u></u><u></u><u></u><u></u><i><b></b></i></div></div>
<div class="sa-speed">${GAUGE}</div>
<div class="sa-cross"><i></i><i></i><i></i><i></i></div>`;

const write = (el: Element, text: string): void => { if (el.textContent !== text) el.textContent = text; };
const style = (el: HTMLElement, key: 'width' | 'transform', value: string): void => { if (el.style[key] !== value) el.style[key] = value; };

/** The always-on instruments. Reads services each frame and touches the page only when something changed. */
export class HudView {
  readonly el = document.createElement('div');
  private map = new Minimap();
  private cash: number | null = null;
  private deltaLeft = 0;
  private districtLeft = 0;
  private streetAge = STREET_EVERY;
  private mapAge = MAP_EVERY;
  private reach = FOOT_REACH;
  private off: () => void;

  constructor(private ctx: GameContext, private service: MapRuntime, layer: HTMLElement) {
    this.el.className = 'sa-hud';
    this.el.innerHTML = HTML;
    this.el.prepend(this.map.el);
    layer.appendChild(this.el);
    this.off = ctx.events.on('district:entered', ({ district }) => {
      write(this.q('.sa-place p'), tr(district.name));
      this.districtLeft = DISTRICT_SECONDS;
    });
  }

  private q(selector: string): HTMLElement { return this.el.querySelector(selector) as HTMLElement; }

  update(dt: number): void {
    const prefs = this.ctx.tryGet('settings')?.data, flow = this.ctx.flow.state;
    const mode = prefs?.hud ?? 'full';
    const shown = mode !== 'off' && (flow === 'playing' || flow === 'paused');
    this.el.hidden = !shown;
    if (!shown) return;
    this.el.classList.toggle('minimal', mode === 'minimal');

    const player = this.ctx.tryGet('player'), who = player?.character, car = player?.vehicle ?? null;
    this.q('.sa-vitals').hidden = !who;
    if (who) {
      const health = clamp01(who.health / (who.maxHealth || 1));
      this.fill('.hp', health);
      this.q('.hp').classList.toggle('low', health < 0.3);
      this.fill('.armor', clamp01(who.armor / 100), who.armor > 0);
      this.fill('.wind', clamp01(who.stamina), who.stamina < 0.99);
    }
    this.wallet(dt);
    this.heat();
    this.place(dt);
    this.speed(car ? Math.abs(car.speed) : null, car?.spec.topSpeed ?? 40, prefs?.units ?? 'kmh');

    const cross = this.q('.sa-cross');
    cross.hidden = !who?.aiming || !!car;
    if (!cross.hidden) cross.style.setProperty('--gap', `${5 + (this.ctx.tryGet('combat')?.bloom ?? 0) * 18}px`);

    const real = this.ctx.clock.realDt;
    const speed = car ? Math.abs(car.speed) : 0;
    this.reach = damp(this.reach, car ? CAR_REACH + speed * FAST_REACH : FOOT_REACH, 2, real);
    if ((this.mapAge += real) >= MAP_EVERY && mode === 'full') {
      this.mapAge = 0;
      const heading = car?.heading ?? who?.heading ?? 0;
      this.map.draw(this.service, this.service.chart(), this.service.here(), this.ctx.tryGet('camera')?.yaw ?? heading, heading, this.reach);
    }
  }

  private fill(selector: string, value: number, show = true): void {
    const row = this.q(selector);
    row.hidden = !show;
    style(row.querySelector('b')!, 'width', `${Math.round(value * 100)}%`);
  }

  private wallet(dt: number): void {
    const economy = this.ctx.tryGet('economy'), cash = this.q('.sa-cash'), delta = this.q('.sa-delta');
    cash.hidden = !economy;
    if (economy && economy.cash !== this.cash) {
      if (this.cash !== null) {
        const change = economy.cash - this.cash;
        write(delta, `${change > 0 ? '+' : ''}${formatMoney(change)}`);
        delta.classList.toggle('less', change < 0);
        this.deltaLeft = DELTA_SECONDS;
      }
      this.cash = economy.cash;
      write(cash, formatMoney(economy.cash));
    }
    if (this.deltaLeft > 0) this.deltaLeft -= dt;
    delta.hidden = this.deltaLeft <= 0;
  }

  /** Five siren lamps: flashing while the police see you, blinking slowly while they lose you. */
  private heat(): void {
    const heat = this.ctx.tryGet('heat'), box = this.q('.sa-heat');
    box.hidden = !heat || heat.level <= 0;
    if (!heat || box.hidden) return;
    box.querySelectorAll('u').forEach((lamp, i) => lamp.classList.toggle('on', i < heat.level));
    box.classList.toggle('seen', heat.seen);
    box.classList.toggle('losing', !heat.seen && heat.cooling > 0);
    box.setAttribute('aria-label', `${tr({ pt: 'Calor', en: 'Heat' })} ${heat.level}/5`);
    const cooling = box.querySelector('i')!;
    cooling.hidden = heat.seen || heat.cooling <= 0;
    style(cooling.querySelector('b')!, 'width', `${Math.round(clamp01(heat.cooling) * 100)}%`);
  }

  private place(dt: number): void {
    const [district, street] = this.el.querySelectorAll<HTMLElement>('.sa-place p');
    if (this.districtLeft > 0) this.districtLeft -= dt;
    district.hidden = this.districtLeft <= 0;
    const car = this.ctx.tryGet('player')?.vehicle;
    street.hidden = !car || !street.textContent;
    if ((this.streetAge += dt) < STREET_EVERY) return;
    this.streetAge = 0;
    const hit = car ? this.ctx.tryGet('world')?.graph.nearest(car.position, 30, (e) => e.kind !== 'runway') : null;
    write(street, hit?.edge.name ?? '');
  }

  private speed(metres: number | null, top: number, units: 'kmh' | 'mph'): void {
    const gauge = this.q('.sa-speed');
    gauge.hidden = metres === null;
    if (metres === null) return;
    const k = units === 'mph' ? MPH : KMH;
    write(gauge.querySelector('text')!, String(Math.round(metres * k)));
    write(gauge.querySelector('small')!, units === 'mph' ? 'mph' : 'km/h');
    const angle = Math.round(clamp(metres / (top * 1.08), 0, 1) * 180) - 90;
    const needle = gauge.querySelector('.needle')!, turn = `rotate(${angle} 60 70)`;
    if (needle.getAttribute('transform') !== turn) needle.setAttribute('transform', turn);
  }

  dispose(): void {
    this.off();
    this.map.dispose();
    this.el.remove();
  }
}
