// Web-UI contract tests (spec: .kiro/specs/web-ui, Requirements 5.1, 5.2, 2.6).
// No DOM here: these checks pin the file contract the shell depends on, and
// replay — for both shipped packs — the exact engine call sequence the shell
// performs in the browser (tick → answer → advanceFromExplain → summary).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createSession } from "../engine/engine.mjs";

const repoRoot = new URL("../../", import.meta.url).pathname;
const read = (rel) => readFileSync(repoRoot + rel, "utf8");
const APPS = ["jebakchart", "wordright"];

test("each app folder holds exactly the four prescribed files", () => {
  for (const app of APPS) {
    const files = readdirSync(`${repoRoot}apps/${app}`).sort();
    assert.deepEqual(files, ["app.js", "index.html", "pack.json", "style.css"]);
  }
});

test("app bootstraps import the shared shell, never a copied engine", () => {
  for (const app of APPS) {
    const js = read(`apps/${app}/app.js`);
    assert.match(js, /from\s+["']\.\.\/\.\.\/skeleton\/ui\/shell\.mjs["']/);
    assert.match(js, /startApp\(/);
    assert.ok(!js.includes("createSession"), `${app}/app.js must not use the engine directly`);
  }
});

test("shell imports the engine from the skeleton, and nothing else", () => {
  const shell = read("skeleton/ui/shell.mjs");
  const imports = shell.match(/^import .*$/gm) ?? [];
  assert.equal(imports.length, 1);
  assert.match(imports[0], /from\s+["']\.\.\/engine\/engine\.mjs["']/);
  assert.match(shell, /createSession/);
});

test("app pages wire mount, stylesheet and module script", () => {
  for (const app of APPS) {
    const html = read(`apps/${app}/index.html`);
    assert.match(html, /id="app"/);
    assert.match(html, /href="\.\/style\.css"/);
    assert.match(html, /src="\.\/app\.js"/);
    assert.match(html, /type="module"/);
    const css = read(`apps/${app}/style.css`);
    assert.match(css, /@import\s+url\(["']\.\.\/\.\.\/skeleton\/ui\/shell\.css["']\)/);
  }
});

test("landing page links both apps and the repo", () => {
  const html = read("index.html");
  assert.match(html, /href="(\.\/)?apps\/jebakchart\/"/);
  assert.match(html, /href="(\.\/)?apps\/wordright\/"/);
  assert.match(html, /github\.com\/zynthlabsio\/sigapkit/);
});

// The shell's play sequence, replayed headlessly per pack: for every card,
// tick within budget, answer (alternating right/wrong so both explanation
// paths run), advance; one card is deliberately timed out. A summary with
// one result per card must come out the other end.
for (const app of APPS) {
  test(`full session playthrough via the shell's call sequence — ${app}`, () => {
    const pack = JSON.parse(read(`apps/${app}/pack.json`));
    let t = 0;
    const session = createSession(pack, { now: () => t });
    let guard = 0;
    while (session.state !== "finished") {
      assert.ok(guard++ < 100, "session must terminate");
      const view = session.current();
      if (session.state === "active") {
        if (view.cardIndex === 2) {
          t += view.budgetMs + 1;
          session.tick(t); // timeout path (Requirement 2.5)
        } else {
          t += 100;
          session.tick(t); // timer-loop tick (Requirement 2.3)
          const card = view.card;
          const pick =
            view.cardIndex % 2 === 0
              ? card.answer
              : card.choices.find((c) => c.id !== card.answer).id;
          session.answer(pick);
        }
        assert.equal(session.state, "explaining");
      } else {
        session.advanceFromExplain();
      }
    }
    const s = session.summary();
    assert.equal(s.cards.length, pack.cards.length);
    assert.equal(s.timeoutCount, 1);
    assert.ok(s.correctCount > 0 && s.incorrectCount > 0);
    assert.ok(s.totalScore > 0);
  });
}
