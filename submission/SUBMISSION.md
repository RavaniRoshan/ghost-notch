# Devpost submission record: Ghost Notch

Status: SUBMITTED on 2026-12-03 (IST, evening). The Kiroween My projects page shows "SUBMITTED" for Ghost Notch. Public project page: https://devpost.com/software/ghost-notch (HTTP 200 signed out). Devpost allows edits until Friday 4 December 2026, 2:00 PM PT (stated on the Submit page). The owner solved the reCAPTCHA on "Create project"; no agent solved or bypassed it.

- Hackathon: Kiroween 2026, https://kiroween.devpost.com/ (hackathon id 31667)
- My projects page: https://devpost.com/submit-to/31667-kiroween-2026/manage/submissions
- Devpost account: RavaniRoshan (https://devpost.com/RavaniRoshan). The account is already registered for the hackathon.
- Devpost draft URL: https://devpost.com/submit-to/31667-kiroween-2026/manage/submissions/1332631-ghost-notch/finalization (private manage page; project id 1332631; edit pages: project-overview, project_details, additional-info)
- Deadline: Friday 4 December 2026, 2:00 PM Pacific (Saturday 5 December, 03:30 IST). Target submit: Friday 22:00 IST.
- Permission: the owner allowed Kiro Crew to tick the rules/terms box and press Submit.

## Fields and the exact text to enter

| Devpost field | Text |
|---|---|
| Project name | Ghost Notch |
| Elevator pitch / tagline | Catch the misplaced notch in a costume pattern before the scissors touch fabric. |
| Category | Costume Contest |
| Project story (About the project) | The sections of `submission/devpost-draft.md` from "Inspiration" to "What's next", copied as written, plus its "Demo video" and "Team" sections. Source of truth is that file in the repo (branch `source`). |
| Built with (tags) | vite, typescript, react, svg, vitest, fast-check, playwright, pdfjs-dist, kiro, kiro-crew, github-pages |
| Try it out links | https://ravaniroshan.github.io/ghost-notch/ and https://github.com/RavaniRoshan/ghost-notch (default branch `source`) |
| Video demo link | https://www.youtube.com/watch?v=eUNSHG5t074 |
| Image gallery | `submission/thumbnail.png` first (1280x720), then `evidence/verification/screenshots/workbench-walked-1366.png`, `workbench-corrected-1366.png`, `import-result-P4-Q9.png`, `print-screen-1366.png` |
| Testing instructions | The section "Testing instructions for judges" of `submission/devpost-draft.md` |
| Kiro write-up (if asked) | `submission/built-with-kiro.md` |
| Student details | School: Silver Oak University (pick from the list; if absent type it as written). Expected graduation: August 2027. |
| Rules / terms box | Tick it (owner gave permission). |

Honesty rules for every field: no paper test was done (digital PDF bar check 49.98 mm is the evidence); the geometry hook was run directly, not fired by Kiro; paper shots in the video are "rendered, not filmed"; no costume maker has reviewed the app.

## Additional info page, exact entries
- Country of residence: India (owner's answer). The rules' excluded list (Quebec, Argentina, Brazil, Italy, Philippines, Russia, Cuba, Iran, North Korea, Syria, Belarus, Crimea, DNR, LNR, UAE, OFAC-sanctioned) does not include India.
- Age of majority: ticked yes. Eligible jurisdiction: ticked yes. Registered for Kiroween 2025: No. Employee of the sponsor (AWS): No. Hackathon helped: Significantly (top). Use Kiro again: Very likely (top). All from the owner.
- Bonus prize: Best Student opted in (bonus list "Best Student" and prize "Best Student Project: Costume Contest"). Details field holds the owner's LinkedIn, the owner-confirmed student email, degree B.Tech in Computer Science Engineering, Silver Oak University, graduation August 2027. The email is kept in Devpost only, not in this repo.
- Category: Costume Contest. Submitter type: Individual.
- Repo URL: https://github.com/RavaniRoshan/ghost-notch. Demo URL: https://ravaniroshan.github.io/ghost-notch/.
- Testing instructions: no login; Walk the seam shows 180.0 / 180.0 mm and 12.0 mm late; Apply correction gives 0.0 mm.
- Technology requirement: Kiro spec with 12 correctness properties, steering, agent hook in `.kiro/`; built by Kiro Crew agents; hook run directly, not fired by Kiro.
- Pre-existing code: none; started from an empty folder; standard libraries only.
- Project story: `submission/devpost-draft.md` from Inspiration to What's next (13.4k chars, no OWNER text). Tags: vite, typescript, react, svg, vitest, fast-check, playwright, pdfjs, kiro, kiro-crew, github-pages. Images: thumbnail plus four screenshots from the table.
- Screenshots: draft `evidence/live/devpost-draft.png`; submitted `evidence/live/devpost-submitted.png`.

## What is left
- Nothing required. Optional: re-check the public page, repo, app and video after the deadline; do not change the repo, video or app until winners are announced (Devpost warning on the Submit page).

## Steps from scratch (another agent, if the draft is lost)
1. Brave runs with a dedicated profile and CDP on port 9333 (see `handover-signin.md` in the conductor folder; relaunch command is there). Devpost must show as signed in as RavaniRoshan.
2. Attach with Playwright `chromium.connectOverCDP("http://127.0.0.1:9333")`. Reuse `browser.contexts()[0]`. Open a NEW tab. Do not touch other tabs (YouTube Studio may be in use).
3. Open https://devpost.com/submit-to/31667-kiroween-2026/manage/submissions. If a "Start project" or "Create project" button is shown, click it. If a CAPTCHA, re-login or phone check appears, stop and ask the owner.
4. Fill the form from the table above, step by step. Save after each page. Upload images with the file inputs. Pick the Costume Contest category.
5. Add the repo and live app links under "Try it out". Add the video link when it exists.
6. Before Submit: open the public app and the repo in a signed-out window, check the video plays signed out, check the story has no `OWNER` text.
7. Tick the rules box and press Submit only after the video URL is in. Then reload "My projects" and confirm it reads as submitted.
8. Update this file, commit it by name, push to `source` (never main), tag and push by name.
