# Demo script, about 2:15

Open on the mismatch within 12 seconds. Narration is written for a calm read. Keep the ruler in view whenever paper is shown. Label anything not shot live. No paper was filmed: paper shots are rendered from the app and labelled "rendered, not filmed".

| Time | Picture | Narration |
|---|---|---|
| 0:00 to 0:12 | Paper collar pinned on paper neckline. The shoulder marks miss. Cut to the app on opening: both marks, the dimension line and the red "12.0 mm late" tag are already visible. | "Both seams are 180 millimeters. Pin this cloak at the shoulder and one mark lands 12 millimeters late." |
| 0:12 to 0:30 | Press Walk the seam. Ghost collar walks and stops at the shoulder. Show the interval table with residuals +12.0 and -12.0. | "Ghost Notch walks the second piece along the first and stops at the first mismatch. The table shows why: plus 12 here, minus 12 there. The totals agree and hide it." |
| 0:30 to 0:42 | Show the text "the shoulder mark is 12.0 mm late, measured from center back". Show the ease and tolerance fields. | "It says which mark, how far, and from where. You set the ease you meant. If you have not, it only reports an observation." |
| 0:42 to 1:00 | Apply correction: both intervals 0.0. Type 80, show +8.0 and -8.0. Undo. | "Move the collar mark 12 millimeters toward center back. Both intervals go to zero. Totals and curve stay the same. Try 80 and it changes. Undo brings the original back." |
| 1:00 to 1:15 | Print screen, A4 and Letter, actual-size note. Rendered slip with the 50 mm bar (rendered, not filmed). The exported PDF measures the bar at 49.98 mm. | "Print the correction at actual size. The bar is 50 millimeters. Check it with a ruler." |
| 1:15 to 1:27 | Slip aligned to the paper collar. Mark the new notch (rendered, not filmed). | "Line up the two reference marks, and mark the new notch." |
| 1:27 to 1:45 | Check my pattern with the sample scans: set scale, trace, notch, open workbench. Short cuts. | "Use your own pattern. Load two flat scans, set the scale from a known distance, trace the line, and mark the notch. The result is an estimate, and it says so." |
| 1:45 to 1:52 | Result of a second pair made from a ruler-defined drawing (`evidence/verification/screenshots/import-result-P4-Q9.png`): totals 120.0 / 120.0, residuals -6.0 / +6.0. | "On a fresh pair drawn from known lengths, the estimate was minus 6 and plus 6 millimeters. The drawing says minus 6 and plus 6." |
| 1:52 to 2:04 | `.kiro/` folder: spec properties, steering, hook file. Terminal: `npm run test:geometry`, which is what the hook runs: 3 files, 66 tests passed. Caption on screen: "Run directly, not fired by Kiro." | "We began with a Kiro spec and twelve correctness properties. The geometry hook is configured. Here we ran its tests directly. Kiro did not fire it." |
| 2:04 to 2:15 | Both notches meeting in the app after the correction. Public URL on screen: ravaniroshan.github.io/ghost-notch. | "Check your pattern before you cut. Ghost Notch." |

Read-aloud timing: take it from the length of the final voice-over audio. It must fit about 2:15 and stay under 3:00. If it runs long, cut the 80 millimeter line first.

Footage that already exists: `evidence/verification/cloak-walk-to-correction.webm` (app walk, preview, apply, print screen, 1280x720, recorded on the fixed build).

Rules for the cut:
- Total under 3:00. Target 2:15.
- Show the real app. Do not mock any screen.
- Do not claim a maker tested it unless that happened.
- Do not say Kiro fired the hook.
- Do not show a folder path with a user name. Run the terminal from the repo root.
