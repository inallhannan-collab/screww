-- Bug reports from Settings are stored as support tickets with category 'Bug Report'.
--
-- Before: a report lived in the reporter's browser and in a notification addressed to the reporter
-- themselves, and every database error was ignored. Admins rarely saw reports, and a report vanished
-- when the reporter deleted that notification. support_tickets already has the right access rules:
-- users create and read their own, admins read and manage all. Idempotent.

-- 1. Fields the bug form collects ----------------------------------------------------------------
ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS user_name text,
  ADD COLUMN IF NOT EXISTS feature_area text,
  ADD COLUMN IF NOT EXISTS page_url text;

-- Length limits for every short field (subject, message and admin_reply are limited in
-- 20261210400000). Added NOT VALID, then validated; if old rows break it, it stays NOT VALID
-- (new writes are still checked) and a NOTICE says so.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'support_tickets_short_fields_check'
      AND conrelid = 'public.support_tickets'::regclass
  ) THEN
    ALTER TABLE public.support_tickets ADD CONSTRAINT support_tickets_short_fields_check CHECK (
      char_length(COALESCE(user_name, '')) <= 120
      AND char_length(COALESCE(feature_area, '')) <= 100
      AND char_length(COALESCE(page_url, '')) <= 500
      AND char_length(COALESCE(category, '')) <= 60
      AND char_length(COALESCE(priority, '')) <= 20
      AND char_length(COALESCE(status, '')) <= 20
      AND char_length(COALESCE(ticket_number, '')) <= 40
      AND char_length(COALESCE(user_email, '')) <= 320
      AND char_length(COALESCE(user_phone, '')) <= 40
    ) NOT VALID;
  END IF;
  BEGIN
    ALTER TABLE public.support_tickets VALIDATE CONSTRAINT support_tickets_short_fields_check;
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'support_tickets_short_fields_check stays NOT VALID: existing rows exceed it';
  END;
END $$;

-- 2. A new ticket always starts open, without an admin reply -------------------------------------
-- The insert policy only checks user_id, so a user could file a ticket already "resolved" (hidden
-- from the admin's open list) or with a fake admin reply.
CREATE OR REPLACE FUNCTION public.support_tickets_insert_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- Service role (no JWT) and admins may set anything.
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  NEW.status := 'open';
  NEW.admin_reply := NULL;
  NEW.created_at := now();
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.support_tickets_insert_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS support_tickets_insert_guard ON public.support_tickets;
CREATE TRIGGER support_tickets_insert_guard
  BEFORE INSERT ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.support_tickets_insert_guard();

-- 3. The admin bug list filters on category ------------------------------------------------------
CREATE INDEX IF NOT EXISTS support_tickets_category_created_idx
  ON public.support_tickets (category, created_at DESC);
