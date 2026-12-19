-- Track the one approval email for each home check.
-- Empty status means no send has been attempted.
-- A successful send sets approval_email_sent_at so a later Approve cannot send again.

ALTER TABLE public.home_checks
  ADD COLUMN IF NOT EXISTS approval_email_sent_at timestamp(6) with time zone;

ALTER TABLE public.home_checks
  ADD COLUMN IF NOT EXISTS approval_email_status text NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'home_checks_approval_email_status_check'
  ) THEN
    ALTER TABLE public.home_checks
      ADD CONSTRAINT home_checks_approval_email_status_check
      CHECK (approval_email_status IN ('', 'sending', 'sent', 'failed'));
  END IF;
END
$$;
