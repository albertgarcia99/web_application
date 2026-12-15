-- Assertions for 0039_f017_clothing_order_email (feature 017).
-- Read-only: every SELECT must return true.

SELECT count(*) = 1 AS clothing_order_id_on_notifications_log
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'notifications_log' AND column_name = 'clothing_order_id';

SELECT pg_get_constraintdef(oid) LIKE '%clothing_order_id%' AND pg_get_constraintdef(oid) LIKE '%clothing_bill_id%'
  AS notification_subject_check_extended
FROM pg_constraint
WHERE conname = 'notifications_log_exactly_one_subject_check';

SELECT has_function_privilege('service_role', 'public.clothing_order_for_email(uuid)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.clothing_order_for_email(uuid)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.clothing_order_for_email(uuid)', 'EXECUTE')
  AS order_email_function_service_only;

SELECT count(*) = 0 AS existing_logs_have_one_subject
FROM public.notifications_log
WHERE num_nonnulls(booking_id, camp_registration_id, kids_enrolment_id, clothing_bill_id, clothing_order_id) <> 1;
