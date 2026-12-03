# Ghost Notch

Two pattern pieces are sewn along a seam. Their notches should meet. Ghost Notch walks one piece along the other, shows where the first notch fails to meet by how many millimetres, proposes one notch move, and prints a correction slip at actual size.

The sample: a neckline (72 mm to the shoulder notch, 108 mm after) and a collar (84 mm, 96 mm). Both seams are 180.0 mm, so a length check passes. The shoulder notch is still 12.0 mm late. The error cancels out over the whole seam.

Everything runs in the browser. Nothing is uploaded.

## 30-second judge walkthrough

1. Open the app. You land on the workbench. Without scrolling you see `180.0 mm` and `180.0 mm`, the verdict, and "On Collar, the shoulder mark is 12.0 mm late, measured from center back."
2. Press **Walk the seam**. The ghost collar walks along the neckline and stops at the shoulder mark. The table shows offsets +12.0 and 0.0, residuals +12.0 and -12.0.
3. Press **Apply correction**. Both residuals read 0.0 mm and the verdict becomes Match. **Undo** and **Revert to original** go back.
4. Press **Print correction**. The slip shows the old mark, the new mark, "toward center back", a 50 mm check bar, and two registration references. Choose A4 or US Letter, then **Print or save as PDF**. Turn off "Fit to page" (scale 100%).
5. Press **Check my pattern** to try your own scans. The page offers two sample scans and an answer key to download. **Back to the sample** returns. **Start over** resets everything.

## Set up and verify

Needs Node 20 or newer. Python 3 is only needed for `npm run oracle`.

```
npm ci
npm run typecheck
npm test                 # all unit and DOM tests (vitest)
npm run test:geometry    # geometry, intervals, fixtures only
npm run e2e              # Playwright, Chromium; builds and serves the app itself
npm run build            # tsc --noEmit, then vite build into dist/
npm run preview          # serves dist/ at http://127.0.0.1:4173/
```

First time only for e2e: `npx playwright install chromium`.
Other scripts: `npm run dev` (127.0.0.1:5170), `npm run fixtures`, `npm run oracle` (independent Python check of the fixture lengths), `npm run notices` (regenerates `THIRD_PARTY_NOTICES.md`), `npm run ownership -- <base-ref> <ref> <role>`.
`file://` does not work (module scripts). Use `npm run preview`.

## Supported files

JPG and PNG, flat scans or straight-on digital crops at one uniform scale. Per piece you set a known distance (a ruler or printed bar), trace the stitching line by clicking along it, and place one internal notch. The app supports one internal notch per piece. PDF, GIF and WebP are refused with a message.

## Known limits

- A tilted or curved photograph is outside the accuracy claim.
- Imported lengths are estimates from hand-placed points. They are labelled "Estimate". Imports start as an observation until you confirm the intended ease.
- A correction is only offered when the totals are compatible and one notch move fixes every interval. Otherwise the app says why and leaves the paper pattern alone.
- "Fit to page" in the browser print dialog must be off. A scaled slip is not actual size. Check the 50 mm bar with a ruler.
- Chromium measured the 50 mm bar at 49.981 mm in a PDF (0.04% layout rounding).
- Pinch zoom is not implemented on the trace screen (buttons, wheel, and the + and - keys work).
- Only the single-notch sample is covered end to end; multi-notch is covered at the geometry level.

## Publish (static host)

The build uses `base: './'`, so every asset URL is relative and `dist/` works at a site root or under a sub-path. No server code, no history routes. Live app: https://ravaniroshan.github.io/ghost-notch/. Repository: https://github.com/RavaniRoshan/ghost-notch. The live copy is served from the `gh-pages` branch.

Netlify, drag and drop: run `npm ci` and `npm run build`, then drop the `dist/` folder onto https://app.netlify.com/drop.

Netlify CLI:

```
npm ci
npm run build
npx netlify-cli deploy --dir=dist --prod
```

GitHub Pages (after you add your own remote named `origin`):

```
npm ci
npm run build
git worktree add --orphan -b gh-pages ../ghost-notch-pages
Copy-Item -Recurse dist\* ..\ghost-notch-pages\      # PowerShell; on bash: cp -r dist/* ../ghost-notch-pages/
git -C ../ghost-notch-pages add -A
git -C ../ghost-notch-pages commit -m "Publish"
git -C ../ghost-notch-pages push origin gh-pages
```

Then set Pages to serve the `gh-pages` branch root. The app is at `https://<user>.github.io/<repo>/`. After publishing, open it and check that the sample scans download and the licence link works.

## Judging materials

In [submission/](submission/): [Devpost draft](submission/devpost-draft.md), [Built with Kiro](submission/built-with-kiro.md), [demo script](submission/demo-script.md) with [captions](submission/captions.srt), [physical shot list](submission/shot-list.md), [submission checklist](submission/submission-checklist.md) and the [thumbnail](submission/thumbnail.png). Test results and screenshots: [evidence/verification-report.md](evidence/verification-report.md). Lines starting OWNER: are actions only the owner can do.

## Licence

MIT. See `LICENSE` (also linked in the app footer and served as `LICENSE.txt`). Third-party licences for the shipped libraries are in `THIRD_PARTY_NOTICES.md`.

## Repository map

`src/geometry` measurement engine (analytic curves, millimetres). `src/state` reducer and selectors. `src/workbench`, `src/import`, `src/print` the three screens. `src/fixtures` generated sample pieces and the independent oracle numbers. `public/samples` sample scans. `public/printables` printable originals. `evidence/` decisions, milestone ledger, verification. `CONTRACT.md` the shared contract.
