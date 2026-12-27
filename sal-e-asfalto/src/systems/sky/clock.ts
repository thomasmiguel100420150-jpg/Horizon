import * as THREE from 'three';
import type { TimeService } from '../../contracts';
import type { LText } from '../../core/i18n';
import { smoothstep } from '../../core/math';
import { altitudeOf, gameSun, keyDirection } from './astro';

/** Day 0 at half past four, so the first mission starts as the light turns gold. */
const START_HOURS = 16.5;
/** Street lamps burn while the sun is lower than this, in degrees. */
const LAMPS_ALTITUDE = 2.5;
const MONTHS = [
  { pt: 'janeiro', en: 'January', days: 31 }, { pt: 'fevereiro', en: 'February', days: 29 },
  { pt: 'março', en: 'March', days: 31 }, { pt: 'abril', en: 'April', days: 30 },
  { pt: 'maio', en: 'May', days: 31 }, { pt: 'junho', en: 'June', days: 30 },
  { pt: 'julho', en: 'July', days: 31 }, { pt: 'agosto', en: 'August', days: 31 },
  { pt: 'setembro', en: 'September', days: 30 }, { pt: 'outubro', en: 'October', days: 31 },
  { pt: 'novembro', en: 'November', days: 30 }, { pt: 'dezembro', en: 'December', days: 31 },
];
const tmp = new THREE.Vector3();

/** Day 0 is 20 December 1999; 2000 is a leap year. */
const dateOf = (day: number): LText => {
  let date = 20 + day, month = 11, year = 1999;
  while (date > MONTHS[month].days) {
    date -= MONTHS[month].days;
    month = (month + 1) % 12;
    if (month === 0) year++;
  }
  return {
    pt: `${date === 1 ? '1º' : date} de ${MONTHS[month].pt} de ${year}`,
    en: `${date} ${MONTHS[month].en} ${year}`,
  };
};

export class Clock implements TimeService {
  rate = 1;
  blackout = false;
  readonly sunDir = new THREE.Vector3();
  private h = START_HOURS;
  private d = 0;
  private held = false;
  private sunAlt = 0;

  constructor(private readonly onHour: (hour: number, day: number) => void) { this.refresh(); }

  get hours(): number { return this.h; }
  get day(): number { return this.d; }
  /** Degrees; negative once the sun has set. */
  get sunAltitude(): number { return this.sunAlt; }
  get night(): number { return 1 - smoothstep(-7, 4, this.sunAlt); }
  get lampsOn(): boolean { return !this.blackout && this.sunAlt < LAMPS_ALTITUDE; }

  set(hours: number, day?: number): void {
    const before = this.d * 24 + Math.floor(this.h);
    const carried = Math.floor(hours / 24);
    this.h = hours - carried * 24;
    this.d = (day ?? this.d) + carried;
    this.refresh();
    if (this.d * 24 + Math.floor(this.h) !== before) this.onHour(Math.floor(this.h), this.d);
  }
  freeze(on: boolean): void { this.held = on; }
  dateLabel(): LText { return dateOf(this.d); }

  /** Moves the clock by dt simulated seconds, announcing every hour it passes. */
  advance(dt: number): void {
    if (this.held || this.rate <= 0) return;
    let left = (dt * this.rate) / 60;
    for (;;) {
      const next = Math.floor(this.h) + 1;
      if (this.h + left < next) break;
      left -= next - this.h;
      this.h = next % 24;
      if (next === 24) this.d++;
      this.refresh();
      this.onHour(this.h, this.d);
    }
    this.h += left;
    this.refresh();
  }

  private refresh(): void {
    this.sunAlt = altitudeOf(gameSun(this.h, tmp));
    keyDirection(this.d, this.h, this.sunDir);
  }
}
