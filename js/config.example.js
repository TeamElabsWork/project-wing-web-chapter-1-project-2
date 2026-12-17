/**
 * KIIT SOCIETYDEX — RUNTIME CONFIG (template)
 *
 * Copy this file to js/config.js and fill in your Supabase project values
 * (Supabase Dashboard → Project Settings → API). js/config.js is gitignored.
 *
 * Only the public ANON key belongs here: it is shipped to every browser and is
 * safe to expose because Row Level Security (supabase/schema.sql) limits it.
 * NEVER put the service_role key in this file.
 *
 * Without js/config.js the site runs in offline mode on js/data.js.
 */
window.SOCIETYDEX_CONFIG = {
  SUPABASE_URL: 'https://your-project.supabase.co',
  SUPABASE_ANON_KEY: 'your-anon-key'
};
