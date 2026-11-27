---
inclusion: always
---

# Product — SigapKit

## What this is

SigapKit is a **skeleton (template) for rapid-decision flashcard training apps**.
One small engine turns a JSON content pack into a timed drill: cards appear one
by one, the learner must answer before a shrinking time budget runs out, and the
session ends with a score, per-category accuracy, and streak statistics.

The skeleton exists because "go / no-go" style drills — recognise the right
thing fast, reject the trap fast — recur across many learning domains, yet every
trainer app rebuilds the same timing, scoring, and statistics plumbing by hand.
SigapKit makes the plumbing configuration, not code: a new app is a new content
pack plus a thin shell, never a new engine.

## Who it is for (the two proof apps)

1. **JebakChart** (`apps/jebakchart/`) — Indonesian beginner traders who lose
   money to fake candlestick signals and FOMO traps. The drill trains them to
   tell a genuine pattern from a trap pattern under time pressure, with an
   explanation after every answer.
2. **WordRight** (`apps/wordright/`) — students, writers, and professionals
   who systematically misspell common English words (double letters, silent
   letters, tricky endings). The same mechanic trains the correct form until
   it becomes reflex.

Both audiences share one trait: the skill being trained is *fast recognition*,
not slow recall. That is why the timer is a first-class part of the product,
not a decoration.

## Product rules that must never be violated

- **One engine, many packs.** Domain knowledge lives only in content packs
  (JSON). If a feature needs domain logic inside the engine, the design is
  wrong — generalise the pack schema instead.
- **Every answer is explained.** A drill that only says "wrong" teaches
  nothing. Each card carries an `explain` field and the UI shows it after the
  learner answers or time expires.
- **A session is short.** A pack is sized for a 2–5 minute session. Long
  sessions kill the habit loop this product is built around.
- **No accounts, no backend.** The skeleton runs fully client-side / offline.
  Anything that needs a server is out of scope for the skeleton.
