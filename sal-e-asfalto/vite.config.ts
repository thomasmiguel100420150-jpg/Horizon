import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';
import type { Plugin } from 'vite';

/** HMR is off, so a new or removed module folder must still refresh the glob lists that load the game. */
const freshGlobs: Plugin = {
  name: 'sal-fresh-globs',
  configureServer(server) {
    const refresh = (file: string): void => {
      if (!/src[\\/](systems|content|sandbox)[\\/]/.test(file)) return;
      const graph = server.environments.client.moduleGraph;
      for (const id of ['src/core/modules.ts', 'src/main.ts']) graph.getModulesByFile(path.resolve(server.config.root, id))?.forEach((m) => graph.invalidateModule(m));
    };
    server.watcher.on('add', refresh).on('unlink', refresh);
  },
};

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    // HMR is off on purpose: many people edit this tree at once and a reload would break running tests.
    server: { hmr: false, watch: { ignored: ['**/.tmp/**', '**/release/**', '**/docs/**', '**/dist*/**'] } },
    // three, its addons and rapier are plain ES modules: no pre-bundling, so new imports never force a reload.
    optimizeDeps: { noDiscovery: true, include: [] },
    build: {
      target: 'es2022',
      outDir: single ? 'dist-single' : 'dist',
      assetsInlineLimit: single ? 100_000_000 : 8192,
      chunkSizeWarningLimit: 9000,
      reportCompressedSize: false,
    },
    plugins: single ? [viteSingleFile()] : [freshGlobs],
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
      testTimeout: 60_000,
      hookTimeout: 120_000,
      maxWorkers: 2,
      pool: 'forks',
    },
  };
});
