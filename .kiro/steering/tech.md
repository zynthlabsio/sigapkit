---
inclusion: always
---

# Tech — SigapKit

## Stack decisions (and why)

- **Plain JavaScript (ES modules), zero runtime dependencies.** The skeleton
  must be copyable into any static hosting and readable by beginners; a build
  step or framework would hide the mechanism the skeleton exists to teach.
  Apps are static HTML/CSS/JS served from the repo root.
- **Node ≥ 20 for tooling and tests** (the engine is environment-agnostic: it
  never touches the DOM, `window`, or Node APIs, so the same module runs in
  the browser, in tests, and in the headless smoke runner).
- **Deterministic core.** The engine takes its clock and randomness as
  injected dependencies (defaults: `Date.now`, `Math.random`). Timing and
  scoring rules are therefore unit- and property-testable without flaky
  real-time waits. Never call `Date.now()` or `Math.random()` directly
  inside `skeleton/engine/`.
- **fast-check (devDependency only)** for property-based tests derived from
  the EARS acceptance criteria in `.kiro/specs/`. Properties are the contract;
  example-based tests are secondary.
- **JSON content packs** validated by `tools/validate-pack.mjs` against the
  contract in `.kiro/steering/skeleton.md`. Validation is a hook on save and
  a step in the test run — an invalid pack must never reach an app silently.

## Engineering rules

- The engine exposes a small, stable API: `createSession(pack, options)`,
  `session.current()`, `session.answer(choiceId)`, `session.tick(nowMs)`,
  `session.state`, `session.summary()`. Apps may style freely but must not
  fork the engine; extend via options.
- Scoring lives in exactly one place (`engine.mjs`). UI code never computes
  scores — it renders `session.summary()`.
- All user-facing drill text comes from the pack (including UI labels under
  `pack.ui`), so an app is fully re-skinable by JSON alone.
- Keep files small and single-purpose; this repo is a teaching skeleton.
