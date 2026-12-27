import type { GameEvents } from '../contracts/events';

type Handler<P> = (payload: P) => void;

/** Synchronous typed event bus. A handler that throws is logged and never stops the others. */
export class EventBus {
  private map = new Map<string, Set<Handler<never>>>();
  onError: (err: unknown, where: string) => void = (e, w) => console.error(w, e);
  on<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>): () => void {
    let set = this.map.get(type);
    if (!set) this.map.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set.delete(fn as Handler<never>);
  }
  once<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>): () => void {
    const off = this.on(type, (p) => { off(); fn(p); });
    return off;
  }
  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    const set = this.map.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try { (fn as Handler<GameEvents[K]>)(payload); } catch (err) { this.onError(err, `event ${type}`); }
    }
  }
}
