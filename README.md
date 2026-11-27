# SigapKit — a flashcard-drill skeleton you can reskin into a new trainer with one JSON file

**Kiroween 2026 · Skeleton Crew category**

SigapKit is a reusable skeleton for timed flashcard drills. One dependency-free
engine (`skeleton/engine/engine.mjs`) runs the whole session lifecycle —
sequenced cards, a shrinking per-card timer, speed-bonus scoring, an
explanation after every outcome, and a summary with per-category accuracy and
streaks. An "app" is nothing but a **content pack**: a single JSON file that
follows the contract in [`.kiro/steering/skeleton.md`](.kiro/steering/skeleton.md).
No engine code changes between apps.

Two complete apps prove the skeleton is real, not a demo:

| App | Folder | What it trains |
|---|---|---|
| **JebakChart** | `apps/jebakchart/` | Indonesian beginner traders: spot real candlestick signals vs. traps (fakeouts, FOMO candles, dead-cat bounces) before they lose money. |
| **WordRight** | `apps/wordright/` | Writers, students, and professionals: pick the correct English spelling of the words people misspell most, under time pressure, with the rule explained after every card. |

Same engine, same mechanics — only the pack differs.

## Live demo

**Play both apps in your browser — no install, no login:**
**https://zynthlabsio.github.io/sigapkit/**

- [JebakChart](https://zynthlabsio.github.io/sigapkit/apps/jebakchart/) — real signal or trap?
- [WordRight](https://zynthlabsio.github.io/sigapkit/apps/wordright/) — spell the most-misspelled English words right

The demo is served by GitHub Pages straight from this repo: a static landing
page plus one thin shell per app (`skeleton/ui/shell.mjs`), all rendering on
top of the same `createSession` engine the tests exercise.

## Quick start

Requires Node ≥ 20. No build step.

```bash
npm install        # dev-only: fast-check for the property tests
npm test           # 33 tests: unit + fast-check property tests + smoke
npm run validate   # validate all shipped content packs against the contract
npm run smoke      # play the example pack headlessly and print the summary
```

## How a session works

1. `createSession(pack, options)` validates the pack (8–40 cards, every card
   explained, config sane) and presents the first card immediately.
2. Each card's budget shrinks as the session progresses:
   `max(startTimeMs − N × shrinkPerCardMs, minTimeMs)`.
3. A correct answer earns `pointsPerCorrect` plus a speed bonus proportional
   to the time left; a timeout counts as wrong. After every outcome the card's
   explanation is shown — every card teaches, right or wrong.
4. The session ends with a summary: total score, accuracy, best streak, and
   per-category accuracy so learners see exactly what to practise next.

The engine never touches a real clock or RNG directly — time and randomness
are injected (`options.now`, `options.random`), so behaviour is fully
deterministic under test.

## Make your own app

1. Copy `skeleton/example/pack.json`, write 8–40 cards in the schema from
   `.kiro/steering/skeleton.md` (every card needs a non-empty `explain`).
2. Run `node tools/validate-pack.mjs your/pack.json`.
3. Copy an existing app folder (`apps/wordright/`), drop your `pack.json` in,
   adjust the title/accent — the shared shell (`skeleton/ui/shell.mjs`) does
   the rest. That is the whole skeleton contract, and it is enforced by an
   agent hook on every pack save (see `.kiro/hooks/`).

## How Kiro was used

This project was built spec-first with **Kiro CLI**:

- **Specs** — `.kiro/specs/flashcard-engine/` holds a full Requirements-First
  spec: EARS acceptance criteria (`requirements.md`), a design with the
  session state machine (`design.md`), and a task plan whose every task cites
  the criteria it implements (`tasks.md`). The engine was implemented by
  Kiro CLI directly from this spec, and a second Kiro CLI session fixed a
  timer re-anchoring bug found on review.
- **Steering** — `.kiro/steering/` (product, tech, structure, and the content
  pack contract in `skeleton.md`, file-matched to every `pack.json`).
- **Hooks** — `.kiro/hooks/`: pack validation runs on every pack save; the
  engine test suite runs on every engine edit.
- **MCP** — Context7 configured in `.kiro/settings/mcp.json` for accurate,
  current library documentation.
- **Property-based testing** — the EARS criteria were turned into fast-check
  properties (score/accuracy bounds, budget floor, determinism, speed-bonus
  monotonicity) in `skeleton/tests/properties.test.mjs` — the CLI-path
  equivalent of Kiro's IDE Correctness workflow.

## Layout

```
.kiro/            specs, steering, hooks, MCP config (required by Kiroween rules — never gitignored)
index.html        landing page (GitHub Pages) linking both playable apps
skeleton/         engine/ (the skeleton), ui/ (shared web shell), example/ (smallest valid pack), tests/
apps/jebakchart/  index.html + app.js + style.css + content pack for the trading-pattern trainer
apps/wordright/   index.html + app.js + style.css + content pack for the English spelling trainer
tools/            validate-pack.mjs (pack contract CLI), smoke.mjs (headless runner)
```

## License

MIT — see [LICENSE](LICENSE).
