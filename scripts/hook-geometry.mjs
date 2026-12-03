// Project hook body: run the geometry tests when a file under src/geometry/ was edited.
// Reads the hook payload (JSON) from stdin when there is one. Does not edit any file, so it cannot loop.
// Each run appends one line to .kiro/hooks/hook-runs.log (gitignored) so a real harness trigger can be told
// from a manual run: pass --manual to mark a direct invocation.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manual = process.argv.includes('--manual');
let payload = '';
try {
  payload = process.stdin.isTTY ? '' : readFileSync(0, 'utf8');
} catch {
  payload = '';
}
const relevant = manual || /src[\\/]+geometry[\\/]/.test(payload.replace(/\\\\/g, '\\')) || payload.trim() === '';
const log = join(root, '.kiro', 'hooks', 'hook-runs.log');
mkdirSync(dirname(log), { recursive: true });
const stamp = new Date().toISOString();
if (!relevant) {
  appendFileSync(log, `${stamp} ${manual ? 'manual' : 'harness'} skipped (payload not under src/geometry)\n`);
  process.exit(0);
}
const r = spawnSync('npm', ['run', 'test:geometry', '--silent'], { cwd: root, encoding: 'utf8', shell: true });
const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '');
const summary = out.split('\n').filter((l) => /Tests\s|Test Files/.test(l)).map((l) => l.trim()).join(' | ');
appendFileSync(log, `${stamp} ${manual ? 'manual' : 'harness'} exit=${r.status} ${summary}\n`);
process.stdout.write(`ghost-notch geometry hook: exit ${r.status}. ${summary}\n`);
if (r.status !== 0) process.stderr.write(out);
process.exit(r.status ?? 1);
