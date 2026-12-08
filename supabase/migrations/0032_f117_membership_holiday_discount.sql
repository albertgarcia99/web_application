-- ============================================================================
-- Migration: 0032_f117_membership_holiday_discount
-- Feature  : 015 holiday discount on the monthly adult membership invoice
--            (financial slice of F1.17, issue #22)
--
-- This file is not applied until an explicit user request. Confirm with
-- `supabase migration list` that 0032 is still free before applying; if not,
-- renumber this file in the same pull request.
--
--   1. adult_no_class_days: days without adult class (Admin only)
--   2. the official 2027 holidays of Bezirk Bremgarten (Aargau) + 2 January
--   3. guard_adult_no_class_day(): days in an invoiced month are locked
--   4. membership_charge_intents: full price, discount and missed sessions
--   5. membership_month_quote(): the month amount after the discount
--   6. create_membership_charges(): body of 0028, month insert uses the quote
--   7. ensure_started_month_charge(): body of 0028, insert uses the quote
--
-- Forward only. New columns have defaults; existing charges are not changed.
-- Kids tables are not touched.
-- ============================================================================

-- 1. Adult no-class days ------------------------------------------------------

CREATE TABLE public.adult_no_class_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  reason text NOT NULL CHECK (reason IN ('public_holiday', 'academy_holiday', 'other')),
  note text CHECK (note IS NULL OR char_length(note) <= 200),
  created_by uuid REFERENCES public.profiles (id) DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT adult_no_class_days_dates_check CHECK (ends_on >= starts_on),
  CONSTRAINT adult_no_class_days_length_check CHECK (ends_on - starts_on <= 92)
);

COMMENT ON TABLE public.adult_no_class_days IS
  'Days without adult class. Members whose Group weekday falls on one pay less that month (feature 015). Separate from kids_semester_closures.';

CREATE INDEX adult_no_class_days_dates_idx ON public.adult_no_class_days (starts_on, ends_on);

ALTER TABLE public.adult_no_class_days ENABLE ROW LEVEL SECURITY;

CREATE POLICY adult_no_class_days_admin_select ON public.adult_no_class_days
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY adult_no_class_days_admin_insert ON public.adult_no_class_days
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY adult_no_class_days_admin_update ON public.adult_no_class_days
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY adult_no_class_days_admin_delete ON public.adult_no_class_days
  FOR DELETE TO authenticated
  USING (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.adult_no_class_days TO authenticated;
GRANT ALL ON public.adult_no_class_days TO service_role;

-- 2. 2027 days the academy closes for adults (product owner, 2026-12-08):
--    the major holidays almost nobody works in Switzerland. From the Merkblatt
--    "Gesetzliche Feiertage im Kanton Aargau" (column Bremgarten): Neujahr,
--    Karfreitag, Auffahrt, Bundesfeiertag, Weihnachten, Stephanstag. Closed by
--    the academy although not official in Bremgarten: Berchtoldstag,
--    Ostermontag, Pfingstmontag, Heiligabend, Silvester. Classes run on the
--    local Catholic holidays (Fronleichnam, Mariä Himmelfahrt, Allerheiligen).
--    Inserted before the lock trigger exists.

INSERT INTO public.adult_no_class_days (starts_on, ends_on, reason, note, created_by)
SELECT v.d, v.d, v.reason, v.note, NULL
FROM (VALUES
  (date '2027-01-01', 'public_holiday', 'Neujahr'),
  (date '2027-01-02', 'academy_holiday', 'Berchtoldstag – closed by the academy, not an official holiday in Bezirk Bremgarten'),
  (date '2027-03-26', 'public_holiday', 'Karfreitag'),
  (date '2027-03-29', 'academy_holiday', 'Ostermontag – closed by the academy, not an official holiday in Bezirk Bremgarten'),
  (date '2027-05-06', 'public_holiday', 'Auffahrt'),
  (date '2027-05-17', 'academy_holiday', 'Pfingstmontag – closed by the academy, not an official holiday in Bezirk Bremgarten'),
  (date '2027-08-01', 'public_holiday', 'Bundesfeiertag'),
  (date '2027-12-24', 'academy_holiday', 'Heiligabend – closed by the academy'),
  (date '2027-12-25', 'public_holiday', 'Weihnachten'),
  (date '2027-12-26', 'public_holiday', 'Stephanstag'),
  (date '2027-12-31', 'academy_holiday', 'Silvester – closed by the academy')
) AS v (d, reason, note)
WHERE NOT EXISTS (
  SELECT 1 FROM public.adult_no_class_days AS x WHERE x.starts_on = v.d
);

-- 3. Lock: once month M is charged (from the 1st of M, Europe/Zurich), days
--    in M or earlier cannot be added, changed or removed.

CREATE OR REPLACE FUNCTION public.guard_adult_no_class_day()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  first_open date := (date_trunc('month', timezone('Europe/Zurich', now())) + interval '1 month')::date;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.starts_on < first_open THEN
    RAISE EXCEPTION 'month_already_invoiced' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.starts_on < first_open THEN
    RAISE EXCEPTION 'month_already_invoiced' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_adult_no_class_day
  BEFORE INSERT OR UPDATE OR DELETE ON public.adult_no_class_days
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_adult_no_class_day();

REVOKE EXECUTE ON FUNCTION public.guard_adult_no_class_day() FROM PUBLIC, anon;

-- 4. Charge breakdown ---------------------------------------------------------

ALTER TABLE public.membership_charge_intents
  ADD COLUMN full_amount numeric(10, 2),
  ADD COLUMN discount_amount numeric(10, 2) NOT NULL DEFAULT 0
    CONSTRAINT membership_charge_intents_discount_amount_check CHECK (discount_amount >= 0),
  ADD COLUMN sessions_in_month smallint,
  ADD COLUMN missed_sessions smallint NOT NULL DEFAULT 0
    CONSTRAINT membership_charge_intents_missed_sessions_check CHECK (missed_sessions >= 0),
  ADD COLUMN missed_dates date[] NOT NULL DEFAULT '{}';

ALTER TABLE public.membership_charge_intents
  ADD CONSTRAINT membership_charge_intents_discount_check
    CHECK (full_amount IS NULL OR amount = full_amount - discount_amount);

COMMENT ON COLUMN public.membership_charge_intents.full_amount IS
  'Monthly price before the holiday discount (015). NULL on older rows and cancel fees.';
COMMENT ON COLUMN public.membership_charge_intents.discount_amount IS
  'Holiday discount in CHF (015). amount = full_amount - discount_amount.';
COMMENT ON COLUMN public.membership_charge_intents.sessions_in_month IS
  'How many times the Group weekday occurs in the month (015).';
COMMENT ON COLUMN public.membership_charge_intents.missed_sessions IS
  'Sessions of the month on adult no-class days (015).';
COMMENT ON COLUMN public.membership_charge_intents.missed_dates IS
  'The adult no-class dates counted in missed_sessions (015).';

-- 5. Month quote --------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.membership_month_quote(p_membership_id uuid, p_month date)
RETURNS TABLE (
  full_amount numeric,
  sessions_in_month integer,
  missed_sessions integer,
  missed_dates date[],
  discount_amount numeric,
  amount numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  month_start date;
  month_end date;
  price numeric(10, 2);
  group_weekday smallint;
  session_count integer;
  missed date[];
  missed_count integer;
  discount numeric(10, 2);
BEGIN
  IF p_membership_id IS NULL OR p_month IS NULL THEN
    RETURN;
  END IF;

  month_start := date_trunc('month', p_month)::date;
  month_end := (month_start + interval '1 month - 1 day')::date;

  SELECT m.monthly_price_amount, g.weekday
    INTO price, group_weekday
    FROM public.memberships AS m
    JOIN public.groups AS g ON g.id = m.group_id
   WHERE m.id = p_membership_id;

  IF price IS NULL OR group_weekday IS NULL THEN
    RETURN;
  END IF;

  SELECT count(*)::integer
    INTO session_count
    FROM generate_series(month_start, month_end, interval '1 day') AS s (d)
   WHERE extract(dow FROM s.d) = group_weekday;

  IF month_start < date '2027-01-01' THEN
    missed := '{}';
  ELSE
    SELECT coalesce(array_agg(s.d::date ORDER BY s.d), '{}')
      INTO missed
      FROM generate_series(month_start, month_end, interval '1 day') AS s (d)
     WHERE extract(dow FROM s.d) = group_weekday
       AND EXISTS (
         SELECT 1
           FROM public.adult_no_class_days AS n
          WHERE s.d::date BETWEEN n.starts_on AND n.ends_on
       );
  END IF;

  missed_count := coalesce(cardinality(missed), 0);

  IF session_count = 0 OR missed_count = 0 THEN
    discount := 0;
  ELSIF missed_count >= session_count THEN
    discount := price;
  ELSE
    discount := round(price * missed_count / session_count * 20) / 20;
  END IF;

  full_amount := price;
  sessions_in_month := session_count;
  missed_sessions := missed_count;
  missed_dates := missed;
  discount_amount := discount;
  amount := price - discount;
  RETURN NEXT;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.membership_month_quote(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.membership_month_quote(uuid, date) TO service_role;

-- 6. The 1st-of-month job (0028 body; only the month insert changes) ---------

CREATE OR REPLACE FUNCTION public.create_membership_charges(p_on date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  membership_row record;
  q record;
  prev_key text;
  month_key text;
  prev_end date;
  prev_amount numeric(10, 2);
  prev_paid timestamptz;
  inserted_count integer := 0;
BEGIN
  IF p_on IS NULL OR extract(day FROM p_on) <> 1 THEN
    RETURN 0;
  END IF;

  month_key := to_char(p_on, 'YYYY-MM');
  prev_key := to_char((p_on - interval '1 month')::date, 'YYYY-MM');
  prev_end := (p_on - 1);

  PERFORM set_config('agc.membership_charge_job', 'on', true);

  FOR membership_row IN
    SELECT id, status, monthly_price_amount, cancellation_effective_on
    FROM public.memberships
    WHERE group_id IS NOT NULL
  LOOP
    prev_amount := NULL;
    prev_paid := NULL;
    SELECT amount, paid_at
      INTO prev_amount, prev_paid
      FROM public.membership_charge_intents
     WHERE membership_id = membership_row.id
       AND period_key = prev_key
       AND kind = 'month';

    IF prev_amount IS NOT NULL AND prev_paid IS NULL THEN
      INSERT INTO public.membership_charge_intents (
        membership_id, kind, period_key, amount, currency, source_period_key
      ) VALUES (
        membership_row.id,
        'cancel_fee',
        prev_key || ':fee',
        round(prev_amount * 0.10, 2),
        'CHF',
        prev_key
      )
      ON CONFLICT (membership_id, period_key) DO NOTHING;

      IF FOUND THEN
        inserted_count := inserted_count + 1;
      END IF;

      IF membership_row.status = 'active' THEN
        UPDATE public.memberships
           SET status = 'cancelled',
               cancellation_effective_on = prev_end
         WHERE id = membership_row.id
           AND status = 'active';
      END IF;

      CONTINUE;
    END IF;

    IF membership_row.status = 'active'
       OR (
         membership_row.status = 'cancelled'
         AND membership_row.cancellation_effective_on IS NOT NULL
         AND membership_row.cancellation_effective_on >= p_on
       ) THEN
      SELECT * INTO q FROM public.membership_month_quote(membership_row.id, p_on);

      IF NOT FOUND THEN
        INSERT INTO public.membership_charge_intents (
          membership_id, kind, period_key, amount, currency, full_amount
        ) VALUES (
          membership_row.id,
          'month',
          month_key,
          membership_row.monthly_price_amount,
          'CHF',
          membership_row.monthly_price_amount
        )
        ON CONFLICT (membership_id, period_key) DO NOTHING;
      ELSIF q.amount > 0 THEN
        INSERT INTO public.membership_charge_intents (
          membership_id, kind, period_key, amount, currency,
          full_amount, discount_amount, sessions_in_month, missed_sessions, missed_dates
        ) VALUES (
          membership_row.id,
          'month',
          month_key,
          q.amount,
          'CHF',
          q.full_amount,
          q.discount_amount,
          q.sessions_in_month,
          q.missed_sessions,
          q.missed_dates
        )
        ON CONFLICT (membership_id, period_key) DO NOTHING;
      ELSE
        -- Every session of the month is on a no-class day: nothing to charge.
        CONTINUE;
      END IF;

      IF FOUND THEN
        inserted_count := inserted_count + 1;
      END IF;
    END IF;
  END LOOP;

  PERFORM set_config('agc.membership_charge_job', 'off', true);
  RETURN inserted_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_membership_charges(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_membership_charges(date) TO service_role;

-- 7. The started month (0028 body; only the insert changes) -----------------

CREATE OR REPLACE FUNCTION public.ensure_started_month_charge(p_membership_id uuid, p_on date)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  m record;
  q record;
  purchase_month text;
  on_month text := to_char(p_on, 'YYYY-MM');
BEGIN
  -- The "purchase month" is the later of the booking and the enrolment, so a
  -- past purchase enrolled from the backlog never charges an earlier month or
  -- the month it is enrolled in (that month was paid the old way).
  SELECT ms.id, ms.status, ms.group_id, ms.origin, ms.monthly_price_amount,
         greatest(b.created_at, coalesce(ms.start_date::timestamptz, b.created_at)) AS created_at
    INTO m
    FROM public.memberships AS ms
    JOIN public.bookings AS b ON b.id = ms.source_booking_id
   WHERE ms.id = p_membership_id;

  IF m.id IS NULL OR m.status <> 'active' OR m.group_id IS NULL OR m.origin <> 'purchase' THEN
    RETURN false;
  END IF;

  purchase_month := to_char(timezone('Europe/Zurich', m.created_at), 'YYYY-MM');
  IF on_month <= purchase_month THEN
    RETURN false;
  END IF;

  SELECT * INTO q FROM public.membership_month_quote(m.id, p_on);

  IF NOT FOUND THEN
    INSERT INTO public.membership_charge_intents (membership_id, kind, period_key, amount, currency, full_amount)
    VALUES (m.id, 'month', on_month, m.monthly_price_amount, 'CHF', m.monthly_price_amount)
    ON CONFLICT (membership_id, period_key) DO NOTHING;
    RETURN FOUND;
  END IF;

  IF q.amount <= 0 THEN
    RETURN false;
  END IF;

  INSERT INTO public.membership_charge_intents (
    membership_id, kind, period_key, amount, currency,
    full_amount, discount_amount, sessions_in_month, missed_sessions, missed_dates
  )
  VALUES (
    m.id, 'month', on_month, q.amount, 'CHF',
    q.full_amount, q.discount_amount, q.sessions_in_month,
    q.missed_sessions, q.missed_dates
  )
  ON CONFLICT (membership_id, period_key) DO NOTHING;

  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ensure_started_month_charge(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_started_month_charge(uuid, date) TO service_role;
