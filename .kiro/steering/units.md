---
inclusion: always
---

# Units and conventions

- Every length is millimetres after calibration, held at full precision. Round only when showing (`formatMm`, `formatSignedMm`). Never round inside geometry, state or print layout.
- Frame: x right, y down (SVG). Image pixels are the image file's own grid. Convert pixels to mm only through `calibrate` and `traceToPath`.
- Residual is `moving - reference - ease`. Late means farther from the start landmark than the reference mark. The worked tables are in `CONTRACT.md`; change them there first.
- Do not hand-type a measurement into a fixture or a test. Generate it (`npm run fixtures`) or compute it by an independent method (`npm run oracle`).
