/**
 * SigapKit flashcard engine — skeleton/engine/engine.mjs
 *
 * Pure-logic ES module. No DOM, no Node, no runtime dependencies.
 * All time and randomness come from injected options (Requirements 7.1–7.4).
 */

// ---------------------------------------------------------------------------
// Pack validation (Requirements 1.1–1.7)
// ---------------------------------------------------------------------------

const REQUIRED_CONFIG_KEYS = [
  "startTimeMs",
  "minTimeMs",
  "shrinkPerCardMs",
  "pointsPerCorrect",
  "speedBonusMax",
];

const REQUIRED_CARD_FIELDS = [
  "id",
  "category",
  "prompt",
  "choices",
  "answer",
  "explain",
];

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function validatePack(pack) {
  // Requirement 1.1 — cards array bounds
  const cards = pack && pack.cards;
  if (!Array.isArray(cards) || cards.length < 8 || cards.length > 40) {
    const got = Array.isArray(cards) ? cards.length : 0;
    throw new Error(`Pack must contain 8–40 cards; got ${got}`);
  }

  // Requirement 1.5 — config values must be positive integers
  const config = pack.config || {};
  for (const key of REQUIRED_CONFIG_KEYS) {
    if (!isPositiveInteger(config[key])) {
      throw new Error(`config.${key} must be a positive integer`);
    }
  }

  // Requirement 1.5 — minTimeMs ≤ startTimeMs
  if (config.minTimeMs > config.startTimeMs) {
    throw new Error("config.minTimeMs must be ≤ config.startTimeMs");
  }

  // Per-card validation
  const seenIds = new Set();
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];

    // Requirement 1.2 — required fields present
    for (const field of REQUIRED_CARD_FIELDS) {
      if (card[field] === undefined || card[field] === null) {
        throw new Error(`Card at index ${i} is missing field: ${field}`);
      }
    }

    // Requirement 1.6 — unique ids
    if (seenIds.has(card.id)) {
      throw new Error(`Duplicate card id: '${card.id}'`);
    }
    seenIds.add(card.id);

    // Requirement 1.3 — at least 2 choices
    if (!Array.isArray(card.choices) || card.choices.length < 2) {
      throw new Error(`Card '${card.id}' must have at least 2 choices`);
    }

    // Requirement 1.3 — answer matches a choice id
    const choiceIds = new Set(card.choices.map((c) => c.id));
    if (!choiceIds.has(card.answer)) {
      throw new Error(
        `Card '${card.id}' answer '${card.answer}' does not match any choice id`
      );
    }

    // Requirement 1.4 — explain non-empty
    if (card.explain === "") {
      throw new Error(`Card '${card.id}' explain must not be empty`);
    }
  }
}

// ---------------------------------------------------------------------------
// Fisher-Yates shuffle using the injected random function
// ---------------------------------------------------------------------------

function shuffle(array, random) {
  const arr = array.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------------------------------------------------------------------------
// Budget calculation (Requirement 3.2)
// ---------------------------------------------------------------------------

function budgetForCard(config, cardIndex) {
  return Math.max(
    config.startTimeMs - cardIndex * config.shrinkPerCardMs,
    config.minTimeMs
  );
}

// ---------------------------------------------------------------------------
// createSession
// ---------------------------------------------------------------------------

/**
 * @param {object} pack      - A content pack object.
 * @param {object} [options]
 * @param {function} [options.now=Date.now]       - Clock source () => number.
 * @param {function} [options.random=Math.random] - RNG source () => number in [0,1).
 * @param {boolean}  [options.shuffleCards=false] - Randomise card order.
 * @returns {Session}
 * @throws {Error} if the pack is invalid.
 */
export function createSession(pack, options = {}) {
  // Validate before touching anything else (Requirements 1.1–1.7)
  validatePack(pack);

  const clockFn = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const shuffleCards = options.shuffleCards === true;

  const orderedCards = shuffleCards
    ? shuffle(pack.cards, random)
    : pack.cards.slice();

  const totalCards = orderedCards.length;

  // Internal mutable state
  let state = "active";
  let currentIndex = 0;
  let cardStartMs = clockFn();
  // fullBudgetMs: the budget set at the start of the current card — used as
  // the denominator for the speed bonus (Requirements 4.4–4.6).
  let fullBudgetMs = budgetForCard(pack.config, 0);
  // remainingBudgetMs: counts down as tick() is called.
  let remainingBudgetMs = fullBudgetMs;

  const results = [];
  let lastOutcome = null; // non-null only during "explaining"

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  function currentCard() {
    return orderedCards[currentIndex];
  }

  function recordResult(outcome, choiceId, remainingMs) {
    const card = currentCard();

    let pointsEarned = 0;
    if (outcome === "correct") {
      // Requirements 4.3–4.6
      // fullBudgetMs is the denominator; remainingMs is clamped to [0, fullBudgetMs]
      const safeRemaining = Math.min(remainingMs, fullBudgetMs);
      const speedBonus = Math.floor(
        pack.config.speedBonusMax * safeRemaining / fullBudgetMs
      );
      pointsEarned = pack.config.pointsPerCorrect + speedBonus;
    }

    const result = {
      cardId: card.id,
      outcome,
      pointsEarned,
      choiceId,
      remainingMs,
      explain: card.explain,
    };

    results.push(result);
    lastOutcome = result;
    state = "explaining";
  }

  function startCard(index) {
    currentIndex = index;
    fullBudgetMs = budgetForCard(pack.config, index);
    remainingBudgetMs = fullBudgetMs;
    cardStartMs = clockFn();
    state = "active";
  }

  function advanceAfterExplain() {
    lastOutcome = null;
    if (currentIndex === totalCards - 1) {
      state = "finished";
    } else {
      startCard(currentIndex + 1);
    }
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Returns the current view object, or null when finished.
   * Requirements 2.1–2.5, 5.2
   */
  function current() {
    if (state === "finished") return null;

    const card = currentCard();

    if (state === "explaining" && lastOutcome !== null) {
      return {
        card,
        budgetMs: 0,
        cardIndex: currentIndex,
        totalCards,
        outcome: lastOutcome.outcome,
        explanation: card.explain,
      };
    }

    // state === "active"
    return {
      card,
      budgetMs: remainingBudgetMs,
      cardIndex: currentIndex,
      totalCards,
    };
  }

  /**
   * Processes the learner's choice while state is "active".
   * Requirements 4.1–4.8
   */
  function answer(choiceId) {
    // Requirement 4.7 — ignore if not active
    if (state !== "active") return;

    const card = currentCard();

    // Requirement 4.8 — unknown choice throws
    const validChoiceIds = new Set(card.choices.map((c) => c.id));
    if (!validChoiceIds.has(choiceId)) {
      throw new Error(
        `Choice '${choiceId}' not found on card '${card.id}'`
      );
    }

    // Compute remaining time at the moment of answering (Requirement 4.4).
    const remainingMs = Math.max(
      Math.min(fullBudgetMs - (clockFn() - cardStartMs), fullBudgetMs),
      0
    );

    const outcome = choiceId === card.answer ? "correct" : "incorrect";
    recordResult(outcome, choiceId, remainingMs);
  }

  /**
   * Advances the engine clock.
   * Requirements 3.3–3.6, 5.3–5.4
   */
  function tick(nowMs) {
    // Requirement 5.4: no-op in "explaining"; no-op in "finished"
    if (state !== "active") return;

    const elapsed = nowMs - cardStartMs;
    const remaining = fullBudgetMs - elapsed;

    if (remaining <= 0) {
      // Requirements 3.4–3.5: timeout → incorrect with zero points
      remainingBudgetMs = 0;
      recordResult("timeout", null, 0);
    } else {
      remainingBudgetMs = remaining;
    }
  }

  /**
   * Advances from the explaining state to the next card or finishes.
   * Design: advanceFromExplain()
   */
  function advanceFromExplain() {
    // Silently ignored if not explaining (Requirement 5.3 / design note)
    if (state !== "explaining") return;
    advanceAfterExplain();
  }

  /**
   * Returns the full session summary after the session is finished.
   * Requirements 6.1–6.6
   */
  function summary() {
    // Requirement 6.6
    if (state !== "finished") {
      throw new Error("summary() called before session is finished");
    }

    let totalScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let timeoutCount = 0;
    const categoryStats = {};

    // Streak tracking (Requirement 6.4)
    let bestStreak = 0;
    let currentStreak = 0;

    for (const result of results) {
      totalScore += result.pointsEarned;

      if (result.outcome === "correct") {
        correctCount++;
        currentStreak++;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
      } else {
        if (result.outcome === "incorrect") incorrectCount++;
        else timeoutCount++;
        currentStreak = 0;
      }

      // Per-category stats (Requirement 6.3)
      const card = orderedCards.find((c) => c.id === result.cardId);
      const cat = card.category;
      if (!categoryStats[cat]) {
        categoryStats[cat] = { correct: 0, total: 0, accuracy: 0 };
      }
      categoryStats[cat].total++;
      if (result.outcome === "correct") categoryStats[cat].correct++;
    }

    // Finalise per-category accuracy
    for (const cat of Object.keys(categoryStats)) {
      const s = categoryStats[cat];
      s.accuracy = s.correct / s.total;
    }

    // Requirement 6.2: accuracy = correctCount / totalCards
    const accuracy = correctCount / totalCards;

    return {
      totalScore,
      correctCount,
      incorrectCount,
      timeoutCount,
      accuracy,
      bestStreak,
      categoryStats,
      cards: results.slice(), // defensive copy
    };
  }

  return {
    get state() {
      return state;
    },
    current,
    answer,
    tick,
    advanceFromExplain,
    summary,
  };
}
