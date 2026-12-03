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

## Decisions (screen rounds, from the commit messages)

| # | Decision | Reason |
|---|---|---|
| D13 | `mismatch-text` holds the `describeMismatch` text. The refusal text sits in `refusal-text`, and is `mismatch-text` only when there is no mismatch description. | One place for the headline, still readable when a move is refused. |
| D14 | Print correction is disabled until a correction is applied. | The slip prints the applied working notch. |
| D15 | Workbench labels are HTML overlays, not SVG text. | Readable size on a 360 px screen. |
| D16 | The slip reads `selectInput(state)` and `selectInput(state, true)`. The drawing is sampled at 0.25 mm and never scaled. | The printed new mark derives from the applied correction. |
| D17 | Registration references: both line ends when identifiable and they fit; else the nearest unmoved marks (local patch); else a measured transfer instruction with the named limit. | Never silently shrink. |
| D18 | Printable originals are generated by `src/print/gen-printables.tsx` (`scripts/**` is frozen); a test checks they are current. | Keeps the files honest. |
| D19 | Pointer to image px happens only in `src/import/coords.ts` (`clientToImage`), using CSS px, so devicePixelRatio and page zoom cannot enter. | One conversion, tested with a fake zoom and pan. |
| D20 | Scale, trace and notch are written to `PieceInput` through `SET_PIECE`. The notch is re-projected after every trace or scale edit and removed with a notice if it no longer lies on the line. | No stale notch distance. |
| D21 | A notch must be within 3 mm of the traced line and not at an end. | Refuses a mark that is not an internal notch. |
| D22 | Sample scans are constructed from millimetres (`public/samples/make-samples.mjs`), so expected residuals (-8.5 / +8.5) are plain subtraction, not engine output. | Independent truth. |
| D23 | Integration: `package.json` gained one script (`notices`); `scripts/gen-notices.mjs` writes `THIRD_PARTY_NOTICES.md` from the lockfile. | Notices reproducible, no new dependency. |

## Defects found in the screen and integration rounds (genuine)

| # | Defect | Found by | Fix |
|---|---|---|---|
| X5 | Ghost animation start time mixed `performance.now` with the rAF clock. | Workbench test | Baseline is the first frame. |
| X6 | Chromium PDF measures the 50 mm bar at 141.680 pt (49.981 mm) against 141.732 pt. | Print worker PDF check | Documented as 0.04% layout rounding; the slip tells the user to measure the bar. |
| X7 | Nudging an imported notch moves its raw point, so up and down do nothing on a horizontal line. | Import review | Known limit (arrow keys on the marker also work along the line). |
| X8 | The import screen had no way back to the sample workbench except importing two scans. | Integration walk-through | `Back to the sample` button (`import-back`) dispatches `START_OVER`. |
| X9 | Imported pieces read "Match mark mark" in the mismatch text and slip (landmark "Match mark" plus the word mark). | Browser smoke on the sample scans | Default landmark renamed `Match` (`src/state/reducer.ts`, frozen file, patched). |

## Fix cycle 1 (verifier defects D1 to D3 and the +6 ease route)

| # | Change | Files | Test |
|---|---|---|---|
| F1 (D1) | Interval table compacted: the Status column is gone (a symbol on the row name plus screen-reader text carries it, the totals status is one line under the table), cells are tighter, headings wrap. Under 600 px each interval is a small card of label and value pairs. Residual and offset stay visible. Measured at 360, 1280 and 1366 px: table width equals its wrapper (322, 480, 515 px), no horizontal scroll. | `src/workbench/index.tsx`, `src/workbench/workbench.css` | `workbench.dom.test.tsx` "keeps the residual and offset columns and drops the status column"; `evidence/fix1-check.mjs` |
| F2 (D2) | The opening frame is the static result: an effect puts the playhead at the first-mismatch stop whenever a measurement changes and nothing is walking, so both marks, the 12.0 mm dimension tag and the stop text show on open. Walk the seam still restarts at 0 and animates. Labels near the figure edge hang inward (CSS variable `--tx`), so "Center back" is not cut at 360 px. First-viewport rule re-measured: all five elements inside at 360x740, 1280x720 and 1366x768. | `src/workbench/index.tsx`, `src/workbench/Figure.tsx`, `src/workbench/workbench.css` | `workbench.dom.test.tsx` "opens on the static result", "edge labels hang inward"; scrubber and reduced-motion tests updated for the new opening state |
| F3 (D3) | Scale errors show inline (`scale-error-a|b`, role alert, with a hint, and `aria-invalid` on the field) as soon as a distance or a point is entered and the scale is invalid. "Open in workbench" is disabled until the checklist is empty, and `open-disabled-reason` names the first missing item. | `src/import/index.tsx`, `src/import/PiecePanel.tsx`, `src/import/import.css` | new `src/import/panel.dom.test.tsx` (5), `import.dom.test.tsx` disabled-with-reason test replaces the old click-to-see-error test |
| F4 (Gate 2 route) | New action `LOAD_CASE {caseId}` (frozen `src/state/types.ts` and `reducer.ts` patched) loads a fixture case with its ease declared: signature, ease (+6 on the first interval), totalMismatch (collar 192 mm). A labelled "Example" select in the workbench header drives it. | `src/state/types.ts`, `src/state/reducer.ts`, `src/workbench/index.tsx` | `state.test.ts` LOAD_CASE (3), `workbench.dom.test.tsx` example picker and observation tests |
