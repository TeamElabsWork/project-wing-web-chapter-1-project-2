/**
 * KIIT SOCIETYDEX — COMPARISON MATRIX & RECRUITMENT APPLY MODAL (modals.js)
 * Owner: @shaswat8584 (Issue #25)
 *
 * Modular, React-ready vanilla JS implementation exposing window.SocietyModals
 * (and module.exports for Node-based tests).
 *
 * Features:
 * - Explicit modal state machine: closed -> selecting -> submitting -> success
 * - WCAG AA accessible dialog: ARIA roles, Escape to close, Tab focus trap, focus restore
 * - Society Comparison Matrix: side-by-side picker + 5 Pokédex stats with neon green winners
 * - Recruitment Apply Modal: strict validation with actionable inline errors & confirmation
 */

(function (global) {
  "use strict";

  const STAT_FIELDS = [
    { key: "activity", label: "Activity" },
    { key: "events", label: "Events" },
    { key: "community", label: "Community" },
    { key: "innovation", label: "Innovation" },
    { key: "technicalSkill", label: "Tech Skill" },
  ];

  const WINGS = ["Tech", "Design", "PR", "Operations"];

  const MODAL_TRANSITIONS = {
    closed: ["selecting"],
    selecting: ["submitting", "closed"],
    submitting: ["success", "selecting"],
    success: ["closed", "selecting"],
  };

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(",");

  /* ---------------- Pure Helpers (Exported for Tests / React Port) ---------------- */

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeId(id) {
    const cleaned = String(id ?? "").trim().replace(/^#/, "");
    return /^\d+$/.test(cleaned) ? cleaned.padStart(3, "0") : cleaned;
  }

  function isRecruiting(society) {
    const status = String(society?.recruitmentStatus || "").trim().toLowerCase();
    return status === "recruiting" || status === "open";
  }

  function readStat(society, key) {
    const stats = society?.stats || {};
    const raw = key === "technicalSkill" ? stats.technicalSkill ?? stats.technical_skill : stats[key];
    const num = Number(raw);
    return Number.isFinite(num) ? Math.max(0, Math.min(100, num)) : 0;
  }

  function compareStats(societyA, societyB) {
    let winsA = 0;
    let winsB = 0;
    let ties = 0;

    const rows = STAT_FIELDS.map(({ key, label }) => {
      const valA = readStat(societyA, key);
      const valB = readStat(societyB, key);
      let winner = "tie";

      if (valA > valB) {
        winner = "a";
        winsA += 1;
      } else if (valB > valA) {
        winner = "b";
        winsB += 1;
      } else {
        ties += 1;
      }

      return { key, label, valA, valB, winner };
    });

    const overallWinner = winsA > winsB ? "a" : winsB > winsA ? "b" : "tie";
    return { rows, winsA, winsB, ties, overallWinner };
  }

  function filterSocietyOptions(societies, query) {
    const list = Array.isArray(societies) ? societies : [];
    const q = String(query || "").trim().toLowerCase();
    if (!q) return list;

    const cleanQ = q.replace(/^#/, "");
    return list.filter((s) => {
      const name = String(s.name || "").toLowerCase();
      const dex = String(s.dexNumber || "").toLowerCase();
      const id = String(s.id || "").toLowerCase();
      const domain = String(s.domain || "").toLowerCase();
      const types = Array.isArray(s.types) ? s.types.join(" ").toLowerCase() : "";
      return (
        name.includes(q) ||
        dex.includes(q) ||
        id.includes(cleanQ) ||
        domain.includes(q) ||
        types.includes(q)
      );
    });
  }

  function isValidHttpUrl(raw) {
    try {
      const url = new URL(raw);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }

  function validateApplication(values = {}) {
    const fullName = String(values.fullName || "").trim();
    const rollNumber = String(values.rollNumber || "").trim();
    const email = String(values.email || "").trim().toLowerCase();
    const wing = String(values.wing || "").trim();
    const statement = String(values.statement || "").trim();
    const portfolioUrl = String(values.portfolioUrl || "").trim();

    const errors = {};

    if (fullName.length < 3) {
      errors.fullName = "Full name is required (at least 3 characters).";
    }

    if (!/^\d{7,8}$/.test(rollNumber)) {
      errors.rollNumber = "Enter a valid 7 or 8 digit KIIT roll number.";
    }

    if (!/^[^\s@]+@kiit\.ac\.in$/.test(email)) {
      errors.email = "Use a valid KIIT email ending with @kiit.ac.in.";
    }

    if (!WINGS.includes(wing)) {
      errors.wing = "Select a preferred domain / wing.";
    }

    if (portfolioUrl && !isValidHttpUrl(portfolioUrl)) {
      errors.portfolioUrl = "Portfolio link must start with http:// or https://.";
    }

    if (!statement && !portfolioUrl) {
      errors.statement = "Provide a short statement of purpose or a portfolio link.";
    } else if (statement && statement.length < 10) {
      errors.statement = "Statement of purpose must be at least 10 characters.";
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      data: { fullName, rollNumber, email, wing, statement, portfolioUrl },
    };
  }

  function createModalStateMachine(initialState = "closed") {
    let state = Object.prototype.hasOwnProperty.call(MODAL_TRANSITIONS, initialState)
      ? initialState
      : "closed";
    const listeners = new Set();

    return {
      getState() {
        return state;
      },
      canTransition(nextState) {
        return (MODAL_TRANSITIONS[state] || []).includes(nextState);
      },
      transition(nextState) {
        if (nextState === state) return { changed: false, state };
        if (!this.canTransition(nextState)) return { changed: false, state };
        const prev = state;
        state = nextState;
        listeners.forEach((fn) => fn(state, prev));
        return { changed: true, state };
      },
      onChange(fn) {
        if (typeof fn === "function") listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  }

  const exportedCore = {
    STAT_FIELDS,
    WINGS,
    escapeHtml,
    normalizeId,
    isRecruiting,
    compareStats,
    filterSocietyOptions,
    validateApplication,
    createModalStateMachine,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exportedCore;
  }

  // Stop here when loaded in Node (no DOM).
  if (typeof document === "undefined") return;

  /* ---------------- Browser UI Controller ---------------- */

  const stateMachine = createModalStateMachine("closed");
  let cachedSocieties = null;
  let activeModal = null; // "compare" | "apply" | null
  let previouslyFocusedEl = null;
  let backdropEl = null;
  let dialogEl = null;
  let submitTimer = null;

  const compareState = {
    idA: null,
    idB: null,
    searchA: "",
    searchB: "",
  };

  const applyState = {
    society: null,
    values: {
      fullName: "",
      rollNumber: "",
      email: "",
      wing: "",
      statement: "",
      portfolioUrl: "",
    },
    errors: {},
  };

  async function loadSocieties() {
    if (Array.isArray(cachedSocieties) && cachedSocieties.length) {
      return cachedSocieties;
    }

    if (global.SocietyDexAPI && typeof global.SocietyDexAPI.getSocieties === "function") {
      try {
        const list = await global.SocietyDexAPI.getSocieties();
        if (Array.isArray(list) && list.length) {
          cachedSocieties = list;
          return list;
        }
      } catch (err) {
        console.warn("SocietyModals: falling back to SOCIETY_DATA:", err?.message || err);
      }
    }

    const local =
      typeof SOCIETY_DATA !== "undefined" && Array.isArray(SOCIETY_DATA)
        ? SOCIETY_DATA
        : Array.isArray(global.SOCIETY_DATA)
          ? global.SOCIETY_DATA
          : [];
    cachedSocieties = local;
    return local;
  }

  function findSocietyById(list, id) {
    const target = normalizeId(id);
    if (!target) return null;
    return (
      list.find(
        (s) =>
          String(s.id) === String(id) ||
          normalizeId(s.id) === target ||
          String(s.dexNumber || "").toUpperCase() === `#${target}`.toUpperCase()
      ) || null
    );
  }

  function ensureModalRoot() {
    if (backdropEl && dialogEl) return;

    backdropEl = document.createElement("div");
    backdropEl.id = "societyModalBackdrop";
    backdropEl.className = "modal-backdrop";
    backdropEl.hidden = true;

    dialogEl = document.createElement("div");
    dialogEl.id = "societyModalDialog";
    dialogEl.className = "modal-dialog";
    dialogEl.setAttribute("role", "dialog");
    dialogEl.setAttribute("aria-modal", "true");
    dialogEl.setAttribute("aria-labelledby", "societyModalTitle");
    dialogEl.setAttribute("aria-describedby", "societyModalDesc");
    dialogEl.tabIndex = -1;

    backdropEl.appendChild(dialogEl);
    document.body.appendChild(backdropEl);

    backdropEl.addEventListener("mousedown", (event) => {
      if (event.target === backdropEl) closeModal();
    });

    document.addEventListener("keydown", handleGlobalKeydown);
  }

  function getFocusableElements() {
    if (!dialogEl) return [];
    return Array.from(dialogEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement
    );
  }

  function handleGlobalKeydown(event) {
    if (stateMachine.getState() === "closed" || !dialogEl) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeModal();
      return;
    }

    if (event.key === "Tab") {
      const focusable = getFocusableElements();
      if (!focusable.length) {
        event.preventDefault();
        dialogEl.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey) {
        if (document.activeElement === first || !dialogEl.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !dialogEl.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function showModal(mode) {
    ensureModalRoot();

    if (stateMachine.getState() === "closed") {
      previouslyFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      stateMachine.transition("selecting");
    } else if (stateMachine.getState() === "success") {
      stateMachine.transition("selecting");
    }

    activeModal = mode;
    dialogEl.classList.toggle("modal-wide", mode === "compare");
    backdropEl.hidden = false;
    document.body.classList.add("modal-open");
  }

  function closeModal() {
    if (submitTimer) {
      clearTimeout(submitTimer);
      submitTimer = null;
    }

    if (stateMachine.getState() === "closed") return;
    if (stateMachine.getState() === "submitting") {
      stateMachine.transition("selecting");
    }
    stateMachine.transition("closed");
    activeModal = null;

    if (backdropEl) backdropEl.hidden = true;
    document.body.classList.remove("modal-open");

    if (previouslyFocusedEl && typeof previouslyFocusedEl.focus === "function") {
      previouslyFocusedEl.focus();
    }
    previouslyFocusedEl = null;
  }

  function focusFirstControl() {
    const focusable = getFocusableElements();
    const target = focusable.find((el) => el.dataset.autofocus === "true") || focusable[0] || dialogEl;
    if (target) target.focus();
  }

  function renderTypeBadges(types) {
    if (!Array.isArray(types) || !types.length) return "";
    return types
      .map(
        (type) =>
          `<span class="type-badge" data-domain="${escapeHtml(type)}">${escapeHtml(type)}</span>`
      )
      .join("");
  }

  function buildOptionList(societies, selectedId, query) {
    let filtered = filterSocietyOptions(societies, query);
    const current = findSocietyById(societies, selectedId);
    if (current && !filtered.some((s) => s.id === current.id)) {
      filtered = [current, ...filtered];
    }

    if (!filtered.length) {
      return `<option value="">No matches</option>`;
    }

    return filtered
      .map((s) => {
        const selected = current && s.id === current.id ? " selected" : "";
        return `<option value="${escapeHtml(s.id)}"${selected}>${escapeHtml(s.dexNumber || `#${s.id}`)} — ${escapeHtml(s.name)}</option>`;
      })
      .join("");
  }

  function renderCompareCard(society, label) {
    if (!society) {
      return `<div class="compare-card"><p class="modal-muted">Select ${escapeHtml(label)}</p></div>`;
    }

    const statusClass = isRecruiting(society) ? "status-open" : "status-closed";
    return `
      <article class="compare-card">
        <div class="compare-card-top">
          <span class="compare-dex">${escapeHtml(society.dexNumber || `#${society.id}`)}</span>
          <span class="compare-status ${statusClass}">${escapeHtml(society.recruitmentStatus || "Closed")}</span>
        </div>
        <div class="compare-identity">
          <span class="compare-emoji" aria-hidden="true">${escapeHtml(society.logoEmoji || "🏛️")}</span>
          <div>
            <h3>${escapeHtml(society.name)}</h3>
            <p class="compare-domain">${escapeHtml(society.domain || "General")}</p>
          </div>
        </div>
        <div class="compare-tags">${renderTypeBadges(society.types)}</div>
      </article>
    `;
  }

  function renderCompareBody(societies) {
    const societyA = findSocietyById(societies, compareState.idA) || societies[0] || null;
    const societyB = findSocietyById(societies, compareState.idB) || societies[1] || societies[0] || null;

    if (societyA) compareState.idA = societyA.id;
    if (societyB) compareState.idB = societyB.id;

    const comparison = compareStats(societyA, societyB);
    const summaryText =
      comparison.overallWinner === "a"
        ? `${escapeHtml(societyA?.name || "Society A")} leads ${comparison.winsA}–${comparison.winsB}`
        : comparison.overallWinner === "b"
          ? `${escapeHtml(societyB?.name || "Society B")} leads ${comparison.winsB}–${comparison.winsA}`
          : `It's a tie (${comparison.winsA}–${comparison.winsB})`;

    const rowsHtml = comparison.rows
      .map(
        (row) => `
        <div class="compare-stat-row">
          <div class="compare-stat-side left ${row.winner === "a" ? "stat-winner" : row.winner === "tie" ? "stat-tie" : ""}">
            <span class="compare-stat-num">${row.valA}${row.winner === "a" ? '<span class="win-badge">WIN</span>' : ""}</span>
            <div class="compare-bar-track">
              <div class="compare-bar-fill" style="width:${row.valA}%"></div>
            </div>
          </div>
          <span class="compare-stat-label">${escapeHtml(row.label)}</span>
          <div class="compare-stat-side right ${row.winner === "b" ? "stat-winner" : row.winner === "tie" ? "stat-tie" : ""}">
            <div class="compare-bar-track">
              <div class="compare-bar-fill" style="width:${row.valB}%"></div>
            </div>
            <span class="compare-stat-num">${row.winner === "b" ? '<span class="win-badge">WIN</span>' : ""}${row.valB}</span>
          </div>
        </div>
      `
      )
      .join("");

    return `
      <header class="modal-header">
        <div>
          <h2 id="societyModalTitle">⚔ Compare Societies</h2>
          <p id="societyModalDesc" class="modal-subtitle">Evaluate two KIIT societies head-to-head across all 5 Pokédex stats.</p>
        </div>
        <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">✕</button>
      </header>

      <div class="modal-body">
        <div class="compare-grid">
          <div class="compare-col">
            <label class="compare-label" for="compareSearchA">Society A</label>
            <input type="search" id="compareSearchA" class="modal-input" placeholder="Search Society A..." value="${escapeHtml(compareState.searchA)}" data-autofocus="true" />
            <select id="compareSelectA" class="modal-select" aria-label="Select Society A">
              ${buildOptionList(societies, compareState.idA, compareState.searchA)}
            </select>
            ${renderCompareCard(societyA, "Society A")}
          </div>

          <div class="compare-vs" aria-hidden="true">VS</div>

          <div class="compare-col">
            <label class="compare-label" for="compareSearchB">Society B</label>
            <input type="search" id="compareSearchB" class="modal-input" placeholder="Search Society B..." value="${escapeHtml(compareState.searchB)}" />
            <select id="compareSelectB" class="modal-select" aria-label="Select Society B">
              ${buildOptionList(societies, compareState.idB, compareState.searchB)}
            </select>
            ${renderCompareCard(societyB, "Society B")}
          </div>
        </div>

        <section class="compare-matrix" aria-label="Stat comparison matrix">
          <div class="compare-matrix-header">
            <h3>Head-to-Head Stats</h3>
            <span class="compare-summary-pill">${summaryText}</span>
          </div>
          ${rowsHtml}
        </section>
      </div>
    `;
  }

  function bindCompareEvents(societies) {
    const closeBtn = dialogEl.querySelector("[data-close-modal]");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);

    const searchA = dialogEl.querySelector("#compareSearchA");
    const searchB = dialogEl.querySelector("#compareSearchB");
    const selectA = dialogEl.querySelector("#compareSelectA");
    const selectB = dialogEl.querySelector("#compareSelectB");

    if (searchA && selectA) {
      searchA.addEventListener("input", (event) => {
        compareState.searchA = event.target.value;
        selectA.innerHTML = buildOptionList(societies, compareState.idA, compareState.searchA);
      });
    }

    if (searchB && selectB) {
      searchB.addEventListener("input", (event) => {
        compareState.searchB = event.target.value;
        selectB.innerHTML = buildOptionList(societies, compareState.idB, compareState.searchB);
      });
    }

    if (selectA) {
      selectA.addEventListener("change", (event) => {
        if (!event.target.value) return;
        compareState.idA = event.target.value;
        renderCompare(societies, "compareSelectA");
      });
    }

    if (selectB) {
      selectB.addEventListener("change", (event) => {
        if (!event.target.value) return;
        compareState.idB = event.target.value;
        renderCompare(societies, "compareSelectB");
      });
    }
  }

  function renderCompare(societies, restoreFocusId = null) {
    dialogEl.innerHTML = renderCompareBody(societies);
    bindCompareEvents(societies);
    if (restoreFocusId) {
      const target = dialogEl.querySelector(`#${restoreFocusId}`);
      if (target) target.focus();
    } else {
      focusFirstControl();
    }
  }

  async function openCompare(idA = null, idB = null) {
    const societies = await loadSocieties();
    if (!societies.length) {
      console.warn("SocietyModals: No society data available for comparison.");
      return;
    }

    const first = findSocietyById(societies, idA) || societies[0];
    const second =
      findSocietyById(societies, idB) ||
      societies.find((s) => s.id !== first.id) ||
      societies[0];

    compareState.idA = first.id;
    compareState.idB = second.id;
    compareState.searchA = "";
    compareState.searchB = "";

    showModal("compare");
    renderCompare(societies);
  }

  /* ---------------- Recruitment Apply Modal ---------------- */

  function renderFieldError(key) {
    const msg = applyState.errors[key];
    return msg
      ? `<p class="field-error" id="err-${key}" role="alert">${escapeHtml(msg)}</p>`
      : "";
  }

  function fieldAria(key) {
    return applyState.errors[key]
      ? `aria-invalid="true" aria-describedby="err-${key}"`
      : `aria-invalid="false"`;
  }

  function renderApplyForm() {
    const society = applyState.society;
    const isSubmitting = stateMachine.getState() === "submitting";
    const { fullName, rollNumber, email, wing, statement, portfolioUrl } = applyState.values;

    const wingOptions = [
      `<option value="">Select a wing…</option>`,
      ...WINGS.map(
        (w) =>
          `<option value="${escapeHtml(w)}"${wing === w ? " selected" : ""}>${escapeHtml(w)}</option>`
      ),
    ].join("");

    return `
      <header class="modal-header">
        <div>
          <h2 id="societyModalTitle">Apply to ${escapeHtml(society?.name || "Society")}</h2>
          <p id="societyModalDesc" class="modal-subtitle">${escapeHtml(society?.dexNumber || "")} · Recruitment Application</p>
        </div>
        <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">✕</button>
      </header>

      <div class="modal-body">
        <form id="recruitmentApplyForm" class="apply-form" novalidate>
          <div class="form-field">
            <label for="applyFullName">Full Name <span class="req">*</span></label>
            <input type="text" id="applyFullName" name="fullName" class="modal-input" placeholder="e.g., Shaswat Kumar" value="${escapeHtml(fullName)}" autocomplete="name" data-autofocus="true" ${isSubmitting ? "disabled" : ""} ${fieldAria("fullName")} />
            ${renderFieldError("fullName")}
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label for="applyRollNumber">KIIT Roll Number <span class="req">*</span></label>
              <input type="text" id="applyRollNumber" name="rollNumber" class="modal-input" inputmode="numeric" placeholder="e.g., 23051234" value="${escapeHtml(rollNumber)}" ${isSubmitting ? "disabled" : ""} ${fieldAria("rollNumber")} />
              ${renderFieldError("rollNumber")}
            </div>

            <div class="form-field">
              <label for="applyEmail">KIIT Email Address <span class="req">*</span></label>
              <input type="email" id="applyEmail" name="email" class="modal-input" placeholder="roll@kiit.ac.in" value="${escapeHtml(email)}" autocomplete="email" ${isSubmitting ? "disabled" : ""} ${fieldAria("email")} />
              ${renderFieldError("email")}
            </div>
          </div>

          <div class="form-field">
            <label for="applyWing">Preferred Domain / Wing <span class="req">*</span></label>
            <select id="applyWing" name="wing" class="modal-select" ${isSubmitting ? "disabled" : ""} ${fieldAria("wing")}>
              ${wingOptions}
            </select>
            ${renderFieldError("wing")}
          </div>

          <div class="form-field">
            <label for="applyStatement">Statement of Purpose <span class="req">*</span></label>
            <textarea id="applyStatement" name="statement" class="modal-textarea" rows="3" placeholder="Why do you want to join? (min 10 chars, or provide a portfolio link below)" ${isSubmitting ? "disabled" : ""} ${fieldAria("statement")}>${escapeHtml(statement)}</textarea>
            ${renderFieldError("statement")}
          </div>

          <div class="form-field">
            <label for="applyPortfolio">Portfolio / GitHub Link <span class="opt">(optional if SOP provided)</span></label>
            <input type="url" id="applyPortfolio" name="portfolioUrl" class="modal-input" placeholder="https://github.com/yourhandle" value="${escapeHtml(portfolioUrl)}" ${isSubmitting ? "disabled" : ""} ${fieldAria("portfolioUrl")} />
            ${renderFieldError("portfolioUrl")}
          </div>

          <div class="modal-actions">
            <button type="button" class="modal-btn modal-btn-ghost" data-close-modal ${isSubmitting ? "disabled" : ""}>Cancel</button>
            <button type="submit" class="modal-btn modal-btn-primary" ${isSubmitting ? "disabled" : ""}>
              ${isSubmitting ? "Submitting…" : "Submit Application"}
            </button>
          </div>
        </form>
      </div>
    `;
  }

  function renderApplySuccess() {
    const society = applyState.society;
    const { fullName, rollNumber, email, wing } = applyState.values;

    return `
      <header class="modal-header">
        <div>
          <h2 id="societyModalTitle">Application Submitted!</h2>
          <p id="societyModalDesc" class="modal-subtitle">${escapeHtml(society?.name || "Society")} · ${escapeHtml(society?.dexNumber || "")}</p>
        </div>
        <button type="button" class="modal-close-btn" data-close-modal aria-label="Close modal">✕</button>
      </header>

      <div class="modal-body">
        <div class="apply-success" role="status" aria-live="polite">
          <div class="success-icon" aria-hidden="true">✓</div>
          <h3>You're on the radar, ${escapeHtml(fullName)}!</h3>
          <p class="modal-muted">Your application for the <strong>${escapeHtml(wing)}</strong> wing has been recorded locally for demo review.</p>
          <dl class="success-summary">
            <div><dt>Roll Number</dt><dd>${escapeHtml(rollNumber)}</dd></div>
            <div><dt>Email</dt><dd>${escapeHtml(email)}</dd></div>
            <div><dt>Wing</dt><dd>${escapeHtml(wing)}</dd></div>
          </dl>
          <div class="modal-actions">
            <button type="button" class="modal-btn modal-btn-primary" data-close-modal data-autofocus="true">Done</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderApply() {
    dialogEl.innerHTML =
      stateMachine.getState() === "success" ? renderApplySuccess() : renderApplyForm();

    dialogEl.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", closeModal);
    });

    const form = dialogEl.querySelector("#recruitmentApplyForm");
    if (form) {
      form.addEventListener("input", (event) => {
        const { name, value } = event.target;
        if (name && Object.prototype.hasOwnProperty.call(applyState.values, name)) {
          applyState.values[name] = value;
        }
      });

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const formData = new FormData(form);
        const raw = {
          fullName: formData.get("fullName"),
          rollNumber: formData.get("rollNumber"),
          email: formData.get("email"),
          wing: formData.get("wing"),
          statement: formData.get("statement"),
          portfolioUrl: formData.get("portfolioUrl"),
        };

        const result = validateApplication(raw);
        applyState.values = result.data;
        applyState.errors = result.errors;

        if (!result.valid) {
          renderApply();
          const firstErrorKey = Object.keys(result.errors)[0];
          const fieldMap = {
            fullName: "applyFullName",
            rollNumber: "applyRollNumber",
            email: "applyEmail",
            wing: "applyWing",
            statement: "applyStatement",
            portfolioUrl: "applyPortfolio",
          };
          const invalidEl = dialogEl.querySelector(`#${fieldMap[firstErrorKey]}`);
          if (invalidEl) invalidEl.focus();
          return;
        }

        stateMachine.transition("submitting");
        renderApply();

        // shortcut: simulated client-side submit, wire to Supabase applications table when backend adds one.
        submitTimer = setTimeout(() => {
          submitTimer = null;
          stateMachine.transition("success");
          renderApply();
          focusFirstControl();
        }, 250);
      });
    }

    focusFirstControl();
  }

  async function openApply(societyId = null) {
    const societies = await loadSocieties();
    if (!societies.length) {
      console.warn("SocietyModals: No society data available for application.");
      return;
    }

    const params = new URLSearchParams(global.location?.search || "");
    const targetId = societyId || params.get("id");
    const society = findSocietyById(societies, targetId) || societies.find(isRecruiting) || societies[0];

    applyState.society = society;
    applyState.values = {
      fullName: "",
      rollNumber: "",
      email: "",
      wing: "",
      statement: "",
      portfolioUrl: "",
    };
    applyState.errors = {};

    showModal("apply");
    renderApply();
  }

  function wireTriggers() {
    document.addEventListener("click", (event) => {
      const compareBtn = event.target.closest("[data-open-compare], #compareToggleBtn");
      if (compareBtn) {
        event.preventDefault();
        const params = new URLSearchParams(global.location?.search || "");
        const idA = compareBtn.dataset.societyA || params.get("id") || null;
        const idB = compareBtn.dataset.societyB || null;
        openCompare(idA, idB);
        return;
      }

      const applyBtn = event.target.closest("[data-open-apply], #applyNowBtn");
      if (applyBtn) {
        event.preventDefault();
        openApply(applyBtn.dataset.societyId || null);
      }
    });
  }

  global.SocietyModals = {
    ...exportedCore,
    openCompare,
    openApply,
    close: closeModal,
    getState: () => stateMachine.getState(),
    getActiveModal: () => activeModal,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireTriggers);
  } else {
    wireTriggers();
  }
})(typeof window !== "undefined" ? window : globalThis);
