// Property-based tests for the SigapKit flashcard engine (fast-check).
// Every property is derived from an EARS acceptance criterion in
// .kiro/specs/flashcard-engine/requirements.md — see design.md §Testing.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { createSession } from "../engine/engine.mjs";

const configArb = fc
  .record({
    startTimeMs: fc.integer({ min: 2000, max: 20000 }),
    shrinkPerCardMs: fc.integer({ min: 1, max: 500 }),
    pointsPerCorrect: fc.integer({ min: 1, max: 500 }),
    speedBonusMax: fc.integer({ min: 1, max: 500 }),
  })
  .chain((c) =>
    fc
      .integer({ min: 1, max: c.startTimeMs })
      .map((minTimeMs) => ({ ...c, minTimeMs }))
  );

const packArb = fc
  .record({
    config: configArb,
    cardCount: fc.integer({ min: 8, max: 16 }),
    seed: fc.nat(),
  })
  .map(({ config, cardCount, seed }) => {
    const cards = Array.from({ length: cardCount }, (_, i) => ({
      id: `p-${i}`,
      category: `cat-${i % 3}`,
      prompt: `Prompt ${i}?`,
      choices: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
      ],
      answer: (seed + i) % 2 === 0 ? "a" : "b",
      explain: `Because ${i}.`,
    }));
    return {
      id: "prop-pack",
      title: "Property Pack",
      lang: "en",
      version: 1,
      config,
      ui: { start: "S", correct: "C", wrong: "W", timeout: "T", finish: "F", score: "Sc" },
      cards,
    };
  });

// Drive a session to completion. actions[i] in {0,1,2}:
// 0 = answer correctly, 1 = answer incorrectly, 2 = let it time out.
function drive(pack, actions) {
  let t = 0;
  const session = createSession(pack, { now: () => t });
  let i = 0;
  const startBudgets = [];
  while (session.state !== "finished") {
    const view = session.current();
    startBudgets.push(view.budgetMs);
    const card = view.card;
    const action = actions[i % actions.length];
    if (action === 2) {
      t += view.budgetMs + 1;
      session.tick(t);
    } else {
      const wrong = card.choices.find((c) => c.id !== card.answer).id;
      session.answer(action === 0 ? card.answer : wrong);
    }
    session.advanceFromExplain();
    i++;
  }
  return { summary: session.summary(), startBudgets };
}

const actionsArb = fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 40 });

test("9.1/9.2/9.6 score & accuracy bounds, result count = card count", () => {
  fc.assert(
    fc.property(packArb, actionsArb, (pack, actions) => {
      const { summary } = drive(pack, actions);
      const max = pack.cards.length * (pack.config.pointsPerCorrect + pack.config.speedBonusMax);
      assert.ok(summary.totalScore >= 0 && summary.totalScore <= max);
      assert.ok(summary.accuracy >= 0 && summary.accuracy <= 1);
      assert.equal(summary.accuracy, summary.correctCount / pack.cards.length);
      assert.equal(summary.cards.length, pack.cards.length);
    })
  );
});

test("9.7 category stats are consistent with the totals", () => {
  fc.assert(
    fc.property(packArb, actionsArb, (pack, actions) => {
      const { summary } = drive(pack, actions);
      const stats = Object.values(summary.categoryStats);
      assert.equal(stats.reduce((n, s) => n + s.correct, 0), summary.correctCount);
      assert.equal(stats.reduce((n, s) => n + s.total, 0), pack.cards.length);
      for (const s of stats) assert.equal(s.accuracy, s.correct / s.total);
    })
  );
});

test("9.5 every card's starting budget is >= minTimeMs and <= startTimeMs", () => {
  fc.assert(
    fc.property(packArb, actionsArb, (pack, actions) => {
      const { startBudgets } = drive(pack, actions);
      for (const b of startBudgets) {
        assert.ok(b >= pack.config.minTimeMs, `budget ${b} < minTimeMs`);
        assert.ok(b <= pack.config.startTimeMs, `budget ${b} > startTimeMs`);
      }
    })
  );
});

test("9.3 all-correct instant answers give the maximum score", () => {
  fc.assert(
    fc.property(packArb, (pack) => {
      const { summary } = drive(pack, [0]);
      const max = pack.cards.length * (pack.config.pointsPerCorrect + pack.config.speedBonusMax);
      assert.equal(summary.totalScore, max);
      assert.equal(summary.bestStreak, pack.cards.length);
    })
  );
});

test("9.4 all-timeout gives zero score and zero correct", () => {
  fc.assert(
    fc.property(packArb, (pack) => {
      const { summary } = drive(pack, [2]);
      assert.equal(summary.totalScore, 0);
      assert.equal(summary.correctCount, 0);
      assert.equal(summary.timeoutCount, pack.cards.length);
    })
  );
});

test("9.8 determinism: same injected clock/random + same events = identical summary", () => {
  fc.assert(
    fc.property(packArb, actionsArb, (pack, actions) => {
      const a = drive(pack, actions).summary;
      const b = drive(pack, actions).summary;
      assert.equal(JSON.stringify(a), JSON.stringify(b));
    })
  );
});

test("9.9 speed bonus is monotonic in remaining time", () => {
  fc.assert(
    fc.property(
      packArb,
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 }),
      (pack, pctA, pctB) => {
        const pointsAt = (pct) => {
          let t = 0;
          const session = createSession(pack, { now: () => t });
          const budget = session.current().budgetMs;
          t = Math.floor((budget * (100 - pct)) / 100); // answer with pct% remaining
          const card = session.current().card;
          session.answer(card.answer);
          while (session.state !== "finished") {
            session.answer(session.current().card.choices.find((c) => c.id !== session.current().card.answer).id);
            session.advanceFromExplain();
          }
          return session.summary().cards[0].pointsEarned;
        };
        const [hi, lo] = pctA >= pctB ? [pctA, pctB] : [pctB, pctA];
        assert.ok(pointsAt(hi) >= pointsAt(lo));
      }
    )
  );
});
