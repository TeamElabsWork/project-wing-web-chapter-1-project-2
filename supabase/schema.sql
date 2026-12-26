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
    recruitment_status VARCHAR(20) DEFAULT 'Closed',
    contact_email VARCHAR(120),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Index on dex_number and domain
CREATE INDEX IF NOT EXISTS idx_societies_dex ON public.societies(dex_number);
CREATE INDEX IF NOT EXISTS idx_societies_domain ON public.societies(domain);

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

-- 4. Society Memberships / Bookmarks
CREATE TABLE IF NOT EXISTS public.society_bookmarks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    society_id VARCHAR(10) REFERENCES public.societies(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(user_id, society_id)
);

-- Row Level Security (RLS) Policies
ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.society_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.society_bookmarks ENABLE ROW LEVEL SECURITY;

-- Allow public read access to all societies and stats
DROP POLICY IF EXISTS "Public societies are viewable by everyone." ON public.societies;
CREATE POLICY "Public societies are viewable by everyone."
ON public.societies FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public society stats are viewable by everyone." ON public.society_stats;
CREATE POLICY "Public society stats are viewable by everyone."
ON public.society_stats FOR SELECT USING (true);

-- Profiles: users can read, create (as student only), and update their own editable profile columns
DROP POLICY IF EXISTS "Users can view their own profile." ON public.profiles;
CREATE POLICY "Users can view their own profile."
ON public.profiles FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile." ON public.profiles;
CREATE POLICY "Users can update their own profile."
ON public.profiles FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Restrict client updates to editable columns only so role and created_at cannot be modified
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (name, email, roll_number, avatar_url) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "New profiles are created via signup trigger." ON public.profiles;
CREATE POLICY "New profiles are created via signup trigger."
ON public.profiles FOR INSERT
WITH CHECK (auth.uid() = id AND role = 'student');

-- Bookmarks: users can manage only their own bookmarks
DROP POLICY IF EXISTS "Users can view their own bookmarks." ON public.society_bookmarks;
CREATE POLICY "Users can view their own bookmarks."
ON public.society_bookmarks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add their own bookmarks." ON public.society_bookmarks;
CREATE POLICY "Users can add their own bookmarks."
ON public.society_bookmarks FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can remove their own bookmarks." ON public.society_bookmarks;
CREATE POLICY "Users can remove their own bookmarks."
ON public.society_bookmarks FOR DELETE USING (auth.uid() = user_id);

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
