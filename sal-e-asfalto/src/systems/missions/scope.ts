/** Undo list of one mission run. Whatever gets opened is closed exactly once, newest first. */
export class Scope {
  private undo: Array<() => void> = [];
  private shut = false;
  constructor(private readonly report: (err: unknown) => void) {}

  get closed(): boolean { return this.shut; }

  /** Returns a function that undoes this one thing now. After close() the undo runs at once, so late calls never leak. */
  add(undo: () => void): () => void {
    let live = true;
    const once = (): void => {
      if (!live) return;
      live = false;
      const i = this.undo.lastIndexOf(once);
      if (i >= 0) this.undo.splice(i, 1);
      try { undo(); } catch (err) { this.report(err); }
    };
    if (this.shut) once(); else this.undo.push(once);
    return once;
  }

  close(): void {
    this.shut = true;
    while (this.undo.length) this.undo[this.undo.length - 1]();
  }
}
