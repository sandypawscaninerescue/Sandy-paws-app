-- Photo ID stays in id_doc_path.
-- Physical mail is required only when the address on the ID does not match the house being verified.
-- Existing rows default to a matching ID and no mail file.

ALTER TABLE public.home_checks
  ADD COLUMN IF NOT EXISTS id_matches_address boolean NOT NULL DEFAULT true;

ALTER TABLE public.home_checks
  ADD COLUMN IF NOT EXISTS mail_doc_path text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'home_checks_mail_required_check'
  ) THEN
    ALTER TABLE public.home_checks
      ADD CONSTRAINT home_checks_mail_required_check
      CHECK (id_matches_address OR mail_doc_path IS NOT NULL);
  END IF;
END
$$;
