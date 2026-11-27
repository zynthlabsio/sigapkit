---
inclusion: fileMatch
fileMatchPattern: "**/pack.json"
---

# Content Pack Contract — the skeleton's schema

A content pack is a single JSON file that turns the SigapKit engine into a
complete training app. This contract is the skeleton's most important
interface: if a new app needs a schema change, change this document, the
validator (`tools/validate-pack.mjs`), and the example pack together.

## Schema

```jsonc
{
  "id": "jebakchart-basics",        // kebab-case, unique per pack
  "title": "JebakChart — Pattern Basics",
  "lang": "en",                     // BCP-47 language of the content
  "version": 1,
  "config": {
    "startTimeMs": 8000,            // time budget for the first card
    "minTimeMs": 3000,              // the budget never shrinks below this
    "shrinkPerCardMs": 250,         // budget shrink per answered card
    "pointsPerCorrect": 100,        // base points before speed bonus
    "speedBonusMax": 50             // extra points at instant answer, linear
  },
  "ui": {                           // every visible label comes from here
    "start": "Start", "correct": "Correct!", "wrong": "Not quite",
    "timeout": "Time's up", "finish": "Finish", "score": "Score"
  },
  "cards": [
    {
      "id": "hammer-real",
      "category": "real-pattern",   // free-form; drives per-category stats
      "prompt": "…question or stimulus text…",
      "choices": [
        { "id": "a", "text": "Genuine signal" },
        { "id": "b", "text": "Trap" }
      ],
      "answer": "a",                // id of the correct choice
      "explain": "…why, shown after answering…"   // REQUIRED, never empty
    }
  ]
}
```

## Rules

- `cards` length: **8–40** (a 2–5 minute session). Fewer is a demo, not a pack.
- Every card: ≥2 choices, exactly one `answer` that matches a choice id,
  a non-empty `explain`, and a `category`.
- `config` values are positive integers; `minTimeMs` ≤ `startTimeMs`.
- Card ids are unique within the pack.
- Content language follows `lang`; explanations must teach, not mock the
  learner ("wrong!" alone is a failed explanation).
