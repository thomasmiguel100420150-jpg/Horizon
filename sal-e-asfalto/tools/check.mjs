#!/usr/bin/env node
// Type check of the whole project, showing only errors under the given paths: node tools/check.mjs src/systems/foo
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const want = process.argv.slice(2).map((p) => path.relative(root, path.resolve(p)));
const r = spawnSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--pretty', 'false'], { cwd: root, encoding: 'utf8' });
const lines = `${r.stdout}${r.stderr}`.split('\n').filter((l) => /error TS/.test(l));
const mine = want.length ? lines.filter((l) => want.some((w) => l.startsWith(w))) : lines;
console.log(mine.slice(0, 60).join('\n'));
console.log(`${mine.length} error(s) in ${want.length ? want.join(', ') : 'the project'}; ${lines.length - mine.length} elsewhere (other people are editing).`);
process.exit(mine.length ? 1 : 0);
