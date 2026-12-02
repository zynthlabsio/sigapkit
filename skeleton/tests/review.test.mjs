// Unit tests for createReviewSession.
// Each test cites the EARS acceptance criteria it verifies
// (.kiro/specs/review-missed-cards/requirements.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession, createReviewSession } from "../engine/engine.mjs";

function makePack(overrides = {}) {
  const cards = Array.from({ length: 8 }, (_, i) => ({
    id: `card-${i}`,
    category: i % 2 === 0 ? "even" : "odd",
    prompt: `Question ${i}?`,
    choices: [
      { id: "a", text: "Yes" },
      { id: "b", text: "No" },
    ],
    answer: "a",
    explain: `Explanation ${i}.`,
  }));
  return {
    id: "test-pack",
    title: "Test Pack",
    lang: "en",
    version: 1,
    config: {
      startTimeMs: 8000,
      minTimeMs: 3000,
      shrinkPerCardMs: 250,
      pointsPerCorrect: 100,
      speedBonusMax: 50,
    },
    ui: { start: "Start", correct: "Correct", wrong: "Wrong", timeout: "Timeout", finish: "Finish", score: "Score" },
    cards,
    ...overrides,
  };
}

function makeClockSession(pack, options = {}) {
  const clock = { t: 0 };
  const session = createSession(pack, { now: () => clock.t, ...options });
  return { session, clock };
}

// Plays a full session: cards whose id is in `wrongIds` are answered
// incorrectly, cards in `timeoutIds` are left to time out, the rest are
// answered correctly. Returns the finished session's summary.
function playAndSummarize(pack, { wrongIds = new Set(), timeoutIds = new Set() } = {}) {
  const { session, clock } = makeClockSession(pack);
  while (session.state !== "finished") {
    const view = session.current();
    if (session.state === "explaining") {
      session.advanceFromExplain();
    } else if (timeoutIds.has(view.card.id)) {
      clock.t += 60000;
      session.tick(clock.t);
    } else if (wrongIds.has(view.card.id)) {
      session.answer("b");
    } else {
      session.answer("a");
    }
  }
  return session.summary();
}

function drainCardIds(session) {
  const ids = [];
  while (session.state !== "finished") {
    if (session.state === "explaining") {
      session.advanceFromExplain();
    } else {
      ids.push(session.current().card.id);
      session.answer("a");
    }
  }
  return ids;
}

// --- Requirement 1: building a review session ------------------------------

test("1.1 review session contains exactly the incorrect and timeout cards", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack, {
    wrongIds: new Set(["card-1", "card-4"]),
    timeoutIds: new Set(["card-6"]),
  });
  const clock = { t: 0 };
  const review = createReviewSession(pack, summary, { now: () => clock.t });
  assert.deepEqual(drainCardIds(review).sort(), ["card-1", "card-4", "card-6"]);
});

test("1.2 all-correct summary throws 'no missed cards'", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack);
  assert.throws(
    () => createReviewSession(pack, summary),
    /no missed cards/
  );
});

test("1.3 summary referencing an unknown card id throws and names it", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack, { wrongIds: new Set(["card-2"]) });
  summary.cards.push({
    cardId: "card-ghost",
    outcome: "incorrect",
    pointsEarned: 0,
    choiceId: "b",
    remainingMs: 0,
    explain: "Ghost.",
  });
  assert.throws(
    () => createReviewSession(pack, summary),
    /card-ghost/
  );
});

test("1.4 a single missed card still creates a review session", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack, { wrongIds: new Set(["card-3"]) });
  const review = createReviewSession(pack, summary);
  assert.equal(review.state, "active");
  assert.equal(review.current().totalCards, 1);
  assert.deepEqual(drainCardIds(review), ["card-3"]);
});

test("1.5 an invalid pack is rejected before filtering", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack, { wrongIds: new Set(["card-0"]) });
  const broken = makePack({ cards: makePack().cards.slice(0, 4) });
  assert.throws(() => createReviewSession(broken, summary), /8–40 cards/);
});

// --- Requirement 2: review session behaviour --------------------------------

test("2.1/2.3 review session scores and summarises like a normal session", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack, {
    wrongIds: new Set(["card-0", "card-1"]),
  });
  const clock = { t: 0 };
  const review = createReviewSession(pack, summary, { now: () => clock.t });
  const reviewSummary = (() => {
    drainCardIds(review);
    return review.summary();
  })();
  assert.equal(reviewSummary.correctCount, 2);
  assert.equal(reviewSummary.incorrectCount, 0);
  assert.equal(reviewSummary.accuracy, 1);
  assert.ok(reviewSummary.totalScore >= 200); // 2 x 100 points + speed bonus
  assert.equal(reviewSummary.categoryStats.even.total, 1);
  assert.equal(reviewSummary.categoryStats.odd.total, 1);
});

test("2.2 shuffleCards shuffles the review subset with the injected random", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack, {
    wrongIds: new Set(["card-0", "card-1", "card-2", "card-3"]),
  });
  // random() = 0 makes Fisher-Yates rotate deterministically.
  const review = createReviewSession(pack, summary, { shuffleCards: true, random: () => 0 });
  const ids = drainCardIds(review);
  assert.deepEqual(ids.slice().sort(), ["card-0", "card-1", "card-2", "card-3"]);
  assert.notDeepEqual(ids, ["card-0", "card-1", "card-2", "card-3"]);
});

test("2.4 summaries carry isReview and reviewOfCount", () => {
  const pack = makePack();
  const summary = playAndSummarize(pack, { wrongIds: new Set(["card-5"]) });
  assert.equal(summary.isReview, false);
  assert.equal(summary.reviewOfCount, 8);

  const review = createReviewSession(pack, summary);
  drainCardIds(review);
  const reviewSummary = review.summary();
  assert.equal(reviewSummary.isReview, true);
  assert.equal(reviewSummary.reviewOfCount, 8);
});
