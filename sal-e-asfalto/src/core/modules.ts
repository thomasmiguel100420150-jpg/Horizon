import type { GameSystem, ServiceKey } from '../contracts';

const files = import.meta.glob<{ default?: GameSystem | GameSystem[] }>(['../systems/*/index.ts', '../content/*/index.ts', '../content/*/*/index.ts']);

export interface LoadResult { systems: GameSystem[]; failed: { file: string; error: unknown }[] }

/** Imports every module. One broken file never stops the others. */
export const loadModules = async (opts: { skip?: (file: string) => boolean } = {}): Promise<LoadResult> => {
  const systems: GameSystem[] = [];
  const failed: LoadResult['failed'] = [];
  // Content first is not needed: registries are read in init, after all imports finished.
  await Promise.all(Object.entries(files).map(async ([file, load]) => {
    if (opts.skip?.(file)) return;
    try {
      const d = (await load()).default;
      if (d) systems.push(...(Array.isArray(d) ? d : [d]));
    } catch (error) { failed.push({ file, error }); }
  }));
  systems.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { systems, failed };
};

/** Keeps the named systems plus every provider they need, directly or indirectly. */
export const pickSystems = (all: GameSystem[], only: string[], withUses = false): GameSystem[] => {
  const provider = new Map<ServiceKey, GameSystem>();
  for (const s of all) for (const k of s.provides ?? []) provider.set(k, s);
  const keep = new Set<GameSystem>();
  const add = (s: GameSystem): void => {
    if (keep.has(s)) return;
    keep.add(s);
    for (const k of [...(s.requires ?? []), ...(withUses ? s.uses ?? [] : [])]) { const p = provider.get(k); if (p) add(p); }
  };
  for (const id of only) {
    const s = all.find((x) => x.id === id) ?? provider.get(id as ServiceKey);
    if (!s) throw new Error(`Unknown system "${id}". Known: ${all.map((x) => x.id).join(', ')}`);
    add(s);
  }
  return [...keep];
};
