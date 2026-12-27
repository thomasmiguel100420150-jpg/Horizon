/** Named list of content definitions. Content modules call `add` at import time. */
export class Registry<T extends { id: string }> {
  private map = new Map<string, T>();
  constructor(readonly name: string) {}
  add(...items: T[]): void {
    for (const it of items) {
      const old = this.map.get(it.id);
      if (old && old !== it) console.warn(`[registry:${this.name}] "${it.id}" registered twice, last one wins`);
      this.map.set(it.id, it);
    }
  }
  tryGet(id: string): T | undefined { return this.map.get(id); }
  get(id: string): T {
    const it = this.map.get(id);
    if (!it) throw new Error(`[registry:${this.name}] unknown id "${id}". Known: ${[...this.map.keys()].slice(0, 40).join(', ')}`);
    return it;
  }
  has(id: string): boolean { return this.map.has(id); }
  all(): T[] { return [...this.map.values()]; }
  ids(): string[] { return [...this.map.keys()]; }
}
