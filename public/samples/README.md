# Sample scans for "Check my pattern"

Two original, flat scans of made-up pattern pieces. Use them on the Check my pattern screen.

| File | Role | Resolution | Start landmark (the dot) |
|---|---|---|---|
| `sample-scan-a.png` | reference piece | 5 px per mm (855 x 394 px) | left end |
| `sample-scan-b.png` | second (moving) piece | 8 px per mm (1380 x 643 px) | right end |
| `sample-pair.json` | answer key | | |

Each scan shows a dashed stitching line, a red notch tick across it, a dot at the start end and a printed ruler.
The ruler is exactly 100 mm between its two tall end ticks.

## Try it

1. Choose scan A for the first piece and scan B for the second.
2. Per piece: **Set scale**, click the two tall end ticks of the ruler, type `100`.
3. **Trace line**: click each bend of the dashed line, left to right (5 points).
4. **Place internal notch**: click the red tick.
5. Piece B has its dot at the RIGHT end, so set "Start of line is at" to "The last point I traced". Piece A uses "The first point I traced".
6. Tick "Both pieces start at the same landmark", then **Open in workbench**.

## Expected result (ground truth)

Both lines are 140 mm. The notch is 62.0 mm from the start on A and 53.5 mm on B.

| Interval | Reference A | Moving B | Residual |
|---|---|---|---|
| Start to Match mark | 62.0 | 53.5 | -8.5 mm |
| Match mark to End | 78.0 | 86.5 | +8.5 mm |

Totals match (140 / 140). The mark on B is 8.5 mm early, measured from the start. After you confirm that no ease is intended, the suggestion is to move it 8.5 mm toward End (53.5 to 62.0).
Imports start with intent unconfirmed, so the first reading is an observation.

## How the truth was obtained

Constructed, not measured. `make-samples.mjs` defines each line as four straight segments by length (mm) and heading (degrees), so every length and notch distance is exact by construction. The ruler is drawn at the stated pixels per mm. The pixels are derived from the millimetres, and the expected residuals are plain subtraction of those millimetre numbers. No Ghost Notch code is used to produce them.
The lines are polylines, so clicking the bends reproduces them exactly. Your clicks will not be exact: the tests allow 1.5 mm on a residual (about a 1 px error on every point). See `sample-pair.json` for pixel coordinates, tolerance and reasoning.

Regenerate: `node public/samples/make-samples.mjs`. Uses the Node standard library only.
