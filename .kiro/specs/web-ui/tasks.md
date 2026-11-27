# Implementation Plan — web-ui

- [x] 1. Shared shell module
  - [x] 1.1 Implement `skeleton/ui/shell.mjs`: `startApp({ packUrl, mount })`,
        fetch + `createSession` with `performance.now` clock, start screen.
        _Requirements: 2.1, 5.1, 5.3_
  - [x] 1.2 Card rendering + `requestAnimationFrame` timer loop calling
        `session.tick`; choice buttons call `session.answer` once and are
        then disabled. _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6_
  - [x] 1.3 Explanation view (outcome banner from pack `ui` strings,
        `explain` text, Next → `advanceFromExplain`). _Requirements: 3.1–3.3_
  - [x] 1.4 Summary view from `session.summary()`: totals, counts, accuracy,
        best streak, per-category bars, per-card points breakdown,
        Play Again + Home. _Requirements: 4.1–4.3_
  - [x] 1.5 `skeleton/ui/shell.css`: shared layout, timer bar, outcome
        colours, mobile-first, no external assets. _Requirements: 5.1_

- [x] 2. Per-app shells
  - [x] 2.1 `apps/jebakchart/{index.html, app.js, style.css}` — bootstrap +
        amber accent. _Requirements: 5.1, 5.2_
  - [x] 2.2 `apps/wordright/{index.html, app.js, style.css}` — bootstrap +
        blue accent. _Requirements: 5.1, 5.2_

- [x] 3. Landing page
  - [x] 3.1 Root `index.html`: skeleton explanation, both app cards with
        links, repo link, Kiroween footer. _Requirements: 1.1–1.3_

- [x] 4. Tests & docs
  - [x] 4.1 `skeleton/tests/web-ui.test.mjs`: file-contract checks + full
        playthrough of both packs via the shell's call sequence.
        _Requirements: 5.1, 5.2, 2.6_
  - [x] 4.2 `npm test` green; `npm run validate` still 3/3.
  - [x] 4.3 README: add live-demo links; steering `structure.md`: add
        `skeleton/ui/` and root `index.html` to the layout.

- [x] 5. Deploy
  - [x] 5.1 Enable GitHub Pages (branch `main`, path `/`) via the GitHub API.
  - [x] 5.2 Verify live: landing + both app pages return 200; play one full
        session per app on the live URL (headless browser where available)
        and record the evidence.
