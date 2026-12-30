-- ========================================================
-- KIIT SOCIETYDEX — SUPABASE SEED & VERIFICATION SQL
-- Run in the Supabase SQL Editor after applying supabase/schema.sql.
-- Safe and idempotent: safe to re-run without duplicating rows.
-- ========================================================

-- 1. Ensure at least one baseline society exists for relation checks
INSERT INTO public.societies (
    id, dex_number, name, logo_emoji, domain, types,
    description, founded_year, coordinator, recruitment_status, contact_email
)
VALUES (
    '001',
    '#001',
    'Web Development Society (eLabs)',
    '💻',
    'Coding',
    ARRAY['Tech'],
    'The premier full-stack web and app engineering society of KIIT.',
    2018,
    'Ayush Sinha',
    'Recruiting',
    'elabs@kiit.ac.in'
)
ON CONFLICT DO NOTHING;

-- 2. Optional dev-only sample roster & bookmark seed for dedicated fixture users
--    Only targets explicit fixture emails so real auth.users accounts are never modified.
DO $$
DECLARE
    sample_society_id VARCHAR(10);
    coord_user_id UUID;
    core_user_id UUID;
    member_user_id UUID;
BEGIN
    SELECT id INTO sample_society_id
    FROM public.societies
    WHERE id = '001' OR dex_number = '#001'
    ORDER BY (id = '001') DESC, (dex_number = '#001') DESC
    LIMIT 1;

    IF sample_society_id IS NULL THEN
        RAISE EXCEPTION 'Unable to resolve the baseline society for seed data.';
    END IF;

    SELECT id INTO coord_user_id
    FROM auth.users
    WHERE email = 'coordinator@seed.societydex.local'
    LIMIT 1;

    SELECT id INTO core_user_id
    FROM auth.users
    WHERE email = 'core@seed.societydex.local'
    LIMIT 1;

    SELECT id INTO member_user_id
    FROM auth.users
    WHERE email = 'member@seed.societydex.local'
    LIMIT 1;

    IF coord_user_id IS NULL AND core_user_id IS NULL AND member_user_id IS NULL THEN
        RAISE NOTICE 'No dev fixture users (*@seed.societydex.local) found; skipping sample society_members and society_bookmarks inserts.';
        RETURN;
    END IF;

    IF coord_user_id IS NOT NULL THEN
        INSERT INTO public.society_bookmarks (user_id, society_id)
        VALUES (coord_user_id, sample_society_id)
        ON CONFLICT (user_id, society_id) DO NOTHING;

        INSERT INTO public.society_members (society_id, user_id, role)
        VALUES (sample_society_id, coord_user_id, 'coordinator')
        ON CONFLICT (society_id, user_id) DO NOTHING;
    END IF;

    IF core_user_id IS NOT NULL THEN
        INSERT INTO public.society_members (society_id, user_id, role)
        VALUES (sample_society_id, core_user_id, 'core_team')
        ON CONFLICT (society_id, user_id) DO NOTHING;
    END IF;

    IF member_user_id IS NOT NULL THEN
        INSERT INTO public.society_members (society_id, user_id, role)
        VALUES (sample_society_id, member_user_id, 'member')
        ON CONFLICT (society_id, user_id) DO NOTHING;
    END IF;
END;
$$;

-- 3. Verification Queries (read-only)

-- Verify column types match societies(id) cleanly
SELECT table_name, column_name, data_type, character_maximum_length, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('societies', 'society_bookmarks', 'society_members')
  AND column_name IN ('id', 'user_id', 'society_id', 'role', 'recruitment_status')
ORDER BY table_name, ordinal_position;

-- Verify constraints (PK, UNIQUE, CHECK, FK) on society_bookmarks and society_members
SELECT
    conrelid::regclass AS table_name,
    conname AS constraint_name,
    contype AS constraint_type,
    pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid IN (
    'public.society_bookmarks'::regclass,
    'public.society_members'::regclass
)
ORDER BY table_name::text, contype, conname;

-- Verify RLS is enabled on both tables
SELECT
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('society_bookmarks', 'society_members')
ORDER BY c.relname;

-- Verify RLS policies on society_bookmarks and society_members
SELECT
    tablename,
    policyname,
    cmd,
    roles,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('society_bookmarks', 'society_members')
ORDER BY tablename, cmd, policyname;
