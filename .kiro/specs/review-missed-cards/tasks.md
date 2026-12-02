# Tasks — Review Missed Cards

- [x] 1. Refactor session construction in `skeleton/engine/engine.mjs` into an internal builder shared by `createSession` and the new entry point (no behaviour change; existing 40 tests stay green).
- [x] 2. Implement `createReviewSession(pack, previousSummary, options)` per requirements 1.1–1.5.
- [x] 3. Extend `summary()` with `isReview` and `reviewOfCount` per requirement 2.4.
- [x] 4. Add tests covering all acceptance criteria; full suite green.
- [x] 5. Run `npm run validate` and `npm run smoke` to confirm no regressions.
