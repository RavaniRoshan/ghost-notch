# Design: Ghost Notch

## Shape of the system

```
src/geometry   pure TypeScript, mm, no React        (frozen foundation)
src/fixtures   generated demo pieces + named cases    (frozen foundation)
src/state      useReducer + context, selectors        (frozen foundation)
src/shared     marks, strings, tokens, page rules     (frozen foundation)
src/workbench  walk, diagnose, correct                (worker)
src/import     scans, scale, trace, notch             (worker)
src/print      slip, A4/Letter, 50 mm bar             (worker)
```

One source of truth: every number on screen or paper is read from `selectInput` / `selectDerived` of the same state, which call the same `analyze` and `suggestCorrection`. No screen computes its own lengths.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Curve representation | Analytic pieces (line, arc, cubic) with cumulative arc length | A flattened polyline is always shorter than the curve, so 180 mm could never be exact. Flattening (0.005 mm chordal) is only for drawing and projection. |
| Fixture generation | Closed-form arcs and lines from a committed spec; no engine imports | The generator cannot share a bug with the engine. Notches come from arc-length inversion. |
| Test oracle | Hand sums, closed-form arcs, and a Python standard-library Simpson integration written to `expected.json` | An implementation compared with itself proves nothing. |
| Results | Derived by selectors, never stored | A stored result can go stale. The only stored derived thing is `pending`, and a test checks it matches the current suggestion. |
| Input vs notch edits | Input edits clear the working copy and history; notch edits push history | The maker's notch moves are the only thing that should survive re-walking. |
| Direction | Stored trace stays as drawn; `startsAt` and `walkReversed` map it to walk order in one place (`selectInput`) | Reversal and swap are two tested pure functions (`reverseWalk`, `swapReference`). |
| Swap | Ease is negated | Keeps the maker's intent; residuals negate. |
| Units of change | Signed delta in the walk direction plus text naming the landmark | The sign alone is easy to misread; the text is the user-facing form. |
| Print | Runtime-injected `@page`, SVG with mm sizes, safe area 190 x 255 mm | A static `@page` cannot switch A4 and Letter. |
| Static hosting | Vite `base: './'`, no router, assets via `BASE_URL` | Works from any sub-path. |

## Sign conventions (summary; worked tables are in CONTRACT.md)

late = moving mark farther from the start landmark than the reference mark after removing ease.
Signature case: Center back to Shoulder +12, Shoulder to Front -12, totals 180/180. Correction -12 (toward center back).

## Correctness properties

P1. Analytic length of each fixture path is 180 mm (error below 1e-9) and agrees with the independent Simpson integration (1e-9 for lengths, 1e-6 for points).
P2. Flattening stays within the stated chordal tolerance and within 0.01 mm of the analytic length.
P3. For every distance `d`, `walkPose` puts the moving point on the reference point with equal tangents (error below 1e-9).
P4. Rotating or translating a path preserves its length; scaling by `k` multiplies it by `k`.
P5. Calibrating the same input at 1x and 2x image resolution gives the same mm geometry.
P6. `project(pointAt(d))` returns `d` for points on the curve; ties go to the lowest distance; far points are rejected.
P7. Reversing the walk keeps each physical interval residual and the verdict; reversing twice restores the input.
P8. Swapping the reference negates every residual and keeps the verdict, and negates the ease.
P9. Residual is zero where declared ease equals the excess length; clearing ease changes the verdict.
P10. A suggested move always yields a match, never changes either total, and lands inside its neighbours.
P11. If the totals are incompatible no notch position produces a match (the suggestion is refused).
P12. After any input edit, `working`, `past`, `future`, `pending`, `compare` and the playhead are cleared; at any time a stored `pending` equals the current suggestion.
P13. Undo restores the previous working copy; revert restores the original; the original piece data never changes.
P14. The printed new-mark position equals `fromD + delta` of the applied correction (checked by the verifier in the PDF).
P15. The 50 mm bar measures 141.732 pt in the PDF.

## Open questions carried forward

- Cubic bounding boxes use a 0.001 mm flattening, not derivative roots (error 0.001 mm).
- Physical ruler verification on printed paper needs a person.
