# Implementation Plan

The tasks below build the flashcard engine incrementally. Each task produces a runnable, testable increment. Work through them in order; later tasks depend on the scaffolding laid by earlier ones.

---

## Task 1 — Project scaffolding and tooling

Set up the files and configuration that every subsequent task depends on.

- 1.1. Create `skeleton/engine/engine.mjs` as an empty ES module exporting a placeholder `createSession` function.
  _Requirements: none (scaffolding)_

- 1.2. Create `skeleton/tests/engine.test.mjs` with the Node `node:test` harness imported and a single passing smoke test.
  _Requirements: none (scaffolding)_

- 1.3. Add a `"test"` script to `package.json` that runs `node --test skeleton/tests/`.
  _Requirements: none (scaffolding)_

- 1.4. Add `fast-check` as a `devDependency` in `package.json` and confirm `import * as fc from 'fast-check'` resolves in the test file.
  _Requirements: none (scaffolding)_

---

## Task 2 — Pack validation

Implement the full validation logic inside `createSession` so that invalid packs are rejected before any session state is created.

- 2.1. Validate that `pack.cards` is an array with 8–40 entries; throw if not.
  _Requirements: 1.1_

- 2.2. Validate that every card has the required fields (`id`, `category`, `prompt`, `choices`, `answer`, `explain`); throw identifying the first offending card.
  _Requirements: 1.2_

- 2.3. Validate that every card has ≥ 2 choices and that `answer` matches a choice `id`; throw if not.
  _Requirements: 1.3_

- 2.4. Validate that no card's `explain` field is an empty string; throw if not.
  _Requirements: 1.4_

- 2.5. Validate config values: each is a positive integer and `minTimeMs ≤ startTimeMs`; throw if not.
  _Requirements: 1.5_

- 2.6. Validate that all card `id` values are unique within the pack; throw on the first duplicate found.
  _Requirements: 1.6_

- 2.7. Write unit tests covering one valid pack (no throw) and one test per validation rule that expects the correct error message.
  _Requirements: 1.1–1.7_

---

## Task 3 — Session initialisation and card ordering

Create the internal state object and implement card ordering (sequential and shuffled).

- 3.1. After validation passes, build `InternalState` with `state = "active"`, `currentIndex = 0`, `results = []`, and `orderedCards` equal to the pack's card array in original order.
  _Requirements: 2.1, 2.2_

- 3.2. If `options.shuffleCards === true`, shuffle `orderedCards` using the injected `options.random` (Fisher-Yates); otherwise leave in pack order.
  _Requirements: 2.6, 7.2_

- 3.3. Record `cardStartMs` as the value returned by `options.now()` at session creation; set `currentBudgetMs` to `config.startTimeMs` for card 0.
  _Requirements: 3.1, 7.1_

- 3.4. Implement `session.state` as a getter that returns the current FSM state string.
  _Requirements: 2.1–2.5_

- 3.5. Implement `session.current()` for `state === "active"`: return `{ card, budgetMs, cardIndex, totalCards }`.
  _Requirements: 2.2_

- 3.6. Write unit tests: `state` is `"active"` after creation; `current()` returns the first card with the correct `budgetMs`, `cardIndex`, and `totalCards`.
  _Requirements: 2.1, 2.2, 3.1_

---

## Task 4 — Timer tick and timeout handling

Implement `session.tick(nowMs)` for the `"active"` and `"explaining"` states.

- 4.1. In `tick`, when `state === "active"`, compute `remainingMs = currentBudgetMs − (nowMs − cardStartMs)`.
  _Requirements: 3.3_

- 4.2. If `remainingMs > 0`, update the exposed `budgetMs` in the current-view state so `current()` reflects the latest value.
  _Requirements: 3.3_

- 4.3. If `remainingMs ≤ 0`, record a `CardResult` with `outcome: "timeout"`, `pointsEarned: 0`, `choiceId: null`, `remainingMs: 0`, and `explain` from the card; then transition to `"explaining"`.
  _Requirements: 3.4, 3.5, 5.1_

- 4.4. In `tick`, when `state === "explaining"` or `"finished"`, do nothing (no-op).
  _Requirements: 5.4_

- 4.5. Write unit tests: tick with time remaining leaves state `"active"` and reduces `budgetMs`; tick past deadline transitions to `"explaining"` with the timeout result stored; tick in `"explaining"` does not alter any state.
  _Requirements: 3.3, 3.4, 3.5, 5.4_

---

## Task 5 — Answer recording and scoring

Implement `session.answer(choiceId)` including correct/incorrect detection, base score, and speed bonus.

- 5.1. If `state !== "active"`, return immediately without modifying state.
  _Requirements: 4.7_

- 5.2. If `choiceId` is not found in `current card.choices`, throw an error.
  _Requirements: 4.8_

- 5.3. Determine correctness: compare `choiceId` to `card.answer`.
  _Requirements: 4.1, 4.2_

- 5.4. For an incorrect answer, record a `CardResult` with `pointsEarned: 0`, `outcome: "incorrect"`.
  _Requirements: 4.2_

- 5.5. For a correct answer, compute `remainingMs = currentBudgetMs − (options.now() − cardStartMs)`, clamped to `[0, currentBudgetMs]`.
  _Requirements: 4.3_

- 5.6. Compute speed bonus: `Math.floor(config.speedBonusMax × remainingMs / currentBudgetMs)`. Total points = `config.pointsPerCorrect + speedBonus`.
  _Requirements: 4.3, 4.4, 4.5, 4.6_

- 5.7. Store the `CardResult` and transition state to `"explaining"`.
  _Requirements: 5.1, 5.2_

- 5.8. Write unit tests: correct answer at full budget earns `pointsPerCorrect + speedBonusMax`; correct answer at zero budget earns `pointsPerCorrect + 0`; incorrect answer earns 0; unknown choiceId throws; `answer()` in `"explaining"` is a no-op.
  _Requirements: 4.1–4.8_

---

## Task 6 — Explanation state and advance

Implement `session.current()` for `"explaining"` state and `session.advanceFromExplain()`.

- 6.1. When `state === "explaining"`, have `current()` return the same shape as `"active"` plus `outcome` and `explanation` fields from `lastOutcome`.
  _Requirements: 5.2_

- 6.2. Implement `session.advanceFromExplain()`: if `state !== "explaining"`, return; otherwise advance `currentIndex`.
  _Requirements: 2.3, 2.4_

- 6.3. If the advanced `currentIndex < orderedCards.length`, compute the new card's budget using `max(startTimeMs − currentIndex × shrinkPerCardMs, minTimeMs)`, record `cardStartMs = options.now()`, and transition to `"active"`.
  _Requirements: 3.2, 3.3_

- 6.4. If `currentIndex === orderedCards.length`, transition to `"finished"`.
  _Requirements: 2.4, 2.5_

- 6.5. When `state === "finished"`, have `current()` return `null`.
  _Requirements: 2.5_

- 6.6. Write unit tests: advancing from `"explaining"` on a non-last card transitions to `"active"` with the correct next card and reduced budget; advancing from the last card transitions to `"finished"`; `current()` returns `null` when finished.
  _Requirements: 2.3–2.5, 3.2_

---

## Task 7 — Budget shrink across the session

Verify and unit-test the per-card budget formula across the full card sequence.

- 7.1. Confirm the budget formula `max(startTimeMs − N × shrinkPerCardMs, minTimeMs)` is applied in `advanceFromExplain` for each N from 0 to `totalCards − 1`.
  _Requirements: 3.1, 3.2_

- 7.2. Write unit tests with a pack where `shrinkPerCardMs` is large enough to hit `minTimeMs` mid-sequence; assert that no card receives a budget below `minTimeMs`.
  _Requirements: 3.2_

- 7.3. Write a property test: for any valid config, the budget of card N is always `≥ minTimeMs` and `≤ startTimeMs`.
  _Requirements: 3.2_

---

## Task 8 — Session summary

Implement `session.summary()` and all computed fields.

- 8.1. If `state !== "finished"`, throw an error.
  _Requirements: 6.6_

- 8.2. Compute `correctCount`, `incorrectCount`, `timeoutCount` from `results`.
  _Requirements: 6.1_

- 8.3. Compute `totalScore` as the sum of `pointsEarned` across all results.
  _Requirements: 6.1_

- 8.4. Compute `accuracy = correctCount / totalCards`.
  _Requirements: 6.2_

- 8.5. Compute `bestStreak`: scan `results` for the longest consecutive run of `outcome === "correct"`.
  _Requirements: 6.4_

- 8.6. Build `categoryStats`: group results by `card.category`; for each category compute `correct`, `total`, `accuracy`.
  _Requirements: 6.3_

- 8.7. Build the `cards` array from stored `CardResult` entries.
  _Requirements: 6.5_

- 8.8. Write unit tests: `summary()` throws before finished; all fields present and correctly computed for a known fixed answer sequence; `cards.length === totalCards`.
  _Requirements: 6.1–6.6_

---

## Task 9 — Property tests (fast-check)

Write the full suite of property-based tests derived from the EARS acceptance criteria.

- 9.1. **Score bounds**: for any valid pack and answer sequence, `totalScore ∈ [0, totalCards × (pointsPerCorrect + speedBonusMax)]`.
  _Requirements: 4.3–4.6_

- 9.2. **Accuracy bounds**: `accuracy ∈ [0, 1]` and `accuracy === correctCount / totalCards`.
  _Requirements: 6.2_

- 9.3. **All-correct implies max base score**: if every card is answered instantly, `totalScore === totalCards × (pointsPerCorrect + speedBonusMax)`.
  _Requirements: 4.1, 4.3, 4.5_

- 9.4. **All-timeout implies zero score**: if every card times out, `totalScore === 0` and `correctCount === 0`.
  _Requirements: 3.5_

- 9.5. **Budget never below `minTimeMs`**: for any card index N, the starting budget is `≥ minTimeMs`.
  _Requirements: 3.2_

- 9.6. **Result count equals card count**: `cards.length === totalCards` in every summary.
  _Requirements: 6.1_

- 9.7. **Category stats consistency**: sum of `categoryStats[c].correct` = `correctCount`; sum of `categoryStats[c].total` = `totalCards`.
  _Requirements: 6.3_

- 9.8. **Determinism**: two sessions with the same injected clock stub and random stub, driven with the same event sequence, produce identical `summary()` output.
  _Requirements: 7.3_

- 9.9. **Speed bonus monotonicity**: on any given card, a larger `remainingMs` yields a speed bonus ≥ that for a smaller `remainingMs`.
  _Requirements: 4.4–4.6_

---

## Task 10 — Pack validator tool

Implement `tools/validate-pack.mjs` as a CLI that validates a pack file against the same rules as `createSession`.

- 10.1. Accept a file path argument; read and JSON-parse the file.
  _Requirements: 1.1–1.6_

- 10.2. Reuse (import) the validation logic from `engine.mjs` rather than duplicating it; exit with code 0 on success, 1 on failure.
  _Requirements: 1.1–1.7_

- 10.3. Print a human-readable success or error message to stdout/stderr.
  _Requirements: 1.1–1.7_

- 10.4. Create `skeleton/example/pack.json` as the smallest valid pack (8 cards, minimal config); confirm the validator passes on it.
  _Requirements: 1.7_

---

## Task 11 — Example pack and integration smoke test

Wire everything together with a minimal end-to-end run.

- 11.1. Write a smoke test in `skeleton/tests/smoke.test.mjs` that imports `engine.mjs` and `skeleton/example/pack.json`, creates a session, drives it to completion with synthetic ticks and answers, and asserts the summary is structurally correct.
  _Requirements: 2.1–2.5, 3.1–3.6, 4.1–4.8, 5.1–5.4, 6.1–6.6, 7.1–7.4_

- 11.2. Confirm `npm test` runs all tests (unit, property, smoke) and all pass with zero failures.
  _Requirements: all_
