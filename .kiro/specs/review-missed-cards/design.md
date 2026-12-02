# Design Document — Review Missed Cards

## Approach

Add one exported function to `skeleton/engine/engine.mjs`:

```js
export function createReviewSession(pack, previousSummary, options = {})
```

Implementation strategy — reuse, do not duplicate:

1. Validate `pack` via the existing `validatePack`.
2. Read `previousSummary.cards` (the per-card results array). Collect the `cardId`s whose `outcome` is `"incorrect"` or `"timeout"`, preserving first-seen order, de-duplicated.
3. If the set is empty → throw `Error("createReviewSession: no missed cards to review")`.
4. If any collected id is absent from `pack.cards` → throw an error naming the id.
5. Build a subset pack: `{ ...pack, cards: pack.cards.filter(c => missed.has(c.id)) }`.
6. Refactor the session-construction body of `createSession` into an internal `buildSession(pack, options, { isReview, reviewOfCount })` used by both entry points. `createSession` keeps calling `validatePack` (8–40 cards). `createReviewSession` validates the full pack, then calls `buildSession` with the subset, skipping only the 8-card minimum for the subset (subset size is 1–40 by construction).
7. `summary()` gains two fields: `isReview` (boolean) and `reviewOfCount` (number; for a normal session, equal to its own total card count).

No changes to timing, scoring, shuffle, or result recording. No UI changes in this spec.

## Tests

Add unit tests to `skeleton/tests/engine.test.mjs` (or a new `review.test.mjs` picked up by the existing `node --test skeleton/tests/*.test.mjs` glob) covering criteria 1.1–1.5, 2.1–2.4, using the existing fake-clock / seeded-random test style.
