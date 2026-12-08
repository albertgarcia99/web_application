-- ============================================================================
-- Migration: 0034_f016_site_reviews_instagram
-- Feature  : 016 Home of the new web (/new): real Instagram and real reviews
--
-- 1. site_reviews: one review per account. The author writes it, it is always
--    stored as 'pending', and only an Admin publishes, rejects or hides it.
-- 2. list_public_site_reviews(): the published reviews for the home page,
--    without any author data (no author_id, no email).
-- 3. site_reviews_admin_list(): every review plus the author's name and email,
--    for the Admin only.
-- 4. instagram_feed: one row with the Instagram connection status and the
--    cached posts. Only the instagram-feed Edge Function (service role)
--    writes it. The token itself lives in Vault (billing_*_secret from 0003);
--    this table only keeps the secret's NAME.
--
-- Not applied until the person gives an explicit yes for it. Confirm with
-- `supabase migration list` that 0034 is still free (015 takes 0033).
-- Nothing existing changes. No data is deleted.
-- ============================================================================

-- 1. site_reviews --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.site_reviews (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating        smallint NOT NULL,
  body          text NOT NULL,
  display_name  text NOT NULL,
  status        text NOT NULL DEFAULT 'pending',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  decided_at    timestamptz,
  decided_by    uuid,
  CONSTRAINT site_reviews_one_per_author UNIQUE (author_id),
  CONSTRAINT site_reviews_rating_check CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT site_reviews_body_check CHECK (char_length(btrim(body)) BETWEEN 1 AND 500),
  CONSTRAINT site_reviews_display_name_check CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 60),
  CONSTRAINT site_reviews_status_check CHECK (status IN ('pending', 'published', 'rejected', 'hidden'))
);

CREATE INDEX IF NOT EXISTS site_reviews_published_idx
  ON public.site_reviews (decided_at DESC) WHERE status = 'published';

COMMENT ON TABLE public.site_reviews IS
  'F016: reviews written by signed-in people. Published only after an Admin approves them.';

ALTER TABLE public.site_reviews ENABLE ROW LEVEL SECURITY;

-- Supabase default privileges give anon/authenticated ALL on new tables.
-- Reset them to exactly what the policies below need.
REVOKE ALL ON public.site_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.site_reviews TO authenticated;
GRANT ALL ON public.site_reviews TO service_role;

DROP POLICY IF EXISTS site_reviews_own_select ON public.site_reviews;
CREATE POLICY site_reviews_own_select ON public.site_reviews
  FOR SELECT TO authenticated
  USING (author_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS site_reviews_own_insert ON public.site_reviews;
CREATE POLICY site_reviews_own_insert ON public.site_reviews
  FOR INSERT TO authenticated
  WITH CHECK (author_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS site_reviews_own_update_pending ON public.site_reviews;
CREATE POLICY site_reviews_own_update_pending ON public.site_reviews
  FOR UPDATE TO authenticated
  USING (author_id = (SELECT auth.uid()) AND status = 'pending')
  WITH CHECK (author_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS site_reviews_admin_select ON public.site_reviews;
CREATE POLICY site_reviews_admin_select ON public.site_reviews
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS site_reviews_admin_update ON public.site_reviews;
CREATE POLICY site_reviews_admin_update ON public.site_reviews
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Triggers: the author can never publish their own review, and an Admin can
-- only change the status of someone else's review, never its words.

CREATE OR REPLACE FUNCTION public.site_reviews_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- The service role (no auth.uid()) may seed any status; everyone else starts pending.
  IF (SELECT auth.uid()) IS NOT NULL THEN
    NEW.status := 'pending';
    NEW.decided_at := NULL;
    NEW.decided_by := NULL;
  END IF;
  NEW.body := btrim(NEW.body);
  NEW.display_name := btrim(NEW.display_name);
  NEW.created_at := now();
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.site_reviews_before_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN
    -- Service role: trusted, keeps what it sends.
    NULL;
  ELSIF public.is_admin() AND uid IS DISTINCT FROM OLD.author_id THEN
    IF NEW.rating IS DISTINCT FROM OLD.rating
       OR NEW.body IS DISTINCT FROM OLD.body
       OR NEW.display_name IS DISTINCT FROM OLD.display_name
       OR NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'admin_cannot_edit_review_text' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.decided_at := now();
      NEW.decided_by := uid;
    ELSE
      NEW.decided_at := OLD.decided_at;
      NEW.decided_by := OLD.decided_by;
    END IF;
  ELSE
    IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'author_cannot_change' USING ERRCODE = '42501';
    END IF;
    NEW.status := 'pending';
    NEW.decided_at := NULL;
    NEW.decided_by := NULL;
    NEW.body := btrim(NEW.body);
    NEW.display_name := btrim(NEW.display_name);
  END IF;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.site_reviews_before_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.site_reviews_before_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS site_reviews_before_insert ON public.site_reviews;
CREATE TRIGGER site_reviews_before_insert
  BEFORE INSERT ON public.site_reviews
  FOR EACH ROW EXECUTE FUNCTION public.site_reviews_before_insert();

DROP TRIGGER IF EXISTS site_reviews_before_update ON public.site_reviews;
CREATE TRIGGER site_reviews_before_update
  BEFORE UPDATE ON public.site_reviews
  FOR EACH ROW EXECUTE FUNCTION public.site_reviews_before_update();

-- 2. Published reviews for everyone -----------------------------------------
-- A SECURITY DEFINER function (like list_public_kids_groups in 0029) instead of
-- a view, so the table keeps no anon grant and no author data can leak.

CREATE OR REPLACE FUNCTION public.list_public_site_reviews(p_limit integer DEFAULT 3)
RETURNS TABLE (
  id uuid,
  rating smallint,
  body text,
  display_name text,
  published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT r.id, r.rating, r.body, r.display_name, coalesce(r.decided_at, r.created_at)
  FROM public.site_reviews AS r
  WHERE r.status = 'published'
  ORDER BY coalesce(r.decided_at, r.created_at) DESC
  LIMIT least(greatest(coalesce(p_limit, 3), 1), 12);
$$;

REVOKE EXECUTE ON FUNCTION public.list_public_site_reviews(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_site_reviews(integer) TO anon, authenticated, service_role;

-- 3. Admin list with author ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.site_reviews_admin_list()
RETURNS TABLE (
  id uuid,
  rating smallint,
  body text,
  display_name text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  decided_at timestamptz,
  author_email text,
  author_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT r.id, r.rating, r.body, r.display_name, r.status,
           r.created_at, r.updated_at, r.decided_at,
           u.email::text, p.full_name::text
    FROM public.site_reviews AS r
    LEFT JOIN auth.users AS u ON u.id = r.author_id
    LEFT JOIN public.profiles AS p ON p.id = r.author_id
    ORDER BY (r.status = 'pending') DESC, r.created_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.site_reviews_admin_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_reviews_admin_list() TO authenticated, service_role;

-- 4. instagram_feed (singleton) ----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.instagram_feed (
  id                  smallint PRIMARY KEY DEFAULT 1,
  status              text NOT NULL DEFAULT 'not_connected',
  token_secret        text,
  token_expires_at    timestamptz,
  token_refreshed_at  timestamptz,
  username            text,
  posts               jsonb NOT NULL DEFAULT '[]'::jsonb,
  fetched_at          timestamptz,
  last_ok_at          timestamptz,
  last_error          text,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT instagram_feed_singleton CHECK (id = 1),
  CONSTRAINT instagram_feed_status_check CHECK (status IN ('not_connected', 'connected', 'requires_reauth')),
  CONSTRAINT instagram_feed_posts_array CHECK (jsonb_typeof(posts) = 'array')
);

COMMENT ON TABLE public.instagram_feed IS
  'F016: Instagram connection status and cached posts. token_secret is a Vault NAME, never the token.';

ALTER TABLE public.instagram_feed ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.instagram_feed FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.instagram_feed TO authenticated;
GRANT ALL ON public.instagram_feed TO service_role;

DROP POLICY IF EXISTS instagram_feed_admin_select ON public.instagram_feed;
CREATE POLICY instagram_feed_admin_select ON public.instagram_feed
  FOR SELECT TO authenticated
  USING (public.is_admin());

INSERT INTO public.instagram_feed (id, status)
VALUES (1, 'not_connected')
ON CONFLICT (id) DO NOTHING;
