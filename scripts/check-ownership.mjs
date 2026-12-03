// Usage: node scripts/check-ownership.mjs <base-ref> <branch-or-ref> <role>
// role: workbench | import | print | integrator | verifier | foundation
// Fails (exit 1) when the branch changed files outside the role's owned paths. See CONTRACT.md section 1.
import { execFileSync } from 'node:child_process';

const OWNED = {
  workbench: ['src/workbench/'],
  import: ['src/import/', 'public/samples/'],
  print: ['src/print/', 'public/printables/'],
  verifier: ['e2e/', 'evidence/verification-report.md'],
  // The integrator owns everything that is not another role's directory, e2e/ included only through the verifier.
  integrator: ['README.md', 'docs/', 'submission/', 'evidence/', 'NOTICE', 'THIRD_PARTY', 'public/', 'src/', 'package.json', 'package-lock.json', 'vite.config.ts', 'CONTRACT.md'],
  foundation: [''],
};

const [base, branch, role] = process.argv.slice(2);
if (!base || !branch || !(role in OWNED)) {
  console.error('usage: node scripts/check-ownership.mjs <base-ref> <branch-or-ref> <workbench|import|print|integrator|verifier|foundation>');
  process.exit(2);
}
const names = execFileSync('git', ['diff', '--name-only', `${base}..${branch}`], { encoding: 'utf8' })
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);
const stray = names.filter((f) => !OWNED[role].some((p) => f === p || f.startsWith(p)));
if (role === 'integrator') {
  const e2e = names.filter((f) => f.startsWith('e2e/'));
  stray.push(...e2e.filter((f) => !stray.includes(f)));
}
if (stray.length > 0) {
  console.error(`ownership check FAILED for ${role}: ${stray.length} file(s) outside owned paths:`);
  for (const f of stray) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`ownership check ok for ${role}: ${names.length} changed file(s), all owned`);
