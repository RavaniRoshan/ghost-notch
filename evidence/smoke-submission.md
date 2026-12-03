# Submission smoke (tree before tag submission-v1)

Run from the repo root on Windows, Node 24. Dist left in place.

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npx vitest run --maxWorkers=2` | Test Files 12 passed (12); Tests 159 passed (159) |
| `npm run build` | exit 0; 66 modules; `dist/index.html` 0.40 kB, CSS 13.68 kB, JS 227.24 kB |

Not run here: `npm run e2e` (29 passed in the verifier's run on `fix-1`, see `evidence/verification-report.md`).
