# Tasks: Ghost Notch

Status: `[x]` done and verified, `[ ]` open. Owner names follow CONTRACT.md section 1.

## Round 1: foundation (foundation owner)

- [x] 1. Repo, toolchain, lockfile, licence, line-ending rules. _Requirements: R6.1, R6.2_
- [x] 2. Geometry engine: paths, lengths, pose, projection, calibration, intervals, correction. _R1, R2.1, R3, R4.3_
- [x] 3. Fixtures from a committed generator; named ease and total-mismatch variants. _R1, R3_
- [x] 4. Oracle tests, Python Simpson oracle, property tests with a fixed seed, mutation run. _P1 to P11_
- [x] 5. State: reducer, actions, selectors, history, navigation, no-stale-correction test. _R3.4, R3.5, P12, P13_
- [x] 6. Shared marks, strings, tokens, page rules; app shell with licence link. _R5.2, R6.2, R6.3_
- [x] 7. CONTRACT.md with worked sign tables, selectors and ownership map.
- [x] 8. `.kiro` spec, steering and geometry-test hook configuration.

## Round 2: screens (three parallel workers)

- [ ] 9. Workbench (`src/workbench`): opening view, walk animation, scrubber, interval table, mismatch text, ease and tolerance inputs, notch controls, undo and compare. _R2, R3, R6.3, R6.4_
- [ ] 10. Import (`src/import`, `public/samples`): file input, scale points, trace, notch placement, errors, estimate label, sample scan pair with ground truth. _R4_
- [ ] 11. Print (`src/print`, `public/printables`): slip, A4 and Letter, 50 mm bar, registration marks, transfer instruction, printable originals. _R5_

## Round 3: integration and verification

- [ ] 12. Integrator merges, fixes cross-screen defects, README, notices, deployment instructions.
- [ ] 13. Verifier writes `e2e/**` from CONTRACT and the acceptance gates: signature, discretion, transformations, independent import, PDF inspection, UI, delivery. _P14, P15_
- [ ] 14. Judging pack with evidence slots filled from the verification report.
