// Unit tests for the SigapKit flashcard engine.
// Each test cites the EARS acceptance criteria it verifies
// (.kiro/specs/flashcard-engine/requirements.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../engine/engine.mjs";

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

// A session with a fully controllable clock: time only moves when the
// test assigns `clock.t` and calls session.tick(clock.t).
function makeSession(pack = makePack(), options = {}) {
  const clock = { t: 0 };
  const session = createSession(pack, { now: () => clock.t, ...options });
  return { session, clock };
}

function finishAllCorrect(session) {
  while (session.state !== "finished") {
    session.answer("a");
    session.advanceFromExplain();
  }
}

// --- Requirement 1: validation -------------------------------------------

test("1.7 valid pack creates a session in state active", () => {
  const { session } = makeSession();
  assert.equal(session.state, "active");
});

test("1.1 pack with fewer than 8 cards throws", () => {
  const pack = makePack();
  pack.cards = pack.cards.slice(0, 7);
  assert.throws(() => createSession(pack), /Pack must contain 8–40 cards; got 7/);
});

test("1.1 pack with more than 40 cards throws", () => {
  const pack = makePack();
  pack.cards = Array.from({ length: 41 }, (_, i) => ({ ...pack.cards[0], id: `x-${i}` }));
  assert.throws(() => createSession(pack), /got 41/);
});

test("1.2 card missing a required field throws and identifies the card", () => {
  const pack = makePack();
  delete pack.cards[3].prompt;
  assert.throws(() => createSession(pack), /Card at index 3 is missing field: prompt/);
});

test("1.3 card with fewer than 2 choices throws", () => {
  const pack = makePack();
  pack.cards[0].choices = [{ id: "a", text: "Only" }];
  assert.throws(() => createSession(pack), /Card 'card-0' must have at least 2 choices/);
});

test("1.3 answer not matching any choice id throws", () => {
  const pack = makePack();
  pack.cards[1].answer = "zzz";
  assert.throws(() => createSession(pack), /Card 'card-1' answer 'zzz' does not match any choice id/);
});

test("1.4 empty explain throws", () => {
  const pack = makePack();
  pack.cards[2].explain = "";
  assert.throws(() => createSession(pack), /Card 'card-2' explain must not be empty/);
});

test("1.5 minTimeMs greater than startTimeMs throws", () => {
  const pack = makePack();
  pack.config.minTimeMs = 9000;
  assert.throws(() => createSession(pack), /config\.minTimeMs must be ≤ config\.startTimeMs/);
});

test("1.5 non-positive-integer config value throws", () => {
  const pack = makePack();
  pack.config.shrinkPerCardMs = 0;
  assert.throws(() => createSession(pack), /config\.shrinkPerCardMs must be a positive integer/);
});

test("1.6 duplicate card ids throw", () => {
  const pack = makePack();
  pack.cards[5].id = "card-0";
  assert.throws(() => createSession(pack), /Duplicate card id: 'card-0'/);
});

// --- Requirements 2 & 3: flow and budgets ---------------------------------

test("2.1/2.2/3.1 current() presents the first card with the full start budget", () => {
  const { session } = makeSession();
  const view = session.current();
  assert.equal(view.card.id, "card-0");
  assert.equal(view.budgetMs, 8000);
  assert.equal(view.cardIndex, 0);
  assert.equal(view.totalCards, 8);
});

test("3.2 budget shrinks per card and never drops below minTimeMs", () => {
  const pack = makePack();
  pack.config.shrinkPerCardMs = 2000; // 8000, 6000, 4000, then floor 3000
  const { session } = makeSession(pack);
  const budgets = [];
  while (session.state !== "finished") {
    budgets.push(session.current().budgetMs);
    session.answer("a");
    session.advanceFromExplain();
  }
  assert.deepEqual(budgets, [8000, 6000, 4000, 3000, 3000, 3000, 3000, 3000]);
});

test("3.3/3.4 repeated ticks count down from card start and fire a timeout", () => {
  const { session, clock } = makeSession();
  clock.t = 3000; session.tick(clock.t);
  assert.equal(session.state, "active");
  assert.equal(session.current().budgetMs, 5000);
  clock.t = 7000; session.tick(clock.t);
  assert.equal(session.current().budgetMs, 1000);
  clock.t = 8000; session.tick(clock.t);
  assert.equal(session.state, "explaining");
  assert.equal(session.current().outcome, "timeout");
});

test("5.4 tick during explaining does not change anything", () => {
  const { session, clock } = makeSession();
  session.answer("a");
  assert.equal(session.state, "explaining");
  clock.t = 999999; session.tick(clock.t);
  assert.equal(session.state, "explaining");
  assert.equal(session.current().outcome, "correct");
});

test("2.4/2.5 advancing past the last card finishes; current() returns null", () => {
  const { session } = makeSession();
  finishAllCorrect(session);
  assert.equal(session.state, "finished");
  assert.equal(session.current(), null);
});

test("2.6 shuffleCards uses the injected random source and keeps all cards", () => {
  const { session } = makeSession(makePack(), { shuffleCards: true, random: () => 0 });
  const seen = [];
  while (session.state !== "finished") {
    seen.push(session.current().card.id);
    session.answer("a");
    session.advanceFromExplain();
  }
  assert.deepEqual([...seen].sort(), makePack().cards.map((c) => c.id).sort());
  assert.notDeepEqual(seen, makePack().cards.map((c) => c.id));
});

// --- Requirements 4 & 5: answering, scoring, explanation ------------------

test("4.3/4.5 instant correct answer earns base + full speed bonus on every card", () => {
  const { session } = makeSession();
  finishAllCorrect(session);
  const s = session.summary();
  assert.equal(s.totalScore, 8 * (100 + 50));
  assert.equal(s.correctCount, 8);
  assert.equal(s.accuracy, 1);
  assert.equal(s.bestStreak, 8);
});

test("4.6 correct answer at exactly the deadline earns base + 0 bonus", () => {
  const { session, clock } = makeSession();
  clock.t = 8000; // exactly the first card's budget, no tick() call
  session.answer("a");
  assert.equal(session.current().outcome, "correct");
  session.advanceFromExplain();
  while (session.state !== "finished") {
    session.answer("b"); // wrong answers for the rest
    session.advanceFromExplain();
  }
  const s = session.summary();
  assert.equal(s.cards[0].pointsEarned, 100);
  assert.equal(s.cards[0].remainingMs, 0);
});

test("4.2 incorrect answer earns zero points", () => {
  const { session } = makeSession();
  session.answer("b");
  session.advanceFromExplain();
  while (session.state !== "finished") {
    session.answer("b");
    session.advanceFromExplain();
  }
  const s = session.summary();
  assert.equal(s.totalScore, 0);
  assert.equal(s.incorrectCount, 8);
  assert.equal(s.accuracy, 0);
});

test("4.8 answering with an unknown choice id throws", () => {
  const { session } = makeSession();
  assert.throws(() => session.answer("nope"), /Choice 'nope' not found on card 'card-0'/);
});

test("4.7/5.3 answer() while explaining is ignored", () => {
  const { session } = makeSession();
  session.answer("a");
  session.answer("b"); // must be a no-op
  assert.equal(session.state, "explaining");
  assert.equal(session.current().outcome, "correct");
});

test("5.1/5.2 explanation and outcome are exposed after a result", () => {
  const { session } = makeSession();
  session.answer("b");
  const view = session.current();
  assert.equal(view.outcome, "incorrect");
  assert.equal(view.explanation, "Explanation 0.");
  assert.equal(view.budgetMs, 0);
});

test("3.5 timeout counts as incorrect with zero points", () => {
  const { session, clock } = makeSession();
  while (session.state !== "finished") {
    clock.t += session.current().budgetMs + 1;
    session.tick(clock.t);
    session.advanceFromExplain();
  }
  const s = session.summary();
  assert.equal(s.timeoutCount, 8);
  assert.equal(s.totalScore, 0);
  assert.equal(s.correctCount, 0);
  assert.ok(s.cards.every((c) => c.choiceId === null && c.remainingMs === 0));
});

// --- Requirement 6: summary ------------------------------------------------

test("6.6 summary() before finished throws", () => {
  const { session } = makeSession();
  assert.throws(() => session.summary(), /summary\(\) called before session is finished/);
});

test("6.1/6.3/6.4/6.5 summary fields, category stats, streak and card entries", () => {
  const { session } = makeSession();
  // correct, correct, wrong, correct, correct, correct, wrong, correct
  const answers = ["a", "a", "b", "a", "a", "a", "b", "a"];
  for (const choice of answers) {
    session.answer(choice);
    session.advanceFromExplain();
  }
  const s = session.summary();
  assert.equal(s.correctCount, 6);
  assert.equal(s.incorrectCount, 2);
  assert.equal(s.timeoutCount, 0);
  assert.equal(s.accuracy, 6 / 8);
  assert.equal(s.bestStreak, 3);
  assert.equal(s.cards.length, 8);
  assert.equal(s.cards[0].cardId, "card-0");
  assert.equal(s.cards[0].explain, "Explanation 0.");
  // categories alternate even/odd: even cards 0,2,4,6 -> a,b,a,b = 2 correct of 4
  assert.deepEqual(s.categoryStats.even, { correct: 2, total: 4, accuracy: 0.5 });
  assert.deepEqual(s.categoryStats.odd, { correct: 4, total: 4, accuracy: 1 });
});
