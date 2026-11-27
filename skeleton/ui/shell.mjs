/**
 * SigapKit — skeleton/ui/shell.mjs
 *
 * Shared UI shell. Exports startApp({ packUrl, mount }).
 * All timing and scoring come from the engine — this module only renders.
 */

import { createSession } from "../engine/engine.mjs";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Clear mount and return it for chaining. */
function clear(mount) {
  mount.innerHTML = "";
  return mount;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on") && typeof v === "function")
      node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    if (child == null) continue;
    node.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

function pct(ratio) {
  return `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
}

// ---------------------------------------------------------------------------
// View renderers
// ---------------------------------------------------------------------------

function renderStart(mount, pack, onStart) {
  const totalCards = pack.cards.length;
  clear(mount);
  mount.append(
    el("div", { class: "sk-start" },
      el("h1", { class: "sk-title" }, pack.title),
      el("p", { class: "sk-card-count" }, `${totalCards} Kartu`),
      el("button", { class: "sk-btn sk-btn--primary", onclick: onStart },
        pack.ui?.start ?? "Mulai"
      )
    )
  );
}

function renderCard(mount, session, onExplain) {
  const view = session.current();
  if (!view) return;

  const { card, budgetMs, cardIndex, totalCards } = view;
  // Capture full budget at first render of this card
  const fullBudgetMs = budgetMs;

  clear(mount);

  const timerBar = el("div", { class: "sk-timer-bar__fill" });
  timerBar.style.width = "100%";

  // Build choice buttons
  const choiceButtons = card.choices.map((choice) =>
    el("button",
      {
        class: "sk-btn sk-btn--choice",
        "data-choice": choice.id,
        onclick() {
          if (this.disabled) return;
          // Disable all choice buttons immediately
          choiceButtons.forEach((b) => { b.disabled = true; });
          session.answer(choice.id);
          cancelAnimationFrame(rafHandle.id);
          onExplain();
        },
      },
      choice.text
    )
  );

  mount.append(
    el("div", { class: "sk-card" },
      el("div", { class: "sk-timer-bar" }, timerBar),
      el("div", { class: "sk-progress" },
        `${cardIndex + 1} / ${totalCards}`
      ),
      el("span", { class: "sk-category" }, card.category),
      el("p", { class: "sk-prompt" }, card.prompt),
      el("div", { class: "sk-choices" }, ...choiceButtons)
    )
  );

  // rAF timer loop
  const rafHandle = { id: null };

  function loop() {
    session.tick(performance.now());

    if (session.state === "explaining") {
      // Timeout — engine flipped state
      choiceButtons.forEach((b) => { b.disabled = true; });
      timerBar.style.width = "0%";
      onExplain();
      return;
    }

    const current = session.current();
    if (current) {
      timerBar.style.width = pct(current.budgetMs / fullBudgetMs);
    }

    rafHandle.id = requestAnimationFrame(loop);
  }

  rafHandle.id = requestAnimationFrame(loop);
}

function renderExplain(mount, session, pack, onNext) {
  const view = session.current();
  if (!view) return;

  const { outcome, explanation } = view;

  const outcomeText =
    outcome === "correct"
      ? (pack.ui?.correct ?? "Benar!")
      : outcome === "incorrect"
      ? (pack.ui?.wrong ?? "Salah!")
      : (pack.ui?.timeout ?? "Waktu habis!");

  const bannerClass =
    outcome === "correct"
      ? "sk-banner sk-banner--correct"
      : outcome === "incorrect"
      ? "sk-banner sk-banner--wrong"
      : "sk-banner sk-banner--timeout";

  clear(mount);
  mount.append(
    el("div", { class: "sk-explain" },
      el("div", { class: bannerClass }, outcomeText),
      el("p", { class: "sk-explanation" }, explanation),
      el("button", { class: "sk-btn sk-btn--primary", onclick: onNext },
        "Lanjut"
      )
    )
  );
}

function renderSummary(mount, session, pack, onPlayAgain) {
  const s = session.summary();
  const accuracyPct = Math.round(s.accuracy * 100);

  // Per-category bars
  const catBars = Object.entries(s.categoryStats).map(([cat, stat]) => {
    const catPct = Math.round(stat.accuracy * 100);
    return el("div", { class: "sk-cat-row" },
      el("span", { class: "sk-cat-name" }, cat),
      el("div", { class: "sk-cat-bar" },
        el("div", { class: "sk-cat-bar__fill" }, ` ${catPct}%`)
      ),
      el("span", { class: "sk-cat-pct" }, `${stat.correct}/${stat.total}`)
    );
  });

  // Set widths after elements are created (need live DOM for % width trick)
  // We'll set via style directly
  Object.entries(s.categoryStats).forEach(([, stat], i) => {
    const fill = catBars[i].querySelector(".sk-cat-bar__fill");
    if (fill) fill.style.width = pct(stat.accuracy);
  });

  // Per-card breakdown
  const cardRows = s.cards.map((result, i) => {
    const outcomeLabel =
      result.outcome === "correct" ? "✓"
      : result.outcome === "incorrect" ? "✗"
      : "⏱";
    const rowClass =
      result.outcome === "correct" ? "sk-card-row sk-card-row--correct"
      : result.outcome === "incorrect" ? "sk-card-row sk-card-row--wrong"
      : "sk-card-row sk-card-row--timeout";
    return el("div", { class: rowClass },
      el("span", { class: "sk-card-row__num" }, `${i + 1}`),
      el("span", { class: "sk-card-row__outcome" }, outcomeLabel),
      el("span", { class: "sk-card-row__points" }, `+${result.pointsEarned}`)
    );
  });

  clear(mount);
  mount.append(
    el("div", { class: "sk-summary" },
      el("h2", { class: "sk-summary__title" }, "Skor akhir"),
      el("div", { class: "sk-summary__score" }, String(s.totalScore)),
      el("div", { class: "sk-summary__stats" },
        el("div", { class: "sk-stat" },
          el("span", { class: "sk-stat__label" }, "Benar"),
          el("span", { class: "sk-stat__value sk-stat__value--correct" }, String(s.correctCount))
        ),
        el("div", { class: "sk-stat" },
          el("span", { class: "sk-stat__label" }, "Salah"),
          el("span", { class: "sk-stat__value sk-stat__value--wrong" }, String(s.incorrectCount))
        ),
        el("div", { class: "sk-stat" },
          el("span", { class: "sk-stat__label" }, "Habis"),
          el("span", { class: "sk-stat__value sk-stat__value--timeout" }, String(s.timeoutCount))
        ),
        el("div", { class: "sk-stat" },
          el("span", { class: "sk-stat__label" }, "Akurasi"),
          el("span", { class: "sk-stat__value" }, `${accuracyPct}%`)
        ),
        el("div", { class: "sk-stat" },
          el("span", { class: "sk-stat__label" }, "Rentetan terbaik"),
          el("span", { class: "sk-stat__value" }, String(s.bestStreak))
        )
      ),
      el("h3", { class: "sk-summary__section" }, "Per kategori"),
      el("div", { class: "sk-cat-list" }, ...catBars),
      el("h3", { class: "sk-summary__section" }, "Per kartu"),
      el("div", { class: "sk-card-list" }, ...cardRows),
      el("div", { class: "sk-summary__actions" },
        el("button", { class: "sk-btn sk-btn--primary", onclick: onPlayAgain },
          "Main lagi"
        ),
        el("a", { class: "sk-btn sk-btn--secondary", href: "../../index.html" },
          "Beranda"
        )
      )
    )
  );
}

function renderError(mount, message) {
  clear(mount);
  mount.append(
    el("div", { class: "sk-error" },
      el("h2", {}, "Terjadi kesalahan"),
      el("p", { class: "sk-error__message" }, message),
      el("a", { class: "sk-btn sk-btn--secondary", href: "../../index.html" },
        "Beranda"
      )
    )
  );
}

// ---------------------------------------------------------------------------
// Session lifecycle wiring
// ---------------------------------------------------------------------------

function wireSession(mount, pack, session) {
  function showCard() {
    if (session.state === "finished" || session.current() === null) {
      showSummary();
      return;
    }
    renderCard(mount, session, showExplain);
  }

  function showExplain() {
    renderExplain(mount, session, pack, () => {
      session.advanceFromExplain();
      if (session.state === "finished") {
        showSummary();
      } else {
        showCard();
      }
    });
  }

  function showSummary() {
    renderSummary(mount, session, pack, () => {
      // Play again: fresh session on the same pack
      const newSession = createSession(pack, { now: () => performance.now() });
      wireSession(mount, pack, newSession);
    });
  }

  showCard();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Fetch pack, create session, render start screen into mount.
 *
 * @param {object} opts
 * @param {string} opts.packUrl   - URL of pack.json relative to the page.
 * @param {HTMLElement} opts.mount - DOM element to render into.
 * @returns {Promise<void>}
 */
export async function startApp({ packUrl, mount }) {
  let pack;
  try {
    const res = await fetch(packUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status} saat mengambil ${packUrl}`);
    pack = await res.json();
  } catch (err) {
    renderError(mount, err.message);
    return;
  }

  let session;
  try {
    session = createSession(pack, { now: () => performance.now() });
  } catch (err) {
    renderError(mount, err.message);
    return;
  }

  renderStart(mount, pack, () => {
    wireSession(mount, pack, session);
  });
}
