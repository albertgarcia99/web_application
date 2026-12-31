-- Assertions for 0045_f019_trips (feature 019).
-- Run after the migration, with a SQL client connected as postgres. Every
-- SELECT must return true. The behaviour checks run inside a transaction that
-- is rolled back: they leave no data and send nothing.

-- Static checks ---------------------------------------------------------------

SELECT count(*) = 8 AS rls_on_every_table
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relrowsecurity
  AND c.relname IN ('trips', 'trip_registrations', 'trip_participants', 'trip_companions', 'trip_refunds',
                    'trip_date_requests', 'trip_messages', 'trip_travel_links');

SELECT bool_and(NOT has_table_privilege(r.role, 'public.' || t.name, 'INSERT')
            AND NOT has_table_privilege(r.role, 'public.' || t.name, 'UPDATE')
            AND NOT has_table_privilege(r.role, 'public.' || t.name, 'DELETE')
            AND (t.name = 'trip_registrations' AND r.role = 'authenticated'
                 OR NOT has_table_privilege(r.role, 'public.' || t.name, 'SELECT'))) AS no_direct_access
FROM (VALUES ('anon'), ('authenticated')) r(role)
CROSS JOIN (VALUES ('trips'), ('trip_registrations'), ('trip_participants'), ('trip_companions'), ('trip_refunds'),
                   ('trip_date_requests'), ('trip_messages'), ('trip_travel_links')) t(name);

SELECT array_agg(p.proname::text ORDER BY p.proname::text)
       = ARRAY['trip_public', 'trip_request_dates', 'trip_travel_links_public', 'trips_public'] AS only_these_are_public
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname ~ '^trips?_' AND has_function_privilege('anon', p.oid, 'EXECUTE');

SELECT bool_and(p.proname LIKE 'trip_admin_%' OR p.proname IN
         ('trip_public', 'trip_request_dates', 'trip_travel_links_public', 'trips_public', 'trip_register', 'trip_withdraw', 'trips_mine'))
       AND NOT bool_or(p.proname = 'trip_admin_json') AS clients_cannot_call_internal_functions
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname ~ '^trips?_' AND has_function_privilege('authenticated', p.oid, 'EXECUTE');

SELECT count(*) = 4 AS four_trips_loaded FROM public.trips
WHERE slug IN ('la-rapita-april-2027', 'la-rapita-july-2027', 'la-rapita-august-2027', 'la-rapita-october-2027')
  AND extract(isodow FROM arrival_date) = 2 AND departure_date = arrival_date + 4 AND price_amount = 490;

SELECT count(DISTINCT category) = 4 AS links_loaded FROM public.trip_travel_links;

-- Behaviour ---------------------------------------------------------------------
-- Needs two active clients that are not Admins, and one Admin.

BEGIN;

CREATE FUNCTION pg_temp.as_user(p uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', CASE WHEN p IS NULL THEN '' ELSE json_build_object('sub', p, 'role', 'authenticated')::text END, true);
$$;
-- Runs a statement and returns the error code raised, or 'ok'.
CREATE FUNCTION pg_temp.try(q text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE q;
  RETURN 'ok';
EXCEPTION WHEN raise_exception OR insufficient_privilege THEN
  RETURN SQLERRM;
END;
$$;
CREATE FUNCTION pg_temp.person(n text, extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('first_name', n, 'last_name', 'Test', 'date_of_birth', '1990-01-01', 'phone', '+41790000001', 'playtomic_level', 3.5) || extra;
$$;
CREATE FUNCTION pg_temp.trip(extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'slug', 'sql-test-' || substr(gen_random_uuid()::text, 1, 8), 'name', 'SQL test',
    'arrival_date', d, 'departure_date', d + 4, 'training_dates', jsonb_build_array(d + 1, d + 2, d + 3),
    'training_start', '09:30', 'training_end', '11:30', 'match_start', '17:00', 'match_end', '18:30',
    'small_club', 'Small', 'large_club', 'Large', 'price_amount', 490, 'max_places', 16, 'min_places', 8,
    'decision_date', d - 28, 'closing_date', d - 14, 'emergency_contact', 'x', 'is_private', false) || extra
  FROM (SELECT public.trips_today() + 60 AS d) x;
$$;

DO $test$
DECLARE
  a uuid; b uuid; adm uuid; child_a uuid; child_b uuid;
  t jsonb; k text; tid uuid; reg jsonb; key1 uuid := gen_random_uuid(); n integer; j jsonb; i integer;
BEGIN
  SELECT id INTO a FROM public.profiles WHERE role = 'student' AND is_active ORDER BY created_at, id LIMIT 1;
  SELECT id INTO b FROM public.profiles WHERE role = 'student' AND is_active AND id <> a ORDER BY created_at, id LIMIT 1;
  SELECT id INTO adm FROM public.profiles WHERE role = 'admin' AND is_active LIMIT 1;
  ASSERT a IS NOT NULL AND b IS NOT NULL AND adm IS NOT NULL, 'needs two clients and one admin';
  PERFORM pg_temp.as_user(adm);
  UPDATE public.profiles SET first_name = 'Test', last_name = 'Client', phone = '+41790000000', address = 'x 1', postal_code = '5612',
    city = 'Villmergen', country_code = 'CH', email = COALESCE(email, id || '@example.test') WHERE id IN (a, b);
  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
    VALUES (a, 'Kid', 'A', public.trips_today() - 3650) RETURNING id INTO child_a;
  INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth)
    VALUES (b, 'Kid', 'B', public.trips_today() - 3650) RETURNING id INTO child_b;

  -- US1: only an Admin; publishing needs clubs and emergency contact.
  PERFORM pg_temp.as_user(a);
  ASSERT pg_temp.try('SELECT public.trip_admin_save(pg_temp.trip())') = 'forbidden', 'client cannot create a trip';
  ASSERT pg_temp.try('SELECT public.trip_admin_list()') = 'forbidden', 'client cannot list as admin';
  PERFORM pg_temp.as_user(adm);
  t := public.trip_admin_save(pg_temp.trip('{"small_club": ""}'));
  ASSERT pg_temp.try(format('SELECT public.trip_admin_publish(%L, true)', t->>'id')) = 'club_required', 'club required';
  t := public.trip_admin_save(pg_temp.trip('{"emergency_contact": ""}'));
  ASSERT pg_temp.try(format('SELECT public.trip_admin_publish(%L, true)', t->>'id')) = 'emergency_contact_required', 'contact required';
  ASSERT pg_temp.try('SELECT public.trip_admin_save(pg_temp.trip(jsonb_build_object(''closing_date'', public.trips_today() + 53)))')
    = 'invalid_trip', 'closing date at least 8 days before arrival';
  ASSERT pg_temp.try('SELECT public.trip_admin_save(pg_temp.trip(''{"arrival_date": "nonsense"}''))') = 'invalid_trip', 'bad date refused';

  t := public.trip_admin_save(pg_temp.trip('{"min_places": 4, "max_places": 6}'));
  k := t->>'slug'; tid := (t->>'id')::uuid;
  ASSERT public.trip_public(k) IS NULL, 'a draft is not public';
  PERFORM pg_temp.as_user(a);
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A'')), ''[]'', ''DE'', ''v1'')', k))
    = 'trip_unavailable', 'no registration on a draft';
  PERFORM pg_temp.as_user(adm);
  PERFORM public.trip_admin_publish(tid, true);

  -- US2: public data, without personal data.
  PERFORM pg_temp.as_user(NULL);
  j := public.trip_public(k);
  ASSERT j->>'label' = 'open' AND (j->>'missing')::int = 4 AND (j->>'places_left')::int = 6, 'public state';
  ASSERT NOT j ? 'id' AND NOT j ? 'emergency_contact' AND NOT j ? 'share_token', 'no internal data';

  -- US3: who can register, and with what.
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A'')), ''[]'', ''DE'', ''v1'')', k))
    = 'unauthenticated', 'visitor cannot register';
  PERFORM pg_temp.as_user(a);
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), ''[]'', ''["Partner"]'', ''DE'', ''v1'')', k)) = 'no_participants', 'companions only';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A'')), ''[]'', ''DE'', '''')', k)) = 'terms_required', 'terms';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A'') - ''playtomic_level''), ''[]'', ''DE'', ''v1'')', k)) = 'level_required', 'level';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A'', ''{"playtomic_level": 9}'')), ''[]'', ''DE'', ''v1'')', k)) = 'level_required', 'level range';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A'') - ''phone''), ''[]'', ''DE'', ''v1'')', k)) = 'phone_required', 'phone';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A'', ''{"date_of_birth": "x"}'')), ''[]'', ''DE'', ''v1'')', k)) = 'invalid_participant', 'bad birth date';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(jsonb_build_object(''child_id'', %L, ''playtomic_level'', 1)), ''[]'', ''DE'', ''v1'')', k, child_a)) = 'responsible_adult_required', 'minor needs an adult';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(jsonb_build_object(''child_id'', %L, ''playtomic_level'', 1)), ''[]'', ''DE'', ''v1'')', k, child_b)) = 'child_not_owned', 'another parent''s child';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), (SELECT jsonb_agg(pg_temp.person(''P'' || g)) FROM generate_series(1, 7) g), ''[]'', ''DE'', ''v1'')', k)) = 'not_enough_places', 'too many people';
  ASSERT pg_temp.try(format('SELECT public.trip_register(%L, gen_random_uuid(), jsonb_build_array(pg_temp.person(''A''), pg_temp.person(''a '')), ''[]'', ''DE'', ''v1'')', k)) = 'already_registered', 'same person twice';
  ASSERT public.trip_taken(tid) = 0, 'a refused registration leaves nothing';

  reg := public.trip_register(k, key1, jsonb_build_array(
    pg_temp.person('A', '{"unit_price": 1, "whatsapp_consent": true, "health_info": "asthma"}'),
    jsonb_build_object('child_id', child_a, 'first_name', 'Hacked', 'level_band', 'beginner', 'whatsapp_consent', true,
      'responsible_name', 'A Test', 'responsible_phone', '+41790000001', 'responsible_stays', true)), '["Partner"]', 'es', 'v1');
  ASSERT (reg->>'total_amount')::numeric = 980, 'price comes from the trip';
  ASSERT reg->'participants'->1->>'first_name' = 'Kid', 'child data comes from the database';
  ASSERT reg->'companions' = '["Partner"]'::jsonb AND public.trip_taken(tid) = 2, 'a companion takes no place';
  ASSERT (reg->>'can_withdraw')::boolean, 'can withdraw before confirmation';
  ASSERT public.trip_register(k, key1, jsonb_build_array(pg_temp.person('Z')), '[]', 'es', 'v1')->>'id' = reg->>'id', 'same submission, same registration';
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE registration_id = (reg->>'id')::uuid AND kind = 'registered') = 1, 'one email';
  ASSERT jsonb_array_length(public.trip_whatsapp_numbers(tid)) = 1, 'a repeated number appears once';
  ASSERT jsonb_array_length(public.trips_mine()) >= 1, 'my trips';

  -- Another client sees and changes nothing.
  PERFORM pg_temp.as_user(b);
  ASSERT pg_temp.try(format('SELECT public.trip_withdraw(%L)', reg->>'id')) = 'not_found', 'not another client''s';
  ASSERT NOT public.trips_mine() @> jsonb_build_array(jsonb_build_object('id', reg->>'id')), 'not in another client''s list';
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.trip_registrations WHERE id = (reg->>'id')::uuid;
  RESET ROLE;
  ASSERT n = 0, 'RLS hides it';

  -- FR-003, FR-004: old price kept; accepted conditions locked.
  PERFORM pg_temp.as_user(adm);
  t := public.trip_admin_list() -> 0;
  SELECT public.trip_admin_json(x) INTO t FROM public.trips x WHERE id = tid;
  PERFORM public.trip_admin_save(t || '{"price_amount": 550}');
  ASSERT (SELECT total_amount FROM public.trip_registrations WHERE id = (reg->>'id')::uuid) = 980, 'accepted price kept';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_save(%L)', t || '{"min_places": 5}')) = 'condition_locked', 'minimum locked';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_save(%L)', t || jsonb_build_object('decision_date', (t->>'decision_date')::date + 1))) = 'condition_locked', 'decision date locked';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_save(%L)', t || '{"match_start": "17:30"}')) = 'change_needs_confirmation', 'times ask first';
  ASSERT pg_temp.try(format('SELECT public.trip_admin_delete(%L)', tid)) = 'has_registrations', 'a trip with registrations stays';

  -- US4: the minimum confirms the trip; late withdrawal refused.
  PERFORM pg_temp.as_user(b);
  j := public.trip_register(k, gen_random_uuid(), jsonb_build_array(pg_temp.person('B1', '{"phone": "+41790000002"}'), pg_temp.person('B2', '{"phone": "+41790000002"}')), '[]', 'DE', 'v1');
  ASSERT (SELECT confirmed_at IS NOT NULL AND confirmed_by IS NULL FROM public.trips WHERE id = tid), 'confirmed at the minimum';
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE trip_id = tid AND kind = 'confirmed') = 2, 'one confirmation per registration';
  ASSERT pg_temp.try(format('SELECT public.trip_withdraw(%L)', j->>'id')) = 'trip_confirmed', 'no withdrawal after confirmation';

  -- R-09: an important change opens the right to withdraw.
  PERFORM pg_temp.as_user(adm);
  SELECT public.trip_admin_json(x) INTO t FROM public.trips x WHERE id = tid;
  ASSERT pg_temp.try(format('SELECT public.trip_admin_save(%L)', t || '{"large_club": "Other"}')) = 'change_needs_confirmation', 'important change asks first';
  PERFORM public.trip_admin_save(t || '{"large_club": "Other"}', true);
  ASSERT (SELECT count(*) FROM public.trip_messages WHERE trip_id = tid AND kind = 'changed') = 2, 'clients are told';
  PERFORM pg_temp.as_user(b);
  PERFORM public.trip_withdraw((j->>'id')::uuid);
  ASSERT public.trip_taken(tid) = 2, 'places released';
  ASSERT (SELECT confirmed_at IS NOT NULL FROM public.trips WHERE id = tid), 'stays confirmed';
  ASSERT pg_temp.try(format('SELECT public.trip_withdraw(%L)', j->>'id')) = 'already_cancelled', 'only once';

  -- US7: private trips and requests.
  PERFORM pg_temp.as_user(adm);
  t := public.trip_admin_save(pg_temp.trip('{"is_private": true}'));
  PERFORM public.trip_admin_publish((t->>'id')::uuid, true);
  PERFORM pg_temp.as_user(NULL);
  ASSERT public.trip_public(t->>'slug') IS NULL, 'a private trip does not open by its address';
  ASSERT public.trip_public(t->>'share_token') IS NOT NULL, 'it opens with its link';
  ASSERT NOT public.trips_public()::text LIKE '%' || (t->>'share_token') || '%', 'never listed';
  FOR i IN 1..3 LOOP
    PERFORM public.trip_request_dates('{"name": "G", "email": "sql-test@example.test", "phone": "12345", "preferred_dates": "May", "group_size": 8}');
  END LOOP;
  ASSERT pg_temp.try('SELECT public.trip_request_dates(''{"name": "G", "email": "sql-test@example.test", "phone": "12345", "preferred_dates": "May", "group_size": 8}'')') = 'too_many_requests', 'limit per email';
  ASSERT pg_temp.try('SELECT public.trip_request_dates(''{"name": "G", "email": "nope", "group_size": 8}'')') = 'invalid_request', 'bad email';
  SELECT count(*) INTO n FROM public.trip_date_requests;
  PERFORM public.trip_request_dates('{"website": "spam", "email": "robot@example.test"}');
  ASSERT (SELECT count(*) FROM public.trip_date_requests) = n, 'robots are ignored';
  PERFORM pg_temp.as_user(a);
  ASSERT pg_temp.try('SELECT public.trip_admin_requests()') = 'forbidden', 'client cannot read requests';
  PERFORM pg_temp.as_user(adm);
  SELECT to_jsonb(q) INTO j FROM public.trip_date_requests q WHERE email = 'sql-test@example.test' LIMIT 1;
  ASSERT pg_temp.try(format('SELECT public.trip_admin_answer_request(%L, true, %L)', j->>'id', tid)) = 'private_trip_required', 'needs a private trip';
  PERFORM public.trip_admin_answer_request((j->>'id')::uuid, true, (t->>'id')::uuid);
  ASSERT pg_temp.try(format('SELECT public.trip_admin_answer_request(%L, false)', j->>'id')) = 'already_answered', 'answered once';

  -- US2b: links.
  ASSERT pg_temp.try('SELECT public.trip_admin_save_link(''{"category": "hotel", "name": "X", "url": "javascript:alert(1)"}'')') = 'invalid_link', 'https only';
  PERFORM public.trip_admin_save_link('{"category": "hotel", "name": "SQL hidden", "url": "https://example.test", "is_visible": false}');
  ASSERT NOT public.trip_travel_links_public()::text LIKE '%SQL hidden%', 'hidden link';
  PERFORM pg_temp.as_user(a);
  ASSERT pg_temp.try('SELECT public.trip_admin_save_link(''{"category": "hotel", "name": "X", "url": "https://example.test"}'')') = 'forbidden', 'client cannot edit links';
END;
$test$;

SELECT true AS behaviour_ok;
ROLLBACK;
