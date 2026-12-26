/**
 * KIIT SOCIETYDEX — LOCALSTORAGE & "MY SQUAD" CONTROLLER (js/storage.js)
 * Contributor: @rairewant26 (Issue #24)
 * Responsibilities:
 * - Persist bookmarked society IDs in localStorage ("societydex_my_squad")
 * - Render & sync "☆ Add to Squad" / "★ In Squad" buttons on society cards & detail page
 * - Toggle "⭐ My Squad" filter view (#squadToggleBtn) and update counter badge (#squadCount)
 */

const SQUAD_STORAGE_KEY = "kiit_societydex_bookmarks";
let isSquadFilterActive = false;

// Helper: find whichever grid ID is present in the DOM (#societyGrid or #society-grid)
function getGridElement() {
  return document.getElementById("societyGrid") || document.getElementById("society-grid");
}

// 1. Read saved society IDs from localStorage (returns e.g. ["001", "004"])
function getSquad() {
  try {
    const raw = localStorage.getItem(SQUAD_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item) => item !== null && item !== undefined && String(item).trim() !== "").map(String)
      : [];
  } catch {
    return [];
  }
}

// 2. Check if a society ID is currently bookmarked
function isBookmarked(societyId) {
  if (societyId === undefined || societyId === null || String(societyId).trim() === "") {
    return false;
  }
  return getSquad().includes(String(societyId));
}

// 3. Add or remove a society ID in localStorage and sync UI
function toggleBookmark(societyId) {
  if (societyId === undefined || societyId === null || String(societyId).trim() === "") {
    return false;
  }
  const id = String(societyId);
  let squad = getSquad();

  if (squad.includes(id)) {
    squad = squad.filter((item) => item !== id);
  } else {
    squad.push(id);
  }

  try {
    localStorage.setItem(SQUAD_STORAGE_KEY, JSON.stringify(squad));
  } catch (err) {
    console.warn("Unable to save My Squad to localStorage:", err);
  }

  updateSquadBadge();
  syncAllBookmarkButtons();
  if (isSquadFilterActive) {
    applySquadFilter();
  }
  return squad.includes(id);
}

// 4. Get total count of saved societies
function getSquadCount() {
  return getSquad().length;
}

// Update navbar badge (#squadCount)
function updateSquadBadge() {
  const badge = document.getElementById("squadCount");
  if (badge) {
    badge.textContent = String(getSquadCount());
  }
}

// Sync button text & active state across all visible bookmark buttons
function syncAllBookmarkButtons() {
  document.querySelectorAll(".bookmark-btn[data-id]").forEach((btn) => {
    const saved = isBookmarked(btn.dataset.id);
    btn.classList.toggle("bookmarked", saved);
    btn.setAttribute("aria-pressed", String(saved));
    btn.textContent = saved ? "★ In Squad" : "☆ Add to Squad";
  });
}

// Collect top-level card elements inside the grid (excluding .bookmark-btn and nested [data-id])
function getCardElements(grid) {
  if (!grid) return [];
  return Array.from(grid.querySelectorAll(".society-card, [data-id]:not(.bookmark-btn)")).filter((el) => {
    if (el.classList.contains("bookmark-btn")) return false;
    const parentCard = el.parentElement ? el.parentElement.closest(".society-card") : null;
    return !parentCard || parentCard === el;
  });
}

// Extract society ID from a card element
function getCardSocietyId(card) {
  if (!card) return "";
  if (card.dataset && card.dataset.id) {
    return String(card.dataset.id);
  }
  const link = card.querySelector('a[href*="id="]');
  if (link) {
    try {
      const url = new URL(link.getAttribute("href"), window.location.href);
      return url.searchParams.get("id") || "";
    } catch {
      return "";
    }
  }
  return "";
}

// Inject a bookmark button onto every .society-card or [data-id] card that doesn't have one yet
function attachBookmarkButtonsToCards() {
  const grid = getGridElement();
  if (!grid) return;

  getCardElements(grid).forEach((card) => {
    const id = getCardSocietyId(card);
    if (!id || card.querySelector(".bookmark-btn")) return;

    const saved = isBookmarked(id);
    const btn = document.createElement("button");
    btn.className = `bookmark-btn btn-bookmark${saved ? " bookmarked" : ""}`;
    btn.type = "button";
    btn.dataset.id = id;
    btn.setAttribute("aria-label", "Save society to My Squad");
    btn.setAttribute("aria-pressed", String(saved));
    btn.textContent = saved ? "★ In Squad" : "☆ Add to Squad";

    card.appendChild(btn);
  });
}

// Filter rendered cards when "⭐ My Squad" is active
function applySquadFilter() {
  const grid = getGridElement();
  const emptyState = document.getElementById("emptyState");
  if (!grid) return;

  const savedIds = getSquad();
  const cards = getCardElements(grid);
  let visibleCount = 0;

  cards.forEach((card) => {
    if (!isSquadFilterActive) {
      card.hidden = false;
      visibleCount++;
      return;
    }

    const btn = card.querySelector(".bookmark-btn");
    const id = getCardSocietyId(card) || (btn && btn.dataset.id);
    const matches = Boolean(id && savedIds.includes(String(id)));
    card.hidden = !matches;
    if (matches) visibleCount++;
  });

  if (emptyState) {
  const noSquad = isSquadFilterActive && savedIds.length === 0;
  emptyState.querySelector("p").textContent = noSquad
    ? "Your Pokédex Bag is empty! Click the Pokéball icon on any society to recruit it to your squad."
    : "No societies found matching your search. Try another keyword or domain!";
  emptyState.classList.toggle("squad-empty", noSquad);
  emptyState.hidden = visibleCount > 0;
 }
}

// Observe dynamic card renders and handle .bookmark-btn clicks via event delegation
function initGridObserverAndEvents() {
  const grid = getGridElement();
  if (!grid) return;

  const observer = new MutationObserver(() => {
    attachBookmarkButtonsToCards();
    if (isSquadFilterActive) {
      applySquadFilter();
    }
  });

  observer.observe(grid, { childList: true, subtree: true });

  // Capture-phase delegation stops card navigation even if a card itself has a click listener
  grid.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest(".bookmark-btn");
      if (!btn || !grid.contains(btn)) return;

      e.preventDefault();
      e.stopPropagation();

      const id = btn.dataset.id;
      if (id) {
        toggleBookmark(id);
      }
    },
    true
  );
}

// Wire up navbar "⭐ My Squad" toggle button (#squadToggleBtn)
function initSquadToggleButton() {
  const toggleBtn = document.getElementById("squadToggleBtn");
  if (!toggleBtn) return;

  toggleBtn.setAttribute("aria-pressed", String(isSquadFilterActive));

  toggleBtn.addEventListener("click", () => {
    isSquadFilterActive = !isSquadFilterActive;
    toggleBtn.classList.toggle("active", isSquadFilterActive);
    toggleBtn.setAttribute("aria-pressed", String(isSquadFilterActive));
    applySquadFilter();
  });
}

// Wire up detail page bookmark button (#detailBookmarkBtn)
function initDetailBookmarkButton() {
  const detailBtn = document.getElementById("detailBookmarkBtn");
  if (!detailBtn) return;

  const params = new URLSearchParams(window.location.search);
  const rawId = params.get("id");
  const id = rawId ? rawId.trim() : "";

  if (!id) {
    detailBtn.disabled = true;
    detailBtn.setAttribute("aria-pressed", "false");
    return;
  }

  detailBtn.dataset.id = id;
  detailBtn.classList.add("bookmark-btn", "btn-bookmark");
  syncAllBookmarkButtons();

  detailBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleBookmark(id);
  });
}

function initStorageController() {
  updateSquadBadge();
  attachBookmarkButtonsToCards();
  syncAllBookmarkButtons();
  initGridObserverAndEvents();
  initSquadToggleButton();
  initDetailBookmarkButton();
}

window.SocietyStorage = {
  getSquad,
  isBookmarked,
  toggleBookmark,
  getSquadCount,
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStorageController);
} else {
  initStorageController();
}
