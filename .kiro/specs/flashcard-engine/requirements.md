# Requirements Document

## Introduction

The flashcard engine (`skeleton/engine/engine.mjs`) is the single source of timing and scoring logic for every SigapKit training app. It accepts a validated JSON content pack and a set of injected dependencies (clock, randomness), then manages a timed drill session: cards are shown one by one, each carrying a shrinking time budget; the learner picks a choice; correct answers earn points plus a speed bonus; a timeout counts as wrong; after every outcome the card's explanation is revealed; and the session ends with a full summary including per-category accuracy and streak statistics.

The engine has no DOM, `window`, or Node dependencies. It runs identically in a browser, in Node tests, and in the headless smoke runner.

## Requirements

---

### Requirement 1 — Pack Loading and Validation

**User Story**
As an app developer, I want the engine to reject a structurally invalid content pack at session-creation time, so that corrupt or incomplete packs never silently produce wrong behaviour at drill time.

#### Acceptance Criteria

1.1. WHEN `createSession` is called with a pack whose `cards` array is absent or has fewer than 8 or more than 40 entries, THE SYSTEM SHALL throw an error before returning a session object.

1.2. WHEN `createSession` is called with a pack where any card is missing `id`, `category`, `prompt`, `choices`, `answer`, or `explain`, THE SYSTEM SHALL throw an error identifying the offending card.

1.3. WHEN `createSession` is called with a pack where any card has fewer than 2 choices, or whose `answer` field does not match any choice `id` on that card, THE SYSTEM SHALL throw an error.

1.4. WHEN `createSession` is called with a pack where any card's `explain` field is an empty string, THE SYSTEM SHALL throw an error.

1.5. WHEN `createSession` is called with a pack where `config.minTimeMs` is greater than `config.startTimeMs`, or any config value is not a positive integer, THE SYSTEM SHALL throw an error.

1.6. WHEN `createSession` is called with a pack where card `id` values are not unique within the pack, THE SYSTEM SHALL throw an error.

1.7. WHEN `createSession` is called with a structurally valid pack, THE SYSTEM SHALL return a session object without throwing.

---

### Requirement 2 — Sequential Card Flow

**User Story**
As a learner, I want cards to appear one at a time in a defined order, so that I work through the full pack without skipping or repeating cards.

#### Acceptance Criteria

2.1. WHEN a session is created, THE SYSTEM SHALL present the first card immediately via `session.current()`.

2.2. WHILE the session is active, `session.current()` SHALL return an object containing `card`, `budgetMs`, `cardIndex`, and `totalCards` for the current card.

2.3. WHEN the learner answers or time expires on a card that is not the last, THE SYSTEM SHALL advance to the next card and update `session.current()` accordingly.

2.4. WHEN the learner answers or time expires on the last card, THE SYSTEM SHALL transition `session.state` to `"finished"` and make `session.summary()` available.

2.5. WHILE the session state is `"finished"`, `session.current()` SHALL return `null`.

2.6. IF the `options.shuffleCards` flag is `true`, THE SYSTEM SHALL present cards in an order determined by the injected randomness function; otherwise cards SHALL be presented in pack order.

---

### Requirement 3 — Shrinking Timer and Timeout Handling

**User Story**
As a learner, I want each card to have a time limit that gets tighter as the session progresses, so that the drill trains fast recognition under increasing pressure.

#### Acceptance Criteria

3.1. WHEN the first card of a session begins, THE SYSTEM SHALL set its time budget to `config.startTimeMs`.

3.2. WHEN card N (zero-indexed) begins, THE SYSTEM SHALL set its time budget to `max(config.startTimeMs − N × config.shrinkPerCardMs, config.minTimeMs)`.

3.3. WHILE a card is active and `session.tick(nowMs)` is called, THE SYSTEM SHALL update the remaining budget for the current card based on elapsed time since the card started.

3.4. WHEN `session.tick(nowMs)` is called and the remaining budget for the current card reaches zero or below, THE SYSTEM SHALL record a timeout result for that card and advance to the next card (or end the session if it was the last card).

3.5. WHEN a timeout occurs, THE SYSTEM SHALL record it as an incorrect answer with zero points earned.

3.6. WHERE `session.tick` is the only mechanism for advancing time, THE SYSTEM SHALL never read a real clock; all time progression SHALL be driven solely by the `nowMs` argument passed to `tick`.

---

### Requirement 4 — Answering and Scoring with Speed Bonus

**User Story**
As a learner, I want correct fast answers to earn more points than slow correct answers, so that I am rewarded for the quick recognition the drill is designed to build.

#### Acceptance Criteria

4.1. WHEN the learner calls `session.answer(choiceId)` and the choice matches the card's `answer`, THE SYSTEM SHALL record a correct result for that card.

4.2. WHEN the learner calls `session.answer(choiceId)` and the choice does not match the card's `answer`, THE SYSTEM SHALL record an incorrect result for that card with zero points.

4.3. WHEN a correct answer is recorded, THE SYSTEM SHALL award `config.pointsPerCorrect` base points plus a speed bonus.

4.4. WHEN a correct answer is recorded with `remainingMs` time left on the card's budget, THE SYSTEM SHALL compute the speed bonus as `Math.floor(config.speedBonusMax × remainingMs / budgetMs)`, where `budgetMs` is the full budget that was set at the start of that card.

4.5. WHERE `remainingMs` equals `budgetMs` (an instant answer), the speed bonus SHALL equal `config.speedBonusMax`.

4.6. WHERE `remainingMs` equals 0 (answered at exactly the deadline), the speed bonus SHALL equal 0.

4.7. WHEN `session.answer` is called while `session.state` is not `"active"`, THE SYSTEM SHALL ignore the call and return without modifying any state.

4.8. WHEN `session.answer` is called with a `choiceId` that does not exist on the current card, THE SYSTEM SHALL throw an error.

---

### Requirement 5 — Explanation Reveal

**User Story**
As a learner, I want to see an explanation after every answer (correct, incorrect, or timeout), so that every outcome teaches me something rather than just scoring me.

#### Acceptance Criteria

5.1. WHEN a card result is recorded (by answer or timeout), THE SYSTEM SHALL include the card's `explain` text in that card's result entry.

5.2. WHEN `session.current()` is called immediately after an answer or timeout and before the session advances, THE SYSTEM SHALL include an `explanation` field containing the card's `explain` text and an `outcome` field indicating `"correct"`, `"incorrect"`, or `"timeout"`.

5.3. WHILE the session is in `"explaining"` state, `session.answer` calls SHALL be ignored.

5.4. WHEN `session.tick` is called during the `"explaining"` state, THE SYSTEM SHALL NOT decrement any card's time budget.

---

### Requirement 6 — Session Summary and Per-Category Statistics

**User Story**
As a learner, I want a full summary at the end of a session, so that I can see my total score, accuracy, and which categories I need more practice on.

#### Acceptance Criteria

6.1. WHEN `session.summary()` is called after `session.state` becomes `"finished"`, THE SYSTEM SHALL return an object containing: `totalScore`, `correctCount`, `incorrectCount`, `timeoutCount`, `accuracy` (as a value between 0 and 1 inclusive), `bestStreak`, and `cards` (an array of per-card result objects).

6.2. WHEN `session.summary()` is called, `accuracy` SHALL equal `correctCount / totalCards`, where `totalCards` is the number of cards in the pack.

6.3. WHEN `session.summary()` is called, THE SYSTEM SHALL return a `categoryStats` map where each key is a category string and each value contains `correct`, `total`, and `accuracy` for that category.

6.4. WHEN `session.summary()` is called, `bestStreak` SHALL be the longest consecutive run of correct answers across the session.

6.5. WHEN `session.summary()` is called, each entry in `cards` SHALL contain: `cardId`, `outcome` (`"correct"` | `"incorrect"` | `"timeout"`), `pointsEarned`, `choiceId` (the learner's choice, or `null` on timeout), `remainingMs` (at time of answer, or 0 on timeout), and `explain`.

6.6. WHEN `session.summary()` is called before `session.state` is `"finished"`, THE SYSTEM SHALL throw an error.

---

### Requirement 7 — Determinism via Injected Clock and Randomness

**User Story**
As an engine developer, I want all time and randomness to come from injected functions, so that the engine's behaviour is fully deterministic under test without real-time waits.

#### Acceptance Criteria

7.1. WHEN `createSession(pack, options)` is called with an `options.now` function, THE SYSTEM SHALL use that function as the clock source for all time calculations; otherwise it SHALL default to `Date.now`.

7.2. WHEN `createSession(pack, options)` is called with an `options.random` function, THE SYSTEM SHALL use that function as the source of randomness for card shuffling; otherwise it SHALL default to `Math.random`.

7.3. WHERE the same `options.now` and `options.random` functions are provided, calling `createSession` and driving the session with `tick` and `answer` SHALL produce byte-identical `summary()` output on every run.

7.4. THE SYSTEM SHALL NOT call `Date.now()`, `Math.random()`, `setTimeout`, `setInterval`, or any other global time or randomness API directly within `skeleton/engine/engine.mjs`.
