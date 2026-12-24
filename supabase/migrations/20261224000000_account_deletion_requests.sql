-- Web "request account deletion" form (signed-out people, as Google Play requires).
--
-- The form used to insert into support_tickets directly. The only insert policy there is
-- "user_id = auth.uid()" for signed-in users, so every request from the form was refused, and the page
-- still said the request had been logged. This function is the way in: it accepts one request,
-- checks the contact detail, limits how many one network address can send, and files the ticket as the
-- service. Anyone (signed in or not) may call it; it returns nothing and reveals nothing about accounts.

CREATE OR REPLACE FUNCTION public.request_account_deletion(
  p_identifier text,
  p_role text DEFAULT 'homeowner',
  p_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ident text := left(btrim(COALESCE(p_identifier, '')), 320);
  digits text := regexp_replace(COALESCE(p_identifier, ''), '\D', '', 'g');
  is_email boolean := ident ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$';
  is_phone boolean := digits ~ '^(91)?[6-9][0-9]{9}$';
  clean_role text := CASE WHEN p_role IN ('homeowner', 'contractor', 'supplier') THEN p_role ELSE 'homeowner' END;
  ip text;
BEGIN
  IF NOT (is_email OR is_phone) THEN
    RAISE EXCEPTION 'Enter a 10-digit mobile number or an email address.' USING ERRCODE = '22023';
  END IF;

  ip := public.request_ip();
  IF NOT public.auth_rate_limit_hit('delreq:' || ip, 3600, 5) THEN
    RAISE EXCEPTION 'Too many requests. Please wait a while or email info@screww.in.' USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;

  INSERT INTO public.support_tickets (
    user_id, user_email, user_phone, subject, category, priority, status, message
  ) VALUES (
    auth.uid(),
    CASE WHEN is_email THEN ident END,
    CASE WHEN is_phone THEN right(digits, 10) END,
    'ACCOUNT_DELETION_REQUEST',
    'Account & Data Erasure (DPDP Act)',
    'High',
    'open',
    left(
      'Deletion request for: ' || ident || E'\nRole: ' || clean_role ||
      E'\nReason: ' || COALESCE(NULLIF(btrim(p_reason), ''), 'User requested permanent erasure via web form') ||
      E'\nVia: web form (identity not yet verified)',
      4000
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_account_deletion(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_account_deletion(text, text, text) TO anon, authenticated;
