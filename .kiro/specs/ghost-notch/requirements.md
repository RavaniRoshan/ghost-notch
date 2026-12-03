# Requirements: Ghost Notch

Ghost Notch checks where the notches of two pattern pieces meet, explains any gap in plain words, previews a fix, and prints that fix at actual size.
Requirements use EARS (Easy Approach to Requirements Syntax). "The app" is the static web app. Section numbers cite `CONTRACT.md`.

## Glossary

- **Notch**: a mark on a stitching line that should meet its partner on the other piece when pinned.
- **Reference / moving piece**: the piece that stays fixed / the piece whose notch may move.
- **Interval**: the stretch of stitching line between two landmarks.
- **Residual**: moving length - reference length - declared ease, per interval.
- **Observation**: a difference reported while the maker has not confirmed the design intent.

## R1 Measurement

1. The app shall store every length in millimetres after calibration at full precision and shall round only when displaying.
2. When two pieces are loaded, the app shall compute interval lengths from cumulative arc length of the actual piece geometry.
3. The app shall compute `residual = moving length - reference length - declared ease` for each interval and shall keep the cumulative notch offset separate from each interval residual.
4. Where the measurement tolerance is set, the app shall treat a residual whose magnitude is at most the tolerance as within tolerance. The default tolerance shall be 2 mm and shall be editable.
5. If the maker has not confirmed the design intent, then the app shall label a difference an observation and shall not recommend a notch move.

## R2 Diagnosis

1. When the user presses "Walk the seam", the app shall move the second piece's outline along the reference stitching line, matching position and tangent by distance travelled.
2. When the walk reaches the first mismatch, the app shall stop, show both marks and a dimension line, and state which mark is late or early, by how much, measured from which landmark and on which piece.
3. The app shall show an interval table that makes visible how equal seam totals can hide opposite interval errors.
4. While reduced motion is requested by the system or the in-app toggle, the app shall jump to the stop position and show the static results instead of animating.
5. The app shall provide pause, replay and a keyboard-operable scrubber, all driven by one travelled-distance value.

## R3 Correction

1. Where the declared intent and the totals support it, the app shall recommend moving one moving-piece notch by the signed distance that brings every interval within tolerance, and shall show the new distance.
2. If the seam totals differ by more than the tolerance beyond declared ease, then the app shall refuse to recommend a move, state what still differs and say the paper pattern needs review.
3. If a move would place the mark outside the traced line between its neighbours, then the app shall refuse it with a plain explanation.
4. The app shall let the maker move a notch by typed value or step buttons, undo, redo, revert to the original, and compare with the original. The original geometry shall be preserved.
5. When the maker changes scale, trace, direction, reference, intended ease, tolerance or a notch, the app shall clear any stale result or pending correction and recompute from the current inputs.

## R4 Import ("Check my pattern")

1. When the maker supplies two local JPG or PNG images, the app shall process them in the browser with no upload.
2. For each image the app shall let the maker mark two scale points, enter their known distance in millimetres, trace an open stitching line with zoom, pan and undo, set its direction, and place an internal notch by projecting it onto the trace.
3. The app shall store trace points as unrounded floats in the image's own pixel grid so that zoom, pan, display size and backing-store scaling cannot change a measurement.
4. If a file is unsupported, a scale is missing, two points coincide or are too close, a trace has too few points or a zero-length segment, or a point is out of bounds, then the app shall explain the problem and how to recover, and shall keep the user's other work.
5. The app shall label results from hand-traced scans as estimates and shall state that a tilted photograph is outside the accuracy claim.
6. The app shall let the user replace either image and start over.

## R5 Print

1. The app shall provide a print preview and system printing or Save as PDF for the correction slip, at actual size, for A4 and US Letter.
2. The slip shall show the moving piece's stitching line, the old and new marks with distinct shapes and text, the direction and movement in millimetres, two registration references and a true 50 mm calibration bar.
3. The slip shall fit inside a 190 x 255 mm safe area on both page sizes and the app shall remind the user to turn off "fit to page".
4. If the drawing does not fit at 1:1, then the app shall not shrink it and shall show the measured transfer instruction and the specific limit.
5. The printed new mark position shall derive from the applied correction in state.

## R6 Delivery

1. The app shall build to static files that work from any static host path and shall need no backend, account or model credits.
2. The repository shall contain an MIT licence, a lockfile, the spec, steering and a project hook, and the app shall show a licence link.
3. The app shall be usable with the keyboard, show visible focus, use labels not colour alone, and remain usable with motion disabled.
4. At 360 x 740 and 1366 x 768, the first viewport shall show both seam totals, the shoulder mismatch and the "Walk the seam" button without scrolling.

## Out of scope

3D fitting, AI pattern generation, automatic tracing, accounts, payments, a marketing site, tilted-photo correction.
