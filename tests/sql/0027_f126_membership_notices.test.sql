-- Static assertions for 0027_f126_membership_notices.
-- Run after the migration is applied by whoever administers Supabase.
-- This file does not apply the migration. Every SELECT must return true.

SELECT
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.membership_notice_settings'::regclass) AS settings_rls,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.membership_invoice_notices'::regclass) AS notices_rls,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.membership_unpaid_digests'::regclass) AS digests_rls;

-- No authenticated INSERT / UPDATE / DELETE policy: writes are service role only.
SELECT count(*) = 0 AS no_authenticated_writes
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('membership_notice_settings', 'membership_invoice_notices', 'membership_unpaid_digests')
  AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL');

-- Every read policy is the Admin check.
SELECT bool_and(qual LIKE '%is_admin()%') AS admin_only_reads
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('membership_notice_settings', 'membership_invoice_notices', 'membership_unpaid_digests')
  AND cmd = 'SELECT';

-- Authenticated has SELECT only.
SELECT NOT has_table_privilege('authenticated', 'public.membership_invoice_notices', 'INSERT')
   AND NOT has_table_privilege('authenticated', 'public.membership_unpaid_digests', 'INSERT')
   AND NOT has_table_privilege('authenticated', 'public.membership_notice_settings', 'UPDATE') AS authenticated_cannot_write;

-- Once-only keys (FR-035).
SELECT count(*) = 1 AS notice_unique_key
FROM pg_constraint
WHERE conrelid = 'public.membership_invoice_notices'::regclass
  AND contype = 'u'
  AND pg_get_constraintdef(oid) = 'UNIQUE (intent_id, kind)';

SELECT count(*) = 1 AS digest_unique_key
FROM pg_constraint
WHERE conrelid = 'public.membership_unpaid_digests'::regclass
  AND contype = 'u'
  AND pg_get_constraintdef(oid) = 'UNIQUE (period_key, admin_id)';

-- Exactly one cutoff row.
SELECT count(*) = 1 AS one_settings_row FROM public.membership_notice_settings;

-- Money is numeric.
SELECT data_type = 'numeric' AS open_total_numeric
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'membership_unpaid_digests' AND column_name = 'open_total';

-- A second notice for the same claim and kind is rejected (run inside a rolled-back transaction).
BEGIN;
DO $$
DECLARE
  some_intent uuid;
BEGIN
  SELECT id INTO some_intent FROM public.membership_period_intents LIMIT 1;
  IF some_intent IS NULL THEN
    RAISE NOTICE 'no membership_period_intents row; duplicate check skipped';
    RETURN;
  END IF;
  INSERT INTO public.membership_invoice_notices (intent_id, kind, status, sent_at)
  VALUES (some_intent, 'reminder', 'sent', now());
  BEGIN
    INSERT INTO public.membership_invoice_notices (intent_id, kind, status, sent_at)
    VALUES (some_intent, 'reminder', 'sent', now());
    RAISE EXCEPTION 'duplicate reminder was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END $$;
ROLLBACK;
