# Milestone ledger

| Milestone | Owner role | Depends on | Acceptance check | Evidence |
|---|---|---|---|---|
| Foundation | foundation | none | `npm ci`, typecheck, `npm run test:geometry` (66 tests), build; oracle numbers match; tags `contract-v1`, `foundation-v1` | `evidence/decisions.md`, `src/fixtures/expected.json` |
| Workbench | workbench worker | foundation | 12 DOM tests; ownership check ok; first-viewport rule in a browser (checked at integration) | `src/workbench/workbench.dom.test.tsx`, merge e09b8c7 |
| Import | import worker | foundation | 25 tests (coords, ops, DOM); sample scans reproduce -8.5 / +8.5 mm; ownership check ok | `src/import/*.test.*`, `public/samples/sample-pair.json` |
| Print | print worker | foundation | 17 tests (slip, DOM); bar 50 mm at 96 dpi; ownership check ok | `src/print/*.test.*`, `public/printables/` |
| Integration | integrator | workbench, import, print | all three merged without squash; typecheck, 146+ tests, build; browser smoke at 360x740 and 1366x768 passes | `evidence/smoke-integration.md` |
| Verification | verifier | integration | `npm run e2e` against the production build; `evidence/verification-report.md` | `e2e/**` (not yet written at integration) |
| Judging pack | conductor | verification | write-up cites real test and smoke numbers only | to be written after verification |
