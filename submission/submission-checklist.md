# Submission checklist

Official deadline: Saturday 5 December 2026, 03:30 IST.
Target: Friday 4 December 2026, 22:00 IST. That leaves 5.5 hours for problems.

Tick a box only after checking it from a signed-out browser or a clean clone. Items marked OWNER need a real person; the owner gave Kiro Crew permission for the Devpost steps.

## Already verified in software (independent verifier, tag `fix-1`)
- [x] Clean `npm ci`, type check, 159 unit tests, 29 browser tests, production build, on tag `fix-1`. Evidence: `evidence/verification-report.md`, `evidence/verification/raw/`.
- [x] 0 console errors and 0 warnings on the production build (gate 6 flows).
- [x] PDF check, A4 and Letter, one page each, 50 mm bar -0.019 mm.
- [x] The three first-round defects (table width, opening frame, inline scale errors) and the +6 example picker are fixed and re-verified. 0 open defects.

## Repository
- [x] Public GitHub repo created. URL: https://github.com/RavaniRoshan/ghost-notch
- [ ] MIT licence visible on the repo front page (the `LICENSE` file is in the repo; GitHub detects it).
- [ ] `.kiro/` is tracked and visible (specs, steering, hooks, agents). `hook-runs.log` stays gitignored.
- [ ] README has the pitch, a 30-second judge walkthrough, setup and verify commands, file types and known limits, and a "Judging materials" section that links `submission/`.
- [ ] `THIRD_PARTY_NOTICES.md` is present (it exists; regenerate with `npm run notices` if dependencies change).
- [x] The verification evidence is committed (screenshots, PDFs, raw JSON, the `.webm`). A privacy sweep of tracked files found one absolute path in the verification report and replaced it.
- [ ] A fresh clone works: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`.

## App
- [x] `dist/` published to GitHub Pages (`gh-pages` branch). URL: https://ravaniroshan.github.io/ghost-notch/
- [ ] Opened from a signed-out or private window. The mismatch shows, Walk the seam works, print works, sample scans download and import, the licence link works.
- [ ] No console errors on load and on the main flow, on the public URL.
- [x] The app stays free and live through 29 January 2027 Pacific time. Host: GitHub Pages, no expiry.

## Video
- [ ] Paper shots: not filmed by an agent. The video uses app screen recording, with rendered shots labelled "rendered, not filmed".
- [ ] Public YouTube video, under 3:00 (target 2:15). URL: VIDEO_URL_PENDING Length: pending
- [ ] Opens on the mismatch within 10 to 15 seconds.
- [ ] Shows paper correction, the import path, one Kiro spec or hook, the corrected marks.
- [ ] Says the hook was run directly and not fired by Kiro.
- [ ] Captions uploaded (`captions.srt`). Check the text matches the final narration.
- [ ] Opened from a signed-out window to confirm it is public.

## Devpost entry
- [ ] Project description in English, from `submission/devpost-draft.md`. All `OWNER:` lines resolved or removed.
- [ ] Kiro write-up from `built-with-kiro.md`.
- [ ] Testing instructions for judges.
- [ ] Thumbnail uploaded: `submission/thumbnail.png` (1280x720; readable at 320 px wide).
- [ ] Costume Contest category selected.
- [ ] Links: repo, public app, video.

## Student details (Best Student Project)
- School: Silver Oak University
- Expected graduation: August 2027
- LinkedIn, institutional email, degree: not in the repo; entered in Devpost fields only if asked

## Physical checks
- Not done: no ruler reading, no paper alignment, no maker review. The digital PDF check (bar 49.98 mm) is the evidence.

## Final
- [ ] Submit on Devpost (owner gave permission) after the video URL is added, then confirm the entry shows as submitted.
- [ ] Re-check repo, URL and video links after submitting.

