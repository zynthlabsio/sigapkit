// End-to-end smoke test: play the shipped example pack through the engine
// with a synthetic clock and assert the summary is structurally correct.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../engine/engine.mjs";
import pack from "../example/pack.json" with { type: "json" };

test("example pack plays end-to-end: mixed answers and one timeout", () => {
  let t = 0;
  const session = createSession(pack, { now: () => t });
  assert.equal(session.state, "active");
  assert.equal(session.current().totalCards, pack.cards.length);

  let index = 0;
  while (session.state !== "finished") {
    const view = session.current();
    if (index === 2) {
      t += view.budgetMs + 1; // force one timeout
      session.tick(t);
    } else if (index % 2 === 0) {
      session.answer(view.card.answer); // correct
    } else {
      const wrong = view.card.choices.find((c) => c.id !== view.card.answer).id;
      session.answer(wrong); // incorrect
    }
    assert.equal(session.state, "explaining");
    assert.equal(typeof session.current().explanation, "string");
    session.advanceFromExplain();
    index++;
  }

  const s = session.summary();
  assert.equal(s.cards.length, pack.cards.length);
  assert.equal(s.timeoutCount, 1);
  assert.equal(s.correctCount + s.incorrectCount + s.timeoutCount, pack.cards.length);
  assert.ok(s.totalScore > 0);
  assert.ok(s.accuracy > 0 && s.accuracy < 1);
  assert.equal(typeof s.categoryStats.demo.correct, "number");
});
