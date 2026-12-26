import type { GameContext, MissionDef, Poi } from '../../contracts';
import type { LText } from '../../core/i18n';
import { dist2 } from '../../core/math';
import type { MissionEngine } from './engine';
import type { StoryMission } from './types';
import { SAY } from './words';

const PHONES = Array.from({ length: 8 }, (_, i) => `telefone_${i + 1}`);
/** Seconds: how often the offers are reviewed, the wait before a call, the gap between two rings. */
const EVERY = 0.5, FIRST_CALL = 3, NEXT_CALL = 7, RING_EVERY = 3.2;
const CHAPTER = {
  title: { pt: 'FIM DO CAPÍTULO 1', en: 'END OF CHAPTER 1' },
  sub: { pt: 'Dezembro ainda não acabou', en: 'December is not over yet' },
  call: { pt: 'Menina, hoje tem peixe frito no quiosque. Descansa: o resto do plano é coisa grande.', en: 'Fried fish at the kiosk tonight, girl. Rest up: the rest of the plan is a big one.' },
};

interface Offer { spots: Poi[]; at: Poi | null; remove(): void }
const isStory = (d: MissionDef): d is StoryMission => 'call' in d;

/** In free roam: the marks, ringing phones and pager messages that lead to the next mission. */
export class Offers {
  readonly told = new Set<string>();
  private open = new Map<string, Offer>();
  private since = EVERY;
  private callAt = FIRST_CALL;
  private ringAt = 0;

  constructor(private ctx: GameContext, private engine: MissionEngine) {}

  step(dt: number): void {
    if ((this.since += dt) < EVERY) return;
    this.since = 0;
    const idle = !this.engine.active && !this.engine.failure;
    const next = idle ? this.engine.available().filter(isStory) : [];
    for (const [id, offer] of this.open) if (!next.some((d) => d.id === id)) { offer.remove(); this.open.delete(id); }
    const time = this.ctx.clock.time;
    for (const def of next) {
      if (def.call.via !== 'marker' && !this.told.has(def.id)) continue;
      this.show(def);
    }
    const first = next[0];
    if (first && !this.told.has(first.id) && time >= this.callAt) this.call(first);
    if (first?.call.via === 'phone' && this.told.has(first.id) && time >= this.ringAt) this.ring(this.open.get(first.id));
    if (idle && !first && time >= this.callAt) this.chapterEnd();
  }

  private label(title: LText): LText {
    const t = typeof title === 'string' ? { pt: title, en: title } : title;
    return { pt: `${SAY.start.pt}: ${t.pt}`, en: `${SAY.start.en}: ${t.en}` };
  }

  private show(def: StoryMission): void {
    const world = this.ctx.tryGet('world'), map = this.ctx.tryGet('map'), interact = this.ctx.tryGet('interact');
    if (!world) return;
    const phone = def.call.via === 'phone';
    let offer = this.open.get(def.id);
    if (!offer) {
      const spots = phone ? PHONES.map((id) => world.tryPoi(id)).filter((p): p is Poi => !!p) : [world.poi(def.start)];
      const undo = spots.map((poi, i) => interact?.add({
        id: `offer:${def.id}:${i}`, at: poi.pos, radius: phone ? 3 : 5, priority: 2,
        label: phone ? SAY.answer : this.label(def.title), onUse: () => { this.engine.start(def.id); },
      }));
      offer = { spots, at: null, remove: () => { map?.remove(`offer:${def.id}`); undo.forEach((u) => u?.()); } };
      this.open.set(def.id, offer);
    }
    const at = this.nearest(offer.spots);
    if (at && at !== offer.at) {
      offer.at = at;
      map?.set({ id: `offer:${def.id}`, at: at.pos, icon: phone ? 'phone' : 'mission', label: def.title, marker: true, sticky: true, route: true });
    }
  }

  private nearest(spots: Poi[]): Poi | undefined {
    const here = this.ctx.tryGet('player')?.position;
    if (!here || spots.length < 2) return spots[0];
    return spots.reduce((a, b) => (dist2(b.pos, here) < dist2(a.pos, here) ? b : a));
  }

  private call(def: StoryMission): void {
    this.told.add(def.id);
    this.ctx.tryGet('pager')?.message(def.call.from, def.call.text);
  }

  private ring(offer: Offer | undefined): void {
    this.ringAt = this.ctx.clock.time + RING_EVERY;
    if (offer?.at) this.ctx.tryGet('audio')?.play('phone_ring', { at: offer.at.pos, near: 6, far: 60 });
  }

  private chapterEnd(): void {
    const progress = this.ctx.tryGet('progress');
    if (!progress || progress.has('chapter1') || !this.engine.done('m05_racha')) return;
    progress.set('chapter1');
    this.ctx.tryGet('ui')?.banner(CHAPTER.title, CHAPTER.sub, 'good', 6);
    this.ctx.tryGet('pager')?.message('cida', CHAPTER.call);
  }

  completed(): void { this.callAt = this.ctx.clock.time + NEXT_CALL; }

  reset(told: string[]): void {
    for (const offer of this.open.values()) offer.remove();
    this.open.clear();
    this.told.clear();
    for (const id of told) this.told.add(id);
    this.callAt = this.ctx.clock.time + FIRST_CALL;
    this.since = EVERY;
  }
}
