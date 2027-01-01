/**
 * KIIT SOCIETYDEX — SEARCH, FILTER & SORT ENGINE (search.js)
 * Owner: @SatyamCodes7 (Issue #7)
 *
 * Responsibilities:
 * - Real-time search by name, Dex number (#001 / 001 / #1), domain/type, or description keywords
 * - 150ms debounce on #searchInput for smooth, lag-free filtering
 * - Domain chip filtering (All, Tech, Robotics, AI/ML, etc.) & sorting (Dex # / Name)
 * - Calls renderSocieties(filteredList) dynamically (with safe fallback if app.js isn't merged yet)
 */

(function () {
  "use strict";

  const searchState = {
    query: "",
    domain: "All",
    sortBy: "dex-asc",
  };

  function debounce(fn, delay = 150) {
    let timerId = null;
    return function (...args) {
      clearTimeout(timerId);
      timerId = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function getAllSocieties() {
    if (typeof SOCIETY_DATA !== "undefined" && Array.isArray(SOCIETY_DATA)) {
      return SOCIETY_DATA;
    }
    return Array.isArray(window.SOCIETY_DATA) ? window.SOCIETY_DATA : [];
  }

  function matchesQuery(society, rawQuery) {
    const query = rawQuery.trim().toLowerCase();
    if (!query) return true;

    const cleanQuery = query.replace(/^#/, "");
    const includes = (value, term = query) => String(value || "").toLowerCase().includes(term);
    const anyIncludes = (list) => Array.isArray(list) && list.some((item) => includes(item));

    const numericId = parseInt(String(society.id || "").replace(/^#/, ""), 10);
    const numericQuery = /^\d+$/.test(cleanQuery) ? parseInt(cleanQuery, 10) : NaN;

    // "#" alone leaves cleanQuery empty, so don't let it match every ID
    const dexMatch =
      includes(society.dexNumber) ||
      (cleanQuery !== "" &&
        (includes(society.dexNumber, cleanQuery) || includes(society.id, cleanQuery))) ||
      numericId === numericQuery;

    return (
      includes(society.name) ||
      dexMatch ||
      includes(society.domain) ||
      anyIncludes(society.types) ||
      includes(society.description) ||
      anyIncludes(society.events) ||
      anyIncludes(society.achievements) ||
      includes(society.coordinator)
    );
  }

  function matchesDomain(society, selectedDomain) {
    if (!selectedDomain || selectedDomain.toLowerCase() === "all") return true;
    const target = selectedDomain.toLowerCase();

    return (
      (society.domain || "").toLowerCase() === target ||
      (Array.isArray(society.types) &&
        society.types.some((t) => String(t).toLowerCase() === target))
    );
  }

  function filterSocieties(societies = getAllSocieties()) {
    const filtered = societies.filter(
      (society) =>
        matchesQuery(society, searchState.query) &&
        matchesDomain(society, searchState.domain)
    );

    const num = (s) => parseInt(String(s.id || "0").replace(/^#/, ""), 10) || 0;
    const name = (s) => (s.name || "").toLowerCase();
    const sorters = {
      "dex-asc": (a, b) => num(a) - num(b),
      "dex-desc": (a, b) => num(b) - num(a),
      "name-asc": (a, b) => name(a).localeCompare(name(b)),
      "name-desc": (a, b) => name(b).localeCompare(name(a)),
    };

    return filtered.sort(sorters[searchState.sortBy] || sorters["dex-asc"]);
  }

  // Creates an element and sets its text safely (never parsed as HTML)
  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function createCard(society) {
    const card = createElement("article", "society-card");
    card.dataset.id = society.id || "";

    const header = createElement("div", "card-header");
    header.append(
      createElement("span", "dex-number", society.dexNumber || `#${society.id || ""}`),
      createElement("span", "society-emoji", society.logoEmoji || "🏛️")
    );

    const types = createElement("div", "society-types");
    (Array.isArray(society.types) ? society.types : []).forEach((type) => {
      types.append(createElement("span", "type-badge", type), " ");
    });

    const domain = createElement("p", "society-domain");
    domain.append(createElement("strong", "", "Domain:"), ` ${society.domain || "General"}`);

    card.append(
      header,
      createElement("h3", "society-name", society.name || "Unnamed Society"),
      types,
      domain,
      createElement("p", "society-description", society.description || "")
    );
    return card;
  }

  // Used ONLY if app.js hasn't defined window.renderSocieties
  function fallbackRenderSocieties(list) {
    const grid =
      document.getElementById("societyGrid") || document.getElementById("society-grid");
    if (!grid) return;

    if (!list.length) {
      const term = searchState.query || searchState.domain;
      grid.replaceChildren(
        createElement("p", "no-results", `No societies found matching "${term}".`)
      );
      return;
    }

    grid.replaceChildren(...list.map(createCard));
  }

  function updateResults() {
    const filteredList = filterSocieties();

    const countEl = document.getElementById("searchResultCount");
    if (countEl) {
      countEl.textContent = `${filteredList.length} ${
        filteredList.length === 1 ? "society" : "societies"
      } found`;
    }

    if (typeof window.renderSocieties === "function") {
      window.renderSocieties(filteredList);
    } else {
      fallbackRenderSocieties(filteredList);
    }

    return filteredList;
  }

  // Builds the search UI only if #searchInput isn't already in the HTML
  function ensureSearchUI() {
    if (document.getElementById("searchInput")) return;

    const searchSection = document.getElementById("search-section");
    if (!searchSection) return;

    const controls = createElement("div", "search-controls");

    const input = createElement("input");
    input.type = "search";
    input.id = "searchInput";
    input.placeholder = "Search by name, Dex # (e.g. 001), domain, or keywords...";
    input.setAttribute("aria-label", "Search KIIT societies");
    input.autocomplete = "off";

    const select = createElement("select");
    select.id = "sortSelect";
    select.setAttribute("aria-label", "Sort societies");
    [
      ["dex-asc", "Sort: Dex # (Low → High)"],
      ["dex-desc", "Sort: Dex # (High → Low)"],
      ["name-asc", "Sort: Name (A → Z)"],
      ["name-desc", "Sort: Name (Z → A)"],
    ].forEach(([value, label]) => select.add(new Option(label, value)));

    const count = createElement("span", "result-count");
    count.id = "searchResultCount";
    controls.append(input, select, count);

    const domains = new Set(["All"]);
    getAllSocieties().forEach((society) => {
      (Array.isArray(society.types) ? society.types : []).forEach((t) => domains.add(t));
      if (society.domain) domains.add(society.domain);
    });

    const filters = createElement("div", "domain-filters");
    filters.id = "domainFilters";
    domains.forEach((domain) => {
      const chip = createElement(
        "button",
        domain === "All" ? "domain-chip active" : "domain-chip",
        domain
      );
      chip.type = "button";
      chip.dataset.domain = domain;
      chip.setAttribute("aria-pressed", String(domain === "All"));
      filters.append(chip);
    });

    searchSection.replaceChildren(controls, filters);
  }

  function initSearchEngine() {
    ensureSearchUI();

    const searchInput = document.getElementById("searchInput");
    const sortSelect = document.getElementById("sortSelect");
    const domainChips = document.querySelectorAll(".domain-chip, [data-domain]");

    if (searchInput) {
      searchInput.addEventListener(
        "input",
        debounce((event) => {
          searchState.query = event.target.value;
          updateResults();
        }, 150)
      );
    }

    domainChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        searchState.domain = chip.dataset.domain || chip.textContent.trim();
        domainChips.forEach((btn) => {
          const selected = btn === chip;
          btn.classList.toggle("active", selected);
          btn.setAttribute("aria-pressed", String(selected));
        });
        updateResults();
      });
    });

    if (sortSelect) {
      sortSelect.addEventListener("change", (event) => {
        searchState.sortBy = event.target.value;
        updateResults();
      });
    }

    updateResults();
    console.log("SocietyDex search.js initialized and listening on #searchInput.");
  }

  window.SocietySearch = {
    debounce,
    matchesQuery,
    matchesDomain,
    filterSocieties,
    updateResults,
    state: searchState,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSearchEngine);
  } else {
    initSearchEngine();
  }
})();