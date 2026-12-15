-- Assertions for 0038_f017_clothing_orders (feature 017).
-- Run after the migration is applied, with a SQL client connected as postgres.
-- Every SELECT must return true. The behaviour checks run inside a transaction
-- that is rolled back, so they leave no data behind.

-- Static checks -------------------------------------------------------------

SELECT count(*) = 4 AS clothing_bill_id_on_billing_tables
FROM information_schema.columns
WHERE table_schema = 'public' AND column_name = 'clothing_bill_id'
  AND table_name IN ('billing_documents', 'billing_operations', 'billing_events', 'notifications_log');

SELECT pg_get_constraintdef(oid) LIKE '%clothing_bill_id%'
   AND pg_get_constraintdef(oid) LIKE '%kids_enrolment_id%'
   AS documents_subject_check_extended
FROM pg_constraint WHERE conname = 'billing_documents_exactly_one_subject_check';

SELECT pg_get_constraintdef(oid) LIKE '%kids_late_fee_issue%'
   AND pg_get_constraintdef(oid) LIKE '%clothing_invoice_issue%'
   AS operation_kinds_kept_and_extended
FROM pg_constraint WHERE conname = 'billing_operations_kind_check';

SELECT (SELECT count(*) FROM public.clothing_options) = 19
   AND (SELECT amount FROM public.clothing_prices WHERE age_group = 'adult' AND item = 'pack') = 129
   AND (SELECT amount FROM public.clothing_prices WHERE age_group = 'child' AND item = 'pack') = 109
   AND (SELECT sum(amount) FROM public.clothing_prices WHERE age_group = 'adult' AND item <> 'pack') = 145
   AND (SELECT sum(amount) FROM public.clothing_prices WHERE age_group = 'child' AND item <> 'pack') = 124
   AS catalogue_and_prices_seeded;

SELECT NOT has_function_privilege('authenticated', 'public.clothing_prepare_bills(uuid)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.clothing_mark_bill_paid(uuid)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.clothing_mark_invoice_issued(uuid, uuid)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public.clothing_bill_for_invoice(uuid)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.clothing_save_order(uuid, jsonb, uuid, text)', 'EXECUTE')
   AND has_function_privilege('anon', 'public.clothing_catalog()', 'EXECUTE')
   AND has_function_privilege('service_role', 'public.clothing_prepare_bills(uuid)', 'EXECUTE')
   AS function_privileges;

SELECT NOT has_table_privilege('authenticated', 'public.clothing_orders', 'INSERT')
   AND NOT has_table_privilege('authenticated', 'public.clothing_order_lines', 'UPDATE')
   AND NOT has_table_privilege('authenticated', 'public.clothing_bills', 'UPDATE')
   AND NOT has_table_privilege('anon', 'public.clothing_orders', 'SELECT')
   AND has_table_privilege('anon', 'public.clothing_prices', 'SELECT')
   AS table_privileges;

SELECT count(*) = 0 AS existing_documents_have_one_subject
FROM public.billing_documents
WHERE num_nonnulls(booking_id, camp_registration_id, membership_period_intent_id, kids_enrolment_id, clothing_bill_id) <> 1;

-- Behaviour ------------------------------------------------------------------
-- Needs two active non-admin clients with email and one Admin, and no open round.

BEGIN;
DO $$
DECLARE
  client_a uuid;
  client_b uuid;
  admin_id uuid;
  child_a uuid;
  child_b uuid;
  rnd uuid;
  res jsonb;
  order_a1 uuid;
  order_b uuid;
  bill_a uuid;
  bill_b uuid;
  doc uuid;
  n integer;
  failed boolean;
BEGIN
  SELECT id INTO client_a FROM public.profiles
   WHERE is_active AND role IS DISTINCT FROM 'admin' AND coalesce(btrim(email), '') <> '' ORDER BY id LIMIT 1;
  SELECT id INTO client_b FROM public.profiles
   WHERE is_active AND role IS DISTINCT FROM 'admin' AND coalesce(btrim(email), '') <> '' AND id <> client_a ORDER BY id LIMIT 1;
  SELECT id INTO admin_id FROM public.profiles WHERE is_active AND role = 'admin' LIMIT 1;
  IF client_a IS NULL OR client_b IS NULL OR admin_id IS NULL
     OR EXISTS (SELECT 1 FROM public.clothing_rounds WHERE closed_at IS NULL) THEN
    RAISE NOTICE 'need two clients, one admin and no open round; behaviour checks skipped';
    RETURN;
  END IF;

  INSERT INTO public.children (parent_id, first_name, last_name) VALUES (client_a, 'Test', 'ChildA') RETURNING id INTO child_a;
  INSERT INTO public.children (parent_id, first_name, last_name) VALUES (client_b, 'Test', 'ChildB') RETURNING id INTO child_b;

  -- Nothing to order without an open round.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  IF public.clothing_catalog()->'open_round' <> 'null'::jsonb THEN RAISE EXCEPTION 'round open before test'; END IF;
  failed := false;
  BEGIN
    PERFORM public.clothing_save_order(NULL, '[{"kind":"single","cut":"men","items":[{"slot":"top","garment":"tshirt","size":"M"}]}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'round_closed';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'order accepted without an open round'; END IF;
  failed := false;
  BEGIN
    PERFORM public.clothing_admin_open_round('Test');
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'not_allowed';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'client could open a round'; END IF;
  RESET ROLE;

  -- Admin opens a round; only one at a time.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  rnd := (public.clothing_admin_open_round('Test round')->>'id')::uuid;
  failed := false;
  BEGIN
    PERFORM public.clothing_admin_open_round('Second');
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'round_already_open';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'two rounds open'; END IF;
  RESET ROLE;

  -- Client A: family order, prices from the database (a price sent by the browser is ignored).
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  res := public.clothing_save_order(NULL, jsonb_build_array(
    jsonb_build_object('kind', 'pack', 'cut', 'women', 'unit_price', 1, 'items', jsonb_build_array(
      jsonb_build_object('slot', 'top', 'garment', 'tanktop', 'size', 'M'),
      jsonb_build_object('slot', 'hoodie', 'garment', 'hoodie', 'size', 'M'),
      jsonb_build_object('slot', 'bottom_long', 'garment', 'leggings', 'size', 'S'),
      jsonb_build_object('slot', 'bottom_short', 'garment', 'skirt', 'size', 'M'))),
    jsonb_build_object('kind', 'pack', 'cut', 'girls', 'child_id', child_a, 'items', jsonb_build_array(
      jsonb_build_object('slot', 'top', 'garment', 'tshirt', 'size', '8'),
      jsonb_build_object('slot', 'hoodie', 'garment', 'hoodie', 'size', '7-8'),
      jsonb_build_object('slot', 'bottom_long', 'garment', 'trousers', 'size', '8'),
      jsonb_build_object('slot', 'bottom_short', 'garment', 'skirt', 'size', '8/10'))),
    jsonb_build_object('kind', 'single', 'cut', 'men', 'items', jsonb_build_array(
      jsonb_build_object('slot', 'hoodie', 'garment', 'hoodie', 'size', 'L')))
  ), NULL, 'es');
  order_a1 := (res->>'id')::uuid;
  IF (res->>'total')::numeric <> 280 OR res->>'state' <> 'ordered' OR NOT (res->>'editable')::boolean THEN
    RAISE EXCEPTION 'family order wrong: %', res;
  END IF;
  IF (SELECT language FROM public.clothing_orders WHERE id = order_a1) <> 'ES' THEN
    RAISE EXCEPTION 'order language not stored';
  END IF;

  failed := false;
  BEGIN
    PERFORM public.clothing_save_order(NULL, jsonb_build_array(jsonb_build_object('kind', 'single', 'cut', 'boys',
      'child_id', child_b, 'items', jsonb_build_array(jsonb_build_object('slot', 'top', 'garment', 'tshirt', 'size', '8')))));
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'child_not_yours';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'another parent''s child accepted'; END IF;
  failed := false;
  BEGIN
    PERFORM public.clothing_save_order(NULL, '[{"kind":"single","cut":"boys","items":[{"slot":"bottom_short","garment":"skirt","size":"6/8"}]}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'invalid_size';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'skirt for boys accepted'; END IF;
  failed := false;
  BEGIN
    PERFORM public.clothing_save_order(NULL, '[{"kind":"pack","cut":"men","items":[{"slot":"top","garment":"tshirt","size":"M"}]}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'invalid_line';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'incomplete pack accepted'; END IF;
  failed := false;
  BEGIN
    INSERT INTO public.clothing_orders (round_id, client_id, created_by) VALUES (rnd, client_a, client_a);
  EXCEPTION WHEN insufficient_privilege THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'direct insert allowed'; END IF;
  failed := false;
  BEGIN
    PERFORM public.clothing_prepare_bills(rnd);
  EXCEPTION WHEN insufficient_privilege THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'client could prepare bills'; END IF;

  -- Second order in the same round.
  PERFORM public.clothing_save_order(NULL,
    '[{"kind":"single","cut":"women","items":[{"slot":"top","garment":"tshirt","size":"M"}]}]'::jsonb);
  IF jsonb_array_length(public.clothing_my_orders()) <> 2 THEN RAISE EXCEPTION 'client A should see two orders'; END IF;
  RESET ROLE;

  -- Client B cannot touch A's order and sees only their own.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client_b, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  failed := false;
  BEGIN
    PERFORM public.clothing_cancel_order(order_a1);
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'not_allowed';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'client B cancelled A''s order'; END IF;
  SELECT count(*) INTO n FROM public.clothing_orders WHERE client_id = client_a;
  IF n <> 0 THEN RAISE EXCEPTION 'client B reads A''s orders'; END IF;
  res := public.clothing_save_order(NULL, jsonb_build_array(jsonb_build_object('kind', 'single', 'cut', 'boys',
    'child_id', child_b, 'items', jsonb_build_array(jsonb_build_object('slot', 'bottom_short', 'garment', 'shorts', 'size', '7-8')))));
  order_b := (res->>'id')::uuid;
  IF (res->>'total')::numeric <> 29 THEN RAISE EXCEPTION 'child shorts price wrong: %', res; END IF;
  IF jsonb_array_length(public.clothing_my_orders()) <> 1 THEN RAISE EXCEPTION 'client B should see one order'; END IF;
  RESET ROLE;

  -- Admin: summary, close.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT sum((s->>'quantity')::int) INTO n FROM jsonb_array_elements(public.clothing_admin_summary(rnd)) s;
  IF n <> 4 + 4 + 1 + 1 + 1 THEN RAISE EXCEPTION 'summary counts % pieces', n; END IF;
  PERFORM public.clothing_admin_close_round(rnd);
  RESET ROLE;

  -- Closed: the client can no longer change or order.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  failed := false;
  BEGIN
    PERFORM public.clothing_cancel_order(order_a1);
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'round_closed';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'cancel accepted after close'; END IF;
  RESET ROLE;

  -- Arrival: one bill per client, twice gives the same.
  res := public.clothing_prepare_bills(rnd);
  res := public.clothing_prepare_bills(rnd);
  SELECT count(*) INTO n FROM public.clothing_bills WHERE round_id = rnd;
  IF n <> 2 THEN RAISE EXCEPTION 'expected two bills, got %', n; END IF;
  SELECT id INTO bill_a FROM public.clothing_bills WHERE round_id = rnd AND client_id = client_a;
  SELECT id INTO bill_b FROM public.clothing_bills WHERE round_id = rnd AND client_id = client_b;
  IF (SELECT total FROM public.clothing_bills WHERE id = bill_a) <> 299 THEN
    RAISE EXCEPTION 'bill A total wrong';
  END IF;
  IF jsonb_array_length(public.clothing_bill_for_invoice(bill_a)->'lines') <> 4 THEN
    RAISE EXCEPTION 'bill A should have four lines';
  END IF;

  INSERT INTO public.billing_documents (clothing_bill_id, external_id, api_reference, total, status)
  VALUES (bill_a, 'test-clothing', 'agc:clothing-bill:' || bill_a, 299, 'issued') RETURNING id INTO doc;
  IF NOT public.clothing_mark_invoice_issued(bill_a, doc) THEN RAISE EXCEPTION 'invoice not recorded'; END IF;
  IF NOT public.clothing_mark_bill_paid(doc) OR public.clothing_mark_bill_paid(doc) THEN
    RAISE EXCEPTION 'paid is not once';
  END IF;

  -- Owner reads their clothing invoice; the other client does not.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  IF NOT EXISTS (SELECT 1 FROM public.billing_documents WHERE id = doc) THEN RAISE EXCEPTION 'owner cannot read invoice'; END IF;
  IF (public.clothing_my_orders()->0->>'state') NOT IN ('paid') THEN
    RAISE EXCEPTION 'latest order not shown as paid: %', public.clothing_my_orders()->0;
  END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', client_b, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  IF EXISTS (SELECT 1 FROM public.billing_documents WHERE id = doc) THEN RAISE EXCEPTION 'other client reads invoice'; END IF;
  RESET ROLE;

  -- Pick-up: paid passes; unpaid needs confirmation.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  PERFORM public.clothing_admin_mark_picked_up(bill_a);
  failed := false;
  BEGIN
    PERFORM public.clothing_admin_mark_picked_up(bill_b);
  EXCEPTION WHEN OTHERS THEN failed := SQLERRM = 'not_paid';
  END;
  IF NOT failed THEN RAISE EXCEPTION 'unpaid pick-up without confirmation'; END IF;
  PERFORM public.clothing_admin_mark_picked_up(bill_b, true);
  RESET ROLE;
  IF NOT (SELECT picked_up_unpaid FROM public.clothing_bills WHERE id = bill_b) THEN
    RAISE EXCEPTION 'unpaid pick-up not flagged';
  END IF;

  RAISE NOTICE 'clothing behaviour checks passed';
END;
$$;
ROLLBACK;
