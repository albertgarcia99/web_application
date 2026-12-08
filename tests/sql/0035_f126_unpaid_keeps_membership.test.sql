-- Assertions for 0035_f126_unpaid_keeps_membership.
-- Run after the migration is applied, with a SQL client connected as postgres.
-- Every SELECT must return true. The behaviour checks run inside one
-- transaction that is rolled back, so they leave no data behind.

-- Static checks -------------------------------------------------------------

SELECT position('UPDATE public.memberships' IN pg_get_functiondef('public.create_membership_charges(date)'::regprocedure)) = 0
       AS charge_job_does_not_touch_memberships;

SELECT position('0.10' IN pg_get_functiondef('public.create_membership_charges(date)'::regprocedure)) > 0
   AND position('cancel_fee' IN pg_get_functiondef('public.create_membership_charges(date)'::regprocedure)) > 0
       AS fee_still_ten_percent;

SELECT NOT has_function_privilege('authenticated', 'public.create_membership_charges(date)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.create_membership_charges(date)', 'EXECUTE')
   AND has_function_privilege('service_role', 'public.create_membership_charges(date)', 'EXECUTE')
       AS function_grants;

-- Behaviour checks (rolled back) -------------------------------------------
-- One test Monday Group (no no-class Monday in January to March 2027) with one
-- active Membership at CHF 100. Uses an existing active profile and location.
-- Skips with a NOTICE if there is none.

BEGIN;
DO $$
DECLARE
  client uuid;
  loc uuid;
  g uuid := gen_random_uuid();
  m uuid := gen_random_uuid();
  ms record;
  n integer;
  fee numeric;
BEGIN
  SELECT id INTO client FROM public.profiles WHERE is_active LIMIT 1;
  SELECT id INTO loc FROM public.locations ORDER BY created_at LIMIT 1;
  IF client IS NULL OR loc IS NULL THEN
    RAISE NOTICE 'missing profile or location; behaviour checks skipped';
    RETURN;
  END IF;

  SET LOCAL session_replication_role = replica;
  INSERT INTO public.groups (id, name, program, location_id, weekday, start_time, end_time, capacity, label, is_active)
  VALUES (g, 'test-0035 mon', 'adults', loc, 1, time '05:00', time '05:30', NULL, 'test-0035', true);
  INSERT INTO public.memberships (id, user_id, group_id, status, monthly_price_amount, origin)
  VALUES (m, client, g, 'active', 100.00, 'manual');
  SET LOCAL session_replication_role = origin;

  -- January is charged and stays unpaid.
  PERFORM public.create_membership_charges(date '2027-01-01');

  -- 1 February: fee for January, February charged, Membership still active.
  PERFORM public.create_membership_charges(date '2027-02-01');
  PERFORM public.create_membership_charges(date '2027-02-01');

  SELECT amount INTO fee FROM public.membership_charge_intents
   WHERE membership_id = m AND kind = 'cancel_fee' AND period_key = '2027-01:fee';
  IF fee IS DISTINCT FROM 10.00 THEN RAISE EXCEPTION 'january fee wrong: %', fee; END IF;

  SELECT count(*) INTO n FROM public.membership_charge_intents
   WHERE membership_id = m AND kind = 'month' AND period_key = '2027-02';
  IF n <> 1 THEN RAISE EXCEPTION 'february not charged once (got %)', n; END IF;

  SELECT status, cancellation_effective_on INTO ms FROM public.memberships WHERE id = m;
  IF ms.status <> 'active' OR ms.cancellation_effective_on IS NOT NULL THEN
    RAISE EXCEPTION 'unpaid month changed the membership: %', row_to_json(ms);
  END IF;

  -- 1 March, February also unpaid: one fee for February, March charged,
  -- January fee not repeated.
  PERFORM public.create_membership_charges(date '2027-03-01');
  SELECT count(*) INTO n FROM public.membership_charge_intents
   WHERE membership_id = m AND kind = 'cancel_fee';
  IF n <> 2 THEN RAISE EXCEPTION 'expected 2 fees (jan, feb), got %', n; END IF;
  SELECT count(*) INTO n FROM public.membership_charge_intents
   WHERE membership_id = m AND kind = 'month' AND period_key = '2027-03';
  IF n <> 1 THEN RAISE EXCEPTION 'march not charged once (got %)', n; END IF;

  -- A paid month gives no fee the next 1st.
  UPDATE public.membership_charge_intents SET paid_at = now()
   WHERE membership_id = m AND kind = 'month' AND period_key = '2027-03';
  PERFORM public.create_membership_charges(date '2027-04-01');
  IF EXISTS (SELECT 1 FROM public.membership_charge_intents
              WHERE membership_id = m AND period_key = '2027-03:fee') THEN
    RAISE EXCEPTION 'paid march got a fee';
  END IF;

  -- A paused Membership with an unpaid month gets the fee but no new month.
  SET LOCAL session_replication_role = replica;
  UPDATE public.memberships SET status = 'paused' WHERE id = m;
  SET LOCAL session_replication_role = origin;
  PERFORM public.create_membership_charges(date '2027-05-01');
  IF EXISTS (SELECT 1 FROM public.membership_charge_intents
              WHERE membership_id = m AND period_key = '2027-05') THEN
    RAISE EXCEPTION 'paused membership was charged a month';
  END IF;
  SELECT status INTO ms FROM public.memberships WHERE id = m;
  IF ms.status <> 'paused' THEN RAISE EXCEPTION 'paused membership changed status'; END IF;

  RAISE NOTICE '0035 behaviour checks passed';
END $$;
ROLLBACK;
