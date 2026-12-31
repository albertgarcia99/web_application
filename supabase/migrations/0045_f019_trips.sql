-- ============================================================================
-- Migration: 0045_f019_trips
-- Feature  : 019 bookable trips to La Ràpita
-- Spec     : specs/features/019-trips/
--
-- Adds trips, registrations with participants and companions, refunds, queued
-- messages, requests for other dates and travel links, with the functions the
-- website uses. Places, minimum and duplicates are decided with a lock on the
-- trip row. The browser never writes to these tables directly.
--
-- Additive only: no existing table, row or function changes.
-- Loads four 2027 trips as DRAFTS and the suggested links. Nothing is visible
-- to clients, nobody is charged and no email leaves with this migration: the
-- worker that issues invoices and sends messages arrives with 0046.
--
-- Undo: drop the trip_* / trips_* functions and tables (while they are empty).
-- ============================================================================

-- 1. Tables --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.trips (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug               text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 80),
  share_token        uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  name               text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  arrival_date       date NOT NULL,
  departure_date     date NOT NULL,
  training_dates     date[] NOT NULL,
  training_start     time NOT NULL DEFAULT '09:30',
  training_end       time NOT NULL DEFAULT '11:30',
  match_start        time NOT NULL DEFAULT '17:00',
  match_end          time NOT NULL DEFAULT '18:30',
  small_club         text,
  large_club         text,
  covered_club       text,
  small_club_max     integer NOT NULL DEFAULT 8 CHECK (small_club_max > 0),
  final_club         text CHECK (final_club IN ('small', 'large')),
  price_amount       numeric(10,2) NOT NULL DEFAULT 490 CHECK (price_amount > 0),
  max_places         integer NOT NULL DEFAULT 16,
  min_places         integer NOT NULL DEFAULT 8,
  decision_date      date NOT NULL,
  closing_date       date NOT NULL,
  practical_info     text CHECK (char_length(practical_info) <= 4000),
  emergency_contact  text CHECK (char_length(emergency_contact) <= 300),
  is_private         boolean NOT NULL DEFAULT false,
  published_at       timestamptz,
  confirmed_at       timestamptz,
  confirmed_by       uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  cancelled_at       timestamptz,
  cancel_reason      text CHECK (cancel_reason IN ('minimum_not_reached', 'academy')),
  withdraw_until     date,
  change_count       integer NOT NULL DEFAULT 0,
  weather_minutes    integer NOT NULL DEFAULT 0 CHECK (weather_minutes >= 0),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trips_dates_check CHECK (departure_date > arrival_date),
  CONSTRAINT trips_training_dates_check CHECK (
    cardinality(training_dates) > 0
    AND array_position(training_dates, NULL) IS NULL
    AND arrival_date <= ALL (training_dates)
    AND departure_date >= ALL (training_dates)
  ),
  CONSTRAINT trips_times_check CHECK (training_end > training_start AND match_end > match_start),
  CONSTRAINT trips_places_check CHECK (min_places > 0 AND max_places >= min_places),
  -- Leaves at least one day to pay before "7 days before arrival" (FR-003, FR-018).
  CONSTRAINT trips_closing_check CHECK (closing_date <= arrival_date - 8),
  CONSTRAINT trips_decision_check CHECK (decision_date <= closing_date)
);

CREATE TABLE IF NOT EXISTS public.trip_registrations (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id                uuid NOT NULL REFERENCES public.trips (id) ON DELETE RESTRICT,
  client_id              uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  submission_key         uuid NOT NULL,
  language               text NOT NULL DEFAULT 'DE' CHECK (language IN ('EN', 'ES', 'DE', 'FR', 'IT')),
  unit_price             numeric(10,2) NOT NULL CHECK (unit_price > 0),
  total_amount           numeric(10,2) NOT NULL CHECK (total_amount >= 0),
  terms_version          text NOT NULL,
  accepted_at            timestamptz NOT NULL DEFAULT now(),
  accepted_min_places    integer NOT NULL,
  accepted_decision_date date NOT NULL,
  cancelled_at           timestamptz,
  cancel_reason          text CHECK (cancel_reason IN ('withdrawn', 'trip_cancelled', 'medical', 'change_rejected')),
  invoice_version        integer NOT NULL DEFAULT 1,
  invoice_document_id    uuid REFERENCES public.billing_documents (id) ON DELETE RESTRICT,
  invoice_due_date       date,
  invoice_stale          boolean NOT NULL DEFAULT false,
  fee_document_id        uuid REFERENCES public.billing_documents (id) ON DELETE RESTRICT,
  settled_at             timestamptz,
  worker_lease_until     timestamptz,
  next_work_at           timestamptz,
  work_attempts          integer NOT NULL DEFAULT 0,
  invoice_error          text,
  created_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_registrations_submission_once UNIQUE (client_id, submission_key),
  CONSTRAINT trip_registrations_cancel_check CHECK ((cancelled_at IS NULL) = (cancel_reason IS NULL))
);
CREATE INDEX IF NOT EXISTS trip_registrations_trip_idx ON public.trip_registrations (trip_id);

CREATE TABLE IF NOT EXISTS public.trip_participants (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id    uuid NOT NULL REFERENCES public.trip_registrations (id) ON DELETE RESTRICT,
  trip_id            uuid NOT NULL REFERENCES public.trips (id) ON DELETE RESTRICT,
  child_id           uuid REFERENCES public.children (id) ON DELETE RESTRICT,
  first_name         text NOT NULL CHECK (char_length(btrim(first_name)) BETWEEN 1 AND 80),
  last_name          text NOT NULL CHECK (char_length(btrim(last_name)) BETWEEN 1 AND 80),
  date_of_birth      date NOT NULL,
  phone              text CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  playtomic_level    numeric(3,2) CHECK (playtomic_level BETWEEN 0 AND 7),
  level_band         text CHECK (level_band IN ('beginner', 'intermediate', 'advanced')),
  health_info        text CHECK (char_length(health_info) <= 1000),
  whatsapp_consent   boolean NOT NULL DEFAULT false,
  responsible_name   text CHECK (char_length(responsible_name) <= 160),
  responsible_phone  text CHECK (responsible_phone ~ '^\+[1-9][0-9]{7,14}$'),
  responsible_stays  boolean NOT NULL DEFAULT false,
  cancelled_at       timestamptz,
  cancel_reason      text CHECK (cancel_reason IN ('withdrawn', 'trip_cancelled', 'medical', 'change_rejected', 'replaced')),
  created_at         timestamptz NOT NULL DEFAULT clock_timestamp(), -- keeps the order in which people were added
  CONSTRAINT trip_participants_level_check CHECK (num_nonnulls(playtomic_level, level_band) = 1)
);
CREATE INDEX IF NOT EXISTS trip_participants_registration_idx ON public.trip_participants (registration_id);
CREATE INDEX IF NOT EXISTS trip_participants_child_idx ON public.trip_participants (child_id) WHERE child_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS trip_participants_person_once
  ON public.trip_participants (trip_id, lower(btrim(first_name)), lower(btrim(last_name)), date_of_birth)
  WHERE cancelled_at IS NULL;

CREATE TABLE IF NOT EXISTS public.trip_companions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  uuid NOT NULL REFERENCES public.trip_registrations (id) ON DELETE RESTRICT,
  full_name        text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 160)
);
CREATE INDEX IF NOT EXISTS trip_companions_registration_idx ON public.trip_companions (registration_id);

CREATE TABLE IF NOT EXISTS public.trip_refunds (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id  uuid NOT NULL REFERENCES public.trip_registrations (id) ON DELETE RESTRICT,
  document_id      uuid REFERENCES public.billing_documents (id) ON DELETE RESTRICT,
  amount           numeric(10,2) NOT NULL CHECK (amount > 0),
  reason           text NOT NULL CHECK (reason IN ('trip_cancelled', 'medical', 'change_rejected', 'weather')),
  source_key       text NOT NULL UNIQUE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  done_at          timestamptz,
  done_by          uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS trip_refunds_registration_idx ON public.trip_refunds (registration_id);

CREATE TABLE IF NOT EXISTS public.trip_date_requests (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  email            text NOT NULL CHECK (char_length(email) <= 254),
  phone            text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 5 AND 40),
  preferred_dates  text NOT NULL CHECK (char_length(btrim(preferred_dates)) BETWEEN 1 AND 300),
  group_size       integer NOT NULL CHECK (group_size BETWEEN 1 AND 100),
  level            text CHECK (char_length(level) <= 200),
  message          text CHECK (char_length(message) <= 2000),
  language         text NOT NULL DEFAULT 'DE' CHECK (language IN ('EN', 'ES', 'DE', 'FR', 'IT')),
  status           text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'declined')),
  trip_id          uuid REFERENCES public.trips (id) ON DELETE RESTRICT,
  created_at       timestamptz NOT NULL DEFAULT now(),
  decided_at       timestamptz
);

CREATE TABLE IF NOT EXISTS public.trip_messages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id          uuid REFERENCES public.trips (id) ON DELETE CASCADE,
  registration_id  uuid REFERENCES public.trip_registrations (id) ON DELETE CASCADE,
  request_id       uuid REFERENCES public.trip_date_requests (id) ON DELETE CASCADE,
  kind             text NOT NULL CHECK (kind IN (
    'registered', 'confirmed', 'club', 'changed', 'cancelled', 'withdrawn', 'invoice_replaced', 'reminder_fee',
    'minimum_warning', 'club_proposal', 'whatsapp_list', 'whatsapp_new', 'date_request', 'date_request_answer')),
  audience         text NOT NULL CHECK (audience IN ('client', 'academy', 'requester')),
  payload          jsonb NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key       text NOT NULL UNIQUE,
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts         integer NOT NULL DEFAULT 0,
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  lease_until      timestamptz,
  last_error       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  sent_at          timestamptz
);
CREATE INDEX IF NOT EXISTS trip_messages_due_idx ON public.trip_messages (next_attempt_at) WHERE status IN ('pending', 'sending');
CREATE INDEX IF NOT EXISTS trip_messages_trip_idx ON public.trip_messages (trip_id);

CREATE TABLE IF NOT EXISTS public.trip_travel_links (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category    text NOT NULL CHECK (category IN ('hotel', 'flight', 'car', 'insurance')),
  name        text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  note        text CHECK (char_length(note) <= 200),
  url         text NOT NULL CHECK (url ~ '^https://[^\s<>"'']+$' AND char_length(url) <= 500),
  position    integer NOT NULL DEFAULT 0,
  is_visible  boolean NOT NULL DEFAULT true
);

-- 2. Row Level Security -----------------------------------------------------------
-- Everything is read and written through the functions below. The only direct
-- read is the owner/Admin SELECT on trip_registrations, which the read policy of
-- billing_documents needs (0046).

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['trips', 'trip_registrations', 'trip_participants', 'trip_companions', 'trip_refunds',
                           'trip_date_requests', 'trip_messages', 'trip_travel_links'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS trip_registrations_owner_or_admin_read ON public.trip_registrations;
CREATE POLICY trip_registrations_owner_or_admin_read ON public.trip_registrations
  FOR SELECT TO authenticated
  USING (client_id = (SELECT auth.uid()) OR public.is_admin());
GRANT SELECT ON public.trip_registrations TO authenticated;

-- 3. Internal helpers ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trips_today(p_now timestamptz DEFAULT now())
RETURNS date LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT (p_now AT TIME ZONE 'Europe/Zurich')::date;
$$;

CREATE OR REPLACE FUNCTION public.trip_taken(p_trip_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT count(*)::integer FROM public.trip_participants WHERE trip_id = p_trip_id AND cancelled_at IS NULL;
$$;

-- Public state: the first that applies.
CREATE OR REPLACE FUNCTION public.trip_label(t public.trips, p_taken integer)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN t.cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN public.trips_today() > t.departure_date THEN 'finished'
    WHEN p_taken >= t.max_places THEN 'full'
    WHEN public.trips_today() > t.closing_date
      OR (t.confirmed_at IS NULL AND public.trips_today() > t.decision_date) THEN 'closed'
    WHEN t.confirmed_at IS NOT NULL THEN 'confirmed'
    ELSE 'open'
  END;
$$;

CREATE OR REPLACE FUNCTION public.trip_require_admin()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF public.is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- One row per message; the same dedupe key never queues twice.
CREATE OR REPLACE FUNCTION public.trip_queue_message(
  p_kind text, p_audience text, p_trip_id uuid, p_registration_id uuid, p_request_id uuid, p_payload jsonb, p_dedupe_key text
)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.trip_messages (kind, audience, trip_id, registration_id, request_id, payload, dedupe_key)
  VALUES (p_kind, p_audience, p_trip_id, p_registration_id, p_request_id, COALESCE(p_payload, '{}'::jsonb), p_dedupe_key)
  ON CONFLICT (dedupe_key) DO NOTHING;
$$;

-- Asks trip-run to work now instead of at its next scheduled run. pg_net sends
-- the request after commit. A failure here never undoes the client's action.
CREATE OR REPLACE FUNCTION public.trip_wake_worker()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://jokjxpogvwxbwdaroqkc.supabase.co/functions/v1/trip-run', -- pragma: allowlist secret
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-scheduler-secret', public.billing_get_secret('bexio_scheduler_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'trip_wake_worker: %', SQLERRM;
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_language(p_language text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN upper(p_language) IN ('EN', 'ES', 'DE', 'FR', 'IT') THEN upper(p_language) ELSE 'DE' END;
$$;

-- What anyone may see of a trip. No personal data.
CREATE OR REPLACE FUNCTION public.trip_public_json(t public.trips)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'key', CASE WHEN t.is_private THEN t.share_token::text ELSE t.slug END,
    'name', t.name,
    'arrival_date', t.arrival_date, 'departure_date', t.departure_date, 'training_dates', to_jsonb(t.training_dates),
    'training_start', to_char(t.training_start, 'HH24:MI'), 'training_end', to_char(t.training_end, 'HH24:MI'),
    'match_start', to_char(t.match_start, 'HH24:MI'), 'match_end', to_char(t.match_end, 'HH24:MI'),
    'small_club', t.small_club, 'large_club', t.large_club, 'covered_club', t.covered_club,
    'small_club_max', t.small_club_max, 'final_club', t.final_club,
    'price_amount', t.price_amount, 'max_places', t.max_places, 'min_places', t.min_places,
    'places_left', GREATEST(t.max_places - n.taken, 0),
    'missing', CASE WHEN t.confirmed_at IS NULL THEN GREATEST(t.min_places - n.taken, 0) ELSE 0 END,
    'is_confirmed', t.confirmed_at IS NOT NULL,
    'decision_date', t.decision_date, 'closing_date', t.closing_date,
    'practical_info', t.practical_info,
    'label', public.trip_label(t, n.taken)
  )
  FROM (SELECT public.trip_taken(t.id) AS taken) n;
$$;

-- 4. Public functions ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trips_public()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(public.trip_public_json(t) ORDER BY t.arrival_date, t.name), '[]'::jsonb)
  FROM public.trips t
  WHERE t.published_at IS NOT NULL AND NOT t.is_private AND t.departure_date >= public.trips_today();
$$;

-- A public trip opens by slug; a private one only by its random token.
CREATE OR REPLACE FUNCTION public.trip_by_key(p_key text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id FROM public.trips t
  WHERE t.published_at IS NOT NULL
    AND CASE WHEN t.is_private THEN t.share_token::text = lower(btrim(p_key)) ELSE t.slug = lower(btrim(p_key)) END;
$$;

CREATE OR REPLACE FUNCTION public.trip_public(p_key text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.trip_public_json(t) FROM public.trips t
  WHERE t.id = public.trip_by_key(p_key) AND t.departure_date >= public.trips_today();
$$;

CREATE OR REPLACE FUNCTION public.trip_travel_links_public()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('category', category, 'name', name, 'note', note, 'url', url)
                            ORDER BY category, position, name), '[]'::jsonb)
  FROM public.trip_travel_links WHERE is_visible;
$$;

CREATE OR REPLACE FUNCTION public.trip_request_dates(p_request jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text := lower(btrim(COALESCE(p_request->>'email', '')));
  v_id uuid;
BEGIN
  -- Hidden field that people never see: robots fill it in and get no hint.
  IF COALESCE(p_request->>'website', '') <> '' THEN
    RETURN true;
  END IF;
  IF v_email !~ '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$' OR COALESCE(p_request->>'group_size', '') !~ '^[0-9]{1,3}$' THEN
    RAISE EXCEPTION 'invalid_request' USING ERRCODE = 'P0001';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('trip_request_dates'));
  IF (SELECT count(*) FROM public.trip_date_requests WHERE email = v_email AND created_at > now() - interval '1 day') >= 3
     OR (SELECT count(*) FROM public.trip_date_requests WHERE created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'too_many_requests' USING ERRCODE = 'P0001';
  END IF;
  BEGIN
    INSERT INTO public.trip_date_requests (name, email, phone, preferred_dates, group_size, level, message, language)
    VALUES (btrim(p_request->>'name'), v_email, btrim(p_request->>'phone'), btrim(p_request->>'preferred_dates'),
            (p_request->>'group_size')::integer, NULLIF(btrim(p_request->>'level'), ''),
            NULLIF(btrim(p_request->>'message'), ''), public.trip_language(p_request->>'language'))
    RETURNING id INTO v_id;
  EXCEPTION WHEN check_violation OR not_null_violation THEN
    RAISE EXCEPTION 'invalid_request' USING ERRCODE = 'P0001';
  END;
  PERFORM public.trip_queue_message('date_request', 'academy', NULL, NULL, v_id, NULL, 'date_request:' || v_id);
  PERFORM public.trip_wake_worker();
  RETURN true;
END;
$$;

-- 5. Client functions ------------------------------------------------------------------------

-- Checks one person and adds them to a registration. Names and birth date of a
-- saved child come from the database, never from the browser.
CREATE OR REPLACE FUNCTION public.trip_add_participant(
  p_trip_id uuid, p_registration_id uuid, p_client_id uuid, p jsonb
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_arrival date;
  v_child public.children%ROWTYPE;
  v_first text := btrim(COALESCE(p->>'first_name', ''));
  v_last text := btrim(COALESCE(p->>'last_name', ''));
  v_child_id uuid;
  v_dob date;
  v_level numeric;
  v_band text := NULLIF(p->>'level_band', '');
  v_phone text := NULLIF(btrim(p->>'phone'), '');
  v_minor boolean;
  v_id uuid;
BEGIN
  SELECT arrival_date INTO v_arrival FROM public.trips WHERE id = p_trip_id;
  BEGIN
    v_child_id := NULLIF(p->>'child_id', '')::uuid;
    v_dob := NULLIF(p->>'date_of_birth', '')::date;
    v_level := NULLIF(p->>'playtomic_level', '')::numeric;
  EXCEPTION WHEN data_exception THEN
    RAISE EXCEPTION 'invalid_participant' USING ERRCODE = 'P0001';
  END;

  IF v_child_id IS NOT NULL THEN
    SELECT * INTO v_child FROM public.children WHERE id = v_child_id AND parent_id = p_client_id AND archived_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'child_not_owned' USING ERRCODE = 'P0001';
    END IF;
    v_first := btrim(v_child.first_name);
    v_last := btrim(v_child.last_name);
    v_dob := COALESCE(v_child.date_of_birth, v_dob);
  END IF;

  IF v_first = '' OR v_last = '' OR v_dob IS NULL OR v_dob < date '1900-01-01' OR v_dob > public.trips_today() THEN
    RAISE EXCEPTION 'invalid_participant' USING ERRCODE = 'P0001';
  END IF;
  IF num_nonnulls(v_level, v_band) <> 1 OR v_level NOT BETWEEN 0 AND 7
     OR v_band NOT IN ('beginner', 'intermediate', 'advanced') THEN
    RAISE EXCEPTION 'level_required' USING ERRCODE = 'P0001';
  END IF;

  v_minor := (v_dob + interval '18 years')::date > v_arrival;
  IF v_minor AND (
    btrim(COALESCE(p->>'responsible_name', '')) = ''
    OR COALESCE(p->>'responsible_phone', '') !~ '^\+[1-9][0-9]{7,14}$'
    OR COALESCE(p->>'responsible_stays', '') <> 'true'
  ) THEN
    RAISE EXCEPTION 'responsible_adult_required' USING ERRCODE = 'P0001';
  END IF;
  IF NOT v_minor AND v_phone IS NULL THEN
    RAISE EXCEPTION 'phone_required' USING ERRCODE = 'P0001';
  END IF;

  BEGIN
    INSERT INTO public.trip_participants (
      registration_id, trip_id, child_id, first_name, last_name, date_of_birth, phone, playtomic_level, level_band,
      health_info, whatsapp_consent, responsible_name, responsible_phone, responsible_stays
    ) VALUES (
      p_registration_id, p_trip_id, v_child_id, v_first, v_last, v_dob, v_phone, round(v_level, 2), v_band,
      NULLIF(btrim(p->>'health_info'), ''), COALESCE(p->>'whatsapp_consent', '') = 'true',
      CASE WHEN v_minor THEN btrim(p->>'responsible_name') END,
      CASE WHEN v_minor THEN p->>'responsible_phone' END,
      v_minor
    ) RETURNING id INTO v_id;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'already_registered' USING ERRCODE = 'P0001';
    WHEN check_violation THEN
      RAISE EXCEPTION 'invalid_participant' USING ERRCODE = 'P0001';
  END;
  RETURN v_id;
END;
$$;

-- Confirms a trip once and tells every registered client (invoice: trip-run).
CREATE OR REPLACE FUNCTION public.trip_confirm(p_trip_id uuid, p_by uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r record;
BEGIN
  UPDATE public.trips SET confirmed_at = now(), confirmed_by = p_by, updated_at = now()
  WHERE id = p_trip_id AND confirmed_at IS NULL AND cancelled_at IS NULL;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  FOR r IN SELECT id FROM public.trip_registrations WHERE trip_id = p_trip_id AND cancelled_at IS NULL LOOP
    PERFORM public.trip_queue_message('confirmed', 'client', p_trip_id, r.id, NULL, NULL, 'confirmed:' || r.id);
  END LOOP;
END;
$$;

-- One registration as its owner sees it.
CREATE OR REPLACE FUNCTION public.trip_registration_json(p_registration_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', r.id,
    'trip', public.trip_public_json(t) || jsonb_build_object('emergency_contact', t.emergency_contact),
    'created_at', r.created_at,
    'unit_price', r.unit_price, 'total_amount', r.total_amount,
    'cancelled_at', r.cancelled_at, 'cancel_reason', r.cancel_reason,
    'can_withdraw', r.cancelled_at IS NULL AND t.cancelled_at IS NULL
      AND (t.confirmed_at IS NULL OR COALESCE(t.withdraw_until >= public.trips_today(), false)),
    'withdraw_until', CASE WHEN t.confirmed_at IS NOT NULL THEN t.withdraw_until END,
    'due_date', r.invoice_due_date,
    'invoice', (SELECT jsonb_build_object('id', d.id, 'document_nr', d.document_nr, 'status', d.status, 'total', d.total)
                FROM public.billing_documents d WHERE d.id = r.invoice_document_id),
    'fee', (SELECT jsonb_build_object('id', d.id, 'document_nr', d.document_nr, 'status', d.status, 'total', d.total)
            FROM public.billing_documents d WHERE d.id = r.fee_document_id),
    'participants', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'child_id', p.child_id, 'first_name', p.first_name, 'last_name', p.last_name,
        'date_of_birth', p.date_of_birth, 'phone', p.phone, 'playtomic_level', p.playtomic_level,
        'level_band', p.level_band, 'health_info', p.health_info, 'whatsapp_consent', p.whatsapp_consent,
        'responsible_name', p.responsible_name, 'responsible_phone', p.responsible_phone
      ) ORDER BY p.created_at, p.id)
      FROM public.trip_participants p
      WHERE p.registration_id = r.id AND (p.cancelled_at IS NULL OR r.cancelled_at IS NOT NULL)
        AND p.cancel_reason IS DISTINCT FROM 'replaced'), '[]'::jsonb),
    'companions', COALESCE((SELECT jsonb_agg(c.full_name ORDER BY c.full_name)
      FROM public.trip_companions c WHERE c.registration_id = r.id), '[]'::jsonb)
  )
  FROM public.trip_registrations r JOIN public.trips t ON t.id = r.trip_id
  WHERE r.id = p_registration_id;
$$;

CREATE OR REPLACE FUNCTION public.trip_register(
  p_key text, p_submission_key uuid, p_participants jsonb, p_companions jsonb, p_language text, p_terms_version text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_client uuid := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_trip public.trips%ROWTYPE;
  v_reg uuid;
  v_count integer;
  v_taken integer;
  v_today date := public.trips_today();
  v_item jsonb;
  v_name text;
BEGIN
  IF v_client IS NULL THEN
    RAISE EXCEPTION 'unauthenticated' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_client;
  IF NOT FOUND OR v_profile.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'profile_inactive' USING ERRCODE = 'P0001';
  END IF;

  -- Trip row first: it orders all registrations of the same trip.
  SELECT * INTO v_trip FROM public.trips WHERE id = public.trip_by_key(p_key) FOR UPDATE;
  IF p_submission_key IS NOT NULL THEN
    SELECT id INTO v_reg FROM public.trip_registrations WHERE client_id = v_client AND submission_key = p_submission_key;
    IF FOUND THEN
      RETURN public.trip_registration_json(v_reg);
    END IF;
  END IF;
  IF v_trip.id IS NULL OR v_trip.published_at IS NULL OR v_trip.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'trip_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF v_today > v_trip.closing_date OR (v_trip.confirmed_at IS NULL AND v_today > v_trip.decision_date) THEN
    RAISE EXCEPTION 'trip_closed' USING ERRCODE = 'P0001';
  END IF;
  IF p_submission_key IS NULL OR btrim(COALESCE(p_terms_version, '')) = '' OR char_length(p_terms_version) > 40 THEN
    RAISE EXCEPTION 'terms_required' USING ERRCODE = 'P0001';
  END IF;
  -- Same fields as isBillingProfileComplete (camps).
  IF btrim(COALESCE(v_profile.first_name, '')) = '' OR btrim(COALESCE(v_profile.last_name, '')) = ''
     OR btrim(COALESCE(v_profile.phone, '')) = '' OR btrim(COALESCE(v_profile.address, '')) = ''
     OR btrim(COALESCE(v_profile.postal_code, '')) = '' OR btrim(COALESCE(v_profile.city, '')) = ''
     OR btrim(COALESCE(v_profile.country_code, '')) = '' OR btrim(COALESCE(v_profile.email, '')) = '' THEN
    RAISE EXCEPTION 'profile_incomplete' USING ERRCODE = 'P0001';
  END IF;

  IF jsonb_typeof(p_participants) IS DISTINCT FROM 'array' OR jsonb_array_length(p_participants) = 0 THEN
    RAISE EXCEPTION 'no_participants' USING ERRCODE = 'P0001';
  END IF;
  v_count := jsonb_array_length(p_participants);
  v_taken := public.trip_taken(v_trip.id);
  IF v_taken + v_count > v_trip.max_places THEN
    RAISE EXCEPTION 'not_enough_places' USING ERRCODE = 'P0001', DETAIL = GREATEST(v_trip.max_places - v_taken, 0)::text;
  END IF;

  INSERT INTO public.trip_registrations (
    trip_id, client_id, submission_key, language, unit_price, total_amount, terms_version, accepted_min_places, accepted_decision_date
  ) VALUES (
    v_trip.id, v_client, p_submission_key, public.trip_language(p_language), v_trip.price_amount,
    v_trip.price_amount * v_count, btrim(p_terms_version), v_trip.min_places, v_trip.decision_date
  ) RETURNING id INTO v_reg;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_participants) LOOP
    PERFORM public.trip_add_participant(v_trip.id, v_reg, v_client, v_item);
  END LOOP;

  IF jsonb_typeof(p_companions) = 'array' THEN
    IF jsonb_array_length(p_companions) > 20 THEN
      RAISE EXCEPTION 'invalid_participant' USING ERRCODE = 'P0001';
    END IF;
    FOR v_name IN SELECT btrim(x) FROM jsonb_array_elements_text(p_companions) x LOOP
      IF char_length(COALESCE(v_name, '')) NOT BETWEEN 1 AND 160 THEN
        RAISE EXCEPTION 'invalid_participant' USING ERRCODE = 'P0001';
      END IF;
      INSERT INTO public.trip_companions (registration_id, full_name) VALUES (v_reg, v_name);
    END LOOP;
  END IF;

  IF v_trip.confirmed_at IS NOT NULL THEN
    PERFORM public.trip_queue_message('confirmed', 'client', v_trip.id, v_reg, NULL, NULL, 'confirmed:' || v_reg);
    PERFORM public.trip_queue_new_numbers(v_trip.id, v_reg, v_reg::text);
  ELSIF v_taken + v_count >= v_trip.min_places THEN
    PERFORM public.trip_confirm(v_trip.id, NULL);
  ELSE
    PERFORM public.trip_queue_message('registered', 'client', v_trip.id, v_reg, NULL, NULL, 'registered:' || v_reg);
  END IF;
  PERFORM public.trip_wake_worker();
  RETURN public.trip_registration_json(v_reg);
END;
$$;

-- Numbers of the WhatsApp group: only people who agreed, without repeats. For a
-- minor, the responsible adult's number.
CREATE OR REPLACE FUNCTION public.trip_whatsapp_numbers(p_trip_id uuid, p_registration_id uuid DEFAULT NULL, p_participant_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', x.name, 'phone', x.phone) ORDER BY x.name), '[]'::jsonb)
  FROM (
    SELECT DISTINCT ON (n.phone) n.name, n.phone
    FROM (
      SELECT CASE WHEN p.responsible_name IS NOT NULL
                  THEN p.responsible_name || ' (' || p.first_name || ' ' || p.last_name || ')'
                  ELSE p.first_name || ' ' || p.last_name END AS name,
             COALESCE(p.responsible_phone, p.phone) AS phone,
             p.responsible_name IS NOT NULL AS via_adult
      FROM public.trip_participants p
      WHERE p.trip_id = p_trip_id AND p.cancelled_at IS NULL AND p.whatsapp_consent
        AND (p_registration_id IS NULL OR p.registration_id = p_registration_id)
        AND (p_participant_id IS NULL OR p.id = p_participant_id)
    ) n
    WHERE n.phone IS NOT NULL
    ORDER BY n.phone, n.via_adult, n.name
  ) x;
$$;

-- After the list has been queued, tells the academy the numbers to add.
CREATE OR REPLACE FUNCTION public.trip_queue_new_numbers(p_trip_id uuid, p_registration_id uuid, p_suffix text, p_participant_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_numbers jsonb := public.trip_whatsapp_numbers(p_trip_id, p_registration_id, p_participant_id);
BEGIN
  IF v_numbers <> '[]'::jsonb
     AND EXISTS (SELECT 1 FROM public.trip_messages WHERE dedupe_key = 'whatsapp_list:' || p_trip_id) THEN
    PERFORM public.trip_queue_message('whatsapp_new', 'academy', p_trip_id, p_registration_id, NULL,
      jsonb_build_object('numbers', v_numbers), 'whatsapp_new:' || p_suffix);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_withdraw(p_registration_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_client uuid := (SELECT auth.uid());
  v_trip public.trips%ROWTYPE;
  v_reg public.trip_registrations%ROWTYPE;
  v_reason text;
BEGIN
  SELECT t.* INTO v_trip FROM public.trips t
  WHERE t.id = (SELECT trip_id FROM public.trip_registrations WHERE id = p_registration_id AND client_id = v_client)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_reg FROM public.trip_registrations WHERE id = p_registration_id FOR UPDATE;
  IF v_reg.cancelled_at IS NOT NULL OR v_trip.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'already_cancelled' USING ERRCODE = 'P0001';
  END IF;
  IF v_trip.confirmed_at IS NULL THEN
    v_reason := 'withdrawn';
  ELSIF v_trip.withdraw_until >= public.trips_today() THEN
    v_reason := 'change_rejected';
  ELSE
    RAISE EXCEPTION 'trip_confirmed' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.trip_participants SET cancelled_at = now(), cancel_reason = v_reason
  WHERE registration_id = v_reg.id AND cancelled_at IS NULL;
  UPDATE public.trip_registrations SET cancelled_at = now(), cancel_reason = v_reason, next_work_at = NULL, work_attempts = 0
  WHERE id = v_reg.id;
  PERFORM public.trip_queue_message('withdrawn', 'client', v_trip.id, v_reg.id, NULL,
    jsonb_build_object('reason', v_reason), 'withdrawn:' || v_reg.id);
  PERFORM public.trip_wake_worker();
  RETURN public.trip_registration_json(v_reg.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.trips_mine()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(public.trip_registration_json(r.id) ORDER BY t.arrival_date DESC, r.created_at DESC), '[]'::jsonb)
  FROM public.trip_registrations r JOIN public.trips t ON t.id = r.trip_id
  WHERE r.client_id = (SELECT auth.uid());
$$;

-- 6. Admin functions ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trip_admin_json(t public.trips)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT to_jsonb(t) || jsonb_build_object(
    'training_start', to_char(t.training_start, 'HH24:MI'), 'training_end', to_char(t.training_end, 'HH24:MI'),
    'match_start', to_char(t.match_start, 'HH24:MI'), 'match_end', to_char(t.match_end, 'HH24:MI'),
    'taken', n.taken,
    'label', CASE WHEN t.published_at IS NULL AND t.cancelled_at IS NULL THEN 'draft' ELSE public.trip_label(t, n.taken) END,
    'has_registrations', EXISTS (SELECT 1 FROM public.trip_registrations r WHERE r.trip_id = t.id),
    'registration_closed', public.trips_today() > t.closing_date,
    'proposed_club', CASE WHEN n.taken <= t.small_club_max THEN 'small' ELSE 'large' END,
    'problems', (SELECT count(*) FROM public.trip_registrations r WHERE r.trip_id = t.id AND r.invoice_error IS NOT NULL)
              + (SELECT count(*) FROM public.trip_messages m WHERE m.trip_id = t.id AND m.status = 'failed')
  )
  FROM (SELECT public.trip_taken(t.id) AS taken) n;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_list()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  RETURN (SELECT COALESCE(jsonb_agg(public.trip_admin_json(t) ORDER BY t.arrival_date, t.name), '[]'::jsonb) FROM public.trips t);
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_detail(p_trip_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  RETURN (
    SELECT jsonb_build_object(
      'trip', public.trip_admin_json(t),
      'registrations', COALESCE((
        SELECT jsonb_agg((public.trip_registration_json(r.id) - 'trip') || jsonb_build_object(
          'client_id', r.client_id,
          'client_name', COALESCE(NULLIF(btrim(concat_ws(' ', c.first_name, c.last_name)), ''), c.full_name, c.email),
          'client_email', c.email, 'client_phone', c.phone,
          'invoice_error', r.invoice_error) ORDER BY r.created_at)
        FROM public.trip_registrations r JOIN public.profiles c ON c.id = r.client_id WHERE r.trip_id = t.id), '[]'::jsonb),
      'refunds', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', f.id, 'registration_id', f.registration_id, 'amount', f.amount, 'reason', f.reason,
          'created_at', f.created_at, 'done_at', f.done_at) ORDER BY f.created_at)
        FROM public.trip_refunds f JOIN public.trip_registrations r ON r.id = f.registration_id WHERE r.trip_id = t.id), '[]'::jsonb),
      'failed_messages', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'registration_id', m.registration_id, 'error', m.last_error)
                         ORDER BY m.created_at)
        FROM public.trip_messages m WHERE m.trip_id = t.id AND m.status = 'failed'), '[]'::jsonb),
      'whatsapp', public.trip_whatsapp_numbers(t.id)
    )
    FROM public.trips t WHERE t.id = p_trip_id
  );
END;
$$;

-- Create or edit. With registrations, changes that clients must know about are
-- refused until the Admin confirms them (change_needs_confirmation).
CREATE OR REPLACE FUNCTION public.trip_admin_save(p_trip jsonb, p_confirm_change boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_old public.trips%ROWTYPE;
  v_new public.trips%ROWTYPE;
  v_is_new boolean := NULLIF(p_trip->>'id', '') IS NULL;
  v_has_regs boolean := false;
  v_important boolean := false;
  v_times boolean := false;
  r record;
BEGIN
  PERFORM public.trip_require_admin();
  BEGIN
    IF NOT v_is_new THEN
      SELECT * INTO v_old FROM public.trips WHERE id = (p_trip->>'id')::uuid FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
      END IF;
      IF v_old.cancelled_at IS NOT NULL THEN
        RAISE EXCEPTION 'trip_cancelled' USING ERRCODE = 'P0001';
      END IF;
    END IF;

    v_new := v_old;
    v_new.slug := lower(btrim(p_trip->>'slug'));
    v_new.name := btrim(p_trip->>'name');
    v_new.arrival_date := (p_trip->>'arrival_date')::date;
    v_new.departure_date := (p_trip->>'departure_date')::date;
    v_new.training_dates := ARRAY(SELECT DISTINCT x::date FROM jsonb_array_elements_text(p_trip->'training_dates') x ORDER BY 1);
    v_new.training_start := (p_trip->>'training_start')::time;
    v_new.training_end := (p_trip->>'training_end')::time;
    v_new.match_start := (p_trip->>'match_start')::time;
    v_new.match_end := (p_trip->>'match_end')::time;
    v_new.small_club := NULLIF(btrim(p_trip->>'small_club'), '');
    v_new.large_club := NULLIF(btrim(p_trip->>'large_club'), '');
    v_new.covered_club := NULLIF(btrim(p_trip->>'covered_club'), '');
    v_new.small_club_max := COALESCE(NULLIF(p_trip->>'small_club_max', '')::integer, 8);
    v_new.price_amount := (p_trip->>'price_amount')::numeric;
    v_new.max_places := (p_trip->>'max_places')::integer;
    v_new.min_places := (p_trip->>'min_places')::integer;
    v_new.decision_date := (p_trip->>'decision_date')::date;
    v_new.closing_date := (p_trip->>'closing_date')::date;
    v_new.practical_info := NULLIF(btrim(p_trip->>'practical_info'), '');
    v_new.emergency_contact := NULLIF(btrim(p_trip->>'emergency_contact'), '');
    v_new.is_private := COALESCE((p_trip->>'is_private')::boolean, false);
  EXCEPTION WHEN data_exception THEN
    RAISE EXCEPTION 'invalid_trip' USING ERRCODE = 'P0001';
  END;

  IF NOT v_is_new THEN
    v_has_regs := EXISTS (SELECT 1 FROM public.trip_registrations WHERE trip_id = v_old.id);
    IF v_old.published_at IS NOT NULL AND (v_new.small_club IS NULL OR v_new.large_club IS NULL) THEN
      RAISE EXCEPTION 'club_required' USING ERRCODE = 'P0001';
    END IF;
    IF v_old.published_at IS NOT NULL AND v_new.emergency_contact IS NULL THEN
      RAISE EXCEPTION 'emergency_contact_required' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF v_has_regs THEN
    -- Clients accepted these conditions (FR-004).
    IF v_new.decision_date > v_old.decision_date OR v_new.min_places > v_old.min_places THEN
      RAISE EXCEPTION 'condition_locked' USING ERRCODE = 'P0001';
    END IF;
    v_important := v_new.arrival_date <> v_old.arrival_date OR v_new.departure_date <> v_old.departure_date
      OR v_new.training_dates <> v_old.training_dates
      OR v_new.small_club NOT IN (v_old.small_club, v_old.large_club)
      OR v_new.large_club NOT IN (v_old.small_club, v_old.large_club);
    v_times := (v_new.training_start, v_new.training_end, v_new.match_start, v_new.match_end)
      IS DISTINCT FROM (v_old.training_start, v_old.training_end, v_old.match_start, v_old.match_end);
    v_important := v_important AND EXISTS (SELECT 1 FROM public.trip_registrations WHERE trip_id = v_old.id AND cancelled_at IS NULL);
    v_times := v_times AND EXISTS (SELECT 1 FROM public.trip_registrations WHERE trip_id = v_old.id AND cancelled_at IS NULL);
    IF (v_important OR v_times) AND p_confirm_change IS NOT TRUE THEN
      RAISE EXCEPTION 'change_needs_confirmation' USING ERRCODE = 'P0001',
        DETAIL = CASE WHEN v_important THEN 'important' ELSE 'times' END;
    END IF;
  END IF;

  BEGIN
    IF v_is_new THEN
      INSERT INTO public.trips (
        slug, name, arrival_date, departure_date, training_dates, training_start, training_end, match_start, match_end,
        small_club, large_club, covered_club, small_club_max, price_amount, max_places, min_places,
        decision_date, closing_date, practical_info, emergency_contact, is_private
      ) VALUES (
        v_new.slug, v_new.name, v_new.arrival_date, v_new.departure_date, v_new.training_dates, v_new.training_start,
        v_new.training_end, v_new.match_start, v_new.match_end, v_new.small_club, v_new.large_club, v_new.covered_club,
        v_new.small_club_max, v_new.price_amount, v_new.max_places, v_new.min_places, v_new.decision_date,
        v_new.closing_date, v_new.practical_info, v_new.emergency_contact, v_new.is_private
      ) RETURNING * INTO v_new;
    ELSE
      UPDATE public.trips SET
        slug = v_new.slug, name = v_new.name, arrival_date = v_new.arrival_date, departure_date = v_new.departure_date,
        training_dates = v_new.training_dates, training_start = v_new.training_start, training_end = v_new.training_end,
        match_start = v_new.match_start, match_end = v_new.match_end, small_club = v_new.small_club,
        large_club = v_new.large_club, covered_club = v_new.covered_club, small_club_max = v_new.small_club_max,
        price_amount = v_new.price_amount, max_places = v_new.max_places, min_places = v_new.min_places,
        decision_date = v_new.decision_date, closing_date = v_new.closing_date, practical_info = v_new.practical_info,
        emergency_contact = v_new.emergency_contact, is_private = v_new.is_private,
        change_count = change_count + CASE WHEN v_important OR v_times THEN 1 ELSE 0 END,
        withdraw_until = CASE WHEN v_important THEN LEAST(public.trips_today() + 10, v_new.arrival_date) ELSE withdraw_until END,
        updated_at = now()
      WHERE id = v_old.id RETURNING * INTO v_new;
    END IF;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'slug_taken' USING ERRCODE = 'P0001';
    WHEN check_violation OR not_null_violation THEN
      RAISE EXCEPTION 'invalid_trip' USING ERRCODE = 'P0001';
  END;

  IF v_important OR v_times THEN
    FOR r IN SELECT id FROM public.trip_registrations WHERE trip_id = v_new.id AND cancelled_at IS NULL LOOP
      PERFORM public.trip_queue_message('changed', 'client', v_new.id, r.id, NULL,
        jsonb_build_object('important', v_important, 'withdraw_until', CASE WHEN v_important THEN v_new.withdraw_until END),
        'changed:' || r.id || ':' || v_new.change_count);
    END LOOP;
    PERFORM public.trip_wake_worker();
  END IF;

  -- A lower minimum can complete the trip.
  IF v_new.confirmed_at IS NULL AND v_has_regs AND public.trip_taken(v_new.id) >= v_new.min_places
     AND public.trips_today() <= v_new.decision_date THEN
    PERFORM public.trip_confirm(v_new.id, NULL);
    PERFORM public.trip_wake_worker();
    SELECT * INTO v_new FROM public.trips WHERE id = v_new.id;
  END IF;
  RETURN public.trip_admin_json(v_new);
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_publish(p_trip_id uuid, p_published boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_trip public.trips%ROWTYPE;
BEGIN
  PERFORM public.trip_require_admin();
  SELECT * INTO v_trip FROM public.trips WHERE id = p_trip_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_trip.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'trip_cancelled' USING ERRCODE = 'P0001';
  END IF;
  IF p_published THEN
    IF v_trip.small_club IS NULL OR v_trip.large_club IS NULL THEN
      RAISE EXCEPTION 'club_required' USING ERRCODE = 'P0001';
    END IF;
    IF v_trip.emergency_contact IS NULL THEN
      RAISE EXCEPTION 'emergency_contact_required' USING ERRCODE = 'P0001';
    END IF;
    IF v_trip.confirmed_at IS NULL AND v_trip.decision_date < public.trips_today() THEN
      RAISE EXCEPTION 'decision_date_past' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  UPDATE public.trips SET published_at = CASE WHEN p_published THEN COALESCE(published_at, now()) END, updated_at = now()
  WHERE id = p_trip_id RETURNING * INTO v_trip;
  RETURN public.trip_admin_json(v_trip);
END;
$$;

-- Only a trip that nobody ever registered for can be deleted.
CREATE OR REPLACE FUNCTION public.trip_admin_delete(p_trip_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  DELETE FROM public.trips WHERE id = p_trip_id;
EXCEPTION WHEN foreign_key_violation THEN
  RAISE EXCEPTION 'has_registrations' USING ERRCODE = 'P0001';
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_links()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  RETURN (SELECT COALESCE(jsonb_agg(to_jsonb(l) ORDER BY l.category, l.position, l.name), '[]'::jsonb) FROM public.trip_travel_links l);
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_save_link(p_link jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM public.trip_require_admin();
  INSERT INTO public.trip_travel_links AS l (id, category, name, note, url, position, is_visible)
  VALUES (COALESCE(NULLIF(p_link->>'id', '')::uuid, gen_random_uuid()), p_link->>'category', btrim(p_link->>'name'),
          NULLIF(btrim(p_link->>'note'), ''), btrim(p_link->>'url'), COALESCE(NULLIF(p_link->>'position', '')::integer, 0),
          COALESCE((p_link->>'is_visible')::boolean, true))
  ON CONFLICT (id) DO UPDATE SET category = EXCLUDED.category, name = EXCLUDED.name, note = EXCLUDED.note,
    url = EXCLUDED.url, position = EXCLUDED.position, is_visible = EXCLUDED.is_visible
  RETURNING l.id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN check_violation OR not_null_violation OR data_exception THEN
  RAISE EXCEPTION 'invalid_link' USING ERRCODE = 'P0001';
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_delete_link(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  DELETE FROM public.trip_travel_links WHERE id = p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_requests()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  RETURN (SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY (q.status = 'new') DESC, q.created_at DESC), '[]'::jsonb)
          FROM public.trip_date_requests q);
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_answer_request(p_id uuid, p_accept boolean, p_trip_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  IF p_accept AND NOT EXISTS (
    SELECT 1 FROM public.trips WHERE id = p_trip_id AND is_private AND published_at IS NOT NULL AND cancelled_at IS NULL
  ) THEN
    RAISE EXCEPTION 'private_trip_required' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.trip_date_requests
  SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END,
      trip_id = CASE WHEN p_accept THEN p_trip_id END, decided_at = now()
  WHERE id = p_id AND status = 'new';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_answered' USING ERRCODE = 'P0001';
  END IF;
  PERFORM public.trip_queue_message('date_request_answer', 'requester', CASE WHEN p_accept THEN p_trip_id END, NULL, p_id,
    jsonb_build_object('accepted', p_accept), 'date_request_answer:' || p_id);
  PERFORM public.trip_wake_worker();
END;
$$;

-- 7. Privileges ------------------------------------------------------------------------------------
-- Start from nothing, then open exactly what the website calls.

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname ~ '^trips?_' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.proname IN ('trips_public', 'trip_public', 'trip_travel_links_public', 'trip_request_dates') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', f.sig);
    ELSIF f.proname IN ('trip_register', 'trip_withdraw', 'trips_mine', 'trip_admin_list', 'trip_admin_detail',
                        'trip_admin_save', 'trip_admin_publish', 'trip_admin_delete', 'trip_admin_links',
                        'trip_admin_save_link', 'trip_admin_delete_link', 'trip_admin_requests', 'trip_admin_answer_request') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
    END IF;
  END LOOP;
END $$;

-- 8. Initial data -------------------------------------------------------------------------------------
-- Drafts: the Admin adds the emergency contact, checks everything and publishes.

INSERT INTO public.trips (slug, name, arrival_date, departure_date, training_dates, match_start, match_end,
                          small_club, large_club, covered_club, decision_date, closing_date)
SELECT v.slug, v.name, v.arrival, v.arrival + 4, ARRAY[v.arrival + 1, v.arrival + 2, v.arrival + 3], v.ms, v.me,
       'Club Tennis i Pàdel Serramar, Alcanar', 'Complex Esportiu Bahiamar, La Ràpita', 'Padel Colors, Roquetes (Tortosa)',
       v.arrival - 28, v.arrival - 14
FROM (VALUES
  ('la-rapita-april-2027',   'La Ràpita – April 2027',   date '2027-04-20', time '17:00', time '18:30'),
  ('la-rapita-july-2027',    'La Ràpita – July 2027',    date '2027-07-13', time '19:00', time '20:30'),
  ('la-rapita-august-2027',  'La Ràpita – August 2027',  date '2027-08-03', time '19:00', time '20:30'),
  ('la-rapita-october-2027', 'La Ràpita – October 2027', date '2027-10-12', time '17:00', time '18:30')
) AS v(slug, name, arrival, ms, me)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.trip_travel_links (category, name, note, url, position)
SELECT * FROM (VALUES
  ('hotel', 'Hotel Miami Mar', NULL, 'https://hotelmiamimar.com', 1),
  ('hotel', 'Hotel Juanito Platja', NULL, 'https://juanitoplatja.com', 2),
  ('hotel', 'Hotel Can Batiste', NULL, 'https://canbatiste.com', 3),
  ('hotel', 'Hostal Agustí', NULL, 'https://www.hostalagusti.com', 4),
  ('flight', 'SWISS', 'Zurich – Barcelona', 'https://www.swiss.com', 1),
  ('flight', 'Vueling', 'Zurich / Basel – Barcelona', 'https://www.vueling.com', 2),
  ('flight', 'easyJet', 'Basel – Barcelona', 'https://www.easyjet.com', 3),
  ('car', 'Sixt', NULL, 'https://www.sixt.com', 1),
  ('car', 'Europcar', NULL, 'https://www.europcar.com', 2),
  ('car', 'Hertz', NULL, 'https://www.hertz.com', 3),
  ('car', 'Avis', NULL, 'https://www.avis.com', 4),
  ('car', 'Enterprise', NULL, 'https://www.enterprise.ch', 5),
  ('car', 'billiger-mietwagen.ch', NULL, 'https://www.billiger-mietwagen.ch', 6),
  ('insurance', 'TCS', NULL, 'https://www.tcs.ch', 1),
  ('insurance', 'ERV', NULL, 'https://www.erv.ch', 2),
  ('insurance', 'Allianz Travel', NULL, 'https://www.allianz-travel.ch', 3)
) AS v(category, name, note, url, position)
WHERE NOT EXISTS (SELECT 1 FROM public.trip_travel_links);
