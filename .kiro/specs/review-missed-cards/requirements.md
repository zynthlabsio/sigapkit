# Requirements Document

## Introduction

The review-missed-cards feature extends the flashcard engine (`skeleton/engine/engine.mjs`) with a second-chance drill: after a learner finishes a session, the engine can build a new session containing only the cards the learner got wrong (answered incorrectly or timed out). This turns every finished session into a targeted remediation drill without any app-level bookkeeping. The feature is engine-only: no DOM, no UI changes, identical behaviour in browser, Node tests, and the smoke runner.

## Requirements

---

### Requirement 1 — Building a Review Session

**User Story**
As a learner, I want to re-drill only the cards I missed, so that I fix my weak spots instead of repeating cards I already know.

#### Acceptance Criteria

1.1. WHEN `createReviewSession` is called with a valid pack and a finished session's summary whose results include at least one card with outcome `incorrect` or `timeout`, THE SYSTEM SHALL return a new session containing exactly those missed cards and no others.

1.2. WHEN `createReviewSession` is called with a summary in which every card's outcome is `correct`, THE SYSTEM SHALL throw an error indicating there are no missed cards to review.

1.3. WHEN `createReviewSession` is called with a summary whose results reference a card `id` that does not exist in the supplied pack, THE SYSTEM SHALL throw an error identifying the unknown card id.

1.4. WHEN the missed-card subset contains fewer than 8 cards, THE SYSTEM SHALL still create the review session (the pack-level minimum of 8 cards applies to full packs, not to review subsets); the subset SHALL contain at least 1 and at most 40 cards.

1.5. WHEN `createReviewSession` is called, THE SYSTEM SHALL validate the supplied pack with the same structural rules as `createSession` before filtering.

---

### Requirement 2 — Review Session Behaviour

**User Story**
As a learner, I want the review drill to behave exactly like a normal drill — same timing, scoring, and explanations — so that the practice feels consistent.

#### Acceptance Criteria

2.1. WHEN a review session runs, THE SYSTEM SHALL apply the pack's existing timing budget, scoring, speed bonus, and explanation flow unchanged, via the same session machinery as `createSession`.

2.2. WHEN `options.shuffleCards` is true, THE SYSTEM SHALL shuffle the missed cards using the injected `options.random` source, exactly as `createSession` does.

2.3. WHEN a review session finishes, THE SYSTEM SHALL produce a summary in the same shape as `createSession`'s summary, whose totals reflect only the review cards.

2.4. WHEN a review session finishes, THE SYSTEM SHALL include `isReview: true` and `reviewOfCount` (the number of cards in the original session) in its summary, so apps can label the drill; a normal session's summary SHALL include `isReview: false`.
