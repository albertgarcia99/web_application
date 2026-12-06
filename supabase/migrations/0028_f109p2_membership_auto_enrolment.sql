-- 0028_f109p2_membership_auto_enrolment
--
-- Feature 012 (F1.09 Phase 2), specs/features/012-membership-auto-enrollment.
-- Product owner decision 2026-12-06 (answers 1B, 2A, 3A).
--
-- A purchase of an Adult Membership product (lessons.is_subscription) creates a
-- Pending Payment Membership without a Group. A fully paid first invoice
-- activates it (called from bexio-reconcile). The Admin assigns the Group. A
-- month that started before activation or Group assignment gets one charge.
-- Past purchases are listed for one-click enrolment by the Admin.
--
-- Applied after 0024..0027, one migration at a time, with explicit permission.

-- 1. Memberships: origin, source purchase, Group optional for purchases -----

ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS source_booking_id uuid,
  ADD COLUMN IF NOT EXISTS source_lesson_code text;

ALTER TABLE public.memberships
  ADD CONSTRAINT memberships_origin_check CHECK (origin IN ('manual', 'purchase')),
  ADD CONSTRAINT memberships_source_booking_id_key UNIQUE (source_booking_id),
  ADD CONSTRAINT memberships_source_booking_id_fkey
    FOREIGN KEY (source_booking_id) REFERENCES public.bookings (id) ON DELETE RESTRICT,
  ADD CONSTRAINT memberships_purchase_source_check
    CHECK (origin = 'manual' OR source_booking_id IS NOT NULL);

ALTER TABLE public.memberships
  ALTER COLUMN group_id DROP NOT NULL;

ALTER TABLE public.memberships
  ADD CONSTRAINT memberships_group_required_check
    CHECK (group_id IS NOT NULL OR origin = 'purchase');

CREATE UNIQUE INDEX memberships_one_live_per_client_product_without_group
  ON public.memberships (user_id, source_lesson_code)
  WHERE group_id IS NULL AND status IN ('pending_payment', 'active', 'paused');

ALTER TABLE public.membership_state_events
  ADD COLUMN IF NOT EXISTS reason text;

ALTER TABLE public.membership_state_events
  ADD CONSTRAINT membership_state_events_reason_check
    CHECK (reason IS NULL OR reason IN ('purchase', 'first_invoice_paid', 'admin_backlog'));

-- 2. Enrolment issues (Admin follow-up) --------------------------------------

CREATE TABLE public.membership_enrolment_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings (id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (
    kind IN ('enrol_failed', 'duplicate_purchase', 'inactive_client_paid')
  ),
  detail text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, kind)
);

ALTER TABLE public.membership_enrolment_issues ENABLE ROW LEVEL SECURITY;

CREATE POLICY membership_enrolment_issues_admin_read ON public.membership_enrolment_issues
  FOR SELECT TO authenticated
  USING (public.is_admin());

REVOKE ALL ON public.membership_enrolment_issues FROM anon, authenticated;
GRANT SELECT ON public.membership_enrolment_issues TO authenticated;
GRANT ALL ON public.membership_enrolment_issues TO service_role;

-- 3. Guards and audit: system flags for enrolment and activation ------------
-- Same mechanism as agc.membership_charge_job (0024): transaction-local
-- settings that only SECURITY DEFINER functions below set and reset.

CREATE OR REPLACE FUNCTION public.guard_membership_create()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  auto_enrol boolean := coalesce(current_setting('agc.membership_auto_enrol', true), '') = 'on';
BEGIN
  IF auto_enrol THEN
    IF NEW.origin IS DISTINCT FROM 'purchase'
       OR NEW.status IS DISTINCT FROM 'pending_payment'
       OR NEW.group_id IS NOT NULL
       OR NEW.source_booking_id IS NULL THEN
      RAISE EXCEPTION 'automatic enrolment must create a pending purchase membership'
        USING ERRCODE = '42501';
    END IF;
  ELSIF coalesce(auth.role(), '') IN ('authenticated', 'anon') AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'membership create is not permitted'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = NEW.user_id AND is_active
  ) THEN
    RAISE EXCEPTION 'client is inactive'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.group_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.groups
    WHERE id = NEW.group_id AND is_active
  ) THEN
    RAISE EXCEPTION 'group is inactive'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM 'pending_payment' THEN
    RAISE EXCEPTION 'membership must be created as pending payment'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_membership_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
  caller_is_admin boolean := false;
  charge_job boolean := coalesce(current_setting('agc.membership_charge_job', true), '') = 'on';
  auto_activate boolean := coalesce(current_setting('agc.membership_auto_activate', true), '') = 'on';
  owner_cancel boolean := false;
  zurich_today date;
  allowed boolean := false;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  caller_is_admin := public.is_admin();
  owner_cancel := caller_id IS NOT NULL
    AND caller_id = OLD.user_id
    AND NEW.status = 'cancelled'
    AND OLD.status IN ('pending_payment', 'active', 'paused');

  allowed :=
    (OLD.status = 'pending_payment' AND NEW.status IN ('active', 'cancelled', 'expired'))
    OR (OLD.status = 'active' AND NEW.status IN ('paused', 'cancelled'))
    OR (OLD.status = 'paused' AND NEW.status IN ('active', 'cancelled'))
    OR (OLD.status = 'cancelled' AND NEW.status = 'expired');

  IF NOT allowed THEN
    RAISE EXCEPTION 'membership transition is not allowed'
      USING ERRCODE = '42501';
  END IF;

  IF auto_activate THEN
    IF OLD.status <> 'pending_payment' OR NEW.status <> 'active' OR OLD.origin <> 'purchase'
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.group_id IS DISTINCT FROM OLD.group_id
       OR NEW.monthly_price_amount IS DISTINCT FROM OLD.monthly_price_amount THEN
      RAISE EXCEPTION 'automatic activation is not permitted'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.status = 'expired' THEN
    IF NOT caller_is_admin OR charge_job THEN
      RAISE EXCEPTION 'membership expire is not permitted'
        USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'cancelled' AND (
      OLD.cancellation_effective_on IS NULL
      OR OLD.cancellation_effective_on > (timezone('Europe/Zurich', now()))::date
    ) THEN
      RAISE EXCEPTION 'membership cannot expire before the effective date'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.status = 'cancelled' AND charge_job THEN
    IF NEW.cancellation_effective_on IS NULL THEN
      RAISE EXCEPTION 'membership charge job must set the effective date'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.status = 'cancelled' AND (caller_is_admin OR owner_cancel) THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.group_id IS DISTINCT FROM OLD.group_id
       OR NEW.monthly_price_amount IS DISTINCT FROM OLD.monthly_price_amount THEN
      RAISE EXCEPTION 'membership cancel cannot change other fields'
        USING ERRCODE = '42501';
    END IF;
    zurich_today := (timezone('Europe/Zurich', now()))::date;
    IF extract(day FROM zurich_today) <= 20 THEN
      NEW.cancellation_effective_on :=
        (date_trunc('month', zurich_today::timestamp) + interval '1 month' - interval '1 day')::date;
    ELSE
      NEW.cancellation_effective_on :=
        (date_trunc('month', zurich_today::timestamp) + interval '2 months' - interval '1 day')::date;
    END IF;
  ELSIF NOT caller_is_admin OR charge_job THEN
    RAISE EXCEPTION 'membership transition is not permitted'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_membership_state_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  event_reason text := nullif(current_setting('agc.membership_event_reason', true), '');
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.membership_state_events (
      membership_id, from_status, to_status, actor_id, reason
    ) VALUES (
      NEW.id,
      CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
      NEW.status,
      CASE WHEN event_reason IN ('purchase', 'first_invoice_paid') THEN NULL ELSE auth.uid() END,
      event_reason
    );
  END IF;
  RETURN NEW;
END;
$$;

-- 4. The 1st-of-month job and fixed places ignore Memberships without a Group

CREATE OR REPLACE FUNCTION public.create_membership_charges(p_on date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  membership_row record;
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
      INSERT INTO public.membership_charge_intents (
        membership_id, kind, period_key, amount, currency
      ) VALUES (
        membership_row.id,
        'month',
        month_key,
        membership_row.monthly_price_amount,
        'CHF'
      )
      ON CONFLICT (membership_id, period_key) DO NOTHING;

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

CREATE OR REPLACE VIEW public.membership_fixed_places
WITH (security_invoker = true) AS
SELECT id AS membership_id, user_id, group_id
FROM public.memberships
WHERE group_id IS NOT NULL
  AND (
    status = 'active'
    OR (
      status = 'cancelled'
      AND cancellation_effective_on >= (timezone('Europe/Zurich', now()))::date
    )
  );

GRANT SELECT ON public.membership_fixed_places TO authenticated;
REVOKE ALL ON public.membership_fixed_places FROM anon;

-- 5. A purchase creates the Membership (US1) ---------------------------------

CREATE OR REPLACE FUNCTION public.enrol_membership_from_booking(p_booking_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  booking_row record;
  lesson_row record;
  new_id uuid;
BEGIN
  IF p_reason NOT IN ('purchase', 'admin_backlog') THEN
    RAISE EXCEPTION 'invalid enrolment reason';
  END IF;

  SELECT id, user_id, lesson_code INTO booking_row
    FROM public.bookings WHERE id = p_booking_id;
  IF booking_row.id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  SELECT lesson_code, price_amount, is_subscription INTO lesson_row
    FROM public.lessons WHERE lesson_code = booking_row.lesson_code;
  IF lesson_row.lesson_code IS NULL OR lesson_row.is_subscription IS NOT TRUE THEN
    RETURN jsonb_build_object('error', 'not_subscription');
  END IF;

  IF EXISTS (SELECT 1 FROM public.memberships WHERE source_booking_id = p_booking_id) THEN
    RETURN jsonb_build_object('error', 'already_enrolled');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = booking_row.user_id AND is_active) THEN
    RETURN jsonb_build_object('error', 'inactive_client');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.memberships
    WHERE user_id = booking_row.user_id
      AND source_lesson_code = booking_row.lesson_code
      AND status IN ('pending_payment', 'active', 'paused')
  ) THEN
    INSERT INTO public.membership_enrolment_issues (booking_id, kind)
    VALUES (p_booking_id, 'duplicate_purchase')
    ON CONFLICT (booking_id, kind) DO NOTHING;
    RETURN jsonb_build_object('error', 'already_enrolled');
  END IF;

  PERFORM set_config('agc.membership_auto_enrol', 'on', true);
  PERFORM set_config('agc.membership_event_reason', p_reason, true);

  INSERT INTO public.memberships (
    user_id, group_id, status, monthly_price_amount, origin, source_booking_id, source_lesson_code
  ) VALUES (
    booking_row.user_id, NULL, 'pending_payment', lesson_row.price_amount, 'purchase',
    p_booking_id, booking_row.lesson_code
  )
  RETURNING id INTO new_id;

  PERFORM set_config('agc.membership_auto_enrol', 'off', true);
  PERFORM set_config('agc.membership_event_reason', '', true);

  RETURN jsonb_build_object('membership_id', new_id, 'status', 'pending_payment');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enrol_membership_from_booking(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enrol_membership_from_booking(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.enrol_membership_on_booking_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.lesson_code IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.lessons
    WHERE lesson_code = NEW.lesson_code AND is_subscription
  ) THEN
    RETURN NEW;
  END IF;

  BEGIN
    PERFORM public.enrol_membership_from_booking(NEW.id, 'purchase');
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('agc.membership_auto_enrol', 'off', true);
    PERFORM set_config('agc.membership_event_reason', '', true);
    BEGIN
      INSERT INTO public.membership_enrolment_issues (booking_id, kind, detail)
      VALUES (NEW.id, 'enrol_failed', left(SQLSTATE, 5))
      ON CONFLICT (booking_id, kind) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enrol_membership_on_booking_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_bookings_enrol_membership ON public.bookings;
CREATE TRIGGER trg_bookings_enrol_membership
  AFTER INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.enrol_membership_on_booking_insert();

-- 6 and 7. The started month, then activation on payment (US2, US3) --------

CREATE OR REPLACE FUNCTION public.ensure_started_month_charge(p_membership_id uuid, p_on date)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  m record;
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

  INSERT INTO public.membership_charge_intents (membership_id, kind, period_key, amount, currency)
  VALUES (m.id, 'month', on_month, m.monthly_price_amount, 'CHF')
  ON CONFLICT (membership_id, period_key) DO NOTHING;

  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ensure_started_month_charge(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_started_month_charge(uuid, date) TO service_role;

CREATE OR REPLACE FUNCTION public.activate_membership_from_booking(p_booking_id uuid, p_now timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  m record;
BEGIN
  SELECT id, status, origin, user_id INTO m
    FROM public.memberships WHERE source_booking_id = p_booking_id;

  IF m.id IS NULL THEN
    RETURN jsonb_build_object('activated', false, 'reason', 'no_membership');
  END IF;
  IF m.origin <> 'purchase' THEN
    RETURN jsonb_build_object('activated', false, 'reason', 'not_purchase');
  END IF;
  IF m.status <> 'pending_payment' THEN
    RETURN jsonb_build_object('activated', false, 'reason', 'not_pending');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = m.user_id AND is_active) THEN
    INSERT INTO public.membership_enrolment_issues (booking_id, kind)
    VALUES (p_booking_id, 'inactive_client_paid')
    ON CONFLICT (booking_id, kind) DO NOTHING;
    RETURN jsonb_build_object('activated', false, 'reason', 'inactive_client');
  END IF;

  PERFORM set_config('agc.membership_auto_activate', 'on', true);
  PERFORM set_config('agc.membership_event_reason', 'first_invoice_paid', true);

  UPDATE public.memberships SET status = 'active' WHERE id = m.id AND status = 'pending_payment';

  PERFORM set_config('agc.membership_auto_activate', 'off', true);
  PERFORM set_config('agc.membership_event_reason', '', true);

  PERFORM public.ensure_started_month_charge(m.id, (timezone('Europe/Zurich', coalesce(p_now, now())))::date);

  RETURN jsonb_build_object('activated', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.activate_membership_from_booking(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_membership_from_booking(uuid, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.charge_started_month_on_group_assigned()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.group_id IS NULL AND NEW.group_id IS NOT NULL AND NEW.origin = 'purchase' THEN
    PERFORM public.ensure_started_month_charge(NEW.id, (timezone('Europe/Zurich', now()))::date);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.charge_started_month_on_group_assigned() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_memberships_group_assigned ON public.memberships;
CREATE TRIGGER trg_memberships_group_assigned
  AFTER UPDATE OF group_id ON public.memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.charge_started_month_on_group_assigned();

-- 8. Admin: past purchases and needs attention (US4, US5) --------------------

CREATE VIEW public.membership_purchase_backlog
WITH (security_invoker = true) AS
SELECT
  b.id AS booking_id,
  b.user_id,
  p.full_name AS client_name,
  b.lesson_code,
  b.lesson_name,
  b.created_at,
  d.status AS invoice_status
FROM public.bookings AS b
JOIN public.lessons AS l ON l.lesson_code = b.lesson_code AND l.is_subscription
LEFT JOIN public.profiles AS p ON p.id = b.user_id
LEFT JOIN public.billing_documents AS d ON d.booking_id = b.id
WHERE public.is_admin()
  AND NOT EXISTS (SELECT 1 FROM public.memberships AS m WHERE m.source_booking_id = b.id)
  AND NOT EXISTS (
    SELECT 1 FROM public.membership_enrolment_issues AS i
    WHERE i.booking_id = b.id AND i.kind = 'duplicate_purchase'
  )
  AND coalesce(b.status, '') <> 'cancelled';

REVOKE ALL ON public.membership_purchase_backlog FROM anon;
GRANT SELECT ON public.membership_purchase_backlog TO authenticated;

CREATE VIEW public.membership_needs_attention
WITH (security_invoker = true) AS
SELECT 'past_purchase'::text AS kind, bl.booking_id, NULL::uuid AS membership_id,
       bl.client_name, bl.lesson_code, bl.created_at, bl.invoice_status
FROM public.membership_purchase_backlog AS bl
UNION ALL
SELECT 'no_group', m.source_booking_id, m.id, p.full_name, m.source_lesson_code, coalesce(b.created_at, m.start_date::timestamptz), d.status
FROM public.memberships AS m
LEFT JOIN public.bookings AS b ON b.id = m.source_booking_id
LEFT JOIN public.profiles AS p ON p.id = m.user_id
LEFT JOIN public.billing_documents AS d ON d.booking_id = m.source_booking_id
WHERE public.is_admin()
  AND m.origin = 'purchase' AND m.group_id IS NULL
  AND m.status IN ('pending_payment', 'active', 'paused')
UNION ALL
SELECT 'first_invoice_cancelled', m.source_booking_id, m.id, p.full_name, m.source_lesson_code, coalesce(b.created_at, m.start_date::timestamptz), d.status
FROM public.memberships AS m
JOIN public.billing_documents AS d ON d.booking_id = m.source_booking_id AND d.status = 'cancelled'
LEFT JOIN public.bookings AS b ON b.id = m.source_booking_id
LEFT JOIN public.profiles AS p ON p.id = m.user_id
WHERE public.is_admin()
  AND m.origin = 'purchase' AND m.status = 'pending_payment'
UNION ALL
SELECT i.kind, i.booking_id, m.id, p.full_name, b.lesson_code, i.created_at, d.status
FROM public.membership_enrolment_issues AS i
JOIN public.bookings AS b ON b.id = i.booking_id
LEFT JOIN public.memberships AS m ON m.source_booking_id = i.booking_id
LEFT JOIN public.profiles AS p ON p.id = b.user_id
LEFT JOIN public.billing_documents AS d ON d.booking_id = i.booking_id
WHERE public.is_admin()
  AND i.resolved_at IS NULL;

REVOKE ALL ON public.membership_needs_attention FROM anon;
GRANT SELECT ON public.membership_needs_attention TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_create_membership_from_booking(p_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
  END IF;
  result := public.enrol_membership_from_booking(p_booking_id, 'admin_backlog');

  -- A past purchase whose first invoice is already paid is activated at once:
  -- the payment check only reacts to a new payment.
  IF result ? 'membership_id' AND (
    EXISTS (SELECT 1 FROM public.billing_documents WHERE booking_id = p_booking_id AND status = 'paid')
    OR EXISTS (SELECT 1 FROM public.bookings WHERE id = p_booking_id AND payment_status = 'confirmed')
  ) THEN
    result := result || jsonb_build_object('activation', public.activate_membership_from_booking(p_booking_id, now()));
  END IF;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_create_membership_from_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_membership_from_booking(uuid) TO authenticated;
