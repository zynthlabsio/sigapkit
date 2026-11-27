# Design Document

## Overview

A static, dependency-free web shell over the flashcard engine. GitHub Pages
serves the repo root; the landing page links to one page per proof app; every
app page loads the shared shell module, which fetches the app's `pack.json`,
creates an engine session, and renders the session lifecycle. The engine
remains the only place where timing and scoring live (Requirement 2.6).

## Architecture

```
GitHub Pages (repo root, branch main, path /)
│
├── index.html                  landing page (Requirement 1)
├── apps/jebakchart/            index.html + app.js + style.css + pack.json
├── apps/wordright/              index.html + app.js + style.css + pack.json
└── skeleton/
    ├── engine/engine.mjs       createSession (existing, unchanged)
    └── ui/
        ├── shell.mjs           ALL rendering + timer-loop logic
        └── shell.css           shared styles; app style.css adds an accent
```

Data flow per app page:

```
app.js (bootstrap, ~5 lines)
  → startApp({ packUrl: "./pack.json", root: document.body dataset })
shell.mjs
  → fetch(packUrl) → createSession(pack, { now: () => performance.now() })
  → render loop driven by session.state / session.current()
```

## Components and Interfaces

### `skeleton/ui/shell.mjs`

Exports one function:

```js
/**
 * @param {object} opts
 * @param {string} opts.packUrl   - URL of the pack JSON, relative to the page.
 * @param {HTMLElement} opts.mount - Element the shell renders into.
 * @returns {Promise<void>} resolves once the start screen is rendered.
 */
export async function startApp({ packUrl, mount })
```

Internal render functions, one per engine state:

- `renderStart(pack)` — title, card count, `ui.start` button (Req 2.1).
- `renderCard(view)` — category chip, prompt, choice buttons, progress
  (`cardIndex + 1 / totalCards`), timer bar whose width is
  `view.budgetMs / fullBudgetMs` (Req 2.2, 2.3). The full budget of the
  current card is captured when the card first renders (the first
  `current().budgetMs` seen for that `cardIndex`).
- `renderExplain(view)` — outcome banner from the pack's `ui` strings,
  `view.explanation`, a Next button wired to `advanceFromExplain()`
  (Req 3.1–3.3). Points earned for the card are read from the session's
  result trail surfaced through the summary-so-far the shell tracks by
  observing outcomes as they happen (the shell records the outcome text from
  `current()` in the explaining state; points per card are displayed from
  `summary().cards` only at the end — during play the banner shows the
  outcome and explanation, which is what Req 3.1 requires; the running total
  is shown from a shell-side sum of nothing — see note below).

> **Note on points display:** the engine exposes per-card `pointsEarned`
> only inside `summary().cards`, available after finish. During play the
> shell therefore shows outcome + explanation only, and shows per-card
> points in the summary screen's card-by-card breakdown. This keeps the
> shell free of any scoring logic of its own (Req 2.6).

- `renderSummary(summary, pack)` — totals, counts, accuracy, best streak,
  per-category bars, per-card breakdown, Play Again + Home (Req 4.1–4.3).

Timer loop: a single `requestAnimationFrame` callback that, while
`session.state === "active"`, calls `session.tick(performance.now())` and
re-renders the bar width (cheap DOM write, not a full re-render); when the
state flips to `"explaining"` (answer or timeout) it renders the explanation
view once and stops the loop until the next card starts.

### Per-app files

- `index.html` — minimal page: `<link>` to `style.css`, a `<main id="app">`
  mount, `<script type="module" src="./app.js">`. Title from the pack name.
- `app.js` — bootstrap only:

  ```js
  import { startApp } from "../../skeleton/ui/shell.mjs";
  startApp({ packUrl: "./pack.json", mount: document.getElementById("app") });
  ```

- `style.css` — `@import "../../skeleton/ui/shell.css";` plus one accent
  colour variable per app (JebakChart: amber; WordRight: blue).

### Root `index.html`

Static landing: project name, the one-paragraph skeleton explanation
(Req 1.3), two app cards with links to `apps/jebakchart/` and
`apps/wordright/`, a link to the GitHub repo, and a footer noting the
Kiroween 2026 Skeleton Crew entry. Inline `<style>` (no external CSS) so the
landing has no dependency on the shell.

## Error Handling

| Situation | Behaviour |
|---|---|
| `fetch(packUrl)` fails or pack invalid | Shell renders an error panel with the engine's error message and a link back home; nothing throws to console-only. |
| `answer()` with stale choice (double click) | Buttons are disabled after the first click; engine also ignores non-active answers (Req 4.7 of the engine spec). |
| Tab hidden mid-card | `performance.now()` keeps running, so the card may time out — this matches the engine's injected-clock contract; the shell does not pause timers. |

## Testing Strategy

- Existing engine suite (`npm test`) must stay green — the shell adds no
  engine changes.
- New `skeleton/tests/web-ui.test.mjs` (node:test, no DOM): static contract
  checks — every app folder holds exactly the four prescribed files;
  `app.js` imports the shell via the correct relative path; the shell
  imports `createSession` from `../engine/engine.mjs`; `index.html` files
  reference `app.js`/`style.css`; the root landing links both apps. Plus a
  full-session playthrough of both shipped packs using the same
  tick/answer/advance call sequence the shell performs, asserting a summary
  is produced.
- Manual-but-scripted verification: serve the repo with a local HTTP server,
  fetch every page/asset, and (where a headless browser is available) load
  the live Pages URL, click through one full session per app, and read the
  final score from the DOM.
