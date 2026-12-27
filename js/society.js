/**
 * KIIT SOCIETYDEX — DETAIL PAGE LOGIC (society.js)
 * Responsibilities:
 * - Read ?id= from URL query params
 * - Render society details, logo, description, and achievements
 * - Animate Pokédex stat bars
 * - Implement Previous / Next society navigation
 */

(function () {
  "use strict";

  const STAT_LABELS = {
    activity: "Activity",
    events: "Events",
    community: "Community",
    innovation: "Innovation",
    technicalSkill: "Technical",
  };

  function clampStat(value) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return 0;
    return Math.min(100, Math.max(0, Math.round(numericValue)));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getSafeUrl(value) {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function getSocieties() {
    if (typeof SOCIETY_DATA !== "undefined" && Array.isArray(SOCIETY_DATA)) {
      return SOCIETY_DATA;
    }
    if (typeof window !== "undefined" && Array.isArray(window.SOCIETY_DATA)) {
      return window.SOCIETY_DATA;
    }
    return [];
  }

  function findSociety(societies, rawId) {
    if (!rawId) return societies[0] || null;
    const normalizedId = String(rawId).replace(/^#/, "");
    return societies.find((society) => {
      const id = String(society.id || "").replace(/^#/, "");
      const dexNumber = String(society.dexNumber || "").replace(/^#/, "");
      return id === normalizedId || dexNumber === normalizedId;
    }) || null;
  }

  function renderNotFound(container) {
    container.innerHTML =
      '<section class="pokedex-screen"><h1>Society not found</h1>' +
      '<p>No society matches this link. <a href="../index.html">Return to the SocietyDex</a>.</p></section>';
  }

  function renderStats(stats = {}) {
    return Object.entries(STAT_LABELS).map(([key, label]) => {
      const value = clampStat(stats[key]);
      const tier = value >= 85 ? "high" : value < 70 ? "low" : "medium";

      return `
        <div class="stat-row">
          <span class="stat-name">${escapeHtml(label)}</span>
          <div class="stat-bar-track"
               role="progressbar"
               aria-label="${escapeHtml(label)}"
               aria-valuemin="0"
               aria-valuemax="100"
               aria-valuenow="${value}">
            <div class="stat-bar-fill ${tier}" data-value="${value}" data-tier="${tier}"></div>
          </div>
          <span class="stat-value">${value}</span>
        </div>`;
    }).join("");
  }

  function renderSociety(society) {
    const container = document.getElementById("society-detail-container");
    if (!container) return;

    const types = Array.isArray(society.types) ? society.types : [];
    const achievements = Array.isArray(society.achievements) ? society.achievements : [];
    const events = Array.isArray(society.events) ? society.events : [];
    const socialLinks = society.socialLinks && typeof society.socialLinks === "object"
      ? society.socialLinks
      : {};

    const values = Object.values(society.stats || {})
      .map(clampStat)
      .filter((value) => value > 0);
    const overallRating = values.length
      ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
      : 0;

    const typesHtml = types
      .map((type) => `<span class="profile-tag">${escapeHtml(type)}</span>`)
      .join("");
    const achievementsHtml = achievements.length
      ? achievements.map((achievement) => `<li>${escapeHtml(achievement)}</li>`).join("")
      : "<li>No achievements listed.</li>";
    const eventsHtml = events.length
      ? events.map((event) => `<span>${escapeHtml(event)}</span>`).join("")
      : "<span>No upcoming events listed.</span>";
    const socialsHtml = Object.entries(socialLinks)
      .map(([label, value]) => {
        const href = getSafeUrl(value);
        return href
          ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
          : "";
      })
      .join("");

    container.innerHTML = `
      <section class="pokedex-screen" aria-labelledby="society-name">
        <div class="detail-grid">
          <article class="society-profile-card">
            <div class="profile-top">
              <span class="dex-number">${escapeHtml(society.dexNumber || `#${society.id || ""}`)}</span>
              <span class="recruitment-badge">${escapeHtml(society.recruitmentStatus || "Open")}</span>
            </div>
            <div class="profile-identity">
              <div class="profile-logo" aria-hidden="true">${escapeHtml(society.logoEmoji || "🏛️")}</div>
              <div>
                <h1 id="society-name">${escapeHtml(society.name || "Unnamed Society")}</h1>
                <p class="profile-domain">${escapeHtml(society.domain || "General")}</p>
              </div>
            </div>
            <div class="profile-tags">${typesHtml}</div>
            <p class="profile-description">${escapeHtml(society.description || "")}</p>
            <div class="profile-info-grid">
              <div class="profile-info-card">
                <small>FOUNDED</small>
                <strong>${escapeHtml(society.foundedYear || "N/A")}</strong>
              </div>
              <div class="profile-info-card">
                <small>COORDINATOR</small>
                <strong>${escapeHtml(society.coordinator || "N/A")}</strong>
              </div>
              <div class="profile-info-card">
                <small>OVERALL</small>
                <strong class="overall-rating">${overallRating}</strong>
              </div>
            </div>
            <div class="profile-achievements">
              <h2 class="profile-section-title">ACHIEVEMENTS</h2>
              <ul>${achievementsHtml}</ul>
            </div>
            <div class="profile-events">${eventsHtml}</div>
            ${socialsHtml ? `<div class="profile-socials">${socialsHtml}</div>` : ""}
          </article>
          <aside class="stat-analyzer-panel" aria-label="Society statistics">
            <h2>Stat Analyzer</h2>
            <div class="stat-bar">${renderStats(society.stats)}</div>
          </aside>
        </div>
      </section>`;

    animateStatBars();
  }

  function animateStatBars() {
    const fills = document.querySelectorAll(".stat-bar-fill");
    const reduceMotion = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    fills.forEach((fill) => {
      const value = clampStat(fill.dataset.value);
      if (reduceMotion) {
        fill.style.width = `${value}%`;
        return;
      }

      fill.style.width = "0%";
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          fill.style.width = `${value}%`;
        });
      });
    });
  }

  function renderNavigation(societies, currentSociety) {
    const nav = document.getElementById("detail-nav");
    if (!nav) return;

    const currentIndex = societies.indexOf(currentSociety);
    const previous = currentIndex > 0 ? societies[currentIndex - 1] : null;
    const next = currentIndex >= 0 && currentIndex < societies.length - 1
      ? societies[currentIndex + 1]
      : null;

    nav.innerHTML = `
      <div class="dex-header">
        <div class="dex-brand">
          <div class="dex-lens" aria-hidden="true"></div>
          <div>
            <div class="dex-lights" aria-hidden="true">
              <span class="dex-light red"></span>
              <span class="dex-light yellow"></span>
              <span class="dex-light green"></span>
            </div>
            <div class="dex-title">SocietyDex Entry</div>
          </div>
        </div>
        <div class="dex-controls">
          ${previous ? `<a class="dex-counter" href="?id=${encodeURIComponent(previous.id)}">← Previous</a>` : ""}
          <a class="dex-counter" href="../index.html">Directory</a>
          ${next ? `<a class="dex-counter" href="?id=${encodeURIComponent(next.id)}">Next →</a>` : ""}
        </div>
      </div>`;
  }

  function init() {
    const container = document.getElementById("society-detail-container");
    if (!container) return;

    const societies = getSocieties();
    if (!societies.length) {
      container.innerHTML =
        '<section class="pokedex-screen"><h1>Society data unavailable</h1>' +
        "<p>The society directory could not be loaded. Please return to the directory.</p></section>";
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const society = findSociety(societies, params.get("id"));

    if (!society) {
      renderNotFound(container);
      return;
    }

    document.title = `${society.name || "Society"} | KIIT SocietyDex`;
    renderSociety(society);
    renderNavigation(societies, society);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }

  const SocietyDetail = Object.freeze({
    clampStat,
    escapeHtml,
    getSafeUrl,
    findSociety,
  });

  if (typeof window !== "undefined") {
    window.SocietyDetail = SocietyDetail;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = SocietyDetail;
  }
})();
