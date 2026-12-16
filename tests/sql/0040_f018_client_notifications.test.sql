-- Assertions for 0040_f018_client_notifications (feature 018).
-- Read-only: every SELECT must return true.

SELECT count(*) = 2 AS new_columns_exist
FROM information_schema.columns
WHERE table_schema = 'public'
  AND ((table_name = 'profiles' AND column_name = 'preferred_language')
    OR (table_name = 'clothing_rounds' AND column_name = 'notified_at'));

SELECT relrowsecurity AND NOT has_table_privilege('authenticated', 'public.client_email_deliveries', 'SELECT')
   AND NOT has_table_privilege('anon', 'public.client_email_deliveries', 'SELECT')
  AS deliveries_table_private
FROM pg_class WHERE oid = 'public.client_email_deliveries'::regclass;

-- Run right after applying: every account that existed then is marked as welcomed.
SELECT NOT EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE NOT EXISTS (SELECT 1 FROM public.client_email_deliveries d WHERE d.kind = 'welcome' AND d.recipient_id = p.id)
) AS existing_accounts_marked_welcomed;

SELECT bool_and(has_function_privilege('service_role', f, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', f, 'EXECUTE')
            AND NOT has_function_privilege('anon', f, 'EXECUTE'))
  AS service_only_functions
FROM unnest(ARRAY[
  'public.client_language(uuid)',
  'public.claim_client_email(text, uuid, uuid)',
  'public.release_client_email(text, uuid, uuid)',
  'public.mark_client_email_sent(text, uuid, uuid)',
  'public.activity_reminders_due(timestamptz)',
  'public.clothing_round_notice_preview(uuid)',
  'public.clothing_round_claim_notice(uuid)'
]) AS f;

SELECT has_function_privilege('authenticated', 'public.set_my_language(text)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.set_my_language(text)', 'EXECUTE')
  AS set_my_language_signed_in_only;

SELECT count(*) = 1 AS reminder_job_scheduled
FROM cron.job WHERE jobname = 'activity-reminders' AND schedule = '15 * * * *';
