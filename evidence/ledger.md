# Milestone ledger

| Milestone | Owner role | Depends on | Acceptance check | Evidence |
|---|---|---|---|---|
| Foundation | foundation | none | `npm ci`, typecheck, `npm run test:geometry` (66 tests), build; oracle numbers match; tags `contract-v1`, `foundation-v1` | `evidence/decisions.md`, `src/fixtures/expected.json` |
| Workbench | workbench worker | foundation | 12 DOM tests; ownership check ok; first-viewport rule in a browser (checked at integration) | `src/workbench/workbench.dom.test.tsx`, merge e09b8c7 |
| Import | import worker | foundation | 25 tests (coords, ops, DOM); sample scans reproduce -8.5 / +8.5 mm; ownership check ok | `src/import/*.test.*`, `public/samples/sample-pair.json` |
| Print | print worker | foundation | 17 tests (slip, DOM); bar 50 mm at 96 dpi; ownership check ok | `src/print/*.test.*`, `public/printables/` |
| Integration | integrator | workbench, import, print | all three merged without squash; typecheck, 146+ tests, build; browser smoke at 360x740 and 1366x768 passes | `evidence/smoke-integration.md` |
| Verification | verifier (independent of the builders) | integration | `npm ci`, typecheck, unit tests, `npm run e2e` against the production build; PDF checks on A4 and Letter; own scan pairs; 7 gates PASS in `evidence/verification-report.md` (round 1: 3 defects; re-verification on `fix-1`: 0 open, 159 unit + 29 e2e) | `evidence/verification-report.md`, `evidence/verification/`, `e2e/**` |
| Fix cycle 1 | integrator | verification (3 defects) | table columns visible at 360, 1280, 1366; opening frame shows the 12 mm gap; inline scale errors and disabled Open; +6 ease route via Example picker; re-verified | `evidence/decisions.md` F1 to F4, `evidence/fix1-check.mjs`, tag `fix-1` |
| Judging pack | pack writer | fix cycle 1 | every number cites the verification report; no unfilled evidence slot left; privacy sweep of tracked files; typecheck, 159 tests and build pass from the committed tree; tag `submission-v1` | `submission/`, `evidence/smoke-submission.md` |
