-- Assertions for 0028_f109p2_membership_auto_enrolment (feature 012).
-- Run after the migration is applied, with a SQL client connected as postgres.
-- Every SELECT must return true. The behaviour checks run inside one
-- transaction that is rolled back, so they leave no data behind.

-- Static checks -------------------------------------------------------------

SELECT relrowsecurity AS issues_rls
FROM pg_class WHERE oid = 'public.membership_enrolment_issues'::regclass;

SELECT count(*) = 0 AS issues_no_authenticated_writes
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'membership_enrolment_issues'
  AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL');

SELECT count(*) = 1 AS group_required_check
FROM pg_constraint
WHERE conrelid = 'public.memberships'::regclass AND conname = 'memberships_group_required_check';

SELECT count(*) = 1 AS reason_check
FROM pg_constraint
WHERE conrelid = 'public.membership_state_events'::regclass
  AND conname = 'membership_state_events_reason_check';

SELECT count(*) = 1 AS product_duplicate_index
FROM pg_indexes
WHERE schemaname = 'public' AND indexname = 'memberships_one_live_per_client_product_without_group';

SELECT count(*) = 1 AS booking_trigger
FROM pg_trigger
WHERE tgrelid = 'public.bookings'::regclass AND tgname = 'trg_bookings_enrol_membership';

SELECT NOT has_function_privilege('authenticated', 'public.activate_membership_from_booking(uuid, timestamptz)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.enrol_membership_from_booking(uuid, text)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.ensure_started_month_charge(uuid, date)', 'EXECUTE')
   AND has_function_privilege('authenticated', 'public.admin_create_membership_from_booking(uuid)', 'EXECUTE')
   AS function_grants;

-- Behaviour checks (rolled back) -------------------------------------------
-- Uses an existing active client and an existing subscription and
-- non-subscription product. Skips with a NOTICE if the data is missing.

BEGIN;
DO $$
DECLARE
  client uuid;
  sub_code text;
  sub_price numeric;
  single_code text;
  g uuid;
  b1 uuid;
  b2 uuid;
  b3 uuid;
  m1 uuid;
  res jsonb;
  n integer;
BEGIN
  SELECT id INTO client FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' LIMIT 1;
  SELECT lesson_code, price_amount INTO sub_code, sub_price FROM public.lessons WHERE is_subscription LIMIT 1;
  SELECT lesson_code INTO single_code FROM public.lessons WHERE NOT is_subscription LIMIT 1;
  SELECT id INTO g FROM public.groups WHERE is_active LIMIT 1;
  IF client IS NULL OR sub_code IS NULL OR single_code IS NULL THEN
    RAISE NOTICE 'missing client or products; behaviour checks skipped';
    RETURN;
  END IF;

  -- A subscription purchase creates one pending purchase Membership without a Group.
  INSERT INTO public.bookings (user_id, lesson_code, lesson_name, price, duration_minutes)
  VALUES (client, sub_code, 'test', sub_price::text || ' CHF', 60) RETURNING id INTO b1;
  SELECT id INTO m1 FROM public.memberships WHERE source_booking_id = b1;
  IF m1 IS NULL THEN RAISE EXCEPTION 'purchase did not create a membership'; END IF;
  PERFORM 1 FROM public.memberships
   WHERE id = m1 AND status = 'pending_payment' AND group_id IS NULL
     AND origin = 'purchase' AND monthly_price_amount = sub_price;
  IF NOT FOUND THEN RAISE EXCEPTION 'purchase membership has wrong fields'; END IF;

  -- An individual lesson creates none.
  INSERT INTO public.bookings (user_id, lesson_code, lesson_name, price, duration_minutes)
  VALUES (client, single_code, 'test', '10 CHF', 60) RETURNING id INTO b2;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE source_booking_id = b2) THEN
    RAISE EXCEPTION 'individual lesson created a membership';
  END IF;

  -- A repeat purchase creates an issue, not a second Membership, and the booking stays.
  INSERT INTO public.bookings (user_id, lesson_code, lesson_name, price, duration_minutes)
  VALUES (client, sub_code, 'test', sub_price::text || ' CHF', 60) RETURNING id INTO b3;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE source_booking_id = b3) THEN
    RAISE EXCEPTION 'repeat purchase created a second membership';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.membership_enrolment_issues WHERE booking_id = b3 AND kind = 'duplicate_purchase') THEN
    RAISE EXCEPTION 'repeat purchase left no issue';
  END IF;

  -- The 1st-of-month job skips it while it has no Group.
  res := public.activate_membership_from_booking(b1, now());
  IF NOT (res->>'activated')::boolean THEN RAISE EXCEPTION 'activation failed: %', res; END IF;
  PERFORM public.create_membership_charges((date_trunc('month', now()) + interval '1 month')::date);
  IF EXISTS (SELECT 1 FROM public.membership_charge_intents WHERE membership_id = m1) THEN
    RAISE EXCEPTION 'membership without a group was charged';
  END IF;

  -- Activation is once only, with a system audit row.
  res := public.activate_membership_from_booking(b1, now());
  IF res->>'reason' IS DISTINCT FROM 'not_pending' THEN RAISE EXCEPTION 'second activation not refused: %', res; END IF;
  SELECT count(*) INTO n FROM public.membership_state_events
   WHERE membership_id = m1 AND to_status = 'active' AND reason = 'first_invoice_paid' AND actor_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'expected one system activation event, got %', n; END IF;

  -- Same-month Group assignment adds no started-month charge.
  IF g IS NOT NULL THEN
    UPDATE public.memberships SET group_id = g WHERE id = m1;
    IF EXISTS (SELECT 1 FROM public.membership_charge_intents WHERE membership_id = m1) THEN
      RAISE EXCEPTION 'same-month group assignment charged a month';
    END IF;
    -- A later month gets exactly one charge, even when called twice.
    PERFORM public.ensure_started_month_charge(m1, (date_trunc('month', now()) + interval '1 month')::date);
    PERFORM public.ensure_started_month_charge(m1, (date_trunc('month', now()) + interval '1 month')::date);
    SELECT count(*) INTO n FROM public.membership_charge_intents WHERE membership_id = m1 AND kind = 'month';
    IF n <> 1 THEN RAISE EXCEPTION 'expected one started-month charge, got %', n; END IF;
  END IF;

  RAISE NOTICE '0028 behaviour checks passed';
END $$;
ROLLBACK;

-- Admin-only views and the past-purchase list (rolled back) ------------------
-- Impersonates a client and an Admin through request.jwt.claims.

SELECT count(*) = 2 AS views_security_invoker
FROM pg_class
WHERE oid IN ('public.membership_needs_attention'::regclass, 'public.membership_purchase_backlog'::regclass)
  AND reloptions @> ARRAY['security_invoker=true'];

BEGIN;
DO $$
DECLARE
  client uuid;
  admin_id uuid;
  sub_code text;
  sub_price numeric;
  b uuid;
  res jsonb;
  n integer;
BEGIN
  SELECT id INTO client FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' LIMIT 1;
  SELECT id INTO admin_id FROM public.profiles WHERE is_active AND role = 'admin' LIMIT 1;
  SELECT lesson_code, price_amount INTO sub_code, sub_price FROM public.lessons WHERE is_subscription LIMIT 1;
  IF client IS NULL OR admin_id IS NULL OR sub_code IS NULL THEN
    RAISE NOTICE 'missing client, admin or product; access checks skipped';
    RETURN;
  END IF;

  -- A purchase from before this feature: insert it with the trigger off.
  ALTER TABLE public.bookings DISABLE TRIGGER trg_bookings_enrol_membership;
  INSERT INTO public.bookings (user_id, lesson_code, lesson_name, price, duration_minutes)
  VALUES (client, sub_code, 'test', sub_price::text || ' CHF', 60) RETURNING id INTO b;
  ALTER TABLE public.bookings ENABLE TRIGGER trg_bookings_enrol_membership;

  -- A client sees nothing in the Admin lists and cannot use the Admin RPC.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.membership_needs_attention;
  IF n <> 0 THEN RAISE EXCEPTION 'client sees % needs-attention rows', n; END IF;
  SELECT count(*) INTO n FROM public.membership_purchase_backlog;
  IF n <> 0 THEN RAISE EXCEPTION 'client sees % backlog rows', n; END IF;
  BEGIN
    PERFORM public.admin_create_membership_from_booking(b);
    RAISE EXCEPTION 'client was allowed to use the Admin RPC';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;

  -- The Admin sees the old purchase and enrols it once.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  IF NOT EXISTS (SELECT 1 FROM public.membership_purchase_backlog WHERE booking_id = b) THEN
    RAISE EXCEPTION 'old purchase missing from the backlog';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.membership_needs_attention WHERE booking_id = b AND kind = 'past_purchase') THEN
    RAISE EXCEPTION 'old purchase missing from needs attention';
  END IF;
  res := public.admin_create_membership_from_booking(b);
  IF res->>'membership_id' IS NULL THEN RAISE EXCEPTION 'admin enrolment failed: %', res; END IF;
  res := public.admin_create_membership_from_booking(b);
  IF res->>'error' IS DISTINCT FROM 'already_enrolled' THEN RAISE EXCEPTION 'second enrolment not refused: %', res; END IF;
  RESET ROLE;

  RAISE NOTICE '0028 access checks passed';
END $$;
ROLLBACK;
