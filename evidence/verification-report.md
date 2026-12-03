# Ghost Notch independent verification report

Verifier did not build the app. Revision under test: `main` at tag `integration-v1` (05b9b39). Windows, Node 24, Chromium via Playwright 1.65.2, production build served by `vite preview` on 127.0.0.1:4173.
Only `e2e/**` and `evidence/verification*` were written. No app code, package file or config was changed.

## Verdicts

| Gate | Verdict | One line |
|---|---|---|
| 1 Signature case | PASS | 180/180, +12/-12, apply gives 0/0, mark 80 gives +8/-8, undo restores. |
| 2 Discretion | PASS | Declared ease zeroes the residual, clearing intent flips the verdict, a total mismatch is refused. UI has no +6 variant: see note. |
| 3 Transformations | PASS | Resize, rotation, two resolutions, reversal and label remap all agree with hand numbers. |
| 4 Independent import | PASS | Own pair of scans, two resolution combinations, fresh contexts. Error under 0.05 mm (display rounding), asserted 0.5 mm. |
| 5 Print | PASS | Real PDFs, A4 and Letter. Bar 141.68 pt vs 141.732 pt. Old mark 84.0 mm, new 72.0 mm, manual 80 changes the export. Physical ruler pending. |
| 6 User interface | PASS with defects | Every listed step exercised, 0 console errors. 3 defects (D1 to D3) and one sub-case not reachable by UI (zero-length segment). |
| 7 Delivery | PASS | Clean `npm ci`, typecheck, 146 unit tests, 24 e2e tests, production build. |

Defects: 3 (none blocking, none changes a measured number).

## Gate 1: Signature case (PASS)

Spec: `e2e/gates12.spec.ts` "Gate 1". Oracle: hand numbers from the brief (neckline 72/108, collar 84/96, ease 0, tolerance 2).

| Step | Observed (UI text) | Oracle |
|---|---|---|
| Open | totals `180.0 mm` / `180.0 mm`; residuals +12.0 / -12.0; verdict `mismatch`; text "On Collar, the shoulder mark is 12.0 mm late, measured from center back." | same |
| Apply correction | residuals 0.0 / 0.0, totals 180/180, verdict `match` | 0 / 0 |
| Undo | +12.0 / -12.0 | original |
| Collar mark typed 80 | +8.0 / -8.0, totals 180/180 | 84-80 = 4 less; 80-72 = +8, and 100-108 = -8 |
| Undo | +12 / -12, field shows 84 | original |
| Step buttons -1 / +1 +1 | +11/-11 then +13/-13 | hand |

Raw: `evidence/verification/raw/gate1.json`. Tolerance: exact (values are rounded to 0.1 mm for display).

## Gate 2: Discretion (PASS, with a note)

Spec: `e2e/gates12.spec.ts` "Gate 2".

- Sample, ease +12 declared on the +12 excess: residual 0.0 on that interval (other interval stays -12.0). Ease [+12, -12]: both 0.0, verdict `match`.
- Same on an independent import: excess -6, declared ease -6 and +6: both residuals within 0.5 mm of zero.
- Clearing ease: verdict `mismatch`. Unchecking "I confirm this ease is intended": verdict `observation`, Apply correction disabled.
- True total mismatch through the UI: scan Q imported with ruler declared 165 mm instead of 150 (uniform scale 1.1). Totals 120.0 vs 132.0 (oracle 120 vs 132). Text: "The two seam totals differ by 12.0 mm beyond the declared ease ... Moving a notch cannot fix a different seam length. Leave the paper pattern for review." Apply disabled. Two step-button moves left the moving total at 132.0. Screenshot `screenshots/total-mismatch-refusal.png`.
- Note: the brief's "+6 excess" case is not reachable from the sample in the UI. Editing ease is an input edit and clears the working copy (CONTRACT section 5), so moving the notch to 78 and then declaring ease resets the notch to 84. I used +12 on the sample and -6 on my import instead. The +6 numbers (CONTRACT F) are covered only by the unit tests, which I did not re-derive.

## Gate 3: Transformations (PASS)

Spec: `e2e/gate34.spec.ts`.

- Resize: viewports 360x740, 768x1024, 1366x768, 1920x1080, 500x900. Totals, residuals, offsets and verdict identical to the first reading (sample and import). Raw `resize-sample.json`.
- Rotation and translation: my scan Q is drawn rotated about 35 degrees and P runs vertically. Both measure 120.0 mm.
- Two resolutions: pair 1 = P at 4 px/mm with Q at 9 px/mm; pair 2 = P at 6 px/mm with Q at 5 px/mm. Both give totals 120.0/120.0 and residuals -6.0/+6.0. Difference between pairs under 1.0 mm asserted, observed 0.0 at 0.1 mm display precision.
- Reversal (direction toggle): forward residuals -6.0/+6.0, text "the match mark is 6.0 mm early, measured from start". Reversed: +6.0/-6.0, "6.0 mm late, measured from end". Hand calculation: reversed intervals are End to Match (76-70 = +6) and Match to Start (44-50 = -6). Toggling back restores the original. Raw `reversal.json`.
- Not done: the UI has no control to reverse each trace separately. The scans themselves differ in direction (P has its start at the last traced point, Q at the first), which exercises the same remap.

## Gate 4: Independent import (PASS)

Spec: `e2e/gate34.spec.ts`. Generator: `e2e/make-scans.mjs` (Node standard library, written before reading app source, not derived from `public/samples`). Images: `evidence/verification/scans/`.

How the expected result was obtained: each line is defined by segment lengths (mm) and headings. P: 30,30,30,30 mm; Q: 20,35,35,30 mm. Totals 120 mm each. Notch 50 mm from start on P, 44 mm on Q. Residuals by subtraction: 44-50 = -6 and (120-44)-(120-50) = +6. Rulers are exactly 150 mm between tall end ticks. Pixels derive from mm at the stated px/mm. Clicks use coordinates computed from the generator, mapped through the displayed image box. P: vertical, start dot at the last traced end. Q: tilted, start at the first traced end. Ground truth: `scans/truth.json`. Each run used a fresh browser context.

| Pair | Totals | Residuals | Expected |
|---|---|---|---|
| P@4 + Q@9 | 120.0 / 120.0 | -6.0 / +6.0 | 120/120, -6/+6 |
| P@6 + Q@5 | 120.0 / 120.0 | -6.0 / +6.0 | same |

Estimate label shown; imports start as `observation` until intent is confirmed. Suggestion text mentions a 6 mm move.

Tolerance: click error per point is at most about 0.75 CSS px. Displayed scale was 0.31 to 0.74, so one point is at most 0.75 / (scale x px/mm), 0.18 to 0.55 mm. A loose worst-case bound for a residual (3 chords, both ends) came to 7.3 mm and 3.7 mm (`raw/import-*.json`). That is too loose to be useful, so the test asserts 0.5 mm, a tighter empirical limit. Observed errors are below the 0.05 mm display rounding, so the 0.5 mm limit has margin. Caveat: browsers deliver fractional pointer coordinates here; a real user clicking by hand will do worse, which the "estimate" label covers.

## Gate 5: Print (PASS; physical check pending)

Spec: `e2e/gate5.spec.ts`. PDFs: `evidence/verification/slip-A4.pdf`, `slip-Letter.pdf`, `slip-A4-manual80.pdf`, `original-neckline-A4.pdf`. Made with `page.pdf({preferCSSPageSize: true})` from the print screen after applying the proposed correction, then parsed with pdfjs-dist (operator list with transform tracking).

| Check | A4 | Letter | Oracle |
|---|---|---|---|
| Pages | 1 | 1 | 1 |
| Page size (pt) | 594.96 x 841.92 | 612 x 792 | 595.28 x 841.89 / 612 x 792 (Chromium rounds) |
| 50 mm bar width | 141.680 pt | 141.680 pt | 141.732 pt |
| Bar error | -0.019 mm | -0.019 mm | within 0.25 mm asserted |
| Stitching line in PDF | 179.9998 mm | 179.9998 mm | 180 mm (within 0.5) |
| Ink outside 10 mm margin | none (only full-page white backgrounds) | none | none |
| Safe area text clipped (DOM scroll check) | no | no | no |
| Old mark along line (export geometry) | 84.00 mm | 84.00 mm | 84 mm (0.3 asserted) |
| New mark along line | 72.00 mm | 72.00 mm | 72 mm |
| Mark glyph paths in the PDF at those places | found for both | found for both | present |

Rendering tolerance: 0.25 mm for the bar (Chromium lays mm lengths on a 1/64 px grid, about 0.017 mm; README quotes 0.04%), 0.3 mm for mark positions. The observed bar error is 0.019 mm.
Manual move: typing collar mark 80 and printing puts the new mark at 80.00 mm and the movement text reads "Move the Shoulder mark 4.0 mm toward center back (from 84.0 mm to 80.0 mm ...)", unlike the proposed export (72.00 mm, 12.0 mm). The original neckline printable also measures 141.728 pt.
Reminder text for "Fit to page" is present on the print screen. Raw: `raw/pdf-*.json`.
Not covered: the user-import slip (patch mode, `print-limit` and `transfer-instruction` paths) was only looked at as text in the unit tests, not as a PDF.

## Gate 6: User interface (PASS with defects)

Specs: `e2e/gate6.spec.ts`, `e2e/probe.spec.ts`.

- First viewport at 360x740 and 1366x768: walk button, both totals, verdict and mismatch text all inside the viewport, no horizontal scroll (import and workbench screens). `raw/first-viewport-*.json`.
- Walk: the ghost stops at 72.0 mm with the stop text. Pause holds the playhead (no drift over 500 ms). Scrubber by keyboard: Home 0.0, Arrow +1, PageUp +10, Shift+Arrow, End 180.0 mm. Adjust, undo, compare, preview, apply, revert, start over, tolerance edit, swap reference (residuals negate to -12/+12, applied correction cleared) all behave as in CONTRACT.
- Keyboard-only path: 3 Tab presses to Walk the seam, Enter; 11 Tab presses to Apply correction, Enter gives 0/0; 1 Tab and Enter to Undo restores +12/-12. Visible focus style present (`raw/focus-style.json`).
- Reduced motion (`prefers-reduced-motion: reduce`): after one click the playhead is at 72.0 mm, the ghost transform is unchanged after 700 ms, `document.getAnimations()` is 0.
- Invalid input: unsupported PDF ("is not a JPG or PNG image (it is application/pdf)", code `unsupported_file`); corrupt PNG (`unreadable_image`); out-of-bounds click (`out_of_bounds`, names the image size); notch before scale (`missing_scale`); notch 120 mm from the line ("must sit on the line (within 3 mm)"); notch at the end of the line ("at an end of the line, not inside it"); one trace point on Open ("needs more trace points (1 so far)"); scale distance 0 on Open ("must be a number above 0"). A good file clears the error (recovery). Undo point and Start over work. Tilted notice and estimate label shown. Raw `invalid-input.json`, `probe-import*.json`.
- Production build console: 0 errors, 0 warnings, no failed requests, no HTTP 4xx (`raw/console-errors.json`; covers the gate 6 specs only).
- Screenshots: `evidence/verification/screenshots/` (workbench at 360 and 1366: open, walked, corrected; print and import screens; reduced motion; import errors; total-mismatch refusal; two 1280x720 mismatch shots). Video: `evidence/verification/cloak-walk-to-correction.webm` (1280x720, walk, preview, apply, print screen).
- Thumbnail: `mismatch-thumbnail-after-show-results-1280x720.png` shows both 180.0 mm totals, the red "12.0 mm late" tag and the stop text at once. The opening frame (`mismatch-thumbnail-1280x720.png`) shows the totals and text but not the gap (see D2).
- Not exercised: a zero-length trace segment. The trace points are buttons that take the click, so two clicks on one spot select the point and add nothing. The zero-length path is covered only by the unit tests in `src/import/ops.test.ts`, which I did not review.

## Gate 7: Delivery (PASS)

Commands run from `c:\Users\shiva\.kiro\crew\workspace\ghost-notch`; raw output in `evidence/verification/raw/`.

| Command | Result |
|---|---|
| `npm ci` | installed from the lockfile (log `npm-ci.txt`; npm audit advisories and an install-scripts warning for esbuild, not a failure) |
| `npm run typecheck` | no errors |
| `npx vitest run` | 11 files, 146 tests passed |
| `npm run e2e` | 24 passed (34.8 s, 5 workers) |
| `npm run build` | `tsc --noEmit` clean; vite built 66 modules; `dist/index.html` 0.40 kB, CSS 12.28 kB, JS 224.81 kB |

Limits: e2e runs on Chromium only. `npm run oracle` (Python) was not run by me. The e2e suite is mine, so it adds 24 tests to the 146 unit tests; the e2e count is 24 including two probe tests. Note that the type check also compiles `e2e/**`, so any unused variable in e2e fails the build; I kept it clean.

## Not verifiable in software

- Physical ruler check of the printed 50 mm bar on real A4 and Letter paper: pending, for the maker. PDF coordinates are right, but printer scaling and the browser's "Fit to page" setting are not testable here.
- Maker review: does the correction slip work on real paper against a real collar.
- Public URL: no deploy target is configured, so nothing public was checked from a signed-out session.
- Rendering in Firefox, Safari, and on a real phone.

## Defects

1. **Interval table clips the residual and offset columns at 1280x720 and 1366x768.** Steps: open the app at 1280x720. Expected: the residual and cumulative offset columns, the proof that equal totals hide +12/-12, are visible. Actual: the table is 816 px wide inside a 480 px wrapper, so the "Interval residual" column is cut at the right edge ("+'" visible only); it needs a horizontal scroll. Evidence: `screenshots/mismatch-thumbnail-1280x720.png`, `raw/interval-table-clipping-1280.json`. Severity: medium (hurts the 10-second first-look goal; the text above the table still states +12.0 and -12.0). Suspected: `src/workbench/workbench.css` table or readout column width, `src/workbench/index.tsx` table.
2. **The opening frame does not show the gap, and a label is cut off at 360 px.** Steps: open at 1280x720 or 360x740 without pressing anything. Expected: both marks and a 12 mm dimension line visible. Actual: the ghost sits at its start, the dimension line appears only after Walk or Show results; at 360 px the "Center back" label reads "enter back". Evidence: `screenshots/mismatch-thumbnail-1280x720.png`, `screenshots/workbench-open-360.png`. Severity: low to medium (brief wants a mismatch thumbnail that reads small; the after-Show-results shot does). Suspected: `src/workbench/Figure.tsx` (initial playhead, label placement near the viewBox edge).
3. **Scale errors are not shown when they happen.** Steps: Check my pattern, load an image, set scale points, type 0 (or -5) mm. Expected: an inline, recoverable message. Actual: the status line stays "Scale: not set" with no reason; the message ("must be a number above 0") appears only after pressing "Open in workbench", and "Open in workbench" is enabled while the checklist lists missing items. Evidence: `raw/probe-import.json`, `raw/probe-import-2.json`. Severity: low. Suspected: `src/import/index.tsx` and `src/import/PiecePanel.tsx` (status-a text, `scale-mm` onChange clears problems).

## Evidence index

`e2e/*.spec.ts`, `e2e/helpers.ts`, `e2e/make-scans.mjs`; `evidence/verification/scans/` (4 PNGs, `truth.json`, two small invalid-input fixtures); `evidence/verification/raw/*.json|txt`; `evidence/verification/screenshots/*.png`; `evidence/verification/*.pdf`; `evidence/verification/cloak-walk-to-correction.webm`.
