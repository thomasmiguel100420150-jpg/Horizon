/** The radio: stations in vehicles, the mission score anywhere. */
import { ORDER, radioStations, type GameContext, type GameSystem, type RadioService, type RadioStationDef } from '../../contracts';
import { Rng } from '../../core/rng';
import { LOOP, compose, type Tune } from './composer';
import { Deck, locate, sample } from './deck';
import { INSTRUMENTS, type InstId } from './instruments';
import { MOODS, STATIONS, type Station } from './stations';

radioStations.add(...STATIONS.map((s) => s.def));

const BAND = Object.keys(INSTRUMENTS) as InstId[];
/** Stations play softly enough to drive over; the score is allowed a little more. */
const LEVEL = { station: 0.7, score: 0.8 };
const tunesOf = new Map<string, readonly Tune[]>();
const tunes = (key: string, write: () => Tune[]): readonly Tune[] => {
  let found = tunesOf.get(key);
  if (!found) tunesOf.set(key, (found = write()));
  return found;
};
const stationTunes = (s: Station): readonly Tune[] => tunes(`station:${s.def.id}`, () => s.songs.map((song) => compose(song.title, song.style)));
const moodTunes = (mood: string): readonly Tune[] => tunes(`mood:${mood}`, () => [compose(`mood:${mood}`, MOODS[mood], LOOP)]);

class Radio implements RadioService {
  readonly stations: RadioStationDef[] = STATIONS.map((s) => s.def);
  private tuned: Station | null = STATIONS.find((s) => s.def.id === 'onda')!;
  private mood: string | null = null;
  /** Unpaused seconds since the game began: every station plays on whether or not you listen. */
  private onAir = 0;
  private deck: Deck | null = null;
  private deckKey: string | null = null;
  private readonly old: { deck: Deck; until: number }[] = [];
  private aboard = false;
  private announceIn = 0;
  private talkIn = 0;
  private talkRest = 0;
  private frames = 0;
  private warmed = 0;
  private readonly rng: Rng;

  constructor(private readonly ctx: GameContext) { this.rng = ctx.rng.fork('radio'); }

  get station(): RadioStationDef | null { return this.tuned?.def ?? null; }

  get nowPlaying(): { title: string; artist: string } | null {
    if (this.mood || !this.tuned || !this.aboard) return null;
    const { title, artist } = this.tuned.songs[locate(stationTunes(this.tuned), this.onAir).index];
    return { title, artist };
  }

  tune(id: string | null): void {
    const next = id === null ? null : STATIONS.find((s) => s.def.id === id);
    if (next === undefined || next === this.tuned) return;
    this.tuned = next;
    this.ctx.events.emit('radio:changed', { station: next?.def.id ?? null });
    this.talkIn = next?.say ? 2.5 : 0;
    if (!this.aboard) return;
    this.ctx.tryGet('audio')?.play('radio_static');
    // Flicking through the dial announces only where you stop.
    this.announceIn = 0.35;
  }

  next(dir: 1 | -1 = 1): void {
    const n = STATIONS.length + 1;
    const at = this.tuned ? STATIONS.indexOf(this.tuned) + 1 : 0;
    const to = (at + dir + n) % n;
    this.tune(to ? STATIONS[to - 1].def.id : null);
  }

  score(mood: string | null): void {
    this.mood = mood === null ? null : mood in MOODS ? mood : 'calm';
  }

  update(dt: number): void {
    const { ctx } = this, paused = ctx.clock.paused;
    if (!paused) this.onAir += dt;
    const car = ctx.tryGet('player')?.vehicle;
    const aboard = !!car && car.spec.class !== 'bicycle' && !car.wrecked;
    if (aboard && !this.aboard && this.tuned) {
      this.announceIn = 0.8;
      this.talkIn = this.tuned.say ? 5 : 0;
    }
    this.aboard = aboard;

    const input = ctx.tryGet('input');
    if (aboard && !paused && input && !ctx.tryGet('ui')?.menuOpen) {
      if (input.tapped('radio_next')) this.next(1);
      else if (input.tapped('radio_prev')) this.next(-1);
    }

    this.spin();
    if (paused) return;
    // One instrument now and then, so that the first ride does not stutter.
    const ac = ctx.tryGet('audio')?.context;
    if (ac && this.warmed < BAND.length && ++this.frames % 4 === 0) sample(ac, BAND[this.warmed++]);
    if (this.announceIn > 0 && (this.announceIn -= dt) <= 0) this.announce();
    this.chatter(dt);
  }

  /** Keeps the right record on the deck. */
  private spin(): void {
    const audio = this.ctx.tryGet('audio'), ac = audio?.context ?? null, into = audio?.bus('music') ?? null;
    const want = this.mood ? `mood:${this.mood}` : this.aboard && this.tuned ? `station:${this.tuned.def.id}` : null;
    if (want !== this.deckKey) {
      if (this.deck) this.old.push({ deck: this.deck, until: this.deck.stop() });
      this.deck = null;
      this.deckKey = null;
    }
    if (want && ac && into && !this.deck) {
      this.deck = this.mood
        ? new Deck(ac, into, moodTunes(this.mood), 0, LEVEL.score)
        : new Deck(ac, into, stationTunes(this.tuned!), this.onAir, LEVEL.station, () => { if (this.tuned?.say) this.talkIn = 1.5; });
      this.deckKey = want;
    }
    this.deck?.update();
    while (this.old.length && ac && this.old[0].until <= ac.currentTime) this.old.shift()!.deck.dispose();
  }

  /** The host has something to say now and then. */
  private chatter(dt: number): void {
    this.talkRest -= dt;
    if (this.talkIn <= 0 || (this.talkIn -= dt) > 0) return;
    const s = this.tuned;
    if (!s?.say || !this.aboard || this.mood || this.talkRest > 0) return;
    this.talkRest = 25;
    this.ctx.tryGet('audio')?.babble(s.def.host ?? 'radio', s.say[this.rng.int(0, s.say.length - 1)], { volume: 0.8 });
  }

  private announce(): void {
    const s = this.tuned?.def, song = this.nowPlaying;
    const text = !s ? { pt: 'Rádio desligado', en: 'Radio off' } : null;
    const line = s ? `${s.name} · ${s.freq}${song ? ` ♪ ${song.title}, ${song.artist}` : ''}` : '';
    this.ctx.tryGet('ui')?.toast(text ?? { pt: line, en: line }, { seconds: s ? 2.8 : 1.6 });
  }

  dispose(): void {
    if (this.deck) {
      this.deck.stop();
      this.deck.dispose();
    }
    for (const o of this.old) o.deck.dispose();
    this.old.length = 0;
    this.deck = null;
    this.deckKey = null;
  }
}

const running = new WeakMap<GameContext, Radio>();
const radio: GameSystem = {
  id: 'radio',
  order: ORDER.AUDIO + 5,
  provides: ['radio'],
  uses: ['audio', 'input', 'player', 'ui'],
  init(ctx) {
    const it = new Radio(ctx);
    running.set(ctx, it);
    ctx.provide('radio', it);
  },
  lateUpdate(ctx) { running.get(ctx)?.update(ctx.clock.realDt); },
  dispose(ctx) {
    running.get(ctx)?.dispose();
    running.delete(ctx);
  },
};

export default radio;
