/**
 * KIIT SOCIETYDEX — HOMEPAGE APPLICATION LOGIC (app.js)
 * Responsibilities:
 * - Read from SOCIETY_DATA (from data.js, or filtered subset from search.js)
 * - Render dynamic Pokédex society cards into #society-grid / #societyGrid
 * - Display an empty state when no societies match
 * - Keep the directory header live count synchronized
 */

(function () {
  "use strict";

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getSocietyGrid() {
    return (
      document.getElementById("societyGrid") ||
      document.getElementById("society-grid")
    );
  }

  function getOrCreateCountElement(grid) {
    let countEl =
      document.getElementById("societyCount") ||
      document.getElementById("society-count") ||
      document.querySelector(".directory-count");

    if (!countEl && grid && grid.parentNode) {
      let headerEl = document.querySelector(".directory-header");
      if (!headerEl) {
        headerEl = document.createElement("div");
        headerEl.className = "directory-header";
        grid.parentNode.insertBefore(headerEl, grid);
      }

      countEl = document.createElement("p");
      countEl.id = "society-count";
      countEl.className = "directory-count";
      countEl.setAttribute("aria-live", "polite");
      headerEl.appendChild(countEl);
    }

    return countEl;
  }

  function updateDirectoryCount(count, grid) {
    const countEl = getOrCreateCountElement(grid);
    if (!countEl) return;

    const label = count === 1 ? "Society" : "Societies";
    countEl.textContent = `Showing ${count} ${label}`;
  }

  function createEmptyStateMarkup() {
    return `
      <div class="empty-state" role="status" aria-live="polite">
        <span class="empty-state__icon" aria-hidden="true">🔍</span>
        <h3 class="empty-state__title">No Societies Found</h3>
        <p class="empty-state__message">Try adjusting your search query or domain filters.</p>
      </div>
    `;
  }

  function createSocietyCardMarkup(item) {
    const id = item.id ?? "";
    const dexNumber = escapeHtml(item.dexNumber || (id ? `#${id}` : "#---"));
    const name = escapeHtml(item.name || "Unnamed Society");
    const logoEmoji = escapeHtml(item.logoEmoji || "🏛️");
    const domainRaw =
      item.domain ||
      (Array.isArray(item.types) && item.types.length > 0 ? item.types[0] : "General");
    const domain = escapeHtml(domainRaw);
    const description = escapeHtml(item.description || "");
    const isRecruiting =
      String(item.recruitmentStatus || "").trim().toLowerCase() === "recruiting";
    const statusText = isRecruiting ? "Recruiting" : "Closed";
    const statusClass = isRecruiting ? "status-recruiting" : "status-closed";
    const entryHref = `pages/society.html?id=${encodeURIComponent(id)}`;

    return `
      <article
        class="society-card"
        data-id="${escapeHtml(id)}"
        data-domain="${domain}"
        data-status="${statusText.toLowerCase()}"
      >
        <div class="society-card__header">
          <span class="dex-number">${dexNumber}</span>
          <span class="recruitment-status ${statusClass}">
            <span class="status-dot" aria-hidden="true"></span>
            ${statusText}
          </span>
        </div>

        <div class="society-card__body">
          <div class="society-avatar" aria-hidden="true">${logoEmoji}</div>
          <h3 class="society-name">${name}</h3>
          <span class="domain-badge">${domain}</span>
          <p class="society-description">${description}</p>
        </div>

        <div class="society-card__footer">
          <a class="view-entry-link" href="${entryHref}">VIEW ENTRY →</a>
        </div>
      </article>
    `;
  }

  /**
   * Dynamically renders society cards into #societyGrid / #society-grid.
   * Exposed globally so js/search.js can re-render filtered/sorted results.
   * @param {Array<Object>} societyList
   */
  function renderSocieties(societyList) {
    const grid = getSocietyGrid();
    if (!grid) return;

    const list = Array.isArray(societyList) ? societyList : [];
    updateDirectoryCount(list.length, grid);

    if (list.length === 0) {
      grid.innerHTML = createEmptyStateMarkup();
      return;
    }

    grid.innerHTML = list.map(createSocietyCardMarkup).join("");
  }

  function initSocietyDex() {
    const grid = getSocietyGrid();
    if (grid && !grid.classList.contains("society-grid")) {
      grid.classList.add("society-grid");
    }

    const initialData =
      typeof SOCIETY_DATA !== "undefined" && Array.isArray(SOCIETY_DATA)
        ? SOCIETY_DATA
        : [];
    renderSocieties(initialData);
  }

  if (typeof window !== "undefined") {
    window.renderSocieties = renderSocieties;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initSocietyDex);
    } else {
      initSocietyDex();
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { renderSocieties };
  }
})();

console.log("SocietyDex app.js initialized.");
