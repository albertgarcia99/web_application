-- Assertions for 0046_f019_trip_billing (feature 019).
-- Run after the migration, connected as postgres. Every SELECT must return
-- true. The behaviour checks run in a transaction that is rolled back.

-- Static checks ---------------------------------------------------------------

SELECT count(*) = 2 AS billing_columns FROM information_schema.columns
WHERE table_schema = 'public' AND column_name = 'trip_registration_id' AND table_name IN ('billing_documents', 'billing_events');

SELECT pg_get_constraintdef(oid) LIKE '%trip_registration_id%' AND pg_get_constraintdef(oid) LIKE '%clothing_bill_id%'
   AND pg_get_constraintdef(oid) LIKE '%kids_enrolment_id%' AND pg_get_constraintdef(oid) LIKE '%membership_period_intent_id%'
   AS subject_check_extended
FROM pg_constraint WHERE conname = 'billing_documents_exactly_one_subject_check';

SELECT count(*) = 0 AS existing_documents_still_valid FROM public.billing_documents
WHERE num_nonnulls(booking_id, camp_registration_id, membership_period_intent_id, kids_enrolment_id, clothing_bill_id, trip_registration_id) <> 1;

SELECT qual LIKE '%bookings%' AND qual LIKE '%camp_registrations%' AND qual LIKE '%membership_period_intents%'
   AND qual LIKE '%kids_enrolments%' AND qual LIKE '%clothing_bills%' AND qual LIKE '%trip_registrations%' AS read_policy_extended
FROM pg_policies WHERE tablename = 'billing_documents' AND policyname = 'Admins and owners can read billing documents';

SELECT bool_and(NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')) AND count(*) = 13 AS worker_functions_closed
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN (
  'trip_cancel', 'trips_apply_deadlines', 'trips_queue_whatsapp_lists', 'trip_claim_work', 'trip_invoice_data', 'trip_record_document',
  'trip_record_received', 'trip_invoice_replaced', 'trip_finish_work', 'trip_claim_messages', 'trip_message_data', 'trip_finish_message',
  'trip_admin_lock');

SELECT count(*) = 1 AS scheduled FROM cron.job WHERE jobname = 'trip-run' AND schedule = '*/15 * * * *';

-- Behaviour ---------------------------------------------------------------------

BEGIN;

CREATE FUNCTION pg_temp.as_user(p uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', CASE WHEN p IS NULL THEN '' ELSE json_build_object('sub', p, 'role', 'authenticated')::text END, true);
$$;
CREATE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE q;
  RETURN 'ok';
EXCEPTION WHEN raise_exception OR insufficient_privilege THEN
  RETURN SQLERRM;
END;
$$;
CREATE FUNCTION pg_temp.people(prefix text, n integer, consent boolean DEFAULT false) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_agg(jsonb_build_object('first_name', prefix || g, 'last_name', 'Test', 'date_of_birth', '1990-01-01',
    'phone', '+4179' || lpad((abs(hashtext(prefix)) % 10000 * 10 + g)::text, 7, '0'), 'level_band', 'beginner', 'whatsapp_consent', consent))
  FROM generate_series(1, n) g;
$$;
-- A published trip that arrives p_days from today.
CREATE FUNCTION pg_temp.new_trip(p_days integer, extra jsonb DEFAULT '{}') RETURNS public.trips LANGUAGE plpgsql AS $$
DECLARE v public.trips; d date := public.trips_today() + p_days; v_id uuid;
BEGIN
  v_id := (public.trip_admin_save(jsonb_build_object(
    'slug', 'sql-test-' || substr(gen_random_uuid()::text, 1, 8), 'name', 'SQL test', 'arrival_date', d, 'departure_date', d + 4,
    'training_dates', jsonb_build_array(d + 1, d + 2, d + 3), 'training_start', '09:30', 'training_end', '11:30',
    'match_start', '17:00', 'match_end', '18:30', 'small_club', 'Small', 'large_club', 'Large', 'price_amount', 490,
    'max_places', 16, 'min_places', 8, 'decision_date', d - 28, 'closing_date', d - 14, 'emergency_contact', 'x') || extra)->>'id')::uuid;
  PERFORM public.trip_admin_publish(v_id, true);
  SELECT * INTO v FROM public.trips WHERE id = v_id;
  RETURN v;
END;
$$;

DO $test$
DECLARE
  a uuid; b uuid; adm uuid; t public.trips; ra uuid; rb uuid; doc uuid; doc2 uuid; n integer; n2 integer; j jsonb; m record; pid uuid; k uuid := gen_random_uuid();
BEGIN
  SELECT id INTO a FROM public.profiles WHERE role = 'student' AND is_active ORDER BY created_at, id LIMIT 1;
  SELECT id INTO b FROM public.profiles WHERE role = 'student' AND is_active AND id <> a ORDER BY created_at, id LIMIT 1;
  SELECT id INTO adm FROM public.profiles WHERE role = 'admin' AND is_active LIMIT 1;
  ASSERT a IS NOT NULL AND b IS NOT NULL AND adm IS NOT NULL, 'needs two clients and one admin';
  PERFORM pg_temp.as_user(adm);
  UPDATE public.profiles SET first_name = 'Test', last_name = 'Client', phone = '+41790000000', address = 'x 1', postal_code = '5612',
    city = 'Villmergen', country_code = 'CH', email = COALESCE(email, id || '@example.test') WHERE id IN (a, b);

  -- US4: nothing to invoice before the minimum; then one invoice each.
  t := pg_temp.new_trip(60);
  PERFORM pg_temp.as_user(a);
  ra := (public.trip_register(t.slug, gen_random_uuid(), pg_temp.people('A', 2, true), '[]', 'ES', 'v1')->>'id')::uuid;
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra), 'no invoice before confirmation';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_confirm(%L)', t.id)) = 'forbidden', 'client cannot confirm';
  -- Every Admin function, with empty arguments, refuses a client before anything else.
  n := 0;
  FOR m IN SELECT p.proname, p.pronargs FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
           WHERE s.nspname = 'public' AND p.proname LIKE 'trip_admin_%' AND has_function_privilege('authenticated', p.oid, 'EXECUTE') LOOP
    ASSERT pg_temp.try(format('SELECT public.%I(%s)', m.proname, array_to_string(array_fill('NULL'::text, ARRAY[m.pronargs::integer]), ', '))) = 'forbidden',
      m.proname || ' must refuse a client';
    n := n + 1;
  END LOOP;
  ASSERT n = 18, 'all Admin functions checked';
  PERFORM pg_temp.as_user(adm);
  PERFORM public.trip_admin_confirm(t.id);
  ASSERT (SELECT confirmed_by = adm FROM public.trips WHERE id = t.id), 'confirmed by hand with fewer people';
  PERFORM pg_temp.as_user(b);
  rb := (public.trip_register(t.slug, gen_random_uuid(), pg_temp.people('B', 1), '[]', 'DE', 'v1')->>'id')::uuid;
  ASSERT EXISTS (SELECT 1 FROM public.trip_messages WHERE registration_id = rb AND kind = 'confirmed')
     AND NOT EXISTS (SELECT 1 FROM public.trip_messages WHERE registration_id = rb AND kind = 'registered'), 'late registration: confirmation only';

  SELECT count(*) INTO n FROM public.trip_claim_work(50) w WHERE w.registration_id IN (ra, rb) AND w.action = 'issue';
  SELECT count(*) INTO n2 FROM public.trip_claim_work(50) w WHERE w.registration_id IN (ra, rb);
  ASSERT n = 2 AND n2 = 0, 'the same work is never taken twice';
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_claim_messages(100) x JOIN public.trip_messages q ON q.id = x WHERE q.registration_id = ra AND q.kind = 'confirmed'),
    'the confirmation waits for the invoice';
  PERFORM public.trips_queue_whatsapp_lists();
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_messages WHERE trip_id = t.id AND kind = 'whatsapp_list'), 'list waits for all invoices';

  doc := public.trip_record_document(ra, 'invoice', 'sql-ext-1', 'RE-1', 'agc:trip-registration:' || ra || ':v1', 'issued', 980, public.trips_today() + 30);
  ASSERT public.trip_record_document(ra, 'invoice', 'sql-ext-1', 'RE-1', 'agc:trip-registration:' || ra || ':v1', 'issued', 980, public.trips_today() + 30) = doc, 'repeat is harmless';
  PERFORM public.trip_finish_work(rb, 'retry', 'ProviderUnavailableError');
  ASSERT (SELECT next_work_at > now() AND invoice_error IS NOT NULL FROM public.trip_registrations WHERE id = rb), 'retry later, visible to the Admin';
  PERFORM public.trip_record_document(rb, 'invoice', 'sql-ext-2', 'RE-2', 'agc:trip-registration:' || rb || ':v1', 'issued', 490, public.trips_today() + 30);
  ASSERT EXISTS (SELECT 1 FROM public.trip_claim_messages(100) x JOIN public.trip_messages q ON q.id = x WHERE q.registration_id = ra AND q.kind = 'confirmed'), 'now it leaves';
  SELECT id INTO m FROM public.trip_messages WHERE registration_id = ra AND kind = 'confirmed';
  j := public.trip_message_data(m.id);
  ASSERT j->>'language' = 'ES' AND j->'invoice'->>'document_nr' = 'RE-1' AND j->>'to' IS NOT NULL AND j::text NOT LIKE '%health%', 'message data';
  PERFORM public.trip_finish_message(m.id, false, 'x');
  ASSERT (SELECT status = 'pending' AND next_attempt_at > now() FROM public.trip_messages WHERE id = m.id), 'failed email is retried';

  -- US4b
  PERFORM public.trips_queue_whatsapp_lists();
  PERFORM public.trips_queue_whatsapp_lists();
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE trip_id = t.id AND kind = 'whatsapp_list') = 1, 'one list';
  ASSERT jsonb_array_length(public.trip_whatsapp_numbers(t.id)) = 2, 'only people who agreed';
  PERFORM pg_temp.as_user(b);
  j := public.trip_register(t.slug, gen_random_uuid(), pg_temp.people('C', 1, true), '[]', 'DE', 'v1');
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE trip_id = t.id AND kind = 'whatsapp_new') = 1, 'later number announced';

  -- Owner and Admin only.
  PERFORM pg_temp.as_user(b);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.billing_documents WHERE id = doc;
  RESET ROLE;
  PERFORM pg_temp.as_user(a);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n2 FROM public.billing_documents WHERE id = doc;
  RESET ROLE;
  ASSERT n = 0 AND n2 = 1, 'only the owner reads the invoice';

  -- US6: medical cancellation of one of two, unpaid: replaced invoice.
  PERFORM pg_temp.as_user(adm);
  SELECT id INTO pid FROM public.trip_participants WHERE registration_id = ra ORDER BY created_at LIMIT 1;
  PERFORM public.trip_admin_cancel_participant(pid);
  ASSERT (SELECT invoice_stale AND total_amount = 490 AND cancelled_at IS NULL FROM public.trip_registrations WHERE id = ra), 'new total';
  ASSERT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra AND w.action = 'replace'), 'replace is claimed';
  PERFORM public.trip_invoice_replaced(ra);
  ASSERT (SELECT invoice_document_id IS NULL AND invoice_version = 2 FROM public.trip_registrations WHERE id = ra)
     AND (SELECT status = 'cancelled' FROM public.billing_documents WHERE id = doc), 'old invoice cancelled';
  doc2 := public.trip_record_document(ra, 'invoice', 'sql-ext-3', 'RE-3', 'agc:trip-registration:' || ra || ':v2', 'issued', 490, public.trips_today() + 30);
  ASSERT (SELECT count(*) FROM public.billing_documents WHERE trip_registration_id = ra AND status <> 'cancelled') = 1, 'one valid invoice';
  ASSERT EXISTS (SELECT 1 FROM public.trip_messages WHERE registration_id = ra AND kind = 'invoice_replaced'), 'client gets the new invoice';

  -- Replacement keeps price and invoice.
  SELECT id INTO pid FROM public.trip_participants WHERE registration_id = ra AND cancelled_at IS NULL;
  PERFORM public.trip_admin_replace_participant(pid, pg_temp.people('D', 1)->0);
  ASSERT (SELECT total_amount = 490 AND invoice_document_id = doc2 AND NOT invoice_stale FROM public.trip_registrations WHERE id = ra), 'same price and invoice';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_replace_participant(%L, pg_temp.people(''E'', 1)->0)', pid)) = 'already_cancelled', 'once';

  -- Reminder fee only 3 days after the due date.
  UPDATE public.trip_registrations SET invoice_due_date = public.trips_today() - 2 WHERE id = ra;
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra), 'margin of three days';
  UPDATE public.trip_registrations SET invoice_due_date = public.trips_today() - 3 WHERE id = ra;
  ASSERT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra AND w.action = 'fee'), 'fee is due';
  PERFORM public.trip_record_document(ra, 'fee', 'sql-ext-4', 'RE-4', 'agc:trip-registration:' || ra || ':fee', 'issued', 20, NULL);
  UPDATE public.trip_registrations SET worker_lease_until = NULL WHERE id = ra;
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra), 'only one fee';

  -- FR-038: 120 of 630 minutes = 93.33, rounded to 93.35.
  PERFORM public.trip_admin_weather_refund(t.id, 120, k);
  PERFORM public.trip_admin_weather_refund(t.id, 120, k);
  ASSERT (SELECT array_agg(DISTINCT amount) = ARRAY[93.35] AND count(*) = 3 FROM public.trip_refunds f JOIN public.trip_registrations r ON r.id = f.registration_id WHERE r.trip_id = t.id),
    'part of the price, once per registration';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_weather_refund(%L, 600, gen_random_uuid())', t.id)) = 'invalid_minutes', 'not more than the training';

  -- US5: the academy cancels a confirmed trip. A paid, B unpaid.
  PERFORM public.trip_admin_cancel(t.id);
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE trip_id = t.id AND kind = 'cancelled') = 3, 'everyone is told';
  ASSERT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra AND w.action = 'settle'), 'invoices to settle';
  ASSERT public.trip_record_received(doc2, 490, 'paid'), 'refund created';
  ASSERT NOT public.trip_record_received(doc2, 490, 'paid'), 'once';
  ASSERT (SELECT sum(amount) FROM public.trip_refunds WHERE document_id = doc2) = 490, 'never more than was paid';
  PERFORM public.trip_finish_work(ra, 'settled');
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra), 'settled once';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_cancel(%L)', t.id)) = 'trip_cancelled', 'cancelled once';
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = (j->>'id')::uuid AND w.action <> 'settle'), 'no invoice on a cancelled trip';

  -- Paid registration of two, one medical cancellation: refund of one price.
  t := pg_temp.new_trip(60, '{"min_places": 2}');
  PERFORM pg_temp.as_user(a);
  ra := (public.trip_register(t.slug, gen_random_uuid(), pg_temp.people('F', 2), '[]', 'DE', 'v1')->>'id')::uuid;
  doc := public.trip_record_document(ra, 'invoice', 'sql-ext-5', 'RE-5', 'agc:trip-registration:' || ra || ':v1', 'issued', 980, public.trips_today() + 30);
  ASSERT NOT public.trip_record_received(doc, 980, 'paid'), 'a normal payment creates no refund';
  PERFORM pg_temp.as_user(adm);
  SELECT id INTO pid FROM public.trip_participants WHERE registration_id = ra LIMIT 1;
  PERFORM public.trip_admin_cancel_participant(pid);
  PERFORM public.trip_record_received(doc, 980, 'paid');
  ASSERT (SELECT sum(amount) FROM public.trip_refunds WHERE registration_id = ra) = 490, 'refund of one person';

  -- US5: decision date, Swiss time.
  t := pg_temp.new_trip(60);
  PERFORM pg_temp.as_user(a);
  ra := (public.trip_register(t.slug, gen_random_uuid(), pg_temp.people('G', 7), '[]', 'DE', 'v1')->>'id')::uuid;
  PERFORM public.trips_apply_deadlines(((t.decision_date - 8) + time '12:00') AT TIME ZONE 'Europe/Zurich');
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_messages WHERE trip_id = t.id AND kind = 'minimum_warning'), 'not yet';
  PERFORM public.trips_apply_deadlines(((t.decision_date - 7) + time '00:05') AT TIME ZONE 'Europe/Zurich');
  PERFORM public.trips_apply_deadlines(((t.decision_date - 6) + time '00:05') AT TIME ZONE 'Europe/Zurich');
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE trip_id = t.id AND kind = 'minimum_warning') = 1, 'one warning';
  PERFORM public.trips_apply_deadlines((t.decision_date + time '23:59') AT TIME ZONE 'Europe/Zurich');
  ASSERT (SELECT cancelled_at IS NULL FROM public.trips WHERE id = t.id), 'open until the end of the day';
  PERFORM public.trips_apply_deadlines(((t.decision_date + 1) + time '00:01') AT TIME ZONE 'Europe/Zurich');
  ASSERT (SELECT cancel_reason = 'minimum_not_reached' FROM public.trips WHERE id = t.id), 'cancelled with 7 people';
  ASSERT NOT EXISTS (SELECT 1 FROM public.trip_claim_work(50) w WHERE w.registration_id = ra), 'and no invoice';
  ASSERT (SELECT cancelled_at IS NULL FROM public.trips WHERE slug = 'la-rapita-april-2027' AND published_at IS NULL) IS NOT FALSE, 'drafts are left alone';

  -- FR-040: 8 people small club, 9 large; only after closing.
  PERFORM pg_temp.as_user(adm);
  t := pg_temp.new_trip(60);
  PERFORM pg_temp.as_user(a);
  PERFORM public.trip_register(t.slug, gen_random_uuid(), pg_temp.people('H', 8), '["Partner"]', 'DE', 'v1');
  PERFORM pg_temp.as_user(adm);
  ASSERT (SELECT public.trip_admin_json(x)->>'proposed_club' FROM public.trips x WHERE id = t.id) = 'small', '8 people';
  PERFORM pg_temp.as_user(b);
  PERFORM public.trip_register(t.slug, gen_random_uuid(), pg_temp.people('I', 1), '[]', 'DE', 'v1');
  PERFORM pg_temp.as_user(adm);
  ASSERT (SELECT public.trip_admin_json(x)->>'proposed_club' FROM public.trips x WHERE id = t.id) = 'large', '9 people';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_set_club(%L, ''large'')', t.id)) = 'registration_open', 'not before closing';
  UPDATE public.trips SET decision_date = public.trips_today() - 2, closing_date = public.trips_today() - 1 WHERE id = t.id;
  PERFORM public.trips_apply_deadlines();
  ASSERT (SELECT cancelled_at IS NULL FROM public.trips WHERE id = t.id), 'a confirmed trip is not cancelled';
  ASSERT EXISTS (SELECT 1 FROM public.trip_messages WHERE trip_id = t.id AND kind = 'club_proposal'), 'proposal to the academy';
  PERFORM public.trip_admin_set_club(t.id, 'large');
  PERFORM public.trip_admin_set_club(t.id, 'large');
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE trip_id = t.id AND kind = 'club') = 2, 'each client told once';
END;
$test$;

SELECT true AS behaviour_ok;
ROLLBACK;
