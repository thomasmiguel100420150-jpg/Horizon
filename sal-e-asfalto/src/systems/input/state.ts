import type { ActionId } from '../../contracts';

/**
 * Who holds what. Every holder has a token ('key:KeyE', 'pad:0', 'touch:3'), so two keys on one action
 * never let go of each other. Edges are queued, so a tap shorter than a frame is never lost.
 */
export class Actions {
  private holders = new Map<ActionId, Set<string>>();
  private nextDown = new Set<ActionId>();
  private nextUp = new Set<ActionId>();
  private nextTap = new Set<ActionId>();
  private stepDown = new Set<ActionId>();
  private stepUp = new Set<ActionId>();
  private frameTap = new Set<ActionId>();

  press(id: ActionId, by: string): void {
    let set = this.holders.get(id);
    if (!set) this.holders.set(id, (set = new Set()));
    if (!set.size) { this.nextDown.add(id); this.nextTap.add(id); }
    set.add(by);
  }
  release(id: ActionId, by: string): void {
    const set = this.holders.get(id);
    if (set?.delete(by) && !set.size) this.nextUp.add(id);
  }
  /** One press and release at once: wheel notches, system gestures. */
  tap(id: ActionId, by: string): void { this.press(id, by); this.release(id, by); }
  /** Lets go of everything held by tokens that start with `prefix` ('' = all). */
  releaseAll(prefix = ''): void {
    for (const [id, set] of this.holders) for (const by of set) if (by.startsWith(prefix)) this.release(id, by);
  }

  down(id: ActionId): boolean { return (this.holders.get(id)?.size ?? 0) > 0; }
  pressed(id: ActionId): boolean { return this.stepDown.has(id); }
  released(id: ActionId): boolean { return this.stepUp.has(id); }
  tapped(id: ActionId): boolean { return this.frameTap.has(id); }

  /** Start of a fixed step: what arrived since the last one becomes visible, exactly once. */
  beginStep(): void {
    [this.stepDown, this.nextDown] = [this.nextDown, this.stepDown];
    [this.stepUp, this.nextUp] = [this.nextUp, this.stepUp];
    this.nextDown.clear(); this.nextUp.clear();
  }
  /** Start of a rendered frame. */
  beginFrame(): void {
    [this.frameTap, this.nextTap] = [this.nextTap, this.frameTap];
    this.nextTap.clear();
  }
  /** While the game is paused nothing may queue up for the first step afterwards. */
  dropSteps(): void { this.nextDown.clear(); this.nextUp.clear(); this.stepDown.clear(); this.stepUp.clear(); }
}
