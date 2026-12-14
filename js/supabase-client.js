/**
 * KIIT SOCIETYDEX — SUPABASE & POSTGRESQL API LAYER
 * Provides live PostgreSQL data fetching with automatic fallback to data.js
 */

// Config comes from js/config.js (copy js/config.example.js). Legacy window.SUPABASE_* still honoured.
const RUNTIME_CONFIG = window.SOCIETYDEX_CONFIG || {};
const SUPABASE_CONFIG = {
  url: RUNTIME_CONFIG.SUPABASE_URL || window.SUPABASE_URL || 'https://your-project.supabase.co',
  anonKey: RUNTIME_CONFIG.SUPABASE_ANON_KEY || window.SUPABASE_ANON_KEY || 'your-anon-key'
};

// Singleton: reuse one client across scripts/pages instead of creating several.
let supabaseClient = window.__societyDexSupabase || null;

function isConfigured() {
  return (
    Boolean(SUPABASE_CONFIG.url) &&
    Boolean(SUPABASE_CONFIG.anonKey) &&
    SUPABASE_CONFIG.url !== 'https://your-project.supabase.co' &&
    SUPABASE_CONFIG.anonKey !== 'your-anon-key'
  );
}

if (supabaseClient) {
  // already initialised
} else if (typeof supabase !== 'undefined' && isConfigured()) {
  try {
    supabaseClient = supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
    window.__societyDexSupabase = supabaseClient;
    console.log('✓ Supabase Client Initialized with live PostgreSQL connection.');
  } catch (err) {
    console.warn('! Supabase initialization skipped, using local data.js dataset:', err.message);
  }
} else {
  console.info('SocietyDexAPI: Running in offline data.js mode.');
}

function getLocalSocieties() {
  return typeof SOCIETY_DATA !== 'undefined' && Array.isArray(SOCIETY_DATA)
    ? SOCIETY_DATA
    : [];
}

function normalizeId(id) {
  const cleaned = String(id ?? '').trim().replace(/^#/, '');
  return /^\d+$/.test(cleaned) ? cleaned.padStart(3, '0') : cleaned;
}

function normalizeSocietyRecord(row) {
  if (!row) return row;

  const rawStats = Array.isArray(row.society_stats)
    ? row.society_stats.reduce((latest, stat) => {
      if (!latest) return stat;
      const updatedAt = Date.parse(stat.updated_at || '');
      const latestUpdatedAt = Date.parse(latest.updated_at || '');
      return Number.isFinite(updatedAt) &&
        (!Number.isFinite(latestUpdatedAt) || updatedAt > latestUpdatedAt)
        ? stat
        : latest;
    }, null)
    : row.society_stats;

  const stats = row.stats || (rawStats
    ? {
      activity: rawStats.activity ?? 0,
      events: rawStats.events ?? 0,
      community: rawStats.community ?? 0,
      innovation: rawStats.innovation ?? 0,
      technicalSkill: rawStats.technical_skill ?? rawStats.technicalSkill ?? 0
    }
    : undefined);

  return {
    ...row,
    dexNumber: row.dexNumber || row.dex_number || `#${normalizeId(row.id)}`,
    recruitmentStatus: row.recruitmentStatus || row.recruitment_status || 'Closed',
    foundedYear: row.foundedYear || row.founded_year,
    logoEmoji: row.logoEmoji || row.logo_emoji,
    socialLinks: row.socialLinks || row.social_links || {},
    contact: row.contact || row.contact_email,
    ...(stats ? { stats } : {})
  };
}

function canUseLiveDB() {
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  return Boolean(supabaseClient && online);
}

/**
 * Fetch all societies from PostgreSQL (with automatic fallback to data.js)
 */
async function getSocieties() {
  if (canUseLiveDB()) {
    try {
      const { data, error } = await supabaseClient
        .from('societies')
        .select('*, society_stats(*)');

      if (!error && Array.isArray(data)) {
        return data.map(normalizeSocietyRecord);
      }
      if (error) {
        console.warn('Supabase getSocieties error; falling back to data.js:', error.message);
      }
    } catch (e) {
      console.warn('Network error in getSocieties; falling back to data.js:', e.message || e);
    }
  }
  return getLocalSocieties();
}

/**
 * Fetch single society by Dex ID (with direct Supabase query + local fallback)
 */
async function getSocietyById(id) {
  const targetId = normalizeId(id);
  const isDexNumber = /^#?\d+$/.test(String(id ?? '').trim());
  const lookupColumn = isDexNumber ? 'dex_number' : 'id';
  const lookupValue = isDexNumber ? `#${targetId}` : String(id ?? '').trim();

  if (canUseLiveDB()) {
    try {
      const { data, error } = await supabaseClient
        .from('societies')
        .select('*, society_stats(*)')
        .eq(lookupColumn, lookupValue)
        .maybeSingle();

      if (!error) {
        return data ? normalizeSocietyRecord(data) : null;
      }
      console.warn(`Supabase getSocietyById(${targetId}) error; falling back to data.js:`, error.message);
    } catch (e) {
      console.warn(`Network error in getSocietyById(${targetId}); falling back to data.js:`, e.message || e);
    }
  }

  const local = getLocalSocieties();
  return (
    local.find(
      s =>
        String(s.id) === String(id) ||
        String(s.id) === targetId ||
        s.dexNumber === `#${targetId}`
    ) || null
  );
}

/**
 * Search societies through the PostgreSQL search_societies RPC.
 * Uses the bundled dataset when Supabase is not configured or the RPC fails.
 */
async function searchSocieties(keyword, domainFilter = null) {
  const query = typeof keyword === 'string' ? keyword.trim() : '';
  if (!query) return [];
  const requestedDomain = typeof domainFilter === 'string' ? domainFilter.trim() : '';

  if (canUseLiveDB()) {
    try {
      const { data, error } = await supabaseClient.rpc('search_societies', {
        keyword: query,
        domain_filter: requestedDomain || null
      });
      if (!error && Array.isArray(data)) {
        return data.map(normalizeSocietyRecord);
      }
      if (error) console.warn('Society search RPC failed; using local data:', error.message);
    } catch (e) {
      console.warn('Society search RPC failed; using local data:', e.message || e);
    }
  }

  const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const societies = getLocalSocieties();
  return societies.filter(society => {
    const domain = society.domain || '';
    if (requestedDomain && domain.toLocaleLowerCase() !== requestedDomain.toLocaleLowerCase()) return false;
    const searchableText = [society.name, society.description, domain, society.dexNumber, society.dex_number]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase();
    return terms.every(term => searchableText.includes(term));
  });
}

// Alias used by js/auth.js (issue #16); same singleton as SocietyDexAPI.getClient().
window.supabaseClient = supabaseClient;

window.SocietyDexAPI = {
  getSocieties,
  getSocietyById,
  searchSocieties,
  isLiveMode: () => canUseLiveDB(),
  getClient: () => supabaseClient
};