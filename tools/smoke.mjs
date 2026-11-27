#!/usr/bin/env node
// Headless smoke runner: plays the example pack through the engine with a
// synthetic clock (no real time passes) and prints the session summary.
// Usage: node tools/smoke.mjs [pack.json]   (default: skeleton/example/pack.json)
import { readFileSync } from "node:fs";
import { createSession } from "../skeleton/engine/engine.mjs";

const file = process.argv[2] ?? new URL("../skeleton/example/pack.json", import.meta.url).pathname;
const pack = JSON.parse(readFileSync(file, "utf8"));

let t = 0;
const session = createSession(pack, { now: () => t });
let index = 0;
while (session.state !== "finished") {
  const view = session.current();
  if (index === 2) {
    t += view.budgetMs + 1;
    session.tick(t); // one timeout, for a realistic summary
  } else if (index % 2 === 0) {
    session.answer(view.card.answer);
  } else {
    session.answer(view.card.choices.find((c) => c.id !== view.card.answer).id);
  }
  session.advanceFromExplain();
  index++;
}

console.log(`Smoke run OK — pack '${pack.id}' from ${file}`);
console.log(JSON.stringify(session.summary(), null, 2));
