# Decisions and defects log

Append new entries at the bottom. Each defect names the failing test or check. No private paths, chats or credentials.

## Decisions (foundation round)

| # | Decision | Reason |
|---|---|---|
| D1 | Curves are analytic (line, arc, cubic); fixtures use lines and arcs. | A flattened polyline is always shorter than the curve; 180 mm must be exact. |
| D2 | `scripts/gen-fixtures.mjs` does not import the engine. | The generator cannot share a bug with the code under test. |
| D3 | `scripts/oracle.py` (Python standard library) integrates the generated segments with Simpson's rule (n=20000) and cross-checks with chord sums plus Richardson extrapolation; it writes `src/fixtures/expected.json`. | Independent method for the absolute oracle. |
| D4 | fast-check seed `20261203`, `numRuns` 200 for every property. | Deterministic runs. |
| D5 | Tolerances: exact transforms 1e-9; flattening sag <= 0.005 mm and length error <= 0.01 mm; Python agreement 1e-9 (lengths) and 1e-6 (points, tangents). | Stated in `CONTRACT.md` and the tests. |
| D6 | Compatible totals: `abs(sum moving - sum reference - sum ease) <= tolerance`. | Needed so a total mismatch is refused. |
| D7 | Swapping the reference negates ease. | Keeps the maker's intent; residuals negate. |
| D8 | Results are derived by selectors and never stored; `pending` is the only derived value kept, and a property test checks it equals the current suggestion. | No stale results. |
| D9 | Slip safe area 190 x 255 mm. | Smaller page width (A4, 210) and height (Letter, 279.4) minus 10 mm margins. |
| D10 | `jest-dom` not installed. | Its peer range needs vitest 5; DOM tests use plain assertions. |
| D11 | Vitest 2 and Vite 5 pinned (exact versions in `package.json`). | Stable pair that works with the installed Node. |
| D12 | The project hook is configured in two formats: `.kiro/hooks/geometry-tests.kiro.hook` (Kiro IDE) and `.kiro/agents/ghost-notch.json` (kiro-cli agent `postToolUse`). | See hook facts below. |

## Hook facts (kept as two separate facts)

- **Configured: yes.** Both files above exist and are tracked. The agent hook runs `node scripts/hook-geometry.mjs`, which runs `npm run test:geometry` only when the edited path is under `src/geometry/`.
- **Fired by the harness: no.** Neither the Kiro IDE nor `kiro-cli` is installed on this machine (`Get-Command kiro, kiro-cli` found nothing). The session ran under the Kiro Crew agent `kirocrew-worker` with its own hooks, and the project hook is not part of that agent. After a harness edit of `src/geometry/pose.ts` through the built-in edit tool and a 5 second wait, `.kiro/hooks/hook-runs.log` had no harness line and the tool result carried no hook output. The edit was then reverted.
- **Run directly: yes.** `node scripts/hook-geometry.mjs --manual` printed `exit 0. Test Files 3 passed (3) | Tests 66 passed (66)` (logged as `manual`).

## Defects found during the build (genuine)

| # | Defect | Found by | Fix |
|---|---|---|---|
| X1 | First neckline spec (radii 110 and 260) was 125.5 x 115.5 mm, beyond the 175 x 90 mm limit. | `scripts/gen-fixtures.mjs` bounding-box assertion | Radii 200 and 400; now 161.8 x 77.2 mm. |
| X2 | `SET_STARTS_AT` first mapped notch distances to `L - d`. The mark is a physical spot, so only the landmark order reverses. | Review before the state tests ran | Reverse the array only. |
| X3 | A state test assumed `SET_LANDMARKS` with the same landmark count clears the notches. It keeps them. | `state.test.ts` (import flow) failed once | Test now checks that a different count clears them. |
| X4 | `npm install` failed with ERESOLVE for `@testing-library/jest-dom@8` against vitest 2. | install output | Dropped `jest-dom` (D10). |

## Mutation run (one pass, tests run once per mutant, each mutant reverted afterwards)

| Mutant | Result |
|---|---|
| M1 residual uses `+ ease` | 4 failed, 88 passed |
| M2 correction delta sign dropped | 9 failed, 83 passed |
| M3 arc length without `Math.abs` on the sweep | 38 failed, 54 passed |
| M4 input edit keeps `pending` | 11 failed, 81 passed |
| M5 swap reference keeps ease sign | 1 failed, 91 passed |

All five were caught (92 tests in the full suite at that point).
