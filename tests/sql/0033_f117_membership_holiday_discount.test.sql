-- Assertions for 0033_f117_membership_holiday_discount (feature 015).
-- Run after the migration is applied, with a SQL client connected as postgres.
-- Every SELECT must return true. The behaviour checks run inside one
-- transaction that is rolled back, so they leave no data behind.

-- Static checks -------------------------------------------------------------

SELECT relrowsecurity AS no_class_days_rls
FROM pg_class WHERE oid = 'public.adult_no_class_days'::regclass;

SELECT count(*) = 4 AS no_class_days_admin_policies
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'adult_no_class_days'
  AND roles = '{authenticated}'
  AND coalesce(qual, with_check) LIKE '%is_admin()%';

SELECT count(*) = 0 AS no_class_days_no_anon_policy
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'adult_no_class_days'
  AND 'anon' = ANY (roles);

SELECT count(*) = 1 AS no_class_days_lock_trigger
FROM pg_trigger
WHERE tgrelid = 'public.adult_no_class_days'::regclass
  AND tgname = 'trg_guard_adult_no_class_day';

SELECT count(*) = 11 AS seed_2027_rows
FROM public.adult_no_class_days
WHERE starts_on IN (
  date '2027-01-01', date '2027-01-02', date '2027-03-26', date '2027-03-29', date '2027-05-06',
  date '2027-05-17', date '2027-08-01', date '2027-12-24', date '2027-12-25', date '2027-12-26',
  date '2027-12-31'
);

SELECT NOT EXISTS (
  SELECT 1 FROM public.adult_no_class_days
  WHERE starts_on IN (date '2027-05-27', date '2027-08-15', date '2027-11-01')
) AS seed_keeps_local_catholic_holidays_open;

SELECT count(*) = 5 AS charge_breakdown_columns
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'membership_charge_intents'
  AND (column_name, data_type) IN (
    ('full_amount', 'numeric'),
    ('discount_amount', 'numeric'),
    ('sessions_in_month', 'smallint'),
    ('missed_sessions', 'smallint'),
    ('missed_dates', 'ARRAY')
  );

SELECT count(*) = 1 AS charge_discount_check
FROM pg_constraint
WHERE conrelid = 'public.membership_charge_intents'::regclass
  AND conname = 'membership_charge_intents_discount_check';

SELECT NOT has_function_privilege('authenticated', 'public.membership_month_quote(uuid, date)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.membership_month_quote(uuid, date)', 'EXECUTE')
   AND has_function_privilege('service_role', 'public.membership_month_quote(uuid, date)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.create_membership_charges(date)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.ensure_started_month_charge(uuid, date)', 'EXECUTE')
   AS function_grants;

-- Behaviour checks (rolled back) -------------------------------------------
-- Creates two test adult Groups (Friday, Monday) and a Wednesday one, with one
-- Membership each, with triggers off for the setup only. Uses an existing
-- active profile. Skips with a NOTICE if there is none.

BEGIN;
DO $$
DECLARE
  client uuid;
  loc uuid;
  g_fri uuid := gen_random_uuid();
  g_mon uuid := gen_random_uuid();
  g_wed uuid := gen_random_uuid();
  m_fri uuid := gen_random_uuid();
  m_mon uuid := gen_random_uuid();
  m_wed uuid := gen_random_uuid();
  q record;
  c record;
  n integer;
  raised boolean;
BEGIN
  SELECT id INTO client FROM public.profiles WHERE is_active LIMIT 1;
  SELECT id INTO loc FROM public.locations ORDER BY created_at LIMIT 1;
  IF client IS NULL OR loc IS NULL THEN
    RAISE NOTICE 'missing profile or location; behaviour checks skipped';
    RETURN;
  END IF;

  -- Setup with triggers off (this transaction only).
  SET LOCAL session_replication_role = replica;
  INSERT INTO public.groups (id, name, program, location_id, weekday, start_time, end_time, capacity, label, is_active)
  VALUES
    (g_fri, 'test-015 fri', 'adults', loc, 5, time '05:00', time '05:30', NULL, 'test-015', true),
    (g_mon, 'test-015 mon', 'adults', loc, 1, time '05:00', time '05:30', NULL, 'test-015', true),
    (g_wed, 'test-015 wed', 'adults', loc, 3, time '05:00', time '05:30', NULL, 'test-015', true);
  INSERT INTO public.memberships (id, user_id, group_id, status, monthly_price_amount, origin)
  VALUES
    (m_fri, client, g_fri, 'active', 100.00, 'manual'),
    (m_mon, client, g_mon, 'active', 100.00, 'manual'),
    (m_wed, client, g_wed, 'active', 100.00, 'manual');
  -- A December 2026 day, normally locked, to prove December is never discounted.
  INSERT INTO public.adult_no_class_days (starts_on, ends_on, reason, note)
  VALUES (date '2026-12-04', date '2026-12-04', 'other', 'test-015');
  -- Every Wednesday of February 2027 closed.
  INSERT INTO public.adult_no_class_days (starts_on, ends_on, reason, note)
  VALUES (date '2027-02-01', date '2027-02-28', 'academy_holiday', 'test-015');
  SET LOCAL session_replication_role = origin;

  -- Quote: Friday Group, January 2027 (five Fridays, 1 January closed).
  SELECT * INTO q FROM public.membership_month_quote(m_fri, date '2027-01-01');
  IF q.full_amount <> 100 OR q.sessions_in_month <> 5 OR q.missed_sessions <> 1
     OR q.missed_dates <> ARRAY[date '2027-01-01'] OR q.discount_amount <> 20 OR q.amount <> 80 THEN
    RAISE EXCEPTION 'friday january quote wrong: %', q;
  END IF;

  -- Monday Group, January 2027: no closed Monday.
  SELECT * INTO q FROM public.membership_month_quote(m_mon, date '2027-01-15');
  IF q.missed_sessions <> 0 OR q.discount_amount <> 0 OR q.amount <> 100 OR q.sessions_in_month <> 4 THEN
    RAISE EXCEPTION 'monday january quote wrong: %', q;
  END IF;

  -- December 2026 is before the start: never discounted.
  SELECT * INTO q FROM public.membership_month_quote(m_fri, date '2026-12-01');
  IF q.missed_sessions <> 0 OR q.amount <> 100 THEN
    RAISE EXCEPTION 'december 2026 was discounted: %', q;
  END IF;

  -- Whole month closed: amount 0.
  SELECT * INTO q FROM public.membership_month_quote(m_wed, date '2027-02-01');
  IF q.missed_sessions <> 4 OR q.sessions_in_month <> 4 OR q.amount <> 0 OR q.discount_amount <> 100 THEN
    RAISE EXCEPTION 'closed february quote wrong: %', q;
  END IF;

  -- Rounding to CHF 0.05.
  UPDATE public.memberships SET monthly_price_amount = 110.00 WHERE id = m_fri;
  SELECT * INTO q FROM public.membership_month_quote(m_fri, date '2027-01-01');
  IF q.discount_amount <> 22.00 OR q.amount <> 88.00 THEN
    RAISE EXCEPTION 'rounding 110/5 wrong: %', q;
  END IF;
  UPDATE public.memberships SET monthly_price_amount = 99.95 WHERE id = m_fri;
  SELECT * INTO q FROM public.membership_month_quote(m_fri, date '2027-03-01');
  IF q.sessions_in_month <> 4 OR q.missed_sessions <> 1 OR q.discount_amount <> 25.00 OR q.amount <> 74.95 THEN
    RAISE EXCEPTION 'rounding 99.95/4 wrong: %', q;
  END IF;
  UPDATE public.memberships SET monthly_price_amount = 100.00 WHERE id = m_fri;

  -- The February job, run first: the closed Wednesday Membership gets no charge.
  PERFORM public.create_membership_charges(date '2027-02-01');
  IF EXISTS (SELECT 1 FROM public.membership_charge_intents WHERE membership_id = m_wed) THEN
    RAISE EXCEPTION 'fully closed month was charged';
  END IF;
  DELETE FROM public.membership_charge_intents WHERE membership_id IN (m_fri, m_mon);

  -- The January job: discounted Friday, full Monday, twice gives the same rows.
  PERFORM public.create_membership_charges(date '2027-01-01');
  PERFORM public.create_membership_charges(date '2027-01-01');
  SELECT count(*) INTO n FROM public.membership_charge_intents
   WHERE membership_id IN (m_fri, m_mon) AND period_key = '2027-01';
  IF n <> 2 THEN RAISE EXCEPTION 'expected 2 january charges, got %', n; END IF;

  SELECT * INTO c FROM public.membership_charge_intents WHERE membership_id = m_fri AND period_key = '2027-01';
  IF c.kind <> 'month' OR c.amount <> 80 OR c.full_amount <> 100 OR c.discount_amount <> 20
     OR c.sessions_in_month <> 5 OR c.missed_sessions <> 1 OR c.missed_dates <> ARRAY[date '2027-01-01'] THEN
    RAISE EXCEPTION 'friday january charge wrong: %', row_to_json(c);
  END IF;

  SELECT * INTO c FROM public.membership_charge_intents WHERE membership_id = m_mon AND period_key = '2027-01';
  IF c.amount <> 100 OR c.full_amount <> 100 OR c.discount_amount <> 0 OR c.missed_sessions <> 0 THEN
    RAISE EXCEPTION 'monday january charge wrong: %', row_to_json(c);
  END IF;

  -- The 10 % fee uses the discounted amount (Friday January unpaid on 1 February).
  DELETE FROM public.membership_charge_intents WHERE membership_id = m_wed;
  PERFORM public.create_membership_charges(date '2027-02-01');
  SELECT * INTO c FROM public.membership_charge_intents WHERE membership_id = m_fri AND kind = 'cancel_fee';
  IF c.amount IS DISTINCT FROM 8.00 THEN
    RAISE EXCEPTION 'fee not on discounted amount: %', row_to_json(c);
  END IF;

  -- Lock: a day in the current Zurich month cannot be added.
  raised := false;
  BEGIN
    INSERT INTO public.adult_no_class_days (starts_on, ends_on, reason)
    VALUES ((timezone('Europe/Zurich', now()))::date, (timezone('Europe/Zurich', now()))::date, 'other');
  EXCEPTION WHEN raise_exception THEN
    raised := SQLERRM = 'month_already_invoiced';
  END;
  IF NOT raised THEN RAISE EXCEPTION 'current month was not locked'; END IF;

  -- Lock: an open (next) month can be added, edited and removed.
  INSERT INTO public.adult_no_class_days (starts_on, ends_on, reason, note)
  VALUES ((date_trunc('month', timezone('Europe/Zurich', now())) + interval '1 month')::date,
          (date_trunc('month', timezone('Europe/Zurich', now())) + interval '1 month')::date,
          'other', 'test-015 open');
  UPDATE public.adult_no_class_days SET note = 'test-015 edited' WHERE note = 'test-015 open';
  DELETE FROM public.adult_no_class_days WHERE note = 'test-015 edited';

  RAISE NOTICE '0033 behaviour checks passed';
END $$;
ROLLBACK;

-- RLS: a non-Admin sees no rows and cannot insert (rolled back) --------------

BEGIN;
DO $$
DECLARE
  client uuid;
  n integer;
  raised boolean := false;
BEGIN
  SELECT id INTO client FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' LIMIT 1;
  IF client IS NULL THEN
    RAISE NOTICE 'no non-admin profile; RLS checks skipped';
    RETURN;
  END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.adult_no_class_days;
  IF n <> 0 THEN RAISE EXCEPTION 'non-admin can read % no-class days', n; END IF;
  BEGIN
    INSERT INTO public.adult_no_class_days (starts_on, ends_on, reason)
    VALUES (date '2099-01-01', date '2099-01-01', 'other');
  EXCEPTION WHEN insufficient_privilege THEN
    raised := true;
  END;
  IF NOT raised THEN RAISE EXCEPTION 'non-admin could insert a no-class day'; END IF;
  RESET ROLE;
  RAISE NOTICE '0033 RLS checks passed';
END $$;
ROLLBACK;
