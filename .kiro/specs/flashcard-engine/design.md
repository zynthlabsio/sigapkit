# Design Document

## Overview

The flashcard engine is a pure-logic ES module (`skeleton/engine/engine.mjs`) with no DOM, Node, or runtime dependencies. It exposes a single factory function, `createSession`, that takes a validated content pack and optional injected dependencies, then returns a session object through which a UI drives the entire drill lifecycle — card presentation, timing, answering, explanation reveal, and summary.

The engine is the only place where timing and scoring computations live. UI code renders; the engine computes. This boundary makes the engine testable in isolation and makes every SigapKit app a thin rendering shell over the same proven logic.

---

## Architecture

The engine is a finite-state machine with four states:

```
                 createSession()
                       │
                       ▼
                   [ active ]
                  /          \
         answer()              tick() → budget exhausted
         correct/incorrect       │
                  \              ▼
                   ──► [ explaining ] ◄──────────────────
                              │
                    tick() or advanceFromExplain()
                              │
                     last card? ──yes──► [ finished ]
                              │
                             no
                              │
                              ▼
                          [ active ]  (next card)
```

**States:**
- `"active"` — a card is on screen, its timer is counting down.
- `"explaining"` — an answer or timeout just occurred; the explanation is on screen; the timer is frozen.
- `"finished"` — all cards have been resolved; `summary()` is available.

The engine never transitions backwards. Each state transition is triggered by a caller-supplied event (`answer`, `tick`), never by a real-time callback.

---

## Components and Interfaces

### `createSession(pack, options)`

Validates the pack (Requirements 1.1–1.7), initialises internal state, and returns a session object.

```js
/**
 * @param {Pack}    pack     - A content pack object (see Data Models).
 * @param {object}  options
 * @param {function} [options.now=Date.now]       - Clock source () => number.
 * @param {function} [options.random=Math.random] - RNG source () => number in [0,1).
 * @param {boolean}  [options.shuffleCards=false] - Randomise card order.
 * @returns {Session}
 * @throws {Error} if the pack is invalid.
 */
function createSession(pack, options = {}) { … }
```

### `session.state`

A string property (not a method) holding the current FSM state: `"active"`, `"explaining"`, or `"finished"`.

### `session.current()`

Returns the current view object for the UI to render, or `null` when the session is finished.

```js
// While state === "active":
{
  card: Card,          // the full card object (id, category, prompt, choices)
  budgetMs: number,    // remaining milliseconds on this card's timer
  cardIndex: number,   // 0-based position in the (possibly shuffled) sequence
  totalCards: number   // total card count
}

// While state === "explaining":
{
  card: Card,
  budgetMs: 0,
  cardIndex: number,
  totalCards: number,
  outcome: "correct" | "incorrect" | "timeout",
  explanation: string  // card.explain
}

// While state === "finished":
null
```

### `session.answer(choiceId)`

Processes the learner's choice while the session is `"active"`.

```js
/**
 * @param {string} choiceId - Must be a valid choice id on the current card.
 * @returns {void}
 * @throws  {Error} if choiceId is not found among the current card's choices.
 *          Silently ignored if state !== "active".
 */
session.answer(choiceId)
```

Internally: records the result, computes score (Requirements 4.1–4.6), transitions state to `"explaining"`.

### `session.tick(nowMs)`

Advances the engine clock. The UI calls this on every animation frame (or in tests, with synthetic timestamps).

```js
/**
 * @param {number} nowMs - Current time in milliseconds (from the injected clock).
 * @returns {void}
 */
session.tick(nowMs)
```

Behaviour by state:
- `"active"`: recomputes remaining budget; if ≤ 0, records timeout and transitions to `"explaining"`.
- `"explaining"`: no-op (timer is frozen; the UI decides when to call `session.advanceFromExplain()`).
- `"finished"`: no-op.

### `session.advanceFromExplain()`

Called by the UI when the learner dismisses the explanation screen. Advances to the next card (`"active"`) or ends the session (`"finished"`).

```js
/**
 * Silently ignored if state !== "explaining".
 * @returns {void}
 */
session.advanceFromExplain()
```

> **Design note:** Separating the advance trigger from `tick` keeps the UI in control of how long explanations are shown (e.g. a minimum display time, a tap-to-continue gesture) without the engine needing to know about it.

### `session.summary()`

Returns the full session summary after the session is finished.

```js
/**
 * @returns {Summary}
 * @throws  {Error} if state !== "finished".
 */
session.summary()
```

---

## Data Models

### Pack (input)

Mirrors the content pack contract in `.kiro/steering/skeleton.md` exactly. The engine treats this as read-only.

```ts
interface Pack {
  id: string;
  title: string;
  lang: string;         // BCP-47
  version: number;
  config: {
    startTimeMs: number;      // positive integer
    minTimeMs: number;        // positive integer, ≤ startTimeMs
    shrinkPerCardMs: number;  // positive integer
    pointsPerCorrect: number; // positive integer
    speedBonusMax: number;    // positive integer
  };
  ui: {
    start: string; correct: string; wrong: string;
    timeout: string; finish: string; score: string;
  };
  cards: Card[];        // 8–40 entries
}

interface Card {
  id: string;
  category: string;
  prompt: string;
  choices: Array<{ id: string; text: string }>;
  answer: string;       // matches a choice id
  explain: string;      // non-empty
}
```

### CardResult (internal → exposed in summary)

```ts
interface CardResult {
  cardId: string;
  outcome: "correct" | "incorrect" | "timeout";
  pointsEarned: number;
  choiceId: string | null;   // null on timeout
  remainingMs: number;       // ms left at answer time; 0 on timeout
  explain: string;
}
```

### Summary (output of `session.summary()`)

```ts
interface Summary {
  totalScore: number;
  correctCount: number;
  incorrectCount: number;
  timeoutCount: number;
  accuracy: number;          // correctCount / totalCards, range [0, 1]
  bestStreak: number;        // longest consecutive correct run
  categoryStats: {
    [category: string]: {
      correct: number;
      total: number;
      accuracy: number;      // correct / total, range [0, 1]
    };
  };
  cards: CardResult[];
}
```

### Internal Session State

```ts
interface InternalState {
  state: "active" | "explaining" | "finished";
  orderedCards: Card[];          // shuffled or original order
  currentIndex: number;
  cardStartMs: number;           // nowMs when the current card began
  currentBudgetMs: number;       // full budget set at card start
  results: CardResult[];
  lastOutcome: CardResult | null; // available during "explaining"
}
```

---

## Error Handling

All validation errors thrown by the engine are plain `Error` instances with a descriptive message. The engine does not use custom error subclasses — keeping it simple makes it easier for beginners to read and handle.

| Situation | Error message pattern |
|---|---|
| `cards` array absent or wrong length | `"Pack must contain 8–40 cards; got N"` |
| Card missing required field | `"Card at index N is missing field: <field>"` |
| Card has fewer than 2 choices | `"Card '<id>' must have at least 2 choices"` |
| Card `answer` not in choices | `"Card '<id>' answer '<answer>' does not match any choice id"` |
| Card `explain` empty | `"Card '<id>' explain must not be empty"` |
| `minTimeMs > startTimeMs` | `"config.minTimeMs must be ≤ config.startTimeMs"` |
| Non-positive-integer config value | `"config.<key> must be a positive integer"` |
| Duplicate card ids | `"Duplicate card id: '<id>'"` |
| `answer()` with unknown choice | `"Choice '<choiceId>' not found on card '<cardId>'"` |
| `summary()` called too early | `"summary() called before session is finished"` |

---

## Testing Strategy

Tests live in `skeleton/tests/`. The test runner is Node's built-in `node:test` module; property tests use `fast-check`.

### Unit tests (example-based)

Verify specific, concrete scenarios:

- Valid pack creates a session in state `"active"`.
- Each invalid pack shape (one per validation rule) throws the expected error.
- Answering correctly on card 0 at full remaining time earns `pointsPerCorrect + speedBonusMax`.
- Answering correctly with 0 ms remaining earns `pointsPerCorrect + 0`.
- Answering incorrectly earns 0 points.
- A timeout earns 0 points and records `outcome: "timeout"`.
- Budget for card N = `max(startTimeMs − N × shrinkPerCardMs, minTimeMs)`.
- `state` transitions correctly through `active → explaining → active → … → finished`.
- `summary()` throws before `"finished"`; returns correctly after.
- `advanceFromExplain()` on the last card sets state to `"finished"`.

### Property tests (fast-check, derived from EARS acceptance criteria)

Each property is stated as a universally-quantified statement over arbitrary valid packs and answer sequences:

**Score bounds** (Requirements 4.3–4.6)
> For any valid pack and any sequence of answers, `totalScore` is always in the range `[0, totalCards × (pointsPerCorrect + speedBonusMax)]`.

**Accuracy bounds** (Requirement 6.2)
> `accuracy` is always in `[0, 1]`; `accuracy === correctCount / totalCards`.

**All-correct implies maximum base score** (Requirements 4.1, 4.3)
> If every card is answered correctly with full remaining time, `totalScore === totalCards × (pointsPerCorrect + speedBonusMax)`.

**All-timeout implies zero score** (Requirements 3.5, 4.2)
> If every card times out, `totalScore === 0` and `correctCount === 0`.

**Budget never below `minTimeMs`** (Requirement 3.2)
> For any card index N, the budget assigned at card start is `≥ minTimeMs`.

**Result count equals card count** (Requirement 6.1)
> `cards.length === totalCards` in every summary.

**Category stats consistency** (Requirement 6.3)
> The sum of `categoryStats[c].correct` over all categories equals `correctCount`; the sum of `categoryStats[c].total` equals `totalCards`.

**Determinism** (Requirement 7.3)
> Two sessions created with the same `options.now` stub and `options.random` stub, driven with the same `tick`/`answer` sequence, produce identical `summary()` output.

**Speed bonus monotonicity** (Requirements 4.4–4.6)
> For a correct answer on a given card, a larger `remainingMs` always produces a speed bonus ≥ that produced by a smaller `remainingMs`.
