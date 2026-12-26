/** Which one-shot sounds are playing. When full, the weakest makes way, or the newcomer is dropped. */
export interface Voice {
  id: string;
  /** Loudness times importance. */
  score: number;
  /** Audio time when it has finished by itself. */
  ends: number;
  stop(): void;
}

export class VoicePool {
  private list: Voice[] = [];
  constructor(readonly limit: number) {}

  get size(): number { return this.list.length; }

  count(id: string): number {
    let n = 0;
    for (const v of this.list) if (v.id === id) n++;
    return n;
  }

  /** Makes room for a voice. `cap` limits copies of the same sound. */
  admit(id: string, score: number, cap = this.limit): boolean {
    let same = 0, weak: Voice | undefined, weakSame: Voice | undefined;
    for (const v of this.list) {
      if (!weak || v.score < weak.score) weak = v;
      if (v.id !== id) continue;
      same++;
      if (!weakSame || v.score < weakSame.score) weakSame = v;
    }
    const crowded = same >= cap, full = this.list.length >= this.limit;
    if (!crowded && !full) return true;
    const victim = crowded ? weakSame : weak;
    if (!victim || score < victim.score) return false;
    this.remove(victim);
    victim.stop();
    return true;
  }

  add(v: Voice): void { this.list.push(v); }
  remove(v: Voice): void {
    const i = this.list.indexOf(v);
    if (i >= 0) this.list.splice(i, 1);
  }
  /** Forgets voices that have ended, in case the browser never told us. */
  prune(now: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].ends <= now) this.list.splice(i, 1);
  }
  clear(): void {
    for (const v of this.list) v.stop();
    this.list.length = 0;
  }
}
