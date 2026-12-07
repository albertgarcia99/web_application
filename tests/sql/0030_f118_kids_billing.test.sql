-- Assertions for 0030_f118_kids_billing (feature 013).
-- Run after the migration is applied, with a SQL client connected as postgres.
-- Every SELECT must return true. The behaviour checks run inside a transaction
-- that is rolled back, so they leave no data behind.

-- Static checks -------------------------------------------------------------

SELECT count(*) = 4 AS kids_enrolment_id_on_billing_tables
FROM information_schema.columns
WHERE table_schema = 'public' AND column_name = 'kids_enrolment_id'
  AND table_name IN ('billing_documents', 'billing_operations', 'billing_events', 'notifications_log');

SELECT pg_get_constraintdef(oid) LIKE '%kids_enrolment_id%' AS documents_subject_check_has_kids
FROM pg_constraint WHERE conname = 'billing_documents_exactly_one_subject_check';

SELECT pg_get_constraintdef(oid) LIKE '%membership_invoice_issue%'
   AND pg_get_constraintdef(oid) LIKE '%camp_invoice_cancel%'
   AND pg_get_constraintdef(oid) LIKE '%kids_invoice_issue%'
   AND pg_get_constraintdef(oid) LIKE '%kids_late_fee_issue%'
   AS operation_kinds_kept_and_extended
FROM pg_constraint WHERE conname = 'billing_operations_kind_check';

SELECT count(*) = 0 AS existing_documents_have_one_subject
FROM public.billing_documents
WHERE num_nonnulls(booking_id, camp_registration_id, membership_period_intent_id, kids_enrolment_id) <> 1;

SELECT NOT has_function_privilege('authenticated', 'public.activate_kids_enrolment(uuid, timestamptz)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.kids_collection_due(timestamptz)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.kids_claim_reminder(uuid)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.kids_mark_invoice_issued(uuid, uuid)', 'EXECUTE')
   AND has_function_privilege('service_role', 'public.kids_mark_late_fee(uuid, uuid, numeric)', 'EXECUTE')
   AS service_role_only;

SELECT count(*) = 1 AS one_daily_job
FROM cron.job WHERE jobname = 'kids-collection-run';

-- Behaviour ------------------------------------------------------------------
-- Needs two active non-admin clients and one Admin. Skips with a NOTICE otherwise.

BEGIN;
DO $$
DECLARE
  parent_a uuid;
  parent_b uuid;
  admin_id uuid;
  sem uuid;
  c1 uuid;
  reg_a uuid;
  g_mon uuid;
  e1 uuid;
  inv uuid;
  fee uuid;
  res jsonb;
  n integer;
  issued timestamptz;
BEGIN
  SELECT id INTO parent_a FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' ORDER BY id LIMIT 1;
  SELECT id INTO parent_b FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' AND id <> parent_a ORDER BY id LIMIT 1;
  SELECT id INTO admin_id FROM public.profiles WHERE is_active AND role = 'admin' LIMIT 1;
  IF parent_a IS NULL OR parent_b IS NULL OR admin_id IS NULL THEN
    RAISE NOTICE 'need two clients and one admin; behaviour checks skipped';
    RETURN;
  END IF;

  SELECT id INTO sem FROM public.kids_semesters WHERE name = 'Spring 2027';
  UPDATE public.kids_semesters SET status = 'open' WHERE id = sem;

  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
  VALUES (parent_a, 'Test', 'Billing', '2017-03-01') RETURNING id INTO c1;
  INSERT INTO public.kids_registrations (parent_id, language, guardian_name, guardian_relationship, address,
    postal_code_city, phone, email, emergency_name, emergency_relationship, emergency_phone,
    accepted_correct_and_authorised, accepted_conditions, accepted_photo_choice, conditions_version,
    signed_name, signed_place)
  VALUES (parent_a, 'DE', 'Test Parent', 'mother', 'Street 1', '5612 Villmergen', '+41 79 000 00 00',
    'test@example.invalid', 'Grandma', 'grandmother', '+41 79 000 00 01', true, true, true,
    'kids-2027-spring-v1', 'Test Parent', 'Villmergen')
  RETURNING id INTO reg_a;
  INSERT INTO public.kids_registration_children (registration_id, child_id, first_name, last_name, date_of_birth,
    experience, programme, duration_minutes, days_per_week, has_medical_info, photo_video_consent)
  VALUES (reg_a, c1, 'Test', 'Billing', '2017-03-01', 'none', 'padel_school', 60, 1, false, true);
  INSERT INTO public.groups (name, weekday, start_time, end_time, program)
  VALUES ('Kids test Mon 60', 1, '16:00', '17:00', 'kids') RETURNING id INTO g_mon;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  PERFORM public.kids_purchase(reg_a, sem, jsonb_build_array(
    jsonb_build_object('child_id', c1, 'start_week', '2027-01-04')));
  RESET ROLE;
  SELECT id INTO e1 FROM public.kids_enrolments WHERE child_id = c1 AND semester_id = sem;
  PERFORM public.kids_admin_assign(e1, ARRAY[g_mon], admin_id);
  IF NOT EXISTS (SELECT 1 FROM public.kids_collection_due(now()) d WHERE d.enrolment_id = e1 AND d.action = 'invoice') THEN
    RAISE EXCEPTION 'missing invoice not listed after assignment';
  END IF;

  -- A document with two subjects is refused.
  BEGIN
    INSERT INTO public.billing_documents (camp_registration_id, kids_enrolment_id, external_id, api_reference, total)
    VALUES (gen_random_uuid(), e1, 'test-two-subjects', 'test-two-subjects', 1);
    RAISE EXCEPTION 'document with two subjects was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  INSERT INTO public.billing_documents (kids_enrolment_id, external_id, api_reference, total)
  VALUES (e1, 'test-kids-inv', 'agc:kids-enrolment:' || e1, 500) RETURNING id INTO inv;

  -- Semester invoice recorded once.
  IF NOT public.kids_mark_invoice_issued(e1, inv) OR NOT public.kids_mark_invoice_issued(e1, inv) THEN
    RAISE EXCEPTION 'mark invoice issued is not idempotent';
  END IF;
  SELECT count(*) INTO n FROM public.kids_enrolment_events WHERE enrolment_id = e1 AND event = 'invoice_issued';
  IF n <> 1 THEN RAISE EXCEPTION 'expected one invoice_issued event, got %', n; END IF;
  SELECT invoice_issued_at INTO issued FROM public.kids_enrolments WHERE id = e1;

  -- Due list: day 19 nothing, day 20 reminder, day 30 late fee only.
  SELECT count(*) INTO n FROM public.kids_collection_due(issued + interval '19 days') d WHERE d.enrolment_id = e1;
  IF n <> 0 THEN RAISE EXCEPTION 'something due on day 19'; END IF;
  SELECT count(*) INTO n FROM public.kids_collection_due(issued + interval '20 days') d
   WHERE d.enrolment_id = e1 AND d.action = 'reminder';
  IF n <> 1 THEN RAISE EXCEPTION 'reminder not due on day 20'; END IF;
  SELECT count(*) INTO n FROM public.kids_collection_due(issued + interval '30 days') d WHERE d.enrolment_id = e1;
  IF n <> 1 OR NOT EXISTS (SELECT 1 FROM public.kids_collection_due(issued + interval '30 days') d
                           WHERE d.enrolment_id = e1 AND d.action = 'late_fee') THEN
    RAISE EXCEPTION 'day 30 should give only the late fee';
  END IF;

  -- Reminder claimed once; released after a failed email; claimed again.
  IF NOT public.kids_claim_reminder(e1) THEN RAISE EXCEPTION 'first claim failed'; END IF;
  IF public.kids_claim_reminder(e1) THEN RAISE EXCEPTION 'second claim succeeded'; END IF;
  PERFORM public.kids_release_reminder(e1);
  SELECT count(*) INTO n FROM public.kids_enrolment_events WHERE enrolment_id = e1 AND event = 'reminder_sent';
  IF n <> 0 THEN RAISE EXCEPTION 'release left a reminder event'; END IF;
  IF NOT public.kids_claim_reminder(e1) THEN RAISE EXCEPTION 'claim after release failed'; END IF;
  SELECT count(*) INTO n FROM public.kids_collection_due(issued + interval '25 days') d WHERE d.enrolment_id = e1;
  IF n <> 0 THEN RAISE EXCEPTION 'reminder due twice'; END IF;

  -- Late fee: recorded once, the semester invoice cannot be used for it.
  BEGIN
    PERFORM public.kids_mark_late_fee(e1, inv, 50);
    RAISE EXCEPTION 'semester invoice accepted as late fee';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'document_not_for_enrolment' THEN RAISE; END IF;
  END;
  INSERT INTO public.billing_documents (kids_enrolment_id, external_id, api_reference, total)
  VALUES (e1, 'test-kids-fee', 'agc:kids-enrolment:' || e1 || ':late-fee', 50) RETURNING id INTO fee;
  IF NOT public.kids_mark_late_fee(e1, fee, 50) OR NOT public.kids_mark_late_fee(e1, fee, 50) THEN
    RAISE EXCEPTION 'mark late fee is not idempotent';
  END IF;
  SELECT count(*) INTO n FROM public.kids_collection_due(issued + interval '40 days') d WHERE d.enrolment_id = e1;
  IF n <> 0 THEN RAISE EXCEPTION 'late fee due twice'; END IF;

  -- Parent A sees both invoices; parent B sees none.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.billing_documents WHERE kids_enrolment_id = e1;
  IF n <> 2 THEN RAISE EXCEPTION 'owner sees % kids invoices, expected 2', n; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent_b, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO n FROM public.billing_documents WHERE kids_enrolment_id = e1;
  IF n <> 0 THEN RAISE EXCEPTION 'other parent sees kids invoices'; END IF;
  RESET ROLE;

  -- Activation: unpaid no; paid late fee no; paid semester invoice yes, once.
  res := public.activate_kids_enrolment(inv);
  IF (res->>'activated')::boolean OR res->>'reason' <> 'not_paid' THEN RAISE EXCEPTION 'unpaid activated: %', res; END IF;
  UPDATE public.billing_documents SET status = 'paid' WHERE id = fee;
  res := public.activate_kids_enrolment(fee);
  IF (res->>'activated')::boolean THEN RAISE EXCEPTION 'late fee activated the enrolment'; END IF;
  UPDATE public.billing_documents SET status = 'paid' WHERE id = inv;
  IF NOT EXISTS (SELECT 1 FROM public.kids_collection_due(now()) d WHERE d.enrolment_id = e1 AND d.action = 'activate') THEN
    RAISE EXCEPTION 'paid invoice not listed for activation';
  END IF;
  res := public.activate_kids_enrolment(inv);
  IF NOT (res->>'activated')::boolean THEN RAISE EXCEPTION 'paid invoice did not activate: %', res; END IF;
  res := public.activate_kids_enrolment(inv);
  IF (res->>'activated')::boolean THEN RAISE EXCEPTION 'activated twice'; END IF;
  SELECT count(*) INTO n FROM public.kids_enrolment_events WHERE enrolment_id = e1 AND event = 'activated';
  IF n <> 1 OR (SELECT status FROM public.kids_enrolments WHERE id = e1) <> 'active' THEN
    RAISE EXCEPTION 'enrolment not active once';
  END IF;
  SELECT count(*) INTO n FROM public.kids_collection_due(issued + interval '40 days') d WHERE d.enrolment_id = e1;
  IF n <> 0 THEN RAISE EXCEPTION 'paid enrolment still due'; END IF;

  RAISE NOTICE '0030 behaviour checks passed';
END $$;
ROLLBACK;
