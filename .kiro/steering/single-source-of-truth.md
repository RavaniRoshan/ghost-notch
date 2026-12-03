---
inclusion: always
---

# One source of truth for measurement and print

- Every number shown on screen, in text, or printed on the slip comes from `selectDerived(state)` (or `selectInput`) and the pure functions in `src/geometry`. A screen must not recompute lengths, residuals or corrections itself.
- Results are derived, never stored. Do not cache an analysis in component state or in the reducer.
- Print reads the same state as the workbench. The new mark on the slip is the working notch, so it derives from the applied correction. Printable original pieces come from `src/fixtures`.
- The 50 mm bar and all slip geometry use millimetre units in SVG with no viewBox scaling.
- Frozen files (`src/geometry`, `src/fixtures`, `src/state`, `src/shared`, `CONTRACT.md`) change only by an agreed patch. If you need one, propose the exact diff.
- Geometry changes must keep `npm run test:geometry` green. The hook runs it when a file under `src/geometry` is edited.
