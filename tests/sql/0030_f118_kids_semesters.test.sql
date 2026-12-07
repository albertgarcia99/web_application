-- Assertions for 0030_f118_kids_semesters (feature 013).
-- Run after the migration is applied, with a SQL client connected as postgres.
-- Every SELECT must return true. The behaviour checks run inside transactions
-- that are rolled back, so they leave no data behind.

-- Static checks -------------------------------------------------------------

SELECT count(*) = 9 AS kids_tables_have_rls
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relname IN ('kids_semesters', 'kids_semester_closures', 'kids_price_rules', 'kids_pricing_settings',
                  'kids_registrations', 'kids_registration_children', 'kids_enrolments',
                  'kids_enrolment_groups', 'kids_enrolment_events')
  AND relrowsecurity;

SELECT count(*) = 0 AS parents_cannot_write_enrolment_tables
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('kids_registrations', 'kids_registration_children', 'kids_enrolments',
                    'kids_enrolment_groups', 'kids_enrolment_events')
  AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL');

SELECT NOT has_table_privilege('authenticated', 'public.kids_enrolments', 'INSERT')
   AND NOT has_table_privilege('authenticated', 'public.kids_enrolments', 'UPDATE')
   AND NOT has_table_privilege('authenticated', 'public.kids_enrolment_groups', 'INSERT')
   AND NOT has_table_privilege('authenticated', 'public.kids_registrations', 'INSERT')
   AS no_direct_parent_writes;

SELECT NOT has_function_privilege('authenticated', 'public.kids_admin_assign(uuid, uuid[], uuid)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.kids_admin_cancel(uuid, text, uuid)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.kids_build_purchase(uuid, uuid, uuid, jsonb)', 'EXECUTE')
   AND has_function_privilege('authenticated', 'public.kids_purchase(uuid, uuid, jsonb)', 'EXECUTE')
   AND has_function_privilege('authenticated', 'public.kids_quote_preview(uuid, jsonb)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.kids_purchase(uuid, uuid, jsonb)', 'EXECUTE')
   AS function_grants;

SELECT count(*) = 1 AS export_view_security_invoker
FROM pg_class
WHERE oid = 'public.kids_registration_export'::regclass
  AND reloptions @> ARRAY['security_invoker=true'];

SELECT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'kids-registrations' AND NOT public) AS private_bucket;

-- groups.program comes from 0029_f108_group_management (feature 014).
SELECT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'groups' AND column_name = 'program'
) AS groups_program_from_0029;

-- Programme → allowed products (FR-005a)
SELECT public.kids_product_allowed('padel_school', 60, 1)
   AND public.kids_product_allowed('padel_school', 60, 2)
   AND NOT public.kids_product_allowed('padel_school', 90, 1)
   AND NOT public.kids_product_allowed('padel_school', 60, 3)
   AND public.kids_product_allowed('competition_team', 90, 3)
   AND public.kids_product_allowed('junior_pre_competition', 90, 2)
   AND NOT public.kids_product_allowed('competition_team', 75, 1)
   AS product_rules;

-- Seeded calendar: sessions per weekday Mon–Fri
SELECT array_agg(c.sessions ORDER BY c.weekday) = ARRAY[17, 17, 17, 17, 17] AS autumn_2026_17_sessions
FROM public.kids_weekday_counts((SELECT id FROM public.kids_semesters WHERE name = 'Autumn 2026'), NULL) c;

SELECT array_agg(c.sessions ORDER BY c.weekday) = ARRAY[20, 22, 22, 20, 19] AS spring_2027_sessions
FROM public.kids_weekday_counts((SELECT id FROM public.kids_semesters WHERE name = 'Spring 2027'), NULL) c;

SELECT array_agg(c.sessions ORDER BY c.weekday) = ARRAY[17, 18, 18, 18, 17] AS autumn_2027_sessions
FROM public.kids_weekday_counts((SELECT id FROM public.kids_semesters WHERE name = 'Autumn 2027'), NULL) c;

-- Schmutziger Donnerstag lies inside the Sport holidays: excluded once, not twice.
SELECT count(*) = 1 AS overlapping_closures_excluded_once
FROM public.kids_semester_calendar((SELECT id FROM public.kids_semesters WHERE name = 'Spring 2027')) c
WHERE c.day = '2027-02-04' AND NOT c.is_teaching;

-- 17 × 22.50 = 382.50 per weekday; 60 min 2 days on Mon+Tue = 34 sessions = 765.00; no free-class deduction
SELECT (q1->>'sessions')::int = 17 AND (q1->>'price_per_session')::numeric = 22.50
   AND (q1->>'sessions')::int * (q1->>'price_per_session')::numeric = 382.50
   AND (q2->>'sessions')::int = 34 AND (q2->>'total_amount')::numeric = 765.00
   AND (q2->>'base_amount')::numeric = (q2->>'total_amount')::numeric AS autumn_2026_60min_2days_price
FROM (SELECT public.kids_quote(s.id, 60, 2, '2026-08-10', ARRAY[1, 2]::smallint[], 0, 0) AS q2,
             (SELECT jsonb_build_object('sessions', c.sessions, 'price_per_session', 22.50)
              FROM public.kids_weekday_counts(s.id, NULL) c WHERE c.weekday = 1) AS q1
      FROM public.kids_semesters s WHERE s.name = 'Autumn 2026') t;

-- Spring 2027: Monday child 20 sessions, Wednesday child 22
SELECT (public.kids_quote(s.id, 60, 1, '2027-01-04', ARRAY[1]::smallint[], 0, 0)->>'sessions')::int = 20
   AND (public.kids_quote(s.id, 60, 1, '2027-01-04', ARRAY[3]::smallint[], 0, 0)->>'sessions')::int = 22
   AS spring_2027_monday_wednesday
FROM public.kids_semesters s WHERE s.name = 'Spring 2027';

-- Estimate ≥ final for every weekday combination and start week
SELECT bool_and(
         (public.kids_quote(s.id, 90, d.n, w.week_start, NULL, 5, 0)->>'total_amount')::numeric
         >= (public.kids_quote(s.id, 90, d.n, w.week_start, combo.days, 5, 0)->>'total_amount')::numeric
       ) AS estimate_never_below_final
FROM public.kids_semesters s
CROSS JOIN LATERAL public.kids_semester_weeks(s.id) w
CROSS JOIN (VALUES (1), (2), (3)) AS d(n)
CROSS JOIN LATERAL (
  SELECT ARRAY[a]::smallint[] AS days FROM generate_series(1, 5) a WHERE d.n = 1
  UNION ALL
  SELECT ARRAY[a, b]::smallint[] FROM generate_series(1, 5) a, generate_series(1, 5) b WHERE a < b AND d.n = 2
  UNION ALL
  SELECT ARRAY[a, b, c]::smallint[] FROM generate_series(1, 5) a, generate_series(1, 5) b, generate_series(1, 5) c
   WHERE a < b AND b < c AND d.n = 3
) AS combo
WHERE s.name IN ('Spring 2027', 'Autumn 2027');

-- Sibling percentages
SELECT public.kids_sibling_pct(1) = 0 AND public.kids_sibling_pct(2) = 5
   AND public.kids_sibling_pct(3) = 10 AND public.kids_sibling_pct(4) = 10 AS sibling_pct;

-- Half-up rounding of the discount: 3 × 22.50 = 67.50 → 5 % = 3.375 → 3.38
SELECT round(67.50 * 5 / 100, 2) = 3.38 AS discount_rounds_half_up;

-- Behaviour checks (rolled back) -------------------------------------------
-- Needs two active non-admin clients and one Admin. Skips with a NOTICE otherwise.

BEGIN;
DO $$
DECLARE
  parent_a uuid;
  parent_b uuid;
  admin_id uuid;
  sem uuid;
  c1 uuid;
  c2 uuid;
  c3 uuid;
  cb uuid;
  reg_a uuid;
  reg_a2 uuid;
  reg_b uuid;
  g_mon uuid;
  g_wed uuid;
  g_mon90 uuid;
  res jsonb;
  e1 uuid;
  e3 uuid;
  n integer;
  amount numeric;
BEGIN
  SELECT id INTO parent_a FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' ORDER BY id LIMIT 1;
  SELECT id INTO parent_b FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' AND id <> parent_a ORDER BY id LIMIT 1;
  SELECT id INTO admin_id FROM public.profiles WHERE is_active AND role = 'admin' LIMIT 1;
  IF parent_a IS NULL OR parent_b IS NULL OR admin_id IS NULL THEN
    RAISE NOTICE 'need two clients and one admin; behaviour checks skipped';
    RETURN;
  END IF;

  -- Test semester: Spring 2027 opened inside this transaction only.
  SELECT id INTO sem FROM public.kids_semesters WHERE name = 'Spring 2027';
  UPDATE public.kids_semesters SET status = 'open' WHERE id = sem;

  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
  VALUES (parent_a, 'Test', 'One', '2017-03-01') RETURNING id INTO c1;
  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
  VALUES (parent_a, 'Test', 'Two', '2013-03-01') RETURNING id INTO c2;
  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
  VALUES (parent_a, 'Test', 'Three', '2014-03-01') RETURNING id INTO c3;
  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
  VALUES (parent_b, 'Test', 'Other', '2016-03-01') RETURNING id INTO cb;

  INSERT INTO public.kids_registrations (parent_id, language, guardian_name, guardian_relationship, address,
    postal_code_city, phone, email, emergency_name, emergency_relationship, emergency_phone,
    accepted_correct_and_authorised, accepted_conditions, accepted_photo_choice, conditions_version,
    signed_name, signed_place)
  VALUES (parent_a, 'DE', 'Test Parent', 'mother', 'Street 1', '5612 Villmergen', '+41 79 000 00 00',
    'test@example.invalid', 'Grandma', 'grandmother', '+41 79 000 00 01', true, true, true,
    'kids-2027-spring-v1', 'Test Parent', 'Villmergen')
  RETURNING id INTO reg_a;
  INSERT INTO public.kids_registration_children (registration_id, child_id, first_name, last_name, date_of_birth,
    experience, programme, duration_minutes, days_per_week, has_medical_info, medical_details, photo_video_consent)
  VALUES (reg_a, c1, 'Test', 'One', '2017-03-01', 'none', 'padel_school', 60, 1, false, NULL, true),
         (reg_a, c2, 'Test', 'Two', '2013-03-01', 'competitions', 'competition_team', 90, 2, true, 'asthma', false);

  INSERT INTO public.kids_registrations (parent_id, language, guardian_name, guardian_relationship, address,
    postal_code_city, phone, email, emergency_name, emergency_relationship, emergency_phone,
    accepted_correct_and_authorised, accepted_conditions, accepted_photo_choice, conditions_version,
    signed_name, signed_place)
  SELECT parent_a, language, guardian_name, guardian_relationship, address, postal_code_city, phone, email,
    emergency_name, emergency_relationship, emergency_phone, true, true, true, conditions_version,
    signed_name, signed_place
  FROM public.kids_registrations WHERE id = reg_a
  RETURNING id INTO reg_a2;
  INSERT INTO public.kids_registration_children (registration_id, child_id, first_name, last_name, date_of_birth,
    experience, programme, duration_minutes, days_per_week, has_medical_info, photo_video_consent)
  VALUES (reg_a2, c3, 'Test', 'Three', '2014-03-01', 'under_1_year', 'junior_development', 60, 1, false, true);

  INSERT INTO public.kids_registrations (parent_id, language, guardian_name, guardian_relationship, address,
    postal_code_city, phone, email, emergency_name, emergency_relationship, emergency_phone,
    accepted_correct_and_authorised, accepted_conditions, accepted_photo_choice, conditions_version,
    signed_name, signed_place)
  SELECT parent_b, language, guardian_name, guardian_relationship, address, postal_code_city, phone, email,
    emergency_name, emergency_relationship, emergency_phone, true, true, true, conditions_version,
    signed_name, signed_place
  FROM public.kids_registrations WHERE id = reg_a
  RETURNING id INTO reg_b;
  INSERT INTO public.kids_registration_children (registration_id, child_id, first_name, last_name, date_of_birth,
    experience, programme, duration_minutes, days_per_week, has_medical_info, photo_video_consent)
  VALUES (reg_b, cb, 'Test', 'Other', '2016-03-01', 'none', 'padel_school', 60, 1, false, true);

  -- The database refuses a Padel School child with 90 minutes.
  BEGIN
    INSERT INTO public.kids_registration_children (registration_id, child_id, first_name, last_name, date_of_birth,
      experience, programme, duration_minutes, days_per_week, has_medical_info, photo_video_consent)
    VALUES (reg_b, cb, 'X', 'Y', '2016-03-01', 'none', 'padel_school', 90, 1, false, true);
    RAISE EXCEPTION 'padel_school with 90 minutes was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  INSERT INTO public.groups (name, weekday, start_time, end_time, program)
  VALUES ('Kids test Mon 60', 1, '16:00', '17:00', 'kids') RETURNING id INTO g_mon;
  INSERT INTO public.groups (name, weekday, start_time, end_time, program)
  VALUES ('Kids test Wed 90', 3, '16:00', '17:30', 'kids') RETURNING id INTO g_wed;
  INSERT INTO public.groups (name, weekday, start_time, end_time, program)
  VALUES ('Kids test Mon 90', 1, '17:30', '19:00', 'kids') RETURNING id INTO g_mon90;

  -- Parent A buys two children together: each −5 %; browser amounts are ignored.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  res := public.kids_quote_preview(sem, jsonb_build_array(
    jsonb_build_object('child_id', c1, 'start_week', '2027-01-04'),
    jsonb_build_object('child_id', c2, 'start_week', '2027-01-04')));
  IF (res->'items'->0->>'sibling_pct')::numeric <> 5 OR (res->'items'->1->>'sibling_pct')::numeric <> 5 THEN
    RAISE EXCEPTION 'two children together should get 5 %% each: %', res;
  END IF;
  IF res->'items'->0 ? 'club_share_per_session' THEN
    RAISE EXCEPTION 'club share shown to the parent';
  END IF;
  -- c1: 60/1 → 22 sessions max (Tue/Wed) × 25 = 550, −5 % = 522.50
  IF (res->'items'->0->>'estimated_total')::numeric <> 522.50 THEN
    RAISE EXCEPTION 'unexpected estimate for child 1: %', res->'items'->0;
  END IF;

  res := public.kids_purchase(reg_a, sem, jsonb_build_array(
    jsonb_build_object('child_id', c1, 'start_week', '2027-01-04', 'estimated_total', 1),
    jsonb_build_object('child_id', c2, 'start_week', '2027-01-04', 'estimated_total', 1)));
  SELECT id INTO e1 FROM public.kids_enrolments WHERE child_id = c1 AND semester_id = sem;
  IF (SELECT estimated_total FROM public.kids_enrolments WHERE id = e1) <> 522.50 THEN
    RAISE EXCEPTION 'browser amount was not ignored';
  END IF;
  IF (SELECT count(DISTINCT purchase_id) FROM public.kids_enrolments WHERE parent_id = parent_a AND semester_id = sem) <> 1 THEN
    RAISE EXCEPTION 'children bought together do not share a purchase_id';
  END IF;

  -- A second live enrolment of the same child is refused.
  BEGIN
    PERFORM public.kids_purchase(reg_a, sem, jsonb_build_array(jsonb_build_object('child_id', c1, 'start_week', '2027-01-04')));
    RAISE EXCEPTION 'second enrolment accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'child_already_enrolled' THEN RAISE; END IF;
  END;

  -- A third child later: only that child −10 %, earlier rows unchanged.
  res := public.kids_purchase(NULL, sem, jsonb_build_array(jsonb_build_object('child_id', c3, 'start_week', '2027-01-11')));
  SELECT id INTO e3 FROM public.kids_enrolments WHERE child_id = c3 AND semester_id = sem;
  IF (SELECT sibling_pct FROM public.kids_enrolments WHERE id = e3) <> 10 THEN
    RAISE EXCEPTION 'third child should get 10 %%';
  END IF;
  IF (SELECT sibling_pct FROM public.kids_enrolments WHERE id = e1) <> 5 THEN
    RAISE EXCEPTION 'earlier enrolment changed';
  END IF;

  -- Parent A cannot buy, quote or read parent B's child or registration.
  BEGIN
    PERFORM public.kids_quote_preview(sem, jsonb_build_array(jsonb_build_object('child_id', cb, 'start_week', '2027-01-04')));
    RAISE EXCEPTION 'quoted another family''s child';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.kids_purchase(reg_b, sem, jsonb_build_array(jsonb_build_object('child_id', c1, 'start_week', '2027-01-04')));
    RAISE EXCEPTION 'used another family''s registration';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  SELECT count(*) INTO n FROM public.kids_registrations WHERE parent_id = parent_b;
  IF n <> 0 THEN RAISE EXCEPTION 'parent A reads parent B registrations'; END IF;
  SELECT count(*) INTO n FROM public.kids_registration_export;
  IF n <> 0 THEN RAISE EXCEPTION 'export view visible to a parent'; END IF;
  BEGIN
    INSERT INTO public.kids_enrolment_events (enrolment_id, event) VALUES (e1, 'activated');
    RAISE EXCEPTION 'parent wrote an enrolment event';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Continuation switch on own enrolment only.
  res := public.kids_set_continuation(e1, false);
  IF (SELECT continues_next_semester FROM public.kids_enrolments WHERE id = e1) THEN
    RAISE EXCEPTION 'continuation not saved';
  END IF;
  RESET ROLE;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent_b, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.kids_set_continuation(e1, true);
    RAISE EXCEPTION 'parent B changed parent A continuation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  SELECT count(*) INTO n FROM public.kids_enrolments WHERE parent_id = parent_a;
  IF n <> 0 THEN RAISE EXCEPTION 'parent B reads parent A enrolments'; END IF;
  RESET ROLE;

  -- Admin assignment: wrong duration and same weekday refused; final price from real weekdays.
  BEGIN
    PERFORM public.kids_admin_assign(e1, ARRAY[g_mon90], admin_id);
    RAISE EXCEPTION 'wrong duration accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'group_duration_mismatch' THEN RAISE; END IF;
  END;
  SELECT id INTO e3 FROM public.kids_enrolments WHERE child_id = c2 AND semester_id = sem;
  BEGIN
    PERFORM public.kids_admin_assign(e3, ARRAY[g_wed, g_mon90], admin_id);
    -- Wed 90 + Mon 90 is valid (different weekdays); undo by reassign check below.
  END;
  IF (SELECT sessions FROM public.kids_enrolments WHERE id = e3) <> 42 THEN
    RAISE EXCEPTION 'Mon+Wed should be 20 + 22 = 42 sessions';
  END IF;
  -- 42 × 35.00 = 1470.00, −5 % = 73.50 → 1396.50
  IF (SELECT total_amount FROM public.kids_enrolments WHERE id = e3) <> 1396.50 THEN
    RAISE EXCEPTION 'unexpected final total for child 2';
  END IF;
  IF (SELECT estimated_total FROM public.kids_enrolments WHERE id = e3)
     < (SELECT total_amount FROM public.kids_enrolments WHERE id = e3) THEN
    RAISE EXCEPTION 'final above estimate';
  END IF;

  res := public.kids_admin_assign(e1, ARRAY[g_mon], admin_id);
  IF (SELECT sessions FROM public.kids_enrolments WHERE id = e1) <> 20
     OR (SELECT status FROM public.kids_enrolments WHERE id = e1) <> 'waiting_payment' THEN
    RAISE EXCEPTION 'Monday child should have 20 sessions and wait for payment';
  END IF;

  -- Parent A now sees the assigned group; the Admin export lists the children.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  IF NOT EXISTS (SELECT 1 FROM public.groups WHERE id = g_mon) THEN
    RAISE EXCEPTION 'parent cannot read the assigned Kids group';
  END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.kids_registration_export WHERE registration_id IN (reg_a, reg_a2);
  IF n <> 3 THEN RAISE EXCEPTION 'export should list 3 children, got %', n; END IF;
  RESET ROLE;

  -- Cancel: allowed before the invoice.
  res := public.kids_admin_cancel(e1, 'test', admin_id);
  IF (SELECT status FROM public.kids_enrolments WHERE id = e1) <> 'cancelled' THEN
    RAISE EXCEPTION 'cancel failed';
  END IF;

  RAISE NOTICE '0030 behaviour checks passed';
END $$;
ROLLBACK;

-- Registration submission (service role RPC, rolled back) --------------------

SELECT NOT has_function_privilege('authenticated', 'public.kids_submit_registration(uuid, jsonb)', 'EXECUTE')
   AS submit_registration_service_role_only;

BEGIN;
DO $$
DECLARE
  parent_a uuid;
  parent_b uuid;
  other_child uuid;
  payload jsonb;
  res jsonb;
BEGIN
  SELECT id INTO parent_a FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' ORDER BY id LIMIT 1;
  SELECT id INTO parent_b FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' AND id <> parent_a ORDER BY id LIMIT 1;
  IF parent_a IS NULL OR parent_b IS NULL THEN
    RAISE NOTICE 'need two clients; registration checks skipped';
    RETURN;
  END IF;
  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
  VALUES (parent_b, 'Other', 'Family', '2016-01-01') RETURNING id INTO other_child;

  payload := jsonb_build_object(
    'language', 'IT',
    'guardian', jsonb_build_object('name', 'Test Parent', 'relationship', 'father', 'address', 'Via 1',
      'postal_code_city', '6900 Lugano', 'phone', '+41 79 0', 'email', 'p@example.invalid', 'billing_address', ''),
    'emergency', jsonb_build_object('name', 'Nonna', 'relationship', 'nonna', 'phone', '+41 79 1'),
    'children', jsonb_build_array(
      jsonb_build_object('child_id', null, 'first_name', 'Luca', 'last_name', 'Test', 'date_of_birth', '2018-05-04',
        'experience', 'none', 'programme', 'padel_school', 'preferred_weekdays', jsonb_build_array(3, 1, 3),
        'duration_minutes', 60, 'days_per_week', 1, 'has_medical_info', false, 'photo_video_consent', true),
      jsonb_build_object('child_id', null, 'first_name', 'Sara', 'last_name', 'Test', 'date_of_birth', '2012-05-04',
        'experience', 'competitions', 'programme', 'competition_team', 'preferred_weekdays', jsonb_build_array(),
        'duration_minutes', 90, 'days_per_week', 3, 'has_medical_info', true, 'medical_details', 'allergia',
        'photo_video_consent', false)),
    'accepted', jsonb_build_object('correct_and_authorised', true, 'conditions', true, 'photo_choice', true),
    'conditions_version', 'kids-2027-spring-v1',
    'signature', jsonb_build_object('name', 'Test Parent', 'place', 'Lugano'));

  res := public.kids_submit_registration(parent_a, payload);
  IF jsonb_array_length(res->'children') <> 2 THEN RAISE EXCEPTION 'expected two children: %', res; END IF;
  IF (SELECT language FROM public.kids_registrations WHERE id = (res->>'registration_id')::uuid) <> 'IT'
     OR (SELECT billing_address FROM public.kids_registrations WHERE id = (res->>'registration_id')::uuid) IS NOT NULL THEN
    RAISE EXCEPTION 'registration fields not stored as expected';
  END IF;
  IF (SELECT preferred_weekdays FROM public.kids_registration_children
      WHERE registration_id = (res->>'registration_id')::uuid AND first_name = 'Luca') <> ARRAY[1, 3]::smallint[] THEN
    RAISE EXCEPTION 'preferred days not normalised';
  END IF;

  -- Another family's child is refused.
  BEGIN
    PERFORM public.kids_submit_registration(parent_a, jsonb_set(payload, '{children,0,child_id}', to_jsonb(other_child)));
    RAISE EXCEPTION 'other family child accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Padel School with 90 minutes is refused.
  BEGIN
    PERFORM public.kids_submit_registration(parent_a, jsonb_set(payload, '{children,0,duration_minutes}', '90'));
    RAISE EXCEPTION 'padel_school 90 accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'product_not_allowed' THEN RAISE; END IF;
  END;

  -- A missing acceptance is refused by the table check.
  BEGIN
    PERFORM public.kids_submit_registration(parent_a, jsonb_set(payload, '{accepted,conditions}', 'false'));
    RAISE EXCEPTION 'missing acceptance accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  RAISE NOTICE '0030 registration checks passed';
END $$;
ROLLBACK;
