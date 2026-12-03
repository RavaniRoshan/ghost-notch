# Ghost Notch: Devpost draft (pass 2)

Status: numbers come from `evidence/verification-report.md` (independent verifier, re-verification on tag `fix-1`) and `evidence/verification/` in this repo. Demo video: https://www.youtube.com/watch?v=eUNSHG5t074

## Tagline

Catch the misplaced notch in a costume pattern before the scissors touch fabric.

## Category

Costume Contest (see the category note at the end).

## Inspiration

A costume maker alters a paper pattern. Two seams that must be pinned together both measure 180 mm, so the pattern looks fine. But the notch that says "pin here" sits in a different place on each piece. Pin the shoulder marks together and one piece is pushed 12 mm out. The fabric is cut, and the error shows up only at the sewing machine.

Equal totals hide this problem. One interval is 12 mm too long and the next is 12 mm too short. We wanted a tool that shows this before cutting, says it in plain words, and ends with something the maker can do on paper.

## What it does

Ghost Notch checks two pattern pieces, a vampire cloak collar and its neckline, and shows where their notches fail to meet.

1. **Open.** The app loads the cloak collar and neckline. Both stitching lines are 180 mm. The reference neckline runs 72 mm then 108 mm from center back to shoulder to front. The collar runs 84 mm then 96 mm. Without scrolling, at 360x740, 1280x720 and 1366x768, the walk button, both totals, the verdict and the mismatch text are visible, and the opening frame already shows both marks, the dimension line and the red "12.0 mm late" tag.
2. **Walk the seam.** A translucent copy of the collar outline walks along the neckline, matched by distance travelled. It stops at the first mismatch and draws both marks and a dimension line. The text says: "On Collar, the shoulder mark is 12.0 mm late, measured from center back."
3. **Understand.** An interval table shows the residual per interval (+12.0 and -12.0 mm) next to the cumulative notch offset, so the reader sees why equal totals hide the problem. The residual and offset columns stay visible at 360, 1280 and 1366 px wide (under 600 px each interval becomes a small card).
4. **Correct.** The maker applies the move of the collar notch 12 mm toward center back. Both intervals become 0.0 and both totals stay at 180 mm. The curve is untouched. A numeric field and step buttons allow any other position (80 mm gives +8.0 / -8.0). Undo, redo, revert and compare with original are available.
5. **Print.** A correction slip shows the collar stitching line, the old mark, the new mark, the direction and the movement in mm, and two registration references. It prints at actual size on A4 or US Letter. A 50 mm calibration bar is on the page.
6. **Check my pattern.** The maker loads two flat JPG or PNG scans, marks two scale points with a known distance, traces the stitching line, places a notch, confirms both pieces start at the same landmark, and gets an estimate. Two sample scans and an answer key can be downloaded from the app.

Intent matters. The maker declares intended ease per interval (default zero) and a tolerance (default 2 mm). A declared ease equal to the excess length gives zero residual there. If the maker has not confirmed intent, a difference is shown only as an observation, and Apply is disabled. If the two totals truly differ, moving a notch cannot fix it and the app says so ("Moving a notch cannot fix a different seam length. Leave the paper pattern for review.").

The app is static. No backend, account, or model credits at run time.

## How we built it

- **Geometry first.** Stitching lines are analytic lines, arcs and cubics, so 180 mm is exact. Lengths come from cumulative arc length. Millimetres are used internally, and values are rounded only for display.
- **One source of truth.** The workbench, the import screen and the print slip use the same measurement functions and the same state reducer. Derived results are computed by selectors and never stored, so an input edit cannot leave a stale result behind.
- **Independent checks.** Fixtures come from a generator that does not import the engine. A separate Python script (standard library only) integrates the same curves and writes the expected values. The tests compare the engine with those values and with hand-calculated cases (3-4-5 line, 100 mm square, quarter circle).
- **Tests.** 159 unit and property tests (fast-check, fixed seed 20261203) cover transformations, resolution changes, reversal, reference swap, ease and tolerance. Mutation checks on the foundation tree confirmed the tests fail when the sign logic is broken.
- **Independent verification.** A separate verifier, who did not build the app, wrote 29 Playwright tests and made its own scan pairs and its own PDF checks. It found three user-interface defects in the first round (a clipped table, an opening frame without the gap, scale errors shown too late) and re-verified the fixes.
- **Screens.** Workbench, Check my pattern and Print were built as separate branches with strict file ownership, then merged and tested as one tree.
- **Kiro.** A Kiro spec, steering files and a hook live in the tracked `.kiro/` folder. See the Built with Kiro write-up.

Stack: Vite, TypeScript, React, SVG, print CSS, Vitest, fast-check, Playwright, pdfjs-dist.

## Challenges

- **Exact curves.** A flattened polyline is always shorter than the curve, so 180 mm could not be exact. The fixtures use analytic arcs and lines.
- **Fixture size.** The first neckline spec was 125.5 x 115.5 mm, far beyond the page limit. The generator's own bounding-box check caught it, and we changed the radii.
- **A subtle reversal bug.** When the walk is reversed, a notch is a physical spot and does not move. Only the order of landmarks reverses. The first draft mapped distances to `L - d`, and review caught it before the tests ran.
- **Print accuracy.** The page must be 1:1. We include a 50 mm bar, an actual-size reminder, and a PDF check of the bar. In real PDFs from Chromium, on one page each for A4 and Letter, the bar is 141.680 pt against 141.732 pt expected, an error of -0.019 mm. The test allows 0.25 mm. Chromium lays lengths on a 1/64 px grid, so a small rounding is expected. Evidence: `evidence/verification/slip-A4.pdf`, `evidence/verification/slip-Letter.pdf`, `evidence/verification/raw/pdf-A4.json`, `evidence/verification/raw/pdf-Letter.json`.
- **Hand-traced input.** A scan trace is an estimate. We say so in the UI and keep tilted photographs outside the accuracy claim. Scale errors (zero or negative distance, missing points) show inline as soon as they happen, and "Open in workbench" stays disabled with a stated reason until the pieces are ready.
- **A found gap.** The verifier could not reach the brief's +6 mm ease case from the sample, because editing ease clears the working copy by design. We added an Example picker that loads the cloak with +6 mm declared on a +6 mm excess (residuals 0.0 / 0.0, match). Clearing the ease gives +6.0 and a mismatch; a collar 12 mm too long is refused.
- **Honest hook status.** See Built with Kiro. The hook is configured and was run directly, but not fired by Kiro.

## Accomplishments

- The signature case works from real geometry and was checked in a browser by someone who did not build the app: 180 / 180 mm, +12 / -12 mm, then 0 / 0 after the move; 80 mm gives +8 / -8; undo restores the original. Evidence: `evidence/verification/raw/gate1.json`.
- Tests on the final tree after a clean `npm ci`: 159 unit and property tests (12 files) and 29 browser tests (Playwright, Chromium), plus a clean type check and production build. Browser console on the production build: 0 errors, 0 warnings. Evidence: `evidence/verification/raw/vitest.txt`, `e2e.txt`, `build.txt`, `console-errors.json`, `console-errors-fix1.json`.
- Measurements stay the same when the window is resized (five viewports), when a trace is rotated or translated, and when the same drawing is scanned at two resolutions. Reversing the walk gives the matching remapped result. Evidence: `evidence/verification/raw/resize-sample.json`, `resolution-equivalence.json`, `reversal.json`.
- Import accuracy: the verifier drew its own scan pairs from known segment lengths (not our samples), one rotated about 35 degrees and one vertical, at 4 and 9 px/mm and at 6 and 5 px/mm. Ruler-defined answer: both lines 120 mm, notch 50 mm from the start on one piece and 44 mm on the other, so residuals -6 / +6 mm. Measured: 120.0 / 120.0 and -6.0 / +6.0 for both pairs. The error is below the 0.05 mm display rounding; the test allows 0.5 mm. The test clicks exact coordinates, so a person clicking by hand will do worse, which is why the UI says "Estimate". Evidence: `evidence/verification/scans/truth.json`, `evidence/verification/raw/import-P4-Q9.json`, `evidence/verification/raw/import-P6-Q5.json`.
- Our own sample pair, run through the public UI in the integration smoke test: both lines 140.0 mm, residuals -8.5 / +8.5 mm, matching the answer key in `public/samples/sample-pair.json`.
- Printed slip, in the exported PDF: old mark at 84.00 mm and new mark at 72.00 mm along the line. Typing 80 moves the exported mark to 80.00 mm ("4.0 mm toward center back"). No ink outside the 10 mm margin on A4 or Letter.
- Keyboard and motion: the whole flow works with the keyboard alone, focus is visible, and with reduced motion on, the playhead jumps to the stop and no animation runs. Evidence: `evidence/verification/raw/keyboard-only.json`, `reduced-motion.json`.
- Production build: `tsc --noEmit` clean, then Vite: 66 modules, JS 224.81 kB, CSS 12.28 kB, `dist/index.html` 0.40 kB.
- Paper check: not done. No ruler reading was taken. The evidence is the digital PDF check: the 50 mm bar measures 49.98 mm in the exported PDF.

## What we learned

- Equal totals say nothing about where the marks are. Show the intervals.
- A tool that refuses to guess is more useful than one that always has an answer. Observations, intent and refusals are part of the product.
- Writing the properties down first (the Kiro spec) found bugs in our own plan before any screen existed.
- An independent oracle matters more than many tests. A test that compares code with itself proves little. The verifier's separate scan generator found no number that disagreed, and it found three user-interface defects that our own tests had not.

## What's next

- More than one internal notch in the import screen (the engine already handles several).
- Pinch zoom on touch screens.
- Firefox, Safari and phone checks. So far only Chromium on Windows.
- Better handling of photographs (perspective correction). Not in scope now.
- Maker review. No costume maker has used it yet.

## Demo video

https://www.youtube.com/watch?v=eUNSHG5t074

## Team

One student: Silver Oak University, expected graduation August 2027.

## Testing instructions for judges

No account or install is needed.

1. Open the app: https://ravaniroshan.github.io/ghost-notch/
2. Press **Walk the seam**. The ghost collar walks the neckline and stops at the shoulder. You should see both 180.0 mm totals and the text "On Collar, the shoulder mark is 12.0 mm late, measured from center back."
3. Press **Apply correction**. Both intervals show 0.0 mm and the verdict is Match. Press **Undo** to restore the original. Type 80 in the collar notch field to see +8.0 / -8.0.
4. To see ease: pick **Cloak collar, +6 ease declared** in the **Example** menu. +6 mm is declared on a +6 mm excess, so both residuals read 0.0 and the verdict is Match. Clear the ease field and the residual becomes +6.0 mm with a mismatch. Pick the collar that is 12 mm too long: the totals differ, and the app says a notch move cannot fix it.
5. Press **Print correction** (it is enabled after a correction is applied). Choose A4 or Letter, turn off "Fit to page" (scale 100%), and print or Save as PDF. The bar should measure 50 mm with a ruler.
6. Try **Check my pattern**. Download the two sample scans from the app. For each scan, set the scale from the 100 mm printed ruler (click the two tall end ticks, type 100), trace the dashed line (5 points), and place the notch on the red tick. For scan B choose "The last point I traced" as the start. Tick "Both pieces start at the same landmark" and open the workbench. Expected: both lines 140.0 mm, notch 62.0 mm on A and 53.5 mm on B, residuals -8.5 / +8.5 mm. A hand trace gives an estimate, so expect a small difference. The result starts as an observation until you confirm the intended ease.
7. Try bad input: a PDF file, a corrupt image, a click outside the image, a notch away from the line, a scale distance of 0. Each shows a message you can recover from, and "Open in workbench" stays disabled with a reason until everything is set.
8. Source and setup: https://github.com/RavaniRoshan/ghost-notch . Commands, all passed on the integrated tree: `npm ci`, `npm run typecheck`, `npm test`, `npm run e2e` (first time: `npx playwright install chromium`), `npm run build`, `npm run preview`.

Keyboard: every control is labelled and the scrubber works with the arrow keys, Home, End and Page Up. With reduced motion on, the animation stops and the static results view is shown.

## Costume Contest category note

Ghost Notch is for the Costume Contest because it serves the person who makes the costume. The example is a vampire cloak collar. The haunting element is the translucent second outline that walks along the first. The app ends on paper: a correction slip that the maker aligns to the collar and uses to mark the new notch. It is fully usable with motion disabled.

## Free access

The app stays free and available through the end of judging, 29 January 2027 Pacific time. It is hosted on GitHub Pages (https://ravaniroshan.github.io/ghost-notch/), which has no expiry date, and the code is public at https://github.com/RavaniRoshan/ghost-notch (default branch `source`).

## Screenshots and footage (repo-relative)

- Mismatch, legible at thumbnail size: `submission/thumbnail.png` (copy of `evidence/verification/screenshots/mismatch-thumbnail-1280x720.png`, 1280x720). The opening frame shows both 180.0 mm totals, the red "12.0 mm late" tag on the dimension line, the three mark glyphs and the interval table. At 320 px wide the totals, the red tag and the red Walk button stay readable; the table text does not.
- Workbench open, walked, corrected: `evidence/verification/screenshots/d2-opening-frame-1366.png`, `workbench-walked-1366.png`, `workbench-corrected-1366.png` (and the `-360` versions). Interval table: `d1-interval-table-1280.png`.
- Check my pattern: `evidence/verification/screenshots/import-result-P4-Q9.png`, `import-screen-1366.png`, `d3-import-errors.png`.
- Refusal when totals differ: `evidence/verification/screenshots/total-mismatch-refusal.png`, `g2-collar-too-long.png`. The +6 ease case: `g2-ease-cleared.png`.
- Print: `evidence/verification/screenshots/print-screen-1366.png`; PDFs `evidence/verification/slip-A4.pdf`, `slip-Letter.pdf`.
- Reduced motion: `evidence/verification/screenshots/reduced-motion-result.png`.
- App screen recording (walk, preview, apply, print screen; 1280x720): `evidence/verification/cloak-walk-to-correction.webm`. This is app footage only, not the final demo video.

## Known limits (say these plainly)

- The physical ruler check of the printed bar is not done. The digital PDF check (bar 49.98 mm) is the evidence.
- Verified in Chromium on Windows only.
- Import supports one internal notch per piece. No pinch zoom.
- The slip for a user import (patch mode, measured-transfer text) was checked as text in unit tests, not as a PDF.
- No costume maker has reviewed the app.

