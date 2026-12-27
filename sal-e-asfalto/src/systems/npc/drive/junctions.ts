/** Right of way where there are no lights: one approach at a time, first come first served. */
const PLATOON = 4, FORCE = 9;

interface Box {
  /** Cars inside or cleared to enter, with the road they came from. */
  inside: Map<object, number>;
  since: number;
  /** When another road was first told to wait, or 0. */
  waiting: number;
}

export class Junctions {
  private boxes = new Map<number, Box>();

  take(node: number, edge: number, who: object, now: number): boolean {
    let box = this.boxes.get(node);
    if (!box) this.boxes.set(node, (box = { inside: new Map(), since: 0, waiting: 0 }));
    if (box.inside.has(who)) return true;
    let clash = false;
    for (const from of box.inside.values()) if (from !== edge) clash = true;
    // A queue from one road may follow through, but not for ever once someone else waits.
    const hogging = !clash && box.inside.size > 0 && box.waiting > 0 && now - box.waiting > PLATOON;
    if (clash || hogging) {
      box.waiting ||= now;
      // Nobody may hold a junction for ever: whoever asks after that goes.
      if (now - box.since < FORCE) return false;
      box.inside.clear();
    }
    if (!box.inside.size) {
      box.since = now;
      box.waiting = 0;
    }
    box.inside.set(who, edge);
    return true;
  }

  drop(node: number, who: object): void { this.boxes.get(node)?.inside.delete(who); }
}
