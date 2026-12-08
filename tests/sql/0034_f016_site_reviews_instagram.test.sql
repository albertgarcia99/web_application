-- Assertions for 0034_f016_site_reviews_instagram (feature 016).
-- Static checks are read only. Every SELECT must return true.
-- The behaviour block always ends in an exception, so nothing it writes stays,
-- even when the client auto-commits; its message starts with PASSED or SKIPPED.

-- Static checks ---------------------------------------------------------------

SELECT
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.site_reviews'::regclass) AS reviews_rls,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.instagram_feed'::regclass) AS instagram_rls,
  -- 1. anon reads nothing from the table, only through the public function.
  NOT has_table_privilege('anon', 'public.site_reviews', 'SELECT') AS anon_no_table,
  has_function_privilege('anon', 'public.list_public_site_reviews(integer)', 'EXECUTE') AS anon_public_list,
  NOT has_function_privilege('anon', 'public.site_reviews_admin_list()', 'EXECUTE') AS anon_no_admin_list,
  -- No one deletes a review (only the account cascade).
  NOT has_table_privilege('authenticated', 'public.site_reviews', 'DELETE') AS no_delete,
  NOT has_table_privilege('authenticated', 'public.site_reviews', 'TRUNCATE') AS no_truncate,
  (SELECT count(*) = 0 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'site_reviews' AND cmd IN ('DELETE', 'ALL')) AS no_delete_policy,
  (SELECT count(*) = 2 FROM pg_trigger
    WHERE tgrelid = 'public.site_reviews'::regclass
      AND tgname IN ('site_reviews_before_insert', 'site_reviews_before_update')) AS triggers,
  (SELECT count(*) = 1 FROM pg_constraint
    WHERE conrelid = 'public.site_reviews'::regclass AND conname = 'site_reviews_one_per_author') AS one_per_author,
  -- 6. instagram_feed: no writes from the web, no reads for anon.
  NOT has_table_privilege('anon', 'public.instagram_feed', 'SELECT') AS ig_anon_no_read,
  NOT has_table_privilege('authenticated', 'public.instagram_feed', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.instagram_feed', 'UPDATE')
    AND NOT has_table_privilege('authenticated', 'public.instagram_feed', 'DELETE') AS ig_no_web_writes,
  (SELECT count(*) = 1 FROM public.instagram_feed WHERE id = 1) AS ig_singleton_row,
  -- The public function never returns author data.
  (SELECT count(*) = 0 FROM information_schema.routines r
    JOIN information_schema.parameters p ON p.specific_name = r.specific_name
    WHERE r.routine_schema = 'public' AND r.routine_name = 'list_public_site_reviews'
      AND p.parameter_mode = 'OUT' AND p.parameter_name IN ('author_id', 'author_email', 'email')) AS public_list_no_author;

-- Behaviour (always rolled back) ------------------------------------------------

DO $$
DECLARE
  author uuid;
  other uuid;
  admin_id uuid;
  r public.site_reviews;
  n integer;
  failed boolean;
BEGIN
  SELECT id INTO author FROM public.profiles WHERE role IS DISTINCT FROM 'admin' ORDER BY id LIMIT 1;
  SELECT id INTO other FROM public.profiles WHERE role IS DISTINCT FROM 'admin' AND id <> author ORDER BY id LIMIT 1;
  SELECT id INTO admin_id FROM public.profiles WHERE role = 'admin' ORDER BY id LIMIT 1;
  IF author IS NULL OR other IS NULL OR admin_id IS NULL THEN
    RAISE EXCEPTION 'SKIPPED: need two clients and one admin';
  END IF;
  DELETE FROM public.site_reviews WHERE author_id IN (author, other);

  -- 3. The author inserts; even sending 'published' it stays pending.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', author, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.site_reviews (author_id, rating, body, display_name, status)
  VALUES (author, 5, '  Great coaches  ', ' Anna ', 'published') RETURNING * INTO r;
  IF r.status <> 'pending' OR r.body <> 'Great coaches' OR r.display_name <> 'Anna' THEN
    RAISE EXCEPTION 'insert not forced to pending/trimmed: %', row_to_json(r);
  END IF;

  -- The author cannot write a review in someone else's name.
  failed := false;
  BEGIN
    INSERT INTO public.site_reviews (author_id, rating, body, display_name) VALUES (other, 4, 'x', 'x');
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'insert for another author was allowed'; END IF;

  -- 4. The author edits while pending; status stays pending.
  UPDATE public.site_reviews SET body = 'Great coaches!', status = 'published' WHERE author_id = author RETURNING * INTO r;
  IF r.status <> 'pending' OR r.body <> 'Great coaches!' THEN RAISE EXCEPTION 'author update not kept pending'; END IF;
  RESET ROLE;

  -- 2. Another client does not see it.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.site_reviews WHERE author_id = author;
  IF n <> 0 THEN RAISE EXCEPTION 'other client sees the review'; END IF;
  failed := false;
  BEGIN PERFORM * FROM public.site_reviews_admin_list();
  EXCEPTION WHEN insufficient_privilege THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'admin list open to a client'; END IF;
  RESET ROLE;

  -- 1. Not published yet: the public list does not show it.
  SET LOCAL ROLE anon;
  SELECT count(*) INTO n FROM public.list_public_site_reviews(12) l WHERE l.body = 'Great coaches!';
  IF n <> 0 THEN RAISE EXCEPTION 'pending review is public'; END IF;
  RESET ROLE;

  -- 5. The admin publishes; cannot change the words; decided_* filled.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.site_reviews_admin_list() a WHERE a.body = 'Great coaches!' AND a.status = 'pending';
  IF n <> 1 THEN RAISE EXCEPTION 'admin list misses the review'; END IF;
  failed := false;
  BEGIN UPDATE public.site_reviews SET body = 'edited by admin' WHERE author_id = author;
  EXCEPTION WHEN insufficient_privilege THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'admin changed the text'; END IF;
  UPDATE public.site_reviews SET status = 'published' WHERE author_id = author RETURNING * INTO r;
  IF r.status <> 'published' OR r.decided_by <> admin_id OR r.decided_at IS NULL THEN
    RAISE EXCEPTION 'publish did not record the decision';
  END IF;
  -- 6. The admin reads instagram_feed but cannot write it.
  SELECT count(*) INTO n FROM public.instagram_feed;
  IF n <> 1 THEN RAISE EXCEPTION 'admin cannot read instagram_feed'; END IF;
  failed := false;
  BEGIN UPDATE public.instagram_feed SET status = 'connected';
  EXCEPTION WHEN insufficient_privilege THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'admin wrote instagram_feed from the web'; END IF;
  RESET ROLE;

  -- 1. Now public, without author data.
  SET LOCAL ROLE anon;
  SELECT count(*) INTO n FROM public.list_public_site_reviews(12) l WHERE l.body = 'Great coaches!' AND l.display_name = 'Anna';
  IF n <> 1 THEN RAISE EXCEPTION 'published review not public'; END IF;
  RESET ROLE;

  -- 4. Once published, the author can no longer edit it.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', author, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.site_reviews SET body = 'changed after publishing' WHERE author_id = author;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'author edited a published review'; END IF;
  RESET ROLE;

  -- The rating check refuses 6 stars.
  failed := false;
  BEGIN INSERT INTO public.site_reviews (author_id, rating, body, display_name) VALUES (other, 6, 'x', 'x');
  EXCEPTION WHEN check_violation THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION '6 stars accepted'; END IF;

  RAISE EXCEPTION 'PASSED: site_reviews and instagram_feed behave as specified';
END;
$$;
