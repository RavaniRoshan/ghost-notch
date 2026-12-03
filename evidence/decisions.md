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

## UI polish round (branch `feat/ui-polish`, from 52a8245)

Owner brief: the build so far was a prototype; polish the UI and make a good dashboard.

**Ruling (conductor, binding).** Unfrozen for this item only: `src/shared/tokens.css`, `src/shared/global.css`, the `App.tsx` shell markup and CSS, component markup and CSS. Still frozen: `src/geometry`, `src/fixtures`, `src/state`, mark logic, `formatMm`, and anything that computes a number. Ownership check run with role `foundation`. No number is typed in the UI and no rounding was added: every value still comes from `selectDerived` and the existing format functions. Test ids, aria labels, roles and tested strings were kept. No test was changed or weakened.

**Direction: "the cutting table".** Dark bench, two surface levels (cards, inset), the green cutting mat only behind the pattern drawing, paper-cream for paper and for the primary action. One meaning per colour: red = mismatch or gap (always with a triangle or "late"/"early"), green = match or new mark (with a circle or a word), blue = the ghost, cream = primary action, yellow = keyboard focus. The old red primary button is gone (it mixed "do this" with "this is wrong").

| # | Decision | Skill that guided it |
|---|---|---|
| U1 | One visual direction with a real point of view (subject: a seam being checked on a cutting table), a single system font family with a clear type scale (12/14/16/20/26/hero) and tabular figures on every number. | anthropics/skills `frontend-design`: ground the design in the subject, a deliberate type scale, structure that encodes information. Avoided its listed tells (all-caps labels, single accented word, fade-in on every section). |
| U2 | Token system in `tokens.css`: 4 px spacing scale (s1..s7), type scale, two surface levels plus border levels, radius and shadow tokens, one `--gn-ease`. | sebastian-software `effective-ui-design-skill`: predefined palette, spacing scale, type scale, no pure black on white. |
| U3 | Contrast fixed and measured (script, WCAG formula): text 13.5:1, dim text 6.6 to 8.9:1, late text on dark 7.7:1, white on `--gn-late-strong` 6.9:1, ink on cream 13.2:1. White on the old thread red `#e8344f` was 4.2:1; the dimension tag and every red-filled text now use `#b3122b`. Red `#e8344f` stays only for lines and glyphs. | effective-ui-design (4.5:1 text, 3:1 large and UI; never colour alone) and ui-ux-pro-max (accessibility first, 44 px targets, semantic colour tokens). |
| U4 | App bar with the brand mark (inline SVG) and a three-step cue (Scan and trace, Check and correct, Print the fix) with `aria-current="step"`. It is a status, not navigation. It carries class `gn-nav`, so print hides it. On phones it becomes a second row of three equal steps. | ui-ux-pro-max (predictable navigation, visible current state). |
| U5 | Workbench is a dashboard. Phones: the verdict hero, the mismatch sentence, three stat tiles (the two seam totals and the gap) and Walk the seam come first, so the first-viewport rule (verdict, totals, mismatch text, walk button inside 360x740) still holds. Wide: figure, controls and interval table on the left; verdict, correction and setup on the right. The gap tile shows `formatMm(describeMismatch(...).mm)`. | frontend-design ("a big number with a small label" used only where it is the real hero: the verdict), ui-ux-pro-max (dashboard layout, mobile-first, no horizontal scroll). |
| U6 | Interval table: tabular figures, right-aligned numbers, failing row emphasised by a left bar, a tint, the triangle and bold red numbers; passing rows carry a circle. Ease inputs are 44 px. Under 600 px each row is still a card. | effective-ui-design (hierarchy, group related), web-design-guidelines (tabular-nums for number columns). |
| U7 | Correction actions grouped by purpose: Decide (Preview, Apply), Fine-tune by hand (mark field, minus and plus 1 mm), History and review (Undo, Redo, Revert, Compare, Walk again), then one primary Print correction. DOM order follows the groups. Positive empty state ("Nothing to correct.") with a next step (try your own pattern, open the print page); after an applied correction it points to Print correction instead. | effective-ui-design (button hierarchy, one primary per area, minimise choices) and ui-ux-pro-max. |
| U8 | Import is a visible three-step flow (set the scale, trace the line, place the notch) in the header and as numbered tool buttons in each piece panel (the number is decorative CSS content with empty alt text, not part of the button name). Notices are compact cards, samples are chips, the toolbar is grouped (undo, zoom, nudge, step). Themed file input (`::file-selector-button`), themed selects with a chevron, `color-scheme: dark` for native controls. | effective-ui-design (forms: visible labels, error near field), web-design-guidelines (native controls themed, `color-scheme`). |
| U9 | Print screen is three clear steps (print at 100%, measure 50 mm, mark your paper), the Fit to page instruction as a high-contrast callout (cream border, not an error bar), radios as option pills, one large Print button, side column plus preview on wide screens. | frontend-design (structure encodes information), web-design-guidelines (the one critical instruction gets the strongest treatment). |
| U10 | Print safety: the slip (`.pr-page` and inside) is untouched. Under `@media print` the app bar and footer are hidden, `.pr-side` is `display:none`, `.pr-layout` and `.pr-main` are plain blocks with no padding, margin, gap or transform. Gate 5 rerun on real PDFs: bar 141.680 pt against 141.732 pt (49.981 mm, error -0.019 mm, limit 0.25 mm) on A4 and Letter, one page each, none clipped. | The ruling and CONTRACT print rules. |
| U11 | Motion: 140 ms colour transitions only. Both reduced-motion paths hold: the global `prefers-reduced-motion` rule and the in-app checkbox (`.gn-app[data-reduced='true']` removes transitions and animations). No animation library. | living-ui: motion answers an action, honour reduced motion on both paths. |
| U12 | Lint pass over the changed CSS and markup against the Web Interface Guidelines list (focus ring kept, 44 px targets, no `outline:none`, labels on every control, `text-wrap` on headings, no remote fonts, no layout-shifting images). | vercel-labs `web-design-guidelines`. |
| U13 | Verification on a loopback server only, one browser, one worker, screenshots at 390 and 1440 in `evidence/ui-polish/`. | local `web-verify`, `frontend-design-workflow`, `frontend-ui-engineering`. |

**Kept on purpose (exceptions to "one meaning per colour").** The import scale line and scale points are yellow, and the trace line and trace points are red and cream, because they are drawn over a person's own scan and must read on any background. They are measurement aids, not verdicts.

**Not used.** No CSS framework, icon or font package, remote font or runtime dependency. The four registry skills were read as text only: no installer, no `npx skills add`, no global CLI, and no `.claude/` or `.agents/` files were created or committed.

**Known limits.** The figure's drawing area still takes its shape from the whole walk range (`Figure.tsx` viewBox logic is unchanged), so the curves are smaller on a phone than a tighter crop would give. Changing it means touching drawing geometry, so it was left for a later patch.

## UI polish, fix round 1 (from the independent check of dd6c545)

Same rulings as the polish round. Frozen: `src/geometry`, `src/fixtures`, `src/state`, marks, `formatMm`. `src/workbench/Figure.tsx` was unfrozen for framing only (padding and label offsets). No computed number changed. No test changed.

| # | Finding | Change | Guided by |
|---|---|---|---|
| S1 | Tab order jumped back up the page | The DOM order is now the reading order at every width: header, verdict and Walk, figure and its controls, interval table, correction, rules. Wide screens place the groups with CSS grid only (`.wb-main` left, `.wb-side` right), with no `order`. Measured at 1440 and 390: Walk, Pause, Replay, Show results, Reduce motion, scrubber, ease inputs, Preview, Apply, Compare, Walk again, Rules. | web-design-guidelines (focus order follows DOM), WCAG 2.4.3 |
| S2 | 390 px page 3261 px tall | Now 2787 px. Tolerance, intent, reference, swap and direction sit under one disclosure "Rules, reference and direction". "Fine-tune by hand" is a disclosure. Both start closed on phones (`matchMedia` at 640 px) and open on wide screens. Interval cards use three columns with the label above the value. The scrubber label is visually hidden on phones (the `aria-label` stays). The hero and Walk stay inside the first viewport (Walk at y 532 of 844). A hint under an observation says where to confirm intent. | ui-ux-pro-max (progressive disclosure, mobile-first), effective-ui-design (fewer choices at once) |
| S3 | Figure framing | `Figure.tsx`: the label of the reference mark hangs on the side away from the old mark, so it no longer sits on the square. The "late" tag is lifted (CSS offset -230%). Padding 12. The box is still fitted to the whole walk range on purpose: the ghost swings far from the stop, and a tighter box would cut it off when scrubbing to the end. | frontend-design (label placement is part of the drawing) |
| S4 | Import tools far from the canvases, large empty canvases | The tool group (undo, zoom, nudge, step) is rendered under the canvas of the active piece only (each test id still exists once). An empty canvas is 150 px (120 px on phones) until a scan loads. | effective-ui-design (keep related actions close, Fitts) |
| N1 | Footer links 19 px tall | `padding: 6px 4px`, inline-block (about 31 px). | WCAG 2.5.8 |
| N2 | No skip link, no theme colour | `Skip to main content` link (hidden until focused, hidden in print), `<main id="gn-main">`, `<meta name="theme-color">`. | web-design-guidelines |
| T | "Interval residual" wrapped at 1440 | `white-space: nowrap` on that header. | |
| N4 | Observation had no next step | One sentence (`data-testid="intent-hint"`) under the observation label while intent is unconfirmed. | |

Not done: N3 (disabled button opacity), N5, N6 (judged correct as they are).

Known limit left: the figure box is still fitted to the full walk range, so on a phone the curves fill about 60% of its width.
