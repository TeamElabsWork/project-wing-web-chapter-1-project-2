/**
 * KIIT SOCIETYDEX — SHARED ENTITY CONTRACTS (JSDoc)
 *
 * Two shapes exist for every society:
 *  - *Row types mirror supabase/schema.sql exactly (snake_case, what PostgREST returns).
 *  - Society is the app shape (camelCase) that every renderer consumes. js/data.js
 *    entries use it directly; Supabase rows are converted by normalizeSocietyRecord()
 *    in js/supabase-client.js. UI code should only ever depend on Society.
 *
 * Type-only file: no runtime code. Editors (VS Code) pick these up for hints.
 */

/** @typedef {'Recruiting' | 'Open' | 'Closed' | 'Opening Soon'} RecruitmentStatus */

/**
 * public.societies
 * @typedef {Object} SocietyRow
 * @property {string} id                    VARCHAR(10), e.g. "001"
 * @property {string} dex_number            "#001" (CHECK ^#[0-9]{3}$)
 * @property {string} name
 * @property {string} [logo_emoji]
 * @property {string} domain
 * @property {string[]} types
 * @property {string} description
 * @property {number} [founded_year]
 * @property {string} [coordinator]
 * @property {RecruitmentStatus} [recruitment_status]
 * @property {string} [contact_email]
 * @property {string} created_at            ISO timestamp
 * @property {SocietyStatsRow[]} [society_stats]  present when selected via '*, society_stats(*)'
 */

/**
 * public.society_stats (each value 0–100)
 * @typedef {Object} SocietyStatsRow
 * @property {string} id                    UUID
 * @property {string} society_id
 * @property {number} activity
 * @property {number} events
 * @property {number} community
 * @property {number} innovation
 * @property {number} technical_skill
 * @property {string} updated_at
 */

/**
 * public.profiles (1:1 with auth.users)
 * @typedef {Object} ProfileRow
 * @property {string} id                    UUID = auth.users.id
 * @property {string} name
 * @property {string} email
 * @property {string} [roll_number]
 * @property {string} [avatar_url]
 * @property {string} created_at
 */

/**
 * public.society_bookmarks
 * @typedef {Object} SocietyBookmarkRow
 * @property {string} id
 * @property {string} user_id
 * @property {string} society_id
 * @property {string} created_at
 */

/**
 * App-level stat bars (0–100)
 * @typedef {Object} SocietyStats
 * @property {number} activity
 * @property {number} events
 * @property {number} community
 * @property {number} innovation
 * @property {number} technicalSkill
 */

/**
 * App-level society: the contract all UI code consumes.
 * @typedef {Object} Society
 * @property {string} id
 * @property {string} dexNumber
 * @property {string} name
 * @property {string} [logoEmoji]
 * @property {string[]} types
 * @property {string} domain
 * @property {RecruitmentStatus} recruitmentStatus
 * @property {string} description
 * @property {number} [foundedYear]
 * @property {string} [coordinator]
 * @property {SocietyStats} [stats]
 * @property {string[]} [achievements]     data.js only (no DB column yet)
 * @property {string[]} [events]           data.js only (no DB column yet)
 * @property {string} [contact]
 * @property {Object<string, string>} [socialLinks]  data.js only (no DB column yet)
 */

/**
 * Public API exposed on window.SocietyDexAPI
 * @typedef {Object} SocietyDexAPI
 * @property {() => Promise<Society[]>} getSocieties
 * @property {(id: string) => Promise<Society|null>} getSocietyById
 * @property {(keyword: string, domainFilter?: string|null) => Promise<Society[]>} searchSocieties
 * @property {() => boolean} isLiveMode
 * @property {() => (object|null)} getClient  shared Supabase client singleton, or null offline
 */
