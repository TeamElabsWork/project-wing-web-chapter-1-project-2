/**
 * KIIT SOCIETYDEX — MOBILE NAVIGATION DRAWER CONTROLLER (nav.js)
 * Owner: @Tushar-162 (Issue #6)
 *
 * Responsibilities:
 * - Toggle the mobile slide-out navigation drawer (#mobileNavDrawer)
 * - Preserve and relocate #squadToggleBtn cleanly between desktop header and mobile drawer
 * - Lock body scroll, manage focus trapping, and restore focus on close
 * - Reset drawer state when crossing above the 768px breakpoint
 */

(function () {
  "use strict";

  const FOCUSABLE_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function initMobileNavDrawer() {
    const hamburgerBtn = document.getElementById("mobileMenuBtn");
    const drawer = document.getElementById("mobileNavDrawer");
    const backdrop = document.getElementById("navDrawerBackdrop");
    const closeBtn = document.getElementById("navDrawerCloseBtn");
    const headerNav = document.querySelector(".header-nav");
    const squadToggleBtn = document.getElementById("squadToggleBtn");
    const drawerSquadSlot = document.getElementById("drawerSquadSlot");

    if (!hamburgerBtn || !drawer || !backdrop || !closeBtn) return;

    const desktopMedia = window.matchMedia("(min-width: 769px)");
    const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

    let isOpen = false;
    let hideTimerId = null;

    drawer.inert = true;

    function syncSquadButtonPlacement() {
      if (!squadToggleBtn || !headerNav || !drawerSquadSlot) return;

      if (desktopMedia.matches) {
        if (squadToggleBtn.parentElement !== headerNav) {
          headerNav.insertBefore(squadToggleBtn, hamburgerBtn);
        }
      } else if (squadToggleBtn.parentElement !== drawerSquadSlot) {
        drawerSquadSlot.appendChild(squadToggleBtn);
      }
    }

    function getFocusableElements() {
      return Array.from(drawer.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hidden && el.getClientRects().length > 0
      );
    }

    function finishHide() {
      if (isOpen) return;
      drawer.hidden = true;
      backdrop.hidden = true;
    }

    function openDrawer() {
      if (isOpen || desktopMedia.matches) return;

      if (hideTimerId !== null) {
        clearTimeout(hideTimerId);
        hideTimerId = null;
      }

      syncSquadButtonPlacement();

      isOpen = true;
      drawer.hidden = false;
      backdrop.hidden = false;
      drawer.inert = false;
      drawer.setAttribute("aria-hidden", "false");
      hamburgerBtn.setAttribute("aria-expanded", "true");
      document.body.classList.add("nav-drawer-open");

      if (!reducedMotionMedia.matches) {
        // Commit starting off-canvas state before adding .is-open so slide-in animates.
        void drawer.offsetWidth;
      }

      drawer.classList.add("is-open");
      backdrop.classList.add("is-open");

      const focusTarget = closeBtn || getFocusableElements()[0];
      if (focusTarget) {
        focusTarget.focus({ preventScroll: true });
      }
    }

    function closeDrawer({ restoreFocus = true } = {}) {
      if (!isOpen) return;

      if (hideTimerId !== null) {
        clearTimeout(hideTimerId);
        hideTimerId = null;
      }

      isOpen = false;
      drawer.classList.remove("is-open");
      backdrop.classList.remove("is-open");
      drawer.setAttribute("aria-hidden", "true");
      drawer.inert = true;
      hamburgerBtn.setAttribute("aria-expanded", "false");
      document.body.classList.remove("nav-drawer-open");

      if (reducedMotionMedia.matches) {
        finishHide();
      } else {
        hideTimerId = setTimeout(() => {
          hideTimerId = null;
          finishHide();
        }, 300);
      }

      if (restoreFocus && !desktopMedia.matches) {
        hamburgerBtn.focus({ preventScroll: true });
      }
    }

    drawer.addEventListener("transitionend", (event) => {
      if (event.target === drawer && event.propertyName === "transform" && !isOpen) {
        if (hideTimerId !== null) {
          clearTimeout(hideTimerId);
          hideTimerId = null;
        }
        finishHide();
      }
    });

    hamburgerBtn.addEventListener("click", () => {
      if (isOpen) {
        closeDrawer({ restoreFocus: true });
      } else {
        openDrawer();
      }
    });

    closeBtn.addEventListener("click", () => {
      closeDrawer({ restoreFocus: true });
    });

    backdrop.addEventListener("click", () => {
      closeDrawer({ restoreFocus: true });
    });

    drawer.addEventListener("click", (event) => {
      const link = event.target.closest("a.drawer-link");
      if (link) {
        closeDrawer({ restoreFocus: false });
        return;
      }

      if (squadToggleBtn && event.target.closest("#squadToggleBtn")) {
        closeDrawer({ restoreFocus: false });
      }
    });

    document.addEventListener("keydown", (event) => {
      if (!isOpen) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer({ restoreFocus: true });
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = getFocusableElements();
      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && (document.activeElement === first || !drawer.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    });

    function handleViewportChange() {
      if (desktopMedia.matches && isOpen) {
        closeDrawer({ restoreFocus: false });
      }
      syncSquadButtonPlacement();
    }

    if (typeof desktopMedia.addEventListener === "function") {
      desktopMedia.addEventListener("change", handleViewportChange);
    } else if (typeof desktopMedia.addListener === "function") {
      desktopMedia.addListener(handleViewportChange);
    }

    syncSquadButtonPlacement();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMobileNavDrawer);
  } else {
    initMobileNavDrawer();
  }
})();
