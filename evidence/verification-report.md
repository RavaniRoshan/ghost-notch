# Ghost Notch independent verification report (fix-1)

Revision under test: `main` at tag `fix-1` (d34d121). The first round was on `integration-v1` (05b9b39); its three defects were handed to the integrator.
Verifier did not build the app. Environment: Windows, Node 24, Chromium via Playwright 1.65.2, production build on 127.0.0.1:4173.
Written by the verifier: `e2e/**`, `evidence/verification-report.md`, `evidence/verification/**`. No app code, package file or config was changed.

## Verdicts

| Gate | Verdict | One line |
|---|---|---|
| 1 Signature case | PASS | 180/180, +12/-12, apply gives 0/0, mark 80 gives +8/-8, undo restores. |
| 2 Discretion | PASS | The brief's exact +6 case now runs in the UI through the Example picker. Clearing ease changes the verdict. Collar too long cannot be fixed by a notch move. |
| 3 Transformations | PASS | Resize, rotation, two resolutions, reversal and label remap match hand numbers. |
| 4 Independent import | PASS | Own scan pair, two resolution combinations, fresh contexts. Error under 0.05 mm; asserted 0.5 mm. |
| 5 Print | PASS | Real A4 and Letter PDFs. Bar 141.680 pt vs 141.732 pt. Marks 84.00 and 72.00 mm. A manual 80 changes the export. Physical ruler pending. |
| 6 User interface | PASS | D1, D2 and D3 are fixed. 0 console errors. One sub-case (zero-length segment) is not reachable by clicking. |
| 7 Delivery | PASS | Clean `npm ci`, typecheck, 159 unit tests, 29 e2e tests, production build. |

Open defects: 0. Observations that are not defects: see the end of the defect list.

## Old defects: judgement

| # | Defect (first round) | Status | Evidence |
|---|---|---|---|
| D1 | Interval table cut off the residual and offset columns at 1280 and 1366 | FIXED | `e2e/fix1.spec.ts` "D1" at 360x740, 1280x720, 1366x768. At every width the four cells residual-0/1 and offset-0/1 are visible, inside the viewport, have no horizontally scrolling ancestor, and the page does not scroll sideways. Example at 360: residual-0 `+12.0 mm`, offset-0 `+12.0 mm`. Under 600 px each interval is a small card. Screenshots `screenshots/d1-interval-table-{360,1280,1366}.png`, raw `raw/d1-*.json`. |
| D2 | Opening frame hid the gap; "Center back" cut off at 360 | FIXED | "D2" specs at the same three sizes. On open the playhead reads 72.0 mm, the dimension line and tag "12.0 mm late" are visible, reference, old and new mark glyphs exist, and the labels Center back, Front, Shoulder and "12.0 mm late" are all inside the figure box. Walk the seam still restarts from 0 (playhead not at 72.0 150 ms after the click). `screenshots/d2-opening-frame-*.png`, `raw/d2-*.json`. |
| D3 | Scale errors only on Open; Open enabled while incomplete | FIXED | "D3" spec. Nothing is shown before the user acts. A distance typed with no points, one point, 0 mm and -5 mm each show an inline `scale-error-a` with the fix. `aria-invalid="true"` is set on the distance field. "Open in workbench" is disabled throughout with `open-disabled-reason`, for example "Not ready yet: Reference piece needs more trace points (1 so far)." and "Not ready yet: Second piece has no image." After finishing both pieces and ticking the start-landmark box it becomes enabled; the workbench then reads residuals within 0.5 mm of -6/+6. `raw/d3-import-errors.json`, `screenshots/d3-import-errors.png`. |

The three specs that failed by design (`gate6.spec.ts` invalid input, `probe.spec.ts` x2) were replaced. The new D3 test keeps their intent and asserts disabled button, reason text, inline errors and recovery. `probe.spec.ts` was deleted.

## Gate 1: Signature case (PASS)

`e2e/gates12.spec.ts`. Oracle: hand numbers from the brief (neckline 72/108, collar 84/96, ease 0, tolerance 2).

| Step | Observed | Oracle |
|---|---|---|
| Open | totals `180.0 mm` / `180.0 mm`, residuals +12.0 / -12.0, verdict `mismatch`, "On Collar, the shoulder mark is 12.0 mm late, measured from center back." | same |
| Apply correction | 0.0 / 0.0, totals 180/180, `match` | 0 / 0 |
| Undo | +12.0 / -12.0 | original |
| Mark typed 80 | +8.0 / -8.0, totals 180/180 | 80-72 = +8, 100-108 = -8 |
| Undo | +12 / -12, field 84 | original |

Tolerance: exact at display precision (0.1 mm).

## Gate 2: Discretion (PASS)

New: `e2e/fix1.spec.ts` "Gate 2 exact brief case through the example picker". Oracle: collar 186 mm with its mark at 78; neckline marks at 72 and total 180. Intervals: 78 vs 72 gives +6, then 108 vs 108 gives 0.

| Step | Observed | Expected |
|---|---|---|
| Example "ease" loaded | ease field 6; residuals 0.0 / 0.0; totals 180 / 186; verdict `match` | +6 declared on +6 excess gives 0 |
| Intent box unticked while residuals are 0 | verdict stays `match` | nothing differs, so nothing to flag (CONTRACT section 2) |
| Ease cleared to 0 | residual +6.0, verdict `mismatch`, Apply disabled with a refusal | verdict changes with the declared intent |
| Same, intent box unticked | verdict `observation` | intent unconfirmed |
| Example "collar too long" | totals 180 / 192, residuals +12.0 / 0.0; text "...Moving a notch cannot fix a different seam length..."; Apply disabled | a true total mismatch is refused |
| Two step-button moves | moving total stays 192.0, residuals become 10.0 / 2.0, Apply still disabled | a notch move cannot change a total |

Earlier specs still pass: sample with +12 declared on the +12 excess; an import with -6 declared on a -6 excess; and a real import with the ruler declared 10% long (totals 120 vs 132, refused). Raw: `raw/g2-*.json`, screenshots `g2-ease-cleared.png`, `g2-collar-too-long.png`, `total-mismatch-refusal.png`.
Note on the brief's wording "clearing intent changes the verdict": with the ease cleared the verdict goes match to mismatch; unticking the intent box alone changes the verdict only when a difference exists. I read the brief that way and recommend the owner confirm.

## Gate 3: Transformations (PASS)

`e2e/gate34.spec.ts`.
- Resize at 360x740, 768x1024, 1366x768, 1920x1080, 500x900: totals, residuals, offsets and verdict identical, for the sample and an import.
- Rotation and translation: scan Q is drawn about 35 degrees off axis and P is vertical. Both measure 120.0 mm.
- Two resolutions: P at 4 px/mm with Q at 9 px/mm, and P at 6 px/mm with Q at 5 px/mm. Both give 120.0/120.0 and -6.0/+6.0. Agreement asserted within 1.0 mm; observed identical at 0.1 mm display precision.
- Reversal (direction toggle): forward -6.0/+6.0, "6.0 mm early, measured from start". Reversed +6.0/-6.0, "6.0 mm late, measured from end". Hand calculation: End to Match is 76-70 = +6; Match to Start is 44-50 = -6. Toggling back restores it.
- Not covered: the UI has no separate "reverse this trace" control; the scans already differ in direction (P starts at its last traced point, Q at its first).

## Gate 4: Independent import (PASS)

Generator: `e2e/make-scans.mjs` (Node standard library, written before reading app source, not derived from `public/samples`). Scans and `truth.json`: `evidence/verification/scans/`.
Expected result: lengths and headings define each line in mm. P: 30,30,30,30 mm; Q: 20,35,35,30 mm; totals 120 mm. Notch 50 mm from the start on P, 44 mm on Q. Residuals by subtraction: 44-50 = -6 and (120-44)-(120-50) = +6. Rulers are exactly 150 mm between tall end ticks. P is vertical with its start dot at the last traced end; Q is tilted with its start at the first traced end. Each run used a fresh browser context; clicks come from computed pixel coordinates.

| Pair | Totals | Residuals | Expected |
|---|---|---|---|
| P@4 + Q@9 | 120.0 / 120.0 | -6.0 / +6.0 | 120/120, -6/+6 |
| P@6 + Q@5 | 120.0 / 120.0 | -6.0 / +6.0 | same |

Tolerance: one click is off by at most about 0.75 CSS px. Displayed scale was 0.31 to 0.74, so one point is off by at most 0.18 to 0.55 mm. A worst-case bound on a residual (3 chords, both ends) comes to 7.3 mm and 3.7 mm, which is too loose to be useful. The test asserts 0.5 mm; observed error is below the 0.05 mm display rounding. Playwright sends fractional pointer coordinates, so a hand-clicking user will be less exact; the app labels such results "Estimate".

## Gate 5: Print (PASS; physical check pending)

`e2e/gate5.spec.ts`. PDFs from `page.pdf({preferCSSPageSize: true})` after applying the proposed correction, parsed with pdfjs (operator list with transform tracking). Files: `evidence/verification/slip-A4.pdf`, `slip-Letter.pdf`, `slip-A4-manual80.pdf`, `original-neckline-A4.pdf`.

| Check | A4 | Letter | Oracle |
|---|---|---|---|
| Pages | 1 | 1 | 1 |
| Page size (pt) | 594.96 x 841.92 | 612 x 792 | 595.28 x 841.89 / 612 x 792 |
| 50 mm bar | 141.680 pt | 141.680 pt | 141.732 pt |
| Bar error | -0.019 mm | -0.019 mm | within 0.25 mm asserted |
| Stitching line in PDF | 179.9998 mm | 179.9998 mm | 180 mm (within 0.5) |
| Ink outside 10 mm margin | none (3 full-page white backgrounds only) | none | none |
| Text clipped in safe area (DOM) | no | no | no |
| Old mark along the line | 84.00 mm | 84.00 mm | 84 mm (0.3 asserted) |
| New mark along the line | 72.00 mm | 72.00 mm | 72 mm |
| Glyph paths found in the PDF at both marks | yes | yes | present |

Rendering tolerance: 0.25 mm for the bar (Chromium lays mm lengths on a 1/64 px grid, about 0.017 mm); 0.3 mm for mark positions. Observed bar error 0.019 mm.
Manual move: typing 80 puts the new mark at 80.00 mm, and the text reads "Move the Shoulder mark 4.0 mm toward center back (from 84.0 mm to 80.0 mm ...)"; the proposed export is 72.00 mm and 12.0 mm. The original neckline printable bar is 141.728 pt. The "Fit to page" reminder is present.
Not covered: a PDF of the user-import slip (patch mode, `print-limit`, `transfer-instruction`).

## Gate 6: User interface (PASS)

`e2e/gate6.spec.ts`, `e2e/fix1.spec.ts`.
- First viewport at 360x740 and 1366x768: walk button, both totals, verdict and mismatch text inside the viewport, no horizontal scroll. The thumbnail size 1280x720 also holds.
- Walk, pause (playhead does not drift), keyboard scrubber (Home 0.0, Arrow +1, PageUp +10, Shift+Arrow, End 180.0 mm), adjust, undo, compare, preview, apply, revert, start over, tolerance edit, swap reference (residuals -12/+12; applied correction cleared) all behave as in CONTRACT.
- Keyboard-only: 3 Tabs to Walk the seam, 11 Tabs to Apply correction (gives 0/0), 1 Tab to Undo. Focus is visible.
- Reduced motion: the playhead is at 72.0 mm at once, the ghost does not move for 700 ms, `document.getAnimations()` is 0.
- Invalid input and recovery (D3 spec): unsupported PDF, corrupt PNG, out-of-bounds click, notch before scale or trace, notch 120 mm from the line ("within 3 mm"), notch at the end of the line ("at an end of the line"), scale 0 and -5, scale with one point, too few trace points, second piece missing. A good file clears the error; completing both pieces enables Open.
- Production build console: 0 errors, 0 warnings, no failed requests, no HTTP 4xx (`raw/console-errors.json`, `raw/console-errors-fix1.json`).
- Screenshots in `evidence/verification/screenshots/`; video `evidence/verification/cloak-walk-to-correction.webm` (1280x720, walk, preview, apply, print screen).
- Thumbnail `screenshots/mismatch-thumbnail-1280x720.png` now reads on the opening frame: both 180.0 mm totals, the red "12.0 mm late" tag on the dimension line, the three mark glyphs, and the readable interval table with +12.0 and -12.0.
- Not exercised: a zero-length trace segment. Trace points are buttons that take the click, so a second click on one spot selects the point and adds nothing. It is covered only by the app's unit tests, which I did not review.

## Gate 7: Delivery (PASS)

Commands from `c:\Users\shiva\.kiro\crew\workspace\ghost-notch`; output in `evidence/verification/raw/`.

| Command | Result |
|---|---|
| `npm ci` | installed from the lockfile (`npm-ci.txt`: audit advisories and an esbuild install-scripts warning, not failures) |
| `npm run typecheck` | no errors (it also compiles `e2e/**`) |
| `npx vitest run` | 12 files, 159 tests passed |
| `npm run e2e` | 29 passed (33.3 s, 5 workers) |
| `npm run build` | `tsc --noEmit` clean; vite built 66 modules; CSS 13.68 kB, JS 227.24 kB |

Limits: Chromium only. `npm run oracle` (Python) was not run by me. The e2e suite is mine and shares helpers; the same defects can only be found where I looked.

## Not verifiable in software

- The printed 50 mm bar on real A4 and Letter paper (printer scaling, "Fit to page"): pending, for the maker.
- Maker review: does the slip work against a real collar on real paper.
- Public URL: no deploy target is configured, so nothing was checked from a signed-out session.
- Firefox, Safari, real touch input, a real phone.

## Defects

Open: none.

1. D1 interval table clipped: FIXED (see above).
2. D2 opening frame hid the gap, label cut at 360: FIXED.
3. D3 scale errors late, Open enabled while incomplete: FIXED.

Observations (not defects):
- After Apply the playhead moves to the end of the seam (no mismatch stop), so the ghost rests at the far end; Walk the seam restarts at 0. Matches the integrator's note.
- Unticking "I confirm this ease is intended" on a result with zero residuals keeps verdict `match`. Consistent with the contract; see the Gate 2 note.
- The zero-length segment path is untestable by clicking.

## Evidence index

`e2e/*.spec.ts`, `e2e/helpers.ts`, `e2e/make-scans.mjs`; `evidence/verification/scans/`; `evidence/verification/raw/`; `evidence/verification/screenshots/`; `evidence/verification/*.pdf`; `evidence/verification/cloak-walk-to-correction.webm`.
