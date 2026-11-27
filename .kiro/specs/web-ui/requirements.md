# Requirements Document

## Introduction

The flashcard engine (`skeleton/engine/engine.mjs`) is pure logic: it has no
DOM and cannot be tried by a judge, a user, or a learner. This spec covers the
**web UI shell** — the thin rendering layer that turns any SigapKit content
pack into a playable web app. The shell is part of the skeleton: a new app is
still just a content pack plus four small files in its app folder
(`index.html`, `app.js`, `style.css`, `pack.json`). The shell renders; the
engine computes. No timing or scoring logic may live in the shell.

## Requirements

### Requirement 1: App selection landing page

**User Story:** As a visitor, I want one public URL that lists every playable
SigapKit app, so that I can pick an app and start playing without reading the
repo first.

#### Acceptance Criteria

1. THE SYSTEM SHALL serve a landing page at the repo root (`index.html`) that
   names each proof app (JebakChart, WordRight), says what it trains, and links
   to that app's page.
2. THE SYSTEM SHALL require no build step, login, or server-side code: the
   landing page and every app page SHALL be static files servable by GitHub
   Pages from the repo root.
3. THE SYSTEM SHALL explain the skeleton idea on the landing page in at most a
   few sentences (one engine, many apps, an app = one JSON content pack).

### Requirement 2: Session play in the browser

**User Story:** As a learner, I want to play a full drill session in my
browser, so that I can practise with the app I chose.

#### Acceptance Criteria

1. WHEN a learner opens an app page THEN THE SYSTEM SHALL load that app's
   `pack.json`, validate it through `createSession`, and show a start screen
   using the pack's `title` and `ui.start` label.
2. WHEN the learner starts a session THEN THE SYSTEM SHALL present cards in
   engine sequence, showing for each card its `category`, `prompt`, and one
   button per entry in `choices`.
3. WHILE a card is active THE SYSTEM SHALL show the remaining time as a
   shrinking bar driven by `session.tick(now)` on an animation-frame loop,
   using the same injected clock (`performance.now`) that was given to
   `createSession`.
4. WHEN the learner clicks a choice THEN THE SYSTEM SHALL call
   `session.answer(choiceId)` exactly once for that click and move to the
   explanation view.
5. IF the card's budget runs out THEN THE SYSTEM SHALL surface the timeout
   outcome (the engine records it via `tick`) without any learner click.
6. THE SYSTEM SHALL NOT compute scores, budgets, or outcomes itself; every
   number it displays SHALL come from `session.current()` or
   `session.summary()`.

### Requirement 3: Explanation after every outcome

**User Story:** As a learner, I want to see why an answer was right or wrong
before the next card, so that every card teaches me something.

#### Acceptance Criteria

1. WHEN a card resolves (correct, incorrect, or timeout) THEN THE SYSTEM
   SHALL show an outcome banner using the pack's `ui` strings (`ui.correct`,
   `ui.wrong`, or `ui.timeout`), the card's `explain` text, and the points
   earned for that card when the engine reports them in the summary trail.
2. WHEN the learner dismisses the explanation THEN THE SYSTEM SHALL call
   `session.advanceFromExplain()` and present the next card or, after the
   last card, the summary.
3. WHILE the explanation is shown THE SYSTEM SHALL NOT count down any timer.

### Requirement 4: Session summary

**User Story:** As a learner, I want a clear end-of-session report, so that I
know my score and what to practise next.

#### Acceptance Criteria

1. WHEN the session finishes THEN THE SYSTEM SHALL display `totalScore`,
   correct / incorrect / timeout counts, accuracy, and `bestStreak` from
   `session.summary()`.
2. THE SYSTEM SHALL display per-category accuracy from `categoryStats` so the
   learner can see which category is weakest.
3. THE SYSTEM SHALL offer "play again" (a fresh `createSession` on the same
   pack) and a link back to the landing page.

### Requirement 5: Skeleton discipline

**User Story:** As a maintainer (and as a Skeleton Crew judge), I want the
shell to prove the skeleton rather than fork it, so that a third app would
need no new engine or shell code.

#### Acceptance Criteria

1. THE SYSTEM SHALL implement the shell once, as `skeleton/ui/shell.mjs` +
   `skeleton/ui/shell.css`; each app folder SHALL contain only `index.html`,
   `app.js`, `style.css`, `pack.json`, where `app.js` is a bootstrap that
   hands its own `pack.json` to the shell.
2. THE SYSTEM SHALL import the engine only from
   `skeleton/engine/engine.mjs`; copying engine or shell code into an app
   folder is forbidden.
3. THE SYSTEM SHALL work unchanged for any pack that passes the engine's
   validation, in any language the pack declares.
