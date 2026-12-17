-- Private adopter home checks.
-- Idempotent. Safe to run more than once.
-- Prisma (the database owner) reads and writes this table.
-- anon and authenticated get no policies and no privileges.
-- The home-checks storage bucket is private and capped at 50 MB per file.

CREATE TABLE IF NOT EXISTS public.home_checks (
  id text PRIMARY KEY,
  created_at timestamp(6) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  adopter_name text NOT NULL,
  adopter_email text NOT NULL,
  adopter_phone text NOT NULL,
  street_address text NOT NULL,
  pet_name text NOT NULL,
  verification_code text NOT NULL,
  video_path text NOT NULL,
  id_doc_path text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  reviewer_notes text NOT NULL DEFAULT '',
  files_deleted_at timestamp(6) with time zone
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'home_checks_status_check') THEN
    ALTER TABLE public.home_checks
      ADD CONSTRAINT home_checks_status_check
      CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'home_checks_verification_code_check') THEN
    ALTER TABLE public.home_checks
      ADD CONSTRAINT home_checks_verification_code_check
      CHECK (verification_code ~ '^[0-9]{4}$');
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS home_checks_status_created_at_idx
  ON public.home_checks (status, created_at DESC);

CREATE INDEX IF NOT EXISTS home_checks_created_at_idx
  ON public.home_checks (created_at DESC);

CREATE INDEX IF NOT EXISTS home_checks_adopter_email_idx
  ON public.home_checks (adopter_email);

ALTER TABLE public.home_checks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.home_checks FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.home_checks FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.home_checks FROM authenticated';
  END IF;
END
$$;

-- anon and authenticated have no policies. The service role bypasses RLS.
-- Bucket insert is skipped when this database has no Supabase Storage catalog.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO storage.buckets (id, name, public, file_size_limit)
  VALUES ('home-checks', 'home-checks', false, 52428800)
  ON CONFLICT (id) DO UPDATE
    SET public = false,
        file_size_limit = EXCLUDED.file_size_limit;
EXCEPTION
  WHEN insufficient_privilege OR undefined_column OR undefined_table THEN
    RAISE NOTICE 'Skipped storage.buckets update for home-checks: %', SQLERRM;
END
$$;
