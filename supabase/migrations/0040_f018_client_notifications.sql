-- 0040: client notifications (feature 018, owner decision 2026-12-16).
--
-- Adds what four new client emails need:
--   1. a reminder about 24 hours before a lesson with a time, or before a camp
--      (hourly pg_cron job calling the activity-reminders Edge Function);
--   2. a welcome email for accounts created from now on (existing accounts are
--      backfilled as already welcomed, so they never get it);
--   3. a notice to clients when the admin announces a new clothing round;
--   4. the client's website language, so emails use it.
--
-- Additive only: two nullable columns, one new table, new functions, one cron
-- job. No existing data changes except the backfill rows in the new table.
--
-- Undo: SELECT cron.unschedule('activity-reminders'); drop the new functions,
-- the client_email_deliveries table and the two columns.

-- 1. Columns ------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_language text
  CHECK (preferred_language IN ('EN', 'ES', 'DE', 'FR', 'IT'));

ALTER TABLE public.clothing_rounds
  ADD COLUMN IF NOT EXISTS notified_at timestamptz;

-- 2. One row per email that may go out only once -------------------------------

CREATE TABLE IF NOT EXISTS public.client_email_deliveries (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text NOT NULL CHECK (kind IN ('activity_reminder', 'welcome', 'clothing_round_notice')),
  subject_id    uuid NOT NULL,
  recipient_id  uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'sent', 'existing')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  sent_at       timestamptz,
  CONSTRAINT client_email_deliveries_once UNIQUE (kind, subject_id, recipient_id)
);
CREATE INDEX IF NOT EXISTS client_email_deliveries_recipient_idx
  ON public.client_email_deliveries (recipient_id);

ALTER TABLE public.client_email_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_email_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_email_deliveries TO service_role;

-- Every account that exists today counts as already welcomed.
INSERT INTO public.client_email_deliveries (kind, subject_id, recipient_id, status)
SELECT 'welcome', p.id, p.id, 'existing'
FROM public.profiles p
ON CONFLICT ON CONSTRAINT client_email_deliveries_once DO NOTHING;

-- 3. Language -------------------------------------------------------------------

-- The client's language for emails: what they last used on the website, else
-- their last clothing order or kids registration, else German.
CREATE OR REPLACE FUNCTION public.client_language(p_user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT p.preferred_language FROM public.profiles p WHERE p.id = p_user),
    (SELECT o.language FROM public.clothing_orders o WHERE o.client_id = p_user ORDER BY o.created_at DESC LIMIT 1),
    (SELECT r.language FROM public.kids_registrations r WHERE r.parent_id = p_user ORDER BY r.created_at DESC LIMIT 1),
    'DE'
  );
$$;

-- Called by the website for the signed-in client. Own row only.
CREATE OR REPLACE FUNCTION public.set_my_language(p_language text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_language IS NULL OR p_language NOT IN ('EN', 'ES', 'DE', 'FR', 'IT') THEN
    RAISE EXCEPTION 'invalid_language' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.profiles
  SET preferred_language = p_language
  WHERE id = (SELECT auth.uid())
    AND is_active
    AND preferred_language IS DISTINCT FROM p_language;
END;
$$;

-- 4. Claim / release / mark sent ---------------------------------------------------

CREATE OR REPLACE FUNCTION public.claim_client_email(p_kind text, p_subject uuid, p_recipient uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO public.client_email_deliveries (kind, subject_id, recipient_id)
  VALUES (p_kind, p_subject, p_recipient)
  ON CONFLICT ON CONSTRAINT client_email_deliveries_once DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id IS NOT NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_client_email(p_kind text, p_subject uuid, p_recipient uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.client_email_deliveries
  WHERE kind = p_kind AND subject_id = p_subject AND recipient_id = p_recipient AND status = 'claimed';
$$;

CREATE OR REPLACE FUNCTION public.mark_client_email_sent(p_kind text, p_subject uuid, p_recipient uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.client_email_deliveries
  SET status = 'sent', sent_at = now()
  WHERE kind = p_kind AND subject_id = p_subject AND recipient_id = p_recipient AND status = 'claimed';
$$;

-- 5. Reminders due ------------------------------------------------------------------
-- Lessons with a date and time, and camp registrations, that start between 2 and
-- 24 hours from p_now (Swiss time), were created more than 12 hours ago, are not
-- cancelled, belong to an active client with an email and have no reminder yet.

CREATE OR REPLACE FUNCTION public.activity_reminders_due(p_now timestamptz DEFAULT now())
RETURNS TABLE (
  kind text,
  subject_id uuid,
  recipient_id uuid,
  email text,
  first_name text,
  language text,
  title text,
  child_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  start_date date,
  end_date date,
  all_day boolean,
  schedule_text text,
  practical_info text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH lessons AS (
    SELECT b.id, b.user_id, b.lesson_name, b.booking_date,
           ((b.booking_date + b.start_time) AT TIME ZONE 'Europe/Zurich') AS starts_at,
           CASE
             WHEN b.end_time IS NOT NULL AND b.end_time > b.start_time
               THEN ((b.booking_date + b.end_time) AT TIME ZONE 'Europe/Zurich')
             ELSE ((b.booking_date + b.start_time) AT TIME ZONE 'Europe/Zurich')
                  + make_interval(mins => COALESCE(NULLIF(b.duration_minutes, 0), 60))
           END AS ends_at
    FROM public.bookings b
    WHERE b.booking_date IS NOT NULL
      AND b.start_time IS NOT NULL
      AND b.status <> 'cancelled'
      AND b.payment_status <> 'cancelled'
      AND b.created_at < p_now - interval '12 hours'
  ),
  camps AS (
    SELECT r.id, r.parent_id, r.camp_name,
           concat_ws(' ', r.child_first_name, r.child_last_name) AS child_name,
           r.camp_start_date, r.camp_end_date,
           ((r.camp_start_date + COALESCE(c.daily_start_time, time '09:00')) AT TIME ZONE 'Europe/Zurich') AS starts_at,
           ((r.camp_end_date + COALESCE(c.daily_end_time, time '17:00')) AT TIME ZONE 'Europe/Zurich') AS ends_at,
           COALESCE(NULLIF(btrim(r.camp_schedule_text), ''), c.schedule_text) AS schedule_text,
           c.practical_info
    FROM public.camp_registrations r
    JOIN public.camps c ON c.id = r.camp_id
    WHERE r.status <> 'cancelled'
      AND r.created_at < p_now - interval '12 hours'
  )
  SELECT 'lesson', l.id, p.id, p.email, p.first_name, public.client_language(p.id),
         l.lesson_name, NULL::text, l.starts_at, l.ends_at, l.booking_date, l.booking_date, false,
         NULL::text, NULL::text
  FROM lessons l
  JOIN public.profiles p ON p.id = l.user_id
  WHERE l.starts_at > p_now + interval '2 hours'
    AND l.starts_at <= p_now + interval '24 hours'
    AND p.is_active
    AND NULLIF(btrim(p.email), '') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.client_email_deliveries d
      WHERE d.kind = 'activity_reminder' AND d.subject_id = l.id AND d.recipient_id = p.id
    )
  UNION ALL
  SELECT 'camp', k.id, p.id, p.email, p.first_name, public.client_language(p.id),
         k.camp_name, k.child_name, k.starts_at, k.ends_at, k.camp_start_date, k.camp_end_date, true,
         k.schedule_text, k.practical_info
  FROM camps k
  JOIN public.profiles p ON p.id = k.parent_id
  WHERE k.starts_at > p_now + interval '2 hours'
    AND k.starts_at <= p_now + interval '24 hours'
    AND p.is_active
    AND NULLIF(btrim(p.email), '') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.client_email_deliveries d
      WHERE d.kind = 'activity_reminder' AND d.subject_id = k.id AND d.recipient_id = p.id
    );
$$;

-- 6. Clothing round notice ------------------------------------------------------------

-- How many clients would receive the notice now (for the admin's confirmation).
CREATE OR REPLACE FUNCTION public.clothing_round_notice_preview(p_round_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)::integer
  FROM public.profiles p
  WHERE p.is_active
    AND NULLIF(btrim(p.email), '') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.client_email_deliveries d
      WHERE d.kind = 'clothing_round_notice' AND d.subject_id = p_round_id AND d.recipient_id = p.id
    );
$$;

-- Marks the round as announced and claims every client that has not had the
-- notice for it yet. Returns those clients; the Edge Function emails them and
-- releases the claims of any email that could not be sent.
CREATE OR REPLACE FUNCTION public.clothing_round_claim_notice(p_round_id uuid)
RETURNS TABLE (recipient_id uuid, email text, first_name text, language text, round_name text, notified_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_round public.clothing_rounds%ROWTYPE;
BEGIN
  SELECT * INTO v_round FROM public.clothing_rounds WHERE id = p_round_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_round.closed_at IS NOT NULL THEN
    RAISE EXCEPTION 'round_closed' USING ERRCODE = 'P0001';
  END IF;
  IF v_round.notified_at IS NULL THEN
    UPDATE public.clothing_rounds SET notified_at = now() WHERE id = p_round_id
    RETURNING * INTO v_round;
  END IF;

  RETURN QUERY
  WITH claimed AS (
    INSERT INTO public.client_email_deliveries (kind, subject_id, recipient_id)
    SELECT 'clothing_round_notice', p_round_id, p.id
    FROM public.profiles p
    WHERE p.is_active AND NULLIF(btrim(p.email), '') IS NOT NULL
    ON CONFLICT ON CONSTRAINT client_email_deliveries_once DO NOTHING
    RETURNING client_email_deliveries.recipient_id
  )
  SELECT p.id, p.email, p.first_name, public.client_language(p.id), v_round.name, v_round.notified_at
  FROM claimed c
  JOIN public.profiles p ON p.id = c.recipient_id;
END;
$$;

-- 7. Privileges -------------------------------------------------------------------------

REVOKE EXECUTE ON FUNCTION public.client_language(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_client_email(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_client_email(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_client_email_sent(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.activity_reminders_due(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.clothing_round_notice_preview(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.clothing_round_claim_notice(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_my_language(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.client_language(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_client_email(text, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_client_email(text, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_client_email_sent(text, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.activity_reminders_due(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.clothing_round_notice_preview(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.clothing_round_claim_notice(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_my_language(text) TO authenticated;

-- 8. Hourly reminder job (minute 15) ------------------------------------------------------
-- Same pattern and secret as kids-collection-run (0031); no new secret.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'activity-reminders') THEN
    PERFORM cron.unschedule('activity-reminders');
  END IF;
END $$;

SELECT cron.schedule(
  'activity-reminders',
  '15 * * * *',
  $cmd$
    SELECT net.http_post(
      url := 'https://jokjxpogvwxbwdaroqkc.supabase.co/functions/v1/activity-reminders', -- pragma: allowlist secret
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-scheduler-secret', public.billing_get_secret('bexio_scheduler_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cmd$
);
