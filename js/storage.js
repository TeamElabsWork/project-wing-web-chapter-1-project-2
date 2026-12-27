/**
 * KIIT SOCIETYDEX — LOCALSTORAGE & "MY SQUAD" CONTROLLER (js/storage.js)
 * Contributor: @rairewant26 (Issue #24)
 * Responsibilities:
 * - Persist bookmarked society IDs in localStorage ("kiit_societydex_bookmarks")
 * - Render & sync "☆ Add to Squad" / "★ In Squad" buttons on society cards & detail page
 * - Toggle "⭐ My Squad" filter view (#squadToggleBtn) and update counter badge (#squadCount)
 */

const SQUAD_STORAGE_KEY = "kiit_societydex_bookmarks";
let isSquadFilterActive = false;

// Find whichever grid ID is present (#societyGrid or #society-grid)
function getGridElement() {
  return document.getElementById("societyGrid") || document.getElementById("society-grid");
}

// "1", 1, "#001" and "001" all become "001"
function normalizeId(id) {
  const text = String(id ?? "").trim().replace(/^#/, "");
  return /^\d+$/.test(text) ? text.padStart(3, "0") : text;
}

// Read saved society IDs, cleaned and without duplicates
function getBookmarks() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SQUAD_STORAGE_KEY));
    return Array.isArray(parsed)
      ? [...new Set(parsed.map(normalizeId).filter(Boolean))]
      : [];
  } catch {
    return [];
  }
}

function isBookmarked(societyId) {
  return getBookmarks().includes(normalizeId(societyId));
}

// Save first; update the UI only if the save worked
function toggleBookmark(societyId) {
  const id = normalizeId(societyId);
  if (!id) return false;

  const current = getBookmarks();
  const wasSaved = current.includes(id);
  const next = wasSaved ? current.filter((item) => item !== id) : [...current, id];

  try {
    localStorage.setItem(SQUAD_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn("Unable to save My Squad to localStorage:", err);
    window.alert("Couldn't save your squad. Check your browser's storage settings.");
    return wasSaved;
  }

  updateSquadBadge();
  syncAllBookmarkButtons();
  if (isSquadFilterActive) applySquadFilter();
  return !wasSaved;
}

function getSquadCount() {
  return getBookmarks().length;
}

// Update navbar badge (#squadCount)
function updateSquadBadge() {
  const badge = document.getElementById("squadCount");
  if (badge) badge.textContent = String(getSquadCount());
}

function setButtonState(btn, saved) {
  btn.classList.toggle("bookmarked", saved);
  btn.setAttribute("aria-pressed", String(saved));
  btn.textContent = saved ? "★ In Squad" : "☆ Add to Squad";
}

// Sync all visible bookmark buttons
function syncAllBookmarkButtons() {
  document.querySelectorAll(".bookmark-btn[data-id]").forEach((btn) => {
    setButtonState(btn, isBookmarked(btn.dataset.id));
  });
}

// Top-level card elements inside the grid
function getCardElements(grid) {
  if (!grid) return [];
  return Array.from(grid.querySelectorAll(".society-card, [data-id]:not(.bookmark-btn)")).filter((el) => {
    if (el.classList.contains("bookmark-btn")) return false;
    const parentCard = el.parentElement ? el.parentElement.closest(".society-card") : null;
    return !parentCard || parentCard === el;
  });
}

function getCardSocietyId(card) {
  if (!card) return "";
  if (card.dataset && card.dataset.id) return String(card.dataset.id);

  const link = card.querySelector('a[href*="id="]');
  if (!link) return "";
  try {
    const url = new URL(link.getAttribute("href"), window.location.href);
    return url.searchParams.get("id") || "";
  } catch {
    return "";
  }
}

// Add a bookmark button to every card that doesn't have one
function attachBookmarkButtonsToCards() {
  const grid = getGridElement();
  if (!grid) return;

  getCardElements(grid).forEach((card) => {
    const id = getCardSocietyId(card);
    if (!id || card.querySelector(".bookmark-btn")) return;

    const btn = document.createElement("button");
    btn.className = "bookmark-btn btn-bookmark";
    btn.type = "button";
    btn.dataset.id = id;
    btn.setAttribute("aria-label", "Save society to My Squad");
    setButtonState(btn, isBookmarked(id));
    card.appendChild(btn);
  });
}

// Filter cards when "⭐ My Squad" is active
function applySquadFilter() {
  const grid = getGridElement();
  if (!grid) return;

  const savedIds = getBookmarks();
  let visibleCount = 0;

  getCardElements(grid).forEach((card) => {
    const btn = card.querySelector(".bookmark-btn");
    const id = getCardSocietyId(card) || (btn && btn.dataset.id);
    const visible = !isSquadFilterActive || savedIds.includes(normalizeId(id));
    card.hidden = !visible;
    if (visible) visibleCount++;
  });

  const emptyState = document.getElementById("emptyState");
  if (!emptyState) return;

  const noSquad = isSquadFilterActive && savedIds.length === 0;
  let message = emptyState.querySelector("p");
  if (!message) {
    message = document.createElement("p");
    emptyState.append(message);
  }
  message.textContent = noSquad
    ? "Your Pokédex Bag is empty! Click the Pokéball icon on any society to recruit it to your squad."
    : "No societies found matching your search. Try another keyword or domain!";
  emptyState.classList.toggle("squad-empty", noSquad);
  emptyState.hidden = visibleCount > 0;
}

// Watch dynamic card renders and handle button clicks by delegation
function initGridObserverAndEvents() {
  const grid = getGridElement();
  if (!grid) return;

  const observer = new MutationObserver(() => {
    attachBookmarkButtonsToCards();
    if (isSquadFilterActive) applySquadFilter();
  });
  observer.observe(grid, { childList: true, subtree: true });

  // Capture phase stops card navigation
  grid.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest(".bookmark-btn");
      if (!btn || !grid.contains(btn)) return;

      e.preventDefault();
      e.stopPropagation();
      toggleBookmark(btn.dataset.id);
    },
    true
  );
}

// Navbar "⭐ My Squad" toggle (#squadToggleBtn)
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

// Detail page button (#detailBookmarkBtn)
function initDetailBookmarkButton() {
  const detailBtn = document.getElementById("detailBookmarkBtn");
  if (!detailBtn) return;

  const id = normalizeId(new URLSearchParams(window.location.search).get("id"));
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
    toggleBookmark(detailBtn.dataset.id);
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
  getBookmarks,
  getSquad: getBookmarks,
  isBookmarked,
  toggleBookmark,
  getSquadCount,
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStorageController);
} else {
  initStorageController();
}