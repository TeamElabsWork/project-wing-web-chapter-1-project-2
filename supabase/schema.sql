-- ========================================================
-- KIIT SOCIETYDEX — SUPABASE POSTGRESQL SCHEMA
-- Maintained by: Fullstack Engineering Team
-- ========================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Societies Table
CREATE TABLE IF NOT EXISTS public.societies (
    id VARCHAR(10) PRIMARY KEY,
    dex_number VARCHAR(10) UNIQUE NOT NULL
        CONSTRAINT societies_dex_number_format_check
        CHECK (dex_number ~ '^#[0-9]{3}$' AND char_length(dex_number) = 4),
    name VARCHAR(120) NOT NULL,
    logo_emoji VARCHAR(20) DEFAULT '🏛️',
    domain VARCHAR(60) NOT NULL,
    types TEXT[] NOT NULL,
    description TEXT NOT NULL,
    founded_year INTEGER DEFAULT 2015,
    coordinator VARCHAR(80),
    recruitment_status VARCHAR(20) NOT NULL DEFAULT 'Closed'
        CONSTRAINT societies_recruitment_status_check
        CHECK (recruitment_status IN ('Recruiting', 'Open', 'Closed', 'Opening Soon')),
    contact_email VARCHAR(120),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Index on dex_number, domain, and recruitment_status
CREATE INDEX IF NOT EXISTS idx_societies_dex ON public.societies(dex_number);
CREATE INDEX IF NOT EXISTS idx_societies_domain ON public.societies(domain);
CREATE INDEX IF NOT EXISTS idx_societies_recruitment_status ON public.societies(recruitment_status);

-- GIN index used by the society full-text search RPC below.
-- Uses || + coalesce (IMMUTABLE) instead of concat_ws (STABLE), which Postgres rejects in index expressions.
CREATE INDEX IF NOT EXISTS idx_societies_search
ON public.societies
USING GIN (
    to_tsvector(
        'simple'::regconfig,
        coalesce(name, '') || ' ' || coalesce(description, '') || ' ' || coalesce(domain, '')
    )
);

-- Search society names, descriptions, and domains. Terms use AND semantics;
-- the prefix query also matches incomplete final words (for live search).
CREATE OR REPLACE FUNCTION public.search_societies(
    keyword TEXT,
    domain_filter TEXT DEFAULT NULL
)
RETURNS SETOF public.societies
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    search_vector_query TSQUERY;
    prefix_query TSQUERY;
BEGIN
    IF keyword IS NULL OR btrim(keyword) = '' THEN
        RETURN;
    END IF;

    search_vector_query := websearch_to_tsquery('simple', keyword);

    SELECT to_tsquery(
        'simple',
        string_agg(quote_literal(term) || ':*', ' & ' ORDER BY term)
    )
    INTO prefix_query
    FROM unnest(tsvector_to_array(to_tsvector('simple', keyword))) AS terms(term);

    RETURN QUERY
    SELECT society.*
    FROM public.societies AS society
    WHERE (
        to_tsvector(
            'simple'::regconfig,
            coalesce(society.name, '') || ' ' || coalesce(society.description, '') || ' ' || coalesce(society.domain, '')
        ) @@ search_vector_query
        OR to_tsvector(
            'simple'::regconfig,
            coalesce(society.name, '') || ' ' || coalesce(society.description, '') || ' ' || coalesce(society.domain, '')
        ) @@ prefix_query
    )
    AND (
        domain_filter IS NULL
        OR btrim(domain_filter) = ''
        OR lower(society.domain) = lower(btrim(domain_filter))
    )
    ORDER BY GREATEST(
        ts_rank_cd(
            to_tsvector('simple'::regconfig, coalesce(society.name, '') || ' ' || coalesce(society.description, '') || ' ' || coalesce(society.domain, '')),
            search_vector_query
        ),
        ts_rank_cd(
            to_tsvector('simple'::regconfig, coalesce(society.name, '') || ' ' || coalesce(society.description, '') || ' ' || coalesce(society.domain, '')),
            prefix_query
        )
    ) DESC, society.name ASC;
END;
$$;

-- 2. Society Stats Table (Pokémon-style stat bars)
CREATE TABLE IF NOT EXISTS public.society_stats (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    society_id VARCHAR(10) NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
    activity INTEGER NOT NULL CHECK (activity BETWEEN 0 AND 100),
    events INTEGER NOT NULL CHECK (events BETWEEN 0 AND 100),
    community INTEGER NOT NULL CHECK (community BETWEEN 0 AND 100),
    innovation INTEGER NOT NULL CHECK (innovation BETWEEN 0 AND 100),
    technical_skill INTEGER NOT NULL CHECK (technical_skill BETWEEN 0 AND 100),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Keep the constraints in place when this schema is applied to an existing database.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.societies'::regclass
          AND conname = 'societies_dex_number_format_check'
    ) THEN
        ALTER TABLE public.societies
            ADD CONSTRAINT societies_dex_number_format_check
            CHECK (dex_number ~ '^#[0-9]{3}$' AND char_length(dex_number) = 4);
    END IF;

    -- Older schemas allowed arbitrary values; normalize them before enforcing
    -- the current status set so existing databases can be upgraded safely.
    UPDATE public.societies
    SET recruitment_status = 'Closed'
    WHERE recruitment_status IS NULL
       OR recruitment_status NOT IN ('Recruiting', 'Open', 'Closed', 'Opening Soon');

    ALTER TABLE public.societies
        ALTER COLUMN recruitment_status SET DEFAULT 'Closed',
        ALTER COLUMN recruitment_status SET NOT NULL;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.societies'::regclass
          AND conname = 'societies_recruitment_status_check'
    ) THEN
        ALTER TABLE public.societies
            ADD CONSTRAINT societies_recruitment_status_check
            CHECK (recruitment_status IN ('Recruiting', 'Open', 'Closed', 'Opening Soon'));
    END IF;
END;
$$;

ALTER TABLE public.society_stats
    ALTER COLUMN society_id SET NOT NULL,
    ALTER COLUMN activity SET NOT NULL,
    ALTER COLUMN events SET NOT NULL,
    ALTER COLUMN community SET NOT NULL,
    ALTER COLUMN innovation SET NOT NULL,
    ALTER COLUMN technical_skill SET NOT NULL;

-- 3. User Profiles Table (Supabase Auth linked)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    email VARCHAR(120) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'student'
        CONSTRAINT profiles_role_check
        CHECK (role IN ('student', 'society_coordinator', 'admin')),
    roll_number VARCHAR(20),
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Upgrade migration for existing profiles tables created before role/RBAC support.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS role VARCHAR(30) DEFAULT 'student';

UPDATE public.profiles
SET role = 'student'
WHERE role IS NULL;

ALTER TABLE public.profiles
    ALTER COLUMN role SET DEFAULT 'student',
    ALTER COLUMN role SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.profiles'::regclass
          AND contype = 'c'
          AND (conname = 'profiles_role_check' OR pg_get_constraintdef(oid) ILIKE '%role%')
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_role_check
            CHECK (role IN ('student', 'society_coordinator', 'admin'));
    END IF;
END;
$$;

-- 4. Society Bookmarks Table (Student Saved Societies)
CREATE TABLE IF NOT EXISTS public.society_bookmarks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    society_id VARCHAR(10) NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(user_id, society_id)
);

-- Idempotent migration for databases created before user_id referenced auth.users(id)
DO $$
DECLARE
    legacy_fk_name TEXT;
BEGIN
    SELECT c.conname INTO legacy_fk_name
    FROM pg_constraint c
    WHERE c.conrelid = 'public.society_bookmarks'::regclass
      AND c.confrelid = 'public.profiles'::regclass
      AND c.contype = 'f'
    LIMIT 1;

    IF legacy_fk_name IS NOT NULL THEN
        EXECUTE format(
            'ALTER TABLE public.society_bookmarks DROP CONSTRAINT %I',
            legacy_fk_name
        );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        WHERE c.conrelid = 'public.society_bookmarks'::regclass
          AND c.confrelid = 'auth.users'::regclass
          AND c.contype = 'f'
    ) THEN
        ALTER TABLE public.society_bookmarks
            ADD CONSTRAINT society_bookmarks_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
END;
$$;

-- Remove orphaned legacy bookmarks before enforcing NOT NULL constraints.
DELETE FROM public.society_bookmarks
WHERE user_id IS NULL OR society_id IS NULL;

ALTER TABLE public.society_bookmarks
    ALTER COLUMN user_id SET NOT NULL,
    ALTER COLUMN society_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_society_bookmarks_user_id ON public.society_bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_society_bookmarks_society_id ON public.society_bookmarks(society_id);

-- 5. Society Members Table (Society Roster)
CREATE TABLE IF NOT EXISTS public.society_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    society_id VARCHAR(10) NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'member'
        CONSTRAINT society_members_role_check
        CHECK (role IN ('coordinator', 'core_team', 'member')),
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(society_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_society_members_society_id ON public.society_members(society_id);
CREATE INDEX IF NOT EXISTS idx_society_members_user_id ON public.society_members(user_id);
CREATE INDEX IF NOT EXISTS idx_society_members_role ON public.society_members(role);

-- Row Level Security (RLS) Policies
ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.society_stats ENABLE ROW LEVEL SECURITY;

-- Allow public read access to all societies and stats
DROP POLICY IF EXISTS "Public societies are viewable by everyone." ON public.societies;
CREATE POLICY "Public societies are viewable by everyone."
ON public.societies FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public society stats are viewable by everyone." ON public.society_stats;
CREATE POLICY "Public society stats are viewable by everyone."
ON public.society_stats FOR SELECT USING (true);

-- Profiles: users can read and update their own editable profile columns;
-- rows are created only by the SECURITY DEFINER signup trigger / migration backfill.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own profile." ON public.profiles;
CREATE POLICY "Users can view their own profile."
ON public.profiles FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile." ON public.profiles;
CREATE POLICY "Users can update their own profile."
ON public.profiles FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Restrict client updates to editable columns only so email, role, id, and created_at cannot be modified
REVOKE UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (email) ON public.profiles FROM authenticated;
GRANT UPDATE (name, roll_number, avatar_url) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "New profiles are created via signup trigger." ON public.profiles;
REVOKE INSERT ON public.profiles FROM PUBLIC, anon, authenticated;

-- Bookmarks RLS: authenticated users can only SELECT, INSERT, and DELETE their own bookmarks
ALTER TABLE public.society_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own bookmarks." ON public.society_bookmarks;
CREATE POLICY "Users can view their own bookmarks."
ON public.society_bookmarks FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add their own bookmarks." ON public.society_bookmarks;
DROP POLICY IF EXISTS "Users can insert their own bookmarks." ON public.society_bookmarks;
CREATE POLICY "Users can insert their own bookmarks."
ON public.society_bookmarks FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can remove their own bookmarks." ON public.society_bookmarks;
DROP POLICY IF EXISTS "Users can delete their own bookmarks." ON public.society_bookmarks;
CREATE POLICY "Users can delete their own bookmarks."
ON public.society_bookmarks FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Society Members RLS: public read access so society rosters are viewable
ALTER TABLE public.society_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public society members are viewable by everyone." ON public.society_members;
CREATE POLICY "Public society members are viewable by everyone."
ON public.society_members FOR SELECT USING (true);

-- ========================================================
-- TRIGGER: Auto-create a profile row on new user signup
-- Enforces @kiit.ac.in email domain and always assigns 'student' role;
-- coordinator/admin roles must be granted via trusted server/SQL operations.
-- ========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email IS NULL OR lower(btrim(NEW.email)) !~ '^[^[:space:]@]+@kiit\.ac\.in$' THEN
    RAISE EXCEPTION 'Only @kiit.ac.in email addresses are allowed for signup.';
  END IF;

  INSERT INTO public.profiles (id, name, email, role, roll_number)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', ''),
    lower(btrim(NEW.email)),
    'student',
    NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'roll_number', '')), '')
  );
  RETURN NEW;
END;
$$;

-- Attach the trigger to auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for pre-existing @kiit.ac.in accounts without altering existing rows or roles
INSERT INTO public.profiles (id, name, email, role, roll_number)
SELECT
  u.id,
  left(COALESCE(u.raw_user_meta_data->>'name', ''), 80),
  left(lower(btrim(u.email)), 120),
  'student',
  left(NULLIF(btrim(COALESCE(u.raw_user_meta_data->>'roll_number', '')), ''), 20)
FROM auth.users u
WHERE u.email IS NOT NULL
  AND lower(btrim(u.email)) ~ '^[^[:space:]@]+@kiit\.ac\.in$'
ON CONFLICT (id) DO NOTHING;
