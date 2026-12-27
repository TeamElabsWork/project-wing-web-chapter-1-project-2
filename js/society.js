/**
 * KIIT SOCIETYDEX — DETAIL PAGE LOGIC (society.js)
 * Responsibilities:
 * - Read ?id= from URL query params
 * - Look up the society in SOCIETY_DATA and hydrate every detail view element
 * - Re-hydrate through SocietyDexAPI.getSocietyById() when live mode is on
 * - Render Pokémon-style stat bars
 * - Wire Previous / Next society navigation links
 * (Circular wrapping & keyboard navigation live in issue #11;
 *  stat bar count-up animation lives in issue #13.)
 */

(function () {
  "use strict";

  var SOCIETIES =
    typeof SOCIETY_DATA !== "undefined" && Array.isArray(SOCIETY_DATA)
      ? SOCIETY_DATA
      : [];

  var FALLBACK_MESSAGE = "No society data available.";

  /* ---------------------------------------------------------------
     Helpers
  --------------------------------------------------------------- */

  function normalizeId(raw) {
    if (raw === null || raw === undefined) return "";
    var cleaned = String(raw).trim().replace(/^#/, "");
    if (/^\d+$/.test(cleaned)) return cleaned.padStart(3, "0");
    return cleaned;
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function toList(value) {
    return Array.isArray(value) ? value : [];
  }

  /* ---------------------------------------------------------------
     Data lookup — invalid / missing id falls back to entry #001
  --------------------------------------------------------------- */

  function findSociety(rawId) {
    if (SOCIETIES.length === 0) return null;

    var id = normalizeId(rawId);
    if (!id) return SOCIETIES[0];

    for (var i = 0; i < SOCIETIES.length; i++) {
      var society = SOCIETIES[i];
      if (
        normalizeId(society.id) === id ||
        normalizeId(society.dexNumber) === id
      ) {
        return society;
      }
    }
    return SOCIETIES[0];
  }

  /* Index lookup that also matches live API records not present
     in the bundled array (matched by normalized id). */
  function indexOfSociety(society) {
    var idx = SOCIETIES.indexOf(society);
    if (idx >= 0) return idx;
    var id = normalizeId(society && society.id);
    if (!id) return -1;
    for (var i = 0; i < SOCIETIES.length; i++) {
      if (normalizeId(SOCIETIES[i].id) === id) return i;
    }
    return -1;
  }

  /* ---------------------------------------------------------------
     Renderers
  --------------------------------------------------------------- */

  function renderProfile(society) {
    setText("dexNumber", society.dexNumber || "#000");
    setText("recruitmentBadge", society.recruitmentStatus || "Unknown");
    setText("societyName", society.name || "Unknown Society");
    setText("societyDomain", society.domain || "General");
    setText("societyCoordinator", society.coordinator || "TBA");
    setText("societyFounded", society.foundedYear || "TBA");
    setText("societyStatus", society.recruitmentStatus || "Unknown");

    // Logo: image when available, otherwise the emoji avatar
    var logoEl = document.getElementById("societyLogo");
    if (logoEl) {
      if (society.logo) {
        logoEl.innerHTML = "";
        var img = document.createElement("img");
        img.src = society.logo;
        img.alt = (society.name || "Society") + " logo";
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        logoEl.appendChild(img);
      } else {
        logoEl.textContent = society.logoEmoji || "\u{1F4D6}";
      }
    }

    // Domain type badges
    var tagsEl = document.getElementById("typeTags");
    if (tagsEl) {
      var types = toList(society.types);
      if (types.length === 0 && society.domain) types = [society.domain];
      tagsEl.innerHTML = "";
      types.forEach(function (type) {
        var tag = document.createElement("span");
        tag.className = "profile-tag";
        tag.textContent = type;
        tagsEl.appendChild(tag);
      });
    }
  }

  function renderAbout(society) {
    setText("societyAbout", society.description || "No description available.");

    // Achievements bullet list
    var achievementsEl = document.getElementById("achievementsList");
    if (achievementsEl) {
      var achievements = toList(society.achievements);
      achievementsEl.innerHTML = "";
      if (achievements.length === 0) {
        achievements = ["No achievements recorded yet."];
      }
      achievements.forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = item;
        achievementsEl.appendChild(li);
      });
    }

    // Upcoming event chips
    var eventsEl = document.getElementById("eventsContainer");
    if (eventsEl) {
      var events = toList(society.events);
      eventsEl.innerHTML = "";
      if (events.length === 0) {
        var none = document.createElement("span");
        none.textContent = "No upcoming events listed.";
        eventsEl.appendChild(none);
      }
      events.forEach(function (event) {
        var chip = document.createElement("span");
        chip.textContent = event;
        eventsEl.appendChild(chip);
      });
    }

    // Contact e-mail + social links
    var contactEl = document.getElementById("contactContainer");
    if (contactEl) {
      contactEl.innerHTML = "";

      if (society.contact) {
        var mail = document.createElement("a");
        mail.href = "mailto:" + society.contact;
        mail.textContent = society.contact;
        contactEl.appendChild(mail);
      }

      var socials = society.socialLinks || {};
      Object.keys(socials).forEach(function (key) {
        var url = socials[key];
        if (!url) return;
        var link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent =
          key.charAt(0).toUpperCase() + key.slice(1);
        contactEl.appendChild(link);
      });

      if (!contactEl.children.length) {
        var fallback = document.createElement("span");
        fallback.textContent = "Contact coming soon.";
        contactEl.appendChild(fallback);
      }
    }
  }

  function renderStats(society) {
    var stats = society.stats || {};
    var rows = document.querySelectorAll(".stat-row");

    rows.forEach(function (row) {
      var key = row.getAttribute("data-stat");
      var value = Number(stats[key]);
      if (!Number.isFinite(value)) value = 0;
      value = Math.max(0, Math.min(100, value));

      var fill = row.querySelector(".stat-bar-fill");
      var label = row.querySelector(".stat-value");

      if (fill) {
        fill.style.width = value + "%";
        fill.classList.remove("high", "low");
        if (value >= 85) fill.classList.add("high");
        else if (value < 60) fill.classList.add("low");
      }
      if (label) label.textContent = String(value);
    });
  }

  /* ---------------------------------------------------------------
     Previous / Next navigation
     (Boundary disabling only — circular wrap + ArrowLeft/ArrowRight
      belong to issue #11)
  --------------------------------------------------------------- */

  function goToSociety(society) {
    window.location.href =
      "society.html?id=" + encodeURIComponent(normalizeId(society.id));
  }

  function setupNavigation(society) {
    var index = indexOfSociety(society);
    var prevBtn = document.getElementById("prevSocietyBtn");
    var nextBtn = document.getElementById("nextSocietyBtn");

    var prev = index > 0 ? SOCIETIES[index - 1] : null;
    var next =
      index >= 0 && index < SOCIETIES.length - 1
        ? SOCIETIES[index + 1]
        : null;

    if (prevBtn) {
      prevBtn.disabled = !prev;
      prevBtn.onclick = prev
        ? function () {
            goToSociety(prev);
          }
        : null;
    }
    if (nextBtn) {
      nextBtn.disabled = !next;
      nextBtn.onclick = next
        ? function () {
            goToSociety(next);
          }
        : null;
    }
  }

  /* ---------------------------------------------------------------
     Init
  --------------------------------------------------------------- */

  function renderSociety(society) {
    // Page title: [Society Name] (#00X) | KIIT SocietyDex
    document.title =
      (society.name || "Society") +
      " (" +
      (society.dexNumber || "#000") +
      ") | KIIT SocietyDex";

    // Navigation header
    setText(
      "societyTitle",
      (society.name || "Unknown Society") +
        " " +
        (society.dexNumber || "#000")
    );
    setText(
      "dexCounter",
      (society.dexNumber || "#000") +
        " / " +
        String(SOCIETIES.length).padStart(3, "0")
    );

    renderProfile(society);
    renderAbout(society);
    renderStats(society);
    setupNavigation(society);

    // Expose current index for future controllers (issue #11)
    window.__societyDexIndex = indexOfSociety(society);
  }

  function init() {
    var params = new URLSearchParams(window.location.search);
    var rawId = params.get("id");
    var society = findSociety(rawId);

    if (!society) {
      document.title = "SocietyDex | KIIT SocietyDex";
      setText("societyTitle", "No society found");
      setText("societyAbout", FALLBACK_MESSAGE);
      return;
    }

    // Instant first paint from the bundled dataset (also the offline path)
    renderSociety(society);

    // Progressive enhancement: hydrate through the API layer when available
    // (live Supabase data with automatic data.js fallback).
    if (
      typeof SocietyDexAPI !== "undefined" &&
      typeof SocietyDexAPI.getSocietyById === "function"
    ) {
      SocietyDexAPI.getSocietyById(rawId || society.id)
        .then(function (live) {
          if (live && live !== society) renderSociety(live);
        })
        .catch(function () {
          /* keep bundled data on any API failure */
        });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
