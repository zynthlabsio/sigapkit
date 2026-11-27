---
inclusion: always
---

# Structure — SigapKit repo

```
.
├── .kiro/                  # specs, steering, hooks, settings — NEVER gitignored
├── skeleton/
│   ├── engine/engine.mjs   # THE engine — the only place timing/scoring live
│   ├── ui/                 # THE web shell (shell.mjs + shell.css) — renders any pack; no scoring logic
│   ├── example/pack.json   # smallest valid pack; the living schema example
│   ├── tests/              # unit + property tests for the engine, contract tests for the UI
│   └── README.md           # "build a new app from this skeleton" guide
├── apps/
│   ├── jebakchart/         # proof app 1 — its own folder, own pack.json
│   └── wordright/           # proof app 2 — its own folder, own pack.json
├── index.html              # GitHub Pages landing page linking both apps
├── tools/
│   └── validate-pack.mjs   # content-pack validator (hook + CLI)
├── LICENSE                 # MIT — must stay detectable by GitHub
└── README.md
```

## Folder discipline

- **`skeleton/` is the product.** Changes here affect every app; they need a
  spec under `.kiro/specs/` and passing property tests.
- **`apps/<name>/` folders are proof, not product.** An app folder contains
  only: `index.html`, `app.js`, `style.css`, `pack.json`. App JS imports the
  engine from `../../skeleton/engine/engine.mjs` — copying the engine into an
  app folder is forbidden (that would silently fork the skeleton, the exact
  failure Skeleton Crew judges look for).
- **One spec per concern** under `.kiro/specs/<name>/` with the three
  artefacts `requirements.md`, `design.md`, `tasks.md`. The foundation spec
  is `flashcard-engine`; each app gets its own spec when it grows features.
- New content packs are added by dropping a `pack.json` into an app folder
  and running the validator — no code changes, no engine changes.
