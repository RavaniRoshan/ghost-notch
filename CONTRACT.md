# Ghost Notch contract (v1)

This file freezes what the three screen workers and the integrator share. A worker who needs a change to a
frozen file does not edit it. They report `question` with the exact diff they want.

Frozen: `CONTRACT.md`, `package.json`, `package-lock.json`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`,
`playwright.config.ts`, `index.html`, `src/geometry/**`, `src/fixtures/**`, `src/state/**`, `src/shared/**`,
`src/App.tsx`, `src/main.tsx`, `scripts/**`, `.kiro/**`, `LICENSE`, `.gitattributes`, `.editorconfig`, `.gitignore`.

## 1. File ownership map

| Owner | May edit |
|---|---|
| workbench worker | `src/workbench/**` |
| import worker | `src/import/**`, `public/samples/**` |
| print worker | `src/print/**`, `public/printables/**` |
| integrator | everything else that is not frozen above, plus approved patches to frozen files |
| verifier | `e2e/**`, `evidence/verification-report.md` |
| foundation (this round) | all frozen paths |

Rules:

- Tests for a screen live inside that screen's directory (`src/workbench/*.test.ts(x)`). Name DOM tests `*.dom.test.tsx` (jsdom).
- CSS class prefixes: `wb-` workbench, `im-` import, `pr-` print. Use CSS files inside your directory.
- Nobody but the foundation touches `package.json` or the lock file. Need a package? Report `question`.
- Check yourself before you report done: `npm run ownership -- <base-ref> <branch>` exits non-zero on files outside your paths.
  Example: `npm run ownership -- foundation-v1 HEAD workbench` (the third argument is `workbench|import|print|integrator|verifier`).
- Every asset URL is built from `import.meta.env.BASE_URL` (`base` is `./`). No history-API routes. No CDN fonts.
- Windows PowerShell 5.1: no `&&`. Use separate commands.

## 2. Units, coordinates, directions

- Every length is millimetres (mm) after calibration, at full precision. Round only when showing (`formatMm`, `formatNumber`, `formatSignedMm`).
- Frame: x to the right, y down (SVG). Angles in radians; positive turns clockwise on screen.
- Image px coordinates are stable: unrounded floats on the image's own pixel grid (0,0 = top-left of the file's pixels), y down.
  They never depend on zoom, pan, CSS size or devicePixelRatio. Convert pointer events to image px in exactly one place (import worker),
  using the inverse of the display transform, and test it with a fake zoom/pan.
- Calibration: two image-px points and the known mm between them. `mmPerPx = knownMm / pxDistance`. mm point = px point times `mmPerPx` (uniform; origin and y direction unchanged).
  Refused: non-finite input, `knownMm <= 0`, coincident points, points closer than `MIN_CALIBRATION_PX` (10 px).
  The same input at 2x pixel size gives the same mm (agreement within 1e-9 relative).
- Flat, uniformly scaled inputs only. A tilted photograph is outside the accuracy claim (`STRINGS.tiltedPhoto`).
- Distances along a path are arc length from the path start, in mm.

### Walk, landmarks, intervals

- A walk starts at a shared start landmark (`landmarks[0]`, "Center back" in the sample) and ends at `landmarks[last]` ("Front").
  `landmarks` = start, interior marks, end. Interior marks are the notches. Sample: `Center back`, `Shoulder`, `Front`.
- Interval `i` runs from landmark `i` to `i+1`.
- `residual = movingLength - referenceLength - declaredEase`.
- `declaredEase` per interval is "how much longer the moving piece is meant to be". Positive = moving longer by design. Stored in canonical order, moving minus reference.
- `cumOffset` (per row, at the interval end) = moving mark distance - reference mark distance - cumulative ease from the start. It is NOT the interval residual.
  Row 1: `cumOffset == residual`. The end row's `cumOffset` equals the total residual.
- Within tolerance means `|x| <= tolerance + 1e-9` (so exactly 2.0 mm passes a 2 mm tolerance).
- Compatible totals: `|sum(moving) - sum(reference) - sum(ease)| <= tolerance`.
- Late/early: a moving mark is **late** when its `cumOffset > 0`, meaning it sits farther along the walk direction from the start landmark than the reference mark (after removing ease). **Early** when `< 0`.
- Verdict: `match` (nothing outside tolerance, totals compatible), `mismatch` (something outside, intent confirmed), `observation` (something outside, intent not confirmed). Imports start with `intentConfirmed = false`.
- First mismatch: the first landmark `j >= 1` where `|residual[j-1]| > tol` or `|cumOffset[j]| > tol`. Totals that disagree are found at the end landmark.

### Signs and worked tables (these are tested; the oracle numbers come from `src/fixtures/expected.json`)

**A. Signature case** (neckline = reference, collar = moving, walk Center back to Front, ease 0, tol 2)

| Interval | Reference | Collar | Ease | Residual | cumOffset |
|---|---|---|---|---|---|
| Center back to Shoulder | 72.0 | 84.0 | 0 | +12.0 | +12.0 |
| Shoulder to Front | 108.0 | 96.0 | 0 | -12.0 | 0.0 |
| Total | 180.0 | 180.0 | 0 | 0.0 | |

Verdict `mismatch`. First mismatch: Shoulder, offset +12, "On Collar, the shoulder mark is 12.0 mm late, measured from center back."
Suggestion: notch 0, `delta = -12` (toward center back), from 84.0 to 72.0. After the move: 72/108 and rows 0.0 / 0.0, verdict `match`.

**B. Collar mark at 80 mm** (moving notch 80): rows +8.0 / -8.0, totals 180/180, suggestion `delta = -8`, new distance 72.

**C. Reversed walk** (Front to Center back): landmarks `Front, Shoulder, Center back`, ease reversed, notch distances `L - d`.

| Interval | Reference | Collar | Residual | cumOffset |
|---|---|---|---|---|
| Front to Shoulder | 108.0 | 96.0 | -12.0 | -12.0 |
| Shoulder to Center back | 72.0 | 84.0 | +12.0 | 0.0 |

The same physical gap reads "12.0 mm early, measured from front". The suggestion is `delta = +12` (collar notch 96 to 108).
In stored terms that is the same physical move: the mark goes toward center back. Stored notches never change sign meaning; only the walk-frame delta flips.

**D. Swapped reference** (collar = reference, neckline = moving; ease is negated: moving minus reference):

| Interval | Reference (collar) | Moving (neckline) | Residual |
|---|---|---|---|
| Center back to Shoulder | 84.0 | 72.0 | -12.0 |
| Shoulder to Front | 96.0 | 108.0 | +12.0 |

Every residual negates (`residual' = -residual`). "On Neckline, the shoulder mark is 12.0 mm early." Suggestion on the neckline: `delta = +12` (72 to 84).

**E. Move -12 = toward center back** in the walk Center back to Front. A move toward the start landmark is negative; toward the end landmark is positive.
The suggestion `text` names the landmark and says "toward center back" or "toward front". UIs should show the text, not the sign alone.

**F. Ease**: collar variant (186 mm, notch 78), ease `[+6, 0]`: rows 72/78 (+6 declared) residual 0.0, 108/108 residual 0.0. Verdict `match`. With ease cleared to `[0, 0]`: residuals +6.0 / 0.0, totals residual +6.0, verdict `mismatch`, suggestion refused `totals_incompatible`.

**G. Total-length mismatch**: collar variant 192 mm, notch 84: residuals +12.0 / 0.0, totals 192 vs 180, residual +12. Suggestion refused `totals_incompatible`. Moving a notch never changes a total.

### Refusal reasons (`Suggestion.status === 'refused'`)

| reason | meaning |
|---|---|
| `intent_unconfirmed` | `intentConfirmed` is false. The difference is an observation. |
| `totals_incompatible` | `|total residual| > tolerance`. A notch move cannot change a seam length. |
| `out_of_trace` | The new mark would sit outside the open interval between its neighbouring marks (and so off the trace). |
| `residuals_dont_cancel` | No single notch move brings every interval within tolerance. |

A refusal always carries `stillDiffers` (rows still outside tolerance, before any move or after the best single move) and a plain-text `text` that ends with "Leave the paper pattern for review."
`nothing_to_correct` is returned when there is no mismatch. The suggested notch is the one at the first mismatch landmark when it is interior, then the others in order.

## 3. Geometry API (`src/geometry`)

```ts
// paths: analytic pieces (line | arc | cubic). Plain JSON. Treat as immutable (lengths are cached by identity).
pathLength(path): number                         // arcs/lines exact, cubics Gauss-Legendre (composite, 5-point, 32 panels)
cumulativeLengths(path): number[]                // start distance of each segment, then total
pointAt(path, d): Pt;  tangentAt(path, d): Pt    // unit tangent; RangeError outside [0, L] (1e-9 slack)
reversePath(path): AnalyticPath
transformPath(path, matrix), similarity(theta, scale, tx, ty)   // similarity transforms only
polylinePath(pts): AnalyticPath                  // straight segments
flatten(path, tol = FLATTEN_TOLERANCE_MM /*0.005*/): Polyline   // chords within tol of the curve; vertices carry exact s
checkFlatten(path, poly): { lengthError, maxSag }               // the checked error (tests assert maxSag <= tol, lengthError <= 0.01 mm)
pathBounds(path): BBox;  toSvgPathData(path): string
project(path, p, { maxDistance }): ProjectionResult
  // nearest point; ties (within 1e-9 mm) go to the lowest distance along the path; result s refined on the true curve;
  // { ok:false, reason:'too_far' | 'invalid' } when rejected. s is in [0, L].
calibrate(a, b, knownMm): Result<Calibration, CalibrationError>
pxToMm(cal, p): Pt
traceToPath(pointsPx, cal): Result<AnalyticPath, TraceError>    // insufficient_points | zero_length_segment | non_finite
walkPose(refPath, movingPath, d): WalkPose     // matrix to apply to the moving piece's own coordinates; point+tangent match at d
analyze(input: IntervalInput): Analysis
describeMismatch(input, analysis?): MismatchDescription | null
suggestCorrection(input): Suggestion
reverseWalk(input): IntervalInput              // remaps landmarks, notches (L-d) and ease
swapReference(input): IntervalInput            // swaps roles, negates ease
formatMm(v, digits=1), formatSignedMm, formatNumber   // U+2212 minus sign; "-0.0" never printed
```

Flattening statement: the stored polyline is within 0.005 mm of the analytic curve (chordal tolerance) and within 0.01 mm of its length. Measurements use the analytic form, not the polyline.
Notch positions must be strictly between neighbours and the ends (`0 < d < L`). Projecting onto an end gives `s = 0` or `L`: the import UI must reject that as "not an internal notch".

## 4. Fixtures (`src/fixtures`)

Generated by `npm run fixtures` (`scripts/gen-fixtures.mjs` from `scripts/fixture-spec.json`, closed-form arcs and lines, no engine code). Output: `src/fixtures/generated.json`.

- `pieces.neckline` (reference, one gentle arc pair) and `pieces.collar` (line plus S-curve). Visibly different. Each stitching line is exactly 180 mm. Notches at 72 mm (neckline) and 84 mm (collar), found by closed-form arc-length inversion.
- `cutEdge` is the stitching line offset by 10 mm, display only, never measured.
- `bbox` includes the cut edge; every piece fits 175 x 90 mm.
- Variants: `pieces.collarEase` (186 mm, notch 78), `pieces.collarLong` (192 mm, notch 84).
- Cases: `cases.signature`, `cases.ease` (ease `[6, 0]`), `cases.totalMismatch`. `caseInput(case)` builds an `IntervalInput`.
- Both pieces start at (0,0) heading +x, so at `d = 0` the walk pose is the identity. The workbench translates for layout.
- Labels: `LANDMARKS = ['Center back','Shoulder','Front']`; piece names `Neckline`, `Collar`.
- Independent check: `scripts/oracle.py` (Python standard library only) integrates the generated segments with Simpson's rule and writes `src/fixtures/expected.json`. Tests read it.

## 5. State (`src/state`)

`useReducer` plus context. The only state library. `AppStateProvider`, `useAppState()`, `useDispatch()`.

```ts
interface AppState {
  screen: 'workbench' | 'import' | 'print';
  revision: number;                 // bumps on every measurement change (inputs, notch edits, undo/redo/revert)
  pieces: [PieceInput, PieceInput]; // originals, never edited by notch moves
  referenceId: string;              // the other piece is the moving piece
  landmarks: string[];              // canonical order, start first
  walkReversed: boolean;
  ease: number[];                   // canonical order, moving minus reference
  tolerance: number;                // mm, default 2
  intentConfirmed: boolean;         // true for the sample, false for imports
  working: number[] | null;         // moving piece notches (stored-trace distance) after edits; null = original
  past: (number[] | null)[]; future: (number[] | null)[];
  pending: Pending | null;          // previewed, not yet applied
  compare: boolean;                 // show original beside working copy
  paper: 'A4' | 'Letter';
  ui: { playhead: number; playing: boolean; reducedMotion: boolean | null };
  lastError: { code: string; message: string } | null;
}
```

`PieceInput`: `id, name, source ('sample'|'imported'), estimate, analytic (mm path, samples) | tracePx + scale (imports), image, cutEdge, startsAt ('first'|'last'), notches, endsIdentifiable`.
`notches[i]` is the mark for `landmarks[i+1]`, as a distance along the STORED trace from its first point. When `startsAt === 'last'` the stored trace runs end-landmark to start-landmark, so distances descend. The geometry conversion to mm is `calibrate` + `traceToPath`, called inside `resolvePath`. Import never converts.

Actions (all pure, `reducer(state, action)`):

| Kind | Actions |
|---|---|
| navigation | `NAVIGATE {screen}`, `LOAD_SAMPLE`, `START_IMPORT` (blank pieces, landmarks `Start/Match mark/End`, `intentConfirmed=false`, screen import), `START_OVER` (back to the sample on the workbench, clears everything), `DISMISS_ERROR` |
| input edits | `SET_PIECE`, `SET_SCALE`, `SET_TRACE`, `SET_PIECE_NOTCHES`, `SET_STARTS_AT`, `SET_ENDS_IDENTIFIABLE`, `SET_WALK_REVERSED`, `SET_LANDMARKS`, `SET_REFERENCE`, `SET_EASE`, `SET_INTENT_CONFIRMED`, `SET_TOLERANCE` |
| working copy | `SET_NOTCH {index, d}`, `MOVE_NOTCH_BY {index, delta}`, `PREVIEW_CORRECTION`, `CLEAR_PENDING`, `APPLY_CORRECTION`, `UNDO`, `REDO`, `REVERT`, `SET_COMPARE {on}` |
| presentation | `SET_PLAYHEAD {d}`, `SET_PLAYING`, `SET_REDUCED_MOTION`, `SET_PAPER` |

Rules:

- **Input edit** (scale, trace, notch placement on import, direction/startsAt, walk reversal, landmarks, reference, ease, intent, tolerance, piece replacement) clears `working`, `past`, `future`, `pending`, `compare`, and the playhead, and bumps `revision`. Property-tested: no stale correction survives.
- **Notch edit** (`SET_NOTCH`, `MOVE_NOTCH_BY`, `APPLY_CORRECTION`) pushes the previous `working` onto `past`, clears `future` and `pending`, resets the playhead, bumps `revision`. `index` and `d` are in the walk frame of the moving piece. A new position must be strictly between its neighbours or `lastError.code === 'out_of_trace'` is set and nothing else changes.
- `REVERT` returns to the original (undoable). `UNDO`/`REDO` walk `past`/`future`.
- `SET_REFERENCE` negates `ease` so the maker's intent is kept (residuals negate).
- Nothing derived is stored. Read results through selectors, so they cannot be stale:
  `selectDerived(state)` -> `{ input, original, analysis, originalAnalysis, suggestion }` (cached per state object),
  `selectInput(state, original?)`, `selectAnalysis`, `selectOriginalAnalysis`, `selectSuggestion`, `referencePiece`, `movingPiece`, `movingNotches`, `resolvePath(piece)`, `canUndo`, `canRedo`, `isModified`, `walkToStored`.
- The working copy changes only the moving piece's notch positions. Its curve and total length never change.
- Animation: one parameter `d` (mm walked). The scrubber and the animation both set it with `SET_PLAYHEAD` (or keep it local); this never changes a measurement. Reduced motion (system setting or the in-app toggle `ui.reducedMotion`) jumps `d` to the first-mismatch stop (`firstMismatch.refD`) and shows the static results. It does not merely slow the animation.
- Print reads `selectInput(state)` for the working copy and `selectInput(state, true)` for the original. The slip is for the moving (non-reference) piece. The printed new mark is the working notch, so the exported position derives from the applied correction.
- Import writes `PieceInput` with `source: 'imported'`, `estimate: true`, raster-space `tracePx`, `scale`, and `intentConfirmed` stays false until the maker confirms. Both pieces share landmark names, written once through `SET_LANDMARKS`.

## 6. Slip, page and print rules

- Slip safe area: **190 x 255 mm**, centred on the page, for both A4 (210 x 297) and US Letter (215.9 x 279.4). `slipSafeArea(paper)` returns it. It is the smaller width and smaller height minus a 10 mm margin (`SLIP`).
- Everything on the slip, including the 50 mm bar, reference marks, text, the collar line and the old/new marks, fits inside it. Fixtures are at most 175 x 90 mm.
- The 50 mm calibration bar uses `width="50mm"` on an SVG with no `viewBox` scaling, or a mm-based rule, never percentages. Expect 141.732 pt in PDF.
- Page size: a static `@page` cannot switch by class. The print screen injects `pageCss(paper)` into `<style id="gn-page">` at runtime and removes it when it leaves. `margin: 0`, so the layout owns the margins.
- Never silently shrink. If the correction area does not fit 190 x 255 mm at 1:1, show the measured transfer instruction and say which limit stopped printing.
- User work prints a local patch around the repair at 1:1. References are identifiable trace ends when `endsIdentifiable` is true and they fit.
- "Fit to page" is a manual browser setting. Tests use `preferCSSPageSize` and bypass it. The screen shows `STRINGS.fitToPage`.
- Marks: reference = solid triangle, old = open square with a cross, new = solid circle in a ring (`MarkGlyph`). Always add text labels. Use these on the screen and the slip.

## 7. Selectors and accessible names for e2e

Every item below must exist with that `data-testid` AND that accessible name (the visible text or `aria-label`). Add more freely; do not rename these.

Workbench (`src/workbench`)

| data-testid | Accessible name / content |
|---|---|
| `walk-the-seam` | button "Walk the seam" |
| `pause` | button "Pause" (toggle text may become "Play") |
| `replay` | button "Replay" |
| `scrubber` | range input "Travel along the seam", min 0, max = reference length, step 0.1, value = walked mm (`aria-valuetext` "72.0 mm") |
| `tolerance-input` | number input "Tolerance (mm)" |
| `ease-input-{i}` | number input "Intended ease, {interval name} (mm)" |
| `intent-confirmed` | checkbox "I confirm this ease is intended" |
| `notch-input-{i}` | number input "{Piece} {landmark} mark position (mm from {start})" |
| `notch-step-minus` / `notch-step-plus` | buttons "Move mark 1 mm toward {start}" / "Move mark 1 mm toward {end}" |
| `preview-correction`, `apply-correction` | buttons "Preview correction", "Apply correction" |
| `undo`, `revert`, `compare` | buttons "Undo", "Revert to original", toggle "Compare with original" |
| `reference-select`, `swap-reference` | "Reference piece" select, button "Swap reference" |
| `direction-toggle` | "Walk direction" toggle |
| `reduced-motion` | checkbox "Reduce motion" |
| `interval-table` | table, name "Intervals" ; rows `interval-row-{i}` |
| `total-reference`, `total-moving` | text with the unit, for example "180.0 mm" |
| `verdict` | text; attribute `data-verdict="match|mismatch|observation"` |
| `mismatch-text` | the `describeMismatch` text (or the suggestion refusal text) |
| `estimate-label` | `STRINGS.estimate` when any piece is an import |
| `print-correction`, `check-my-pattern`, `start-over` | buttons named "Print correction", "Check my pattern", "Start over" |

Import (`src/import`)

`import-file-a`, `import-file-b` (file inputs "Choose image for {piece}"), `replace-image-a/b`, `scale-point-{a|b}-{1|2}` (focusable markers, arrow keys step), `scale-mm-{a|b}` (number input "Known distance between the scale points (mm)"), `trace-canvas-{a|b}`, `trace-undo`, `trace-zoom-in`, `trace-zoom-out`, `trace-step-{up|down|left|right}`, `starts-at-{a|b}` ("Start of line is at"), `place-notch-{a|b}`, `confirm-start` ("Both pieces start at the same landmark"), `import-error` (role alert, with a recovery hint), `tilted-notice`, `estimate-label`, `import-open-workbench` ("Open in workbench"), `import-start-over`.

Print (`src/print`)

`paper-A4`, `paper-Letter` (radios "A4", "US Letter"), `print-now` ("Print or save as PDF"), `fit-to-page-reminder`, `slip` (the page; attribute `data-paper`), `slip-bar-50mm`, `slip-old-mark`, `slip-new-mark`, `slip-movement` (movement in mm, direction), `slip-registration-1`, `slip-registration-2`, `transfer-instruction`, `print-limit`, `back-to-workbench`.

App shell: `screen` (attribute `data-screen`), `licence-link`.

## 8. First-viewport rule (10 seconds)

On first load, with no scrolling, at **360 x 740** and **1366 x 768**: the bounding boxes of `walk-the-seam`, `total-reference`, `total-moving` and `mismatch-text` (and `verdict`) lie fully inside the viewport. The user sees "180.0 mm", "180.0 mm" and the shoulder mismatch ("12.0 mm late") and the button "Walk the seam". Reduced motion is respected. The app opens on the workbench with the sample loaded.

## 9. Tests, tools, versions

Node 20+ (tested on 24), npm lockfile install (`npm ci`), Vite 5, React 18, TypeScript 5.9, Vitest 2, fast-check 4, Playwright 1.65.2 (Chromium), pdfjs-dist 4.10 (for PDF inspection in e2e), Python 3 standard library for the oracle.
Commands: `npm run dev` (127.0.0.1:5170), `npm run build`, `npm run preview` (127.0.0.1:4173), `npm run typecheck`, `npm test`, `npm run test:geometry`, `npm run e2e`, `npm run fixtures`, `npm run oracle`.
`file://` does not work (module scripts). Serve with `npm run preview`.
