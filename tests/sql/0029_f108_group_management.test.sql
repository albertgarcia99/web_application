-- Assertions for 0029_f108_group_management (feature 014).
-- Static checks are read only. Every SELECT must return true.
-- The behaviour block always ends in an exception, so nothing it writes stays,
-- even when the client auto-commits; its message starts with PASSED or SKIPPED.

-- Static checks ---------------------------------------------------------------

SELECT
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.locations'::regclass) AS locations_rls,
  (SELECT count(*) = 0 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'locations' AND cmd IN ('DELETE', 'ALL')) AS locations_no_delete_policy,
  NOT has_table_privilege('authenticated', 'public.groups', 'DELETE') AS groups_no_delete,
  (SELECT count(*) = 4 FROM pg_constraint
    WHERE conrelid = 'public.groups'::regclass
      AND conname IN ('groups_program_check', 'groups_label_check', 'groups_age_range_check', 'groups_ages_kids_only_check')) AS group_checks,
  (SELECT count(*) = 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'groups_one_active_slot') AS slot_index,
  (SELECT count(*) = 1 FROM pg_trigger WHERE tgrelid = 'public.groups'::regclass AND tgname = 'trg_guard_group_change') AS group_trigger,
  (SELECT count(*) = 1 FROM pg_trigger WHERE tgrelid = 'public.memberships'::regclass AND tgname = 'trg_enforce_group_capacity') AS capacity_trigger,
  (SELECT reloptions @> ARRAY['security_invoker=true'] FROM pg_class WHERE oid = 'public.group_overview'::regclass) AS overview_invoker,
  has_function_privilege('anon', 'public.list_public_kids_groups(integer)', 'EXECUTE') AS public_kids_for_anon,
  NOT has_function_privilege('anon', 'public.group_places_taken(uuid)', 'EXECUTE') AS places_not_for_anon,
  (SELECT count(*) = 1 FROM public.locations WHERE name = 'Villmergen') AS villmergen;

-- Seeded Groups -----------------------------------------------------------------

SELECT
  (SELECT count(*) = 10 FROM public.groups WHERE is_active AND program = 'adults') AS adults_10,
  (SELECT count(*) = 13 FROM public.groups WHERE is_active AND program = 'kids') AS kids_13,
  (SELECT count(*) = 1 FROM public.groups
    WHERE name = 'Miércoles 14:00–15:00 Villmergen 4–6 años' AND capacity = 8 AND min_age = 4 AND max_age = 6) AS small_kids_group,
  (SELECT count(*) = 1 FROM public.groups WHERE name = 'Lunes 18:00–19:30 Villmergen' AND capacity = 4) AS monday_adults,
  (SELECT count(DISTINCT name) = count(*) FROM public.groups WHERE is_active) AS names_unique;

-- Behaviour (always rolled back) ------------------------------------------------

DO $$
DECLARE
  client uuid;
  g uuid;
  kids_g uuid;
  n text;
  m1 uuid;
  failed boolean;
BEGIN
  SELECT id INTO client FROM public.profiles WHERE is_active AND role IS DISTINCT FROM 'admin' LIMIT 1;
  IF client IS NULL THEN
    RAISE EXCEPTION 'SKIPPED: no active client';
  END IF;

  -- The name builds itself and follows changes.
  INSERT INTO public.groups (name, program, weekday, start_time, end_time, capacity, label)
  VALUES ('x', 'adults', 0, '07:00', '08:00', 1, 'Test') RETURNING id, name INTO g, n;
  IF n IS DISTINCT FROM 'Domingo 07:00–08:00 Villmergen Test' THEN RAISE EXCEPTION 'bad name: %', n; END IF;
  UPDATE public.groups SET end_time = '08:30' WHERE id = g RETURNING name INTO n;
  IF n IS DISTINCT FROM 'Domingo 07:00–08:30 Villmergen Test' THEN RAISE EXCEPTION 'name did not follow: %', n; END IF;

  -- Invalid values are refused.
  failed := false;
  BEGIN INSERT INTO public.groups (name, weekday, start_time, end_time) VALUES ('x', 0, '09:00', '08:00');
  EXCEPTION WHEN check_violation THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'end before start accepted'; END IF;

  failed := false;
  BEGIN INSERT INTO public.groups (name, program, weekday, start_time, end_time, min_age) VALUES ('x', 'adults', 0, '09:00', '10:00', 5);
  EXCEPTION WHEN check_violation THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'ages on an adult group accepted'; END IF;

  failed := false;
  BEGIN INSERT INTO public.groups (name, program, weekday, start_time, end_time, capacity, label) VALUES ('x', 'adults', 0, '07:00', '08:30', 1, 'Test');
  EXCEPTION WHEN unique_violation THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'duplicate slot accepted'; END IF;

  -- Capacity: one place, one member; the second is refused.
  INSERT INTO public.memberships (user_id, group_id, monthly_price_amount, status)
  VALUES (client, g, 100, 'pending_payment') RETURNING id INTO m1;

  failed := false;
  BEGIN UPDATE public.groups SET capacity = 0 WHERE id = g;
  EXCEPTION WHEN check_violation THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'capacity below places taken accepted'; END IF;

  failed := false;
  BEGIN UPDATE public.groups SET is_active = false WHERE id = g;
  EXCEPTION WHEN check_violation THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'deactivation with a member accepted'; END IF;

  -- A Membership never uses a kids Group.
  SELECT id INTO kids_g FROM public.groups WHERE program = 'kids' AND is_active LIMIT 1;
  failed := false;
  BEGIN UPDATE public.memberships SET group_id = kids_g WHERE id = m1;
  EXCEPTION WHEN check_violation THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'membership in a kids group accepted'; END IF;

  -- Public kids list: age filter, kids only.
  IF NOT EXISTS (SELECT 1 FROM public.list_public_kids_groups(7) WHERE name LIKE '%6–8 años') THEN
    RAISE EXCEPTION 'age 7 misses the 6–8 group';
  END IF;
  IF EXISTS (SELECT 1 FROM public.list_public_kids_groups(7) WHERE name LIKE '%8–10 años') THEN
    RAISE EXCEPTION 'age 7 sees the 8–10 group';
  END IF;
  IF EXISTS (SELECT 1 FROM public.list_public_kids_groups(NULL) AS k JOIN public.groups AS gg ON gg.id = k.id WHERE gg.program <> 'kids') THEN
    RAISE EXCEPTION 'public list returns an adult group';
  END IF;

  RAISE EXCEPTION 'PASSED: 0029 behaviour checks';
END $$;
