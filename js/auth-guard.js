/**
 * KIIT SOCIETYDEX — ROUTE GUARD (issue #27, adapted to the static + Supabase stack)
 *
 * Opt-in protection for private pages. Mark a page with:
 *   <body data-auth-required>
 * and load this file after js/supabase-client.js. Unauthenticated visitors are sent to
 *   <login page>?callbackUrl=<current path + query>
 *
 * The login page (Supabase Auth UI, issue #16) must validate callbackUrl with
 * SocietyDexGuard.safeCallbackUrl() before redirecting back, to prevent open redirects.
 *
 * NOTE: this is a UX guard only. Real protection is Row Level Security in
 * supabase/schema.sql: never rely on hiding a page to protect data.
 */
(function () {
  const LOGIN_PATH = '/pages/login.html';

  /** Only allow same-origin relative paths like "/pages/x.html?a=1". */
  function safeCallbackUrl(raw, fallback = '/') {
    if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
      return fallback;
    }
    try {
      const url = new URL(raw, window.location.origin);
      return url.origin === window.location.origin ? url.pathname + url.search + url.hash : fallback;
    } catch {
      return fallback;
    }
  }

  function loginUrlFor(currentPath) {
    return `${LOGIN_PATH}?callbackUrl=${encodeURIComponent(currentPath)}`;
  }

  /** @returns {Promise<boolean>} true if the visitor may stay on the page */
  async function requireAuth() {
    const client = window.SocietyDexAPI && window.SocietyDexAPI.getClient();
    const here = window.location.pathname + window.location.search;

    if (!client) {
      // Offline/data.js mode has no auth, so private pages cannot be used.
      window.location.replace(loginUrlFor(here));
      return false;
    }
    const { data, error } = await client.auth.getSession();
    if (error || !data || !data.session) {
      window.location.replace(loginUrlFor(here));
      return false;
    }
    return true;
  }

  window.SocietyDexGuard = { requireAuth, safeCallbackUrl, loginUrlFor };

  if (document.body && document.body.hasAttribute('data-auth-required')) {
    document.body.style.visibility = 'hidden'; // avoid flashing private content
    requireAuth().then(ok => { if (ok) document.body.style.visibility = ''; });
  }
})();
