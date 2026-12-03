---
inclusion: always
---

# Input uncertainty

- Tolerance is a user parameter (default 2 mm). Never hard-code it in a screen.
- Anything measured from a hand-traced scan is an estimate and carries the estimate label (`STRINGS.estimate`). Say what limits it: two scale points, trace placement, image resolution.
- The maker's design intent (ease) is an input. If it is not confirmed, report an observation, never a fault, and do not recommend a move.
- Flat, uniformly scaled inputs only. A tilted photograph is outside the claim (`STRINGS.tiltedPhoto`).
- When a correction cannot be supported (totals incompatible, mark would leave the trace, no single move fixes every interval), refuse, say what still differs, and send the maker back to the paper pattern. Do not guess.
- Store trace points as unrounded image-pixel floats. Zoom, pan and display size are presentation, never measurement.
