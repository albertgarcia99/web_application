-- ============================================================================
-- Migration: 0030_f118_kids_semesters
-- Feature  : 013 Kids semester enrolment (specs/features/013-kids-semester-memberships)
--
-- Not applied until the person gives an explicit yes. Confirm with
-- `supabase migration list` that the remote head is 0029 (0029_f108_group_management) before applying.
--
-- Additive only:
--   1. check that 0029 (feature 014) added groups.program
--   2. semesters, closures, price rules, pricing settings
--   3. registrations, registration children, enrolments, enrolment groups, events
--   4. private bucket kids-registrations
--   5. calendar and pricing functions (one pricing engine: kids_quote)
--   6. parent RPCs: kids_quote_preview, kids_purchase, kids_set_continuation
--   7. service-role RPCs used by the kids-submit-registration and kids-admin Edge Functions
--   8. Admin-only export view
--   9. seeded semesters from the Schule Villmergen Ferienplan (03.08.2026)
-- No Bexio call, no email. Billing columns come in 0031.
-- ============================================================================

-- 1. Groups come from 0029_f108_group_management (feature 014) ---------------
-- That migration owns groups.program ('adults' / 'kids'). Stop here, changing nothing,
-- if it is not applied yet.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'groups' AND column_name = 'program'
  ) THEN
    RAISE EXCEPTION 'apply 0029_f108_group_management first: groups.program is missing';
  END IF;
END $$;

-- 2. Allowed products per programme (FR-005a) -----------------------------------

CREATE OR REPLACE FUNCTION public.kids_product_allowed(
  p_programme text, p_duration integer, p_days integer
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT p_programme IN ('baby_padel', 'mini_padel', 'padel_school', 'junior_development',
                         'junior_pre_competition', 'competition_team', 'level_assessment')
     AND p_duration IN (60, 90)
     AND p_days BETWEEN 1 AND 3
     AND (
       p_programme IN ('junior_pre_competition', 'competition_team')
       OR (p_duration = 60 AND p_days <= 2)
     );
$$;

-- 3. Calendar and price tables ----------------------------------------------------

CREATE TABLE public.kids_semesters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 1 AND 60),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  CONSTRAINT kids_semesters_dates_check CHECK (ends_on > starts_on)
);

CREATE TABLE public.kids_semester_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  semester_id uuid NOT NULL REFERENCES public.kids_semesters (id) ON DELETE CASCADE,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  reason_type text NOT NULL CHECK (reason_type IN
    ('school_holiday', 'school_free_day', 'public_holiday', 'academy_closure', 'other')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kids_semester_closures_dates_check CHECK (ends_on >= starts_on)
);

CREATE INDEX kids_semester_closures_semester_idx ON public.kids_semester_closures (semester_id);

CREATE TABLE public.kids_price_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duration_minutes smallint NOT NULL CHECK (duration_minutes IN (60, 90)),
  days_per_week smallint NOT NULL CHECK (days_per_week BETWEEN 1 AND 3),
  price_per_session numeric(10, 2) NOT NULL CHECK (price_per_session > 0),
  club_share_per_session numeric(10, 2) NOT NULL CHECK (club_share_per_session >= 0),
  valid_from date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (duration_minutes, days_per_week, valid_from)
);

INSERT INTO public.kids_price_rules (duration_minutes, days_per_week, price_per_session, club_share_per_session, valid_from)
VALUES
  (60, 1, 25.00, 5.00, '2026-08-01'),
  (60, 2, 22.50, 5.00, '2026-08-01'),
  (60, 3, 20.00, 5.00, '2026-08-01'),
  (90, 1, 37.50, 7.50, '2026-08-01'),
  (90, 2, 35.00, 7.50, '2026-08-01'),
  (90, 3, 32.50, 7.50, '2026-08-01');

CREATE TABLE public.kids_pricing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  sibling_pct_second numeric(5, 2) NOT NULL DEFAULT 5.00 CHECK (sibling_pct_second BETWEEN 0 AND 100),
  sibling_pct_third_plus numeric(5, 2) NOT NULL DEFAULT 10.00 CHECK (sibling_pct_third_plus BETWEEN 0 AND 100),
  late_fee_pct numeric(5, 2) NOT NULL DEFAULT 10.00 CHECK (late_fee_pct BETWEEN 0 AND 100),
  reminder_after_days integer NOT NULL DEFAULT 20 CHECK (reminder_after_days > 0),
  late_fee_after_days integer NOT NULL DEFAULT 30 CHECK (late_fee_after_days > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.kids_pricing_settings (id) VALUES (true);

-- 4. Registrations ------------------------------------------------------------------

CREATE TABLE public.kids_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  language text NOT NULL CHECK (language IN ('EN', 'ES', 'DE', 'FR', 'IT')),
  guardian_name text NOT NULL CHECK (char_length(btrim(guardian_name)) > 0),
  guardian_relationship text NOT NULL CHECK (guardian_relationship IN ('father', 'mother', 'legal_guardian')),
  address text NOT NULL CHECK (char_length(btrim(address)) > 0),
  postal_code_city text NOT NULL CHECK (char_length(btrim(postal_code_city)) > 0),
  phone text NOT NULL CHECK (char_length(btrim(phone)) > 0),
  email text NOT NULL CHECK (char_length(btrim(email)) > 0),
  billing_address text,
  billing_contact_external_id text,
  emergency_name text NOT NULL CHECK (char_length(btrim(emergency_name)) > 0),
  emergency_relationship text NOT NULL CHECK (char_length(btrim(emergency_relationship)) > 0),
  emergency_phone text NOT NULL CHECK (char_length(btrim(emergency_phone)) > 0),
  accepted_correct_and_authorised boolean NOT NULL CHECK (accepted_correct_and_authorised),
  accepted_conditions boolean NOT NULL CHECK (accepted_conditions),
  accepted_photo_choice boolean NOT NULL CHECK (accepted_photo_choice),
  conditions_version text NOT NULL,
  signed_name text NOT NULL CHECK (char_length(btrim(signed_name)) > 0),
  signed_place text NOT NULL CHECK (char_length(btrim(signed_place)) > 0),
  signed_at timestamptz NOT NULL DEFAULT now(),
  pdf_path text,
  academy_emailed_at timestamptz,
  parent_emailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX kids_registrations_parent_idx ON public.kids_registrations (parent_id, signed_at DESC);

CREATE TABLE public.kids_registration_children (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id uuid NOT NULL REFERENCES public.kids_registrations (id) ON DELETE RESTRICT,
  child_id uuid NOT NULL REFERENCES public.children (id) ON DELETE RESTRICT,
  first_name text NOT NULL,
  last_name text NOT NULL,
  date_of_birth date NOT NULL,
  school text,
  experience text NOT NULL CHECK (experience IN
    ('none', 'under_1_year', '1_to_2_years', 'over_2_years', 'competitions')),
  other_sports text,
  programme text NOT NULL,
  preferred_weekdays smallint[] NOT NULL DEFAULT '{}'
    CHECK (preferred_weekdays <@ ARRAY[1, 2, 3, 4, 5]::smallint[]),
  duration_minutes smallint NOT NULL,
  days_per_week smallint NOT NULL,
  has_medical_info boolean NOT NULL,
  medical_details text,
  photo_video_consent boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (registration_id, child_id),
  CONSTRAINT kids_registration_children_product_check
    CHECK (public.kids_product_allowed(programme, duration_minutes, days_per_week)),
  CONSTRAINT kids_registration_children_medical_check
    CHECK (NOT has_medical_info OR char_length(btrim(coalesce(medical_details, ''))) > 0)
);

CREATE INDEX kids_registration_children_child_idx ON public.kids_registration_children (child_id);

-- 5. Enrolments -----------------------------------------------------------------------

CREATE TABLE public.kids_enrolments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  semester_id uuid NOT NULL REFERENCES public.kids_semesters (id) ON DELETE RESTRICT,
  child_id uuid NOT NULL REFERENCES public.children (id) ON DELETE RESTRICT,
  parent_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  registration_id uuid NOT NULL REFERENCES public.kids_registrations (id) ON DELETE RESTRICT,
  purchase_id uuid NOT NULL,
  programme text NOT NULL,
  duration_minutes smallint NOT NULL,
  days_per_week smallint NOT NULL,
  start_week date NOT NULL CHECK (extract(isodow FROM start_week) = 1),
  price_rule_id uuid NOT NULL REFERENCES public.kids_price_rules (id) ON DELETE RESTRICT,
  price_per_session numeric(10, 2) NOT NULL,
  club_share_per_session numeric(10, 2) NOT NULL,
  estimated_sessions integer NOT NULL CHECK (estimated_sessions >= 0),
  estimated_total numeric(10, 2) NOT NULL CHECK (estimated_total >= 0),
  sessions integer CHECK (sessions >= 0),
  base_amount numeric(10, 2) CHECK (base_amount >= 0),
  sibling_pct numeric(5, 2) NOT NULL DEFAULT 0 CHECK (sibling_pct BETWEEN 0 AND 100),
  sibling_amount numeric(10, 2) NOT NULL DEFAULT 0 CHECK (sibling_amount >= 0),
  sibling_basis jsonb NOT NULL DEFAULT '{}'::jsonb,
  manual_adjustment numeric(10, 2) NOT NULL DEFAULT 0,
  manual_adjustment_reason text,
  manual_adjusted_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  total_amount numeric(10, 2) CHECK (total_amount >= 0),
  club_share_amount numeric(10, 2) CHECK (club_share_amount >= 0),
  academy_share_amount numeric(10, 2),
  status text NOT NULL DEFAULT 'waiting_group'
    CHECK (status IN ('waiting_group', 'waiting_payment', 'active', 'cancelled')),
  invoice_document_id uuid REFERENCES public.billing_documents (id) ON DELETE RESTRICT,
  invoice_issued_at timestamptz,
  reminder_sent_at timestamptz,
  late_fee_document_id uuid REFERENCES public.billing_documents (id) ON DELETE RESTRICT,
  late_fee_amount numeric(10, 2) CHECK (late_fee_amount >= 0),
  late_fee_issued_at timestamptz,
  activated_at timestamptz,
  cancelled_at timestamptz,
  continues_next_semester boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kids_enrolments_product_check
    CHECK (public.kids_product_allowed(programme, duration_minutes, days_per_week)),
  CONSTRAINT kids_enrolments_adjustment_reason_check
    CHECK (manual_adjustment = 0 OR char_length(btrim(coalesce(manual_adjustment_reason, ''))) > 0),
  CONSTRAINT kids_enrolments_final_amounts_check
    CHECK (status IN ('waiting_group', 'cancelled')
           OR (sessions IS NOT NULL AND base_amount IS NOT NULL AND total_amount IS NOT NULL))
);

CREATE UNIQUE INDEX kids_enrolments_one_live_per_child_semester
  ON public.kids_enrolments (child_id, semester_id)
  WHERE status <> 'cancelled';
CREATE INDEX kids_enrolments_parent_idx ON public.kids_enrolments (parent_id);
CREATE INDEX kids_enrolments_semester_status_idx ON public.kids_enrolments (semester_id, status);

CREATE TABLE public.kids_enrolment_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrolment_id uuid NOT NULL REFERENCES public.kids_enrolments (id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.groups (id) ON DELETE RESTRICT,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enrolment_id, weekday),
  UNIQUE (enrolment_id, group_id)
);

CREATE INDEX kids_enrolment_groups_group_idx ON public.kids_enrolment_groups (group_id);

CREATE TABLE public.kids_enrolment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrolment_id uuid NOT NULL REFERENCES public.kids_enrolments (id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN (
    'purchased', 'assigned', 'reassigned', 'product_changed', 'invoice_issued',
    'reminder_sent', 'late_fee_issued', 'activated', 'adjusted', 'cancelled',
    'not_continuing', 'continuing')),
  actor uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reason text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX kids_enrolment_events_enrolment_idx ON public.kids_enrolment_events (enrolment_id, created_at);

-- 6. RLS --------------------------------------------------------------------------------

ALTER TABLE public.kids_semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_semester_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_price_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_pricing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_registration_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_enrolment_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_enrolment_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY kids_semesters_read ON public.kids_semesters
  FOR SELECT TO authenticated
  USING (status = 'open' OR public.is_admin()
         OR EXISTS (SELECT 1 FROM public.kids_enrolments e
                    WHERE e.semester_id = kids_semesters.id AND e.parent_id = (SELECT auth.uid())));
CREATE POLICY kids_semesters_admin_write ON public.kids_semesters
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY kids_semester_closures_read ON public.kids_semester_closures
  FOR SELECT TO authenticated
  USING (public.is_admin()
         OR EXISTS (SELECT 1 FROM public.kids_semesters s
                    WHERE s.id = kids_semester_closures.semester_id AND s.status = 'open'));
CREATE POLICY kids_semester_closures_admin_write ON public.kids_semester_closures
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY kids_price_rules_read ON public.kids_price_rules
  FOR SELECT TO authenticated USING (true);
CREATE POLICY kids_price_rules_admin_write ON public.kids_price_rules
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY kids_pricing_settings_read ON public.kids_pricing_settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY kids_pricing_settings_admin_write ON public.kids_pricing_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Registrations: written only by the kids-submit-registration Edge Function (service role).
CREATE POLICY kids_registrations_owner_or_admin_read ON public.kids_registrations
  FOR SELECT TO authenticated
  USING (parent_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY kids_registration_children_owner_or_admin_read ON public.kids_registration_children
  FOR SELECT TO authenticated
  USING (public.is_admin()
         OR EXISTS (SELECT 1 FROM public.kids_registrations r
                    WHERE r.id = kids_registration_children.registration_id
                      AND r.parent_id = (SELECT auth.uid())));

-- Enrolments: written only through RPCs below (parent) and the kids-admin Edge Function.
CREATE POLICY kids_enrolments_owner_or_admin_read ON public.kids_enrolments
  FOR SELECT TO authenticated
  USING (parent_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY kids_enrolment_groups_owner_or_admin_read ON public.kids_enrolment_groups
  FOR SELECT TO authenticated
  USING (public.is_admin()
         OR EXISTS (SELECT 1 FROM public.kids_enrolments e
                    WHERE e.id = kids_enrolment_groups.enrolment_id
                      AND e.parent_id = (SELECT auth.uid())));

CREATE POLICY kids_enrolment_events_owner_or_admin_read ON public.kids_enrolment_events
  FOR SELECT TO authenticated
  USING (public.is_admin()
         OR EXISTS (SELECT 1 FROM public.kids_enrolments e
                    WHERE e.id = kids_enrolment_events.enrolment_id
                      AND e.parent_id = (SELECT auth.uid())));

-- A parent may read the Kids groups their own children are assigned to.
CREATE POLICY groups_kids_parent_read ON public.groups
  FOR SELECT TO authenticated
  USING (
    program = 'kids'
    AND EXISTS (
      SELECT 1
      FROM public.kids_enrolment_groups eg
      JOIN public.kids_enrolments e ON e.id = eg.enrolment_id
      WHERE eg.group_id = groups.id
        AND e.parent_id = (SELECT auth.uid())
        AND e.status <> 'cancelled'
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.kids_semesters TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kids_semester_closures TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kids_price_rules TO authenticated;
GRANT SELECT, UPDATE ON public.kids_pricing_settings TO authenticated;
GRANT SELECT ON public.kids_registrations TO authenticated;
GRANT SELECT ON public.kids_registration_children TO authenticated;
GRANT SELECT ON public.kids_enrolments TO authenticated;
GRANT SELECT ON public.kids_enrolment_groups TO authenticated;
GRANT SELECT ON public.kids_enrolment_events TO authenticated;

REVOKE ALL ON public.kids_semesters, public.kids_semester_closures, public.kids_price_rules,
  public.kids_pricing_settings, public.kids_registrations, public.kids_registration_children,
  public.kids_enrolments, public.kids_enrolment_groups, public.kids_enrolment_events
  FROM anon;

GRANT ALL ON public.kids_semesters, public.kids_semester_closures, public.kids_price_rules,
  public.kids_pricing_settings, public.kids_registrations, public.kids_registration_children,
  public.kids_enrolments, public.kids_enrolment_groups, public.kids_enrolment_events
  TO service_role;

-- 7. Private bucket for registration PDFs -------------------------------------------------
-- Path: {parent_id}/{registration_id}.pdf. Written by the Edge Function (service role).

INSERT INTO storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
VALUES ('kids-registrations', 'kids-registrations', false, ARRAY['application/pdf'], 10485760)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "kids-registrations owner or admin select" ON storage.objects;
CREATE POLICY "kids-registrations owner or admin select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'kids-registrations'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
  );

-- 8. Calendar functions ---------------------------------------------------------------------
-- SECURITY INVOKER: a parent sees only open semesters through RLS; the Admin sees all.

CREATE OR REPLACE FUNCTION public.kids_semester_calendar(p_semester_id uuid)
RETURNS TABLE (day date, weekday smallint, is_teaching boolean, reason_type text, note text)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT d::date,
         extract(dow FROM d)::smallint,
         c.id IS NULL,
         c.reason_type,
         c.note
  FROM public.kids_semesters s
  CROSS JOIN LATERAL generate_series(s.starts_on, s.ends_on, interval '1 day') AS d
  LEFT JOIN LATERAL (
    SELECT cl.id, cl.reason_type, cl.note
    FROM public.kids_semester_closures cl
    WHERE cl.semester_id = s.id AND d::date BETWEEN cl.starts_on AND cl.ends_on
    ORDER BY cl.starts_on, cl.id
    LIMIT 1
  ) c ON true
  WHERE s.id = p_semester_id
    AND extract(isodow FROM d) BETWEEN 1 AND 5
  ORDER BY 1;
$$;

-- Teaching sessions per weekday (1 = Monday … 5 = Friday) from a date on.
CREATE OR REPLACE FUNCTION public.kids_weekday_counts(p_semester_id uuid, p_from date)
RETURNS TABLE (weekday smallint, sessions integer)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT w.wd::smallint,
         (SELECT count(*)::integer
          FROM public.kids_semester_calendar(p_semester_id) c
          WHERE c.is_teaching AND c.weekday = w.wd
            AND c.day >= coalesce(p_from, '-infinity'::date))
  FROM generate_series(1, 5) AS w(wd)
  ORDER BY 1;
$$;

-- Counting weeks: Mondays of weeks with at least one teaching day.
-- available = the week has not started yet (Europe/Zurich).
CREATE OR REPLACE FUNCTION public.kids_semester_weeks(p_semester_id uuid)
RETURNS TABLE (week_start date, week_end date, teaching_days integer, available boolean)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT date_trunc('week', c.day)::date,
         (date_trunc('week', c.day)::date + 4),
         count(*) FILTER (WHERE c.is_teaching)::integer,
         date_trunc('week', c.day)::date > (now() AT TIME ZONE 'Europe/Zurich')::date
  FROM public.kids_semester_calendar(p_semester_id) c
  GROUP BY date_trunc('week', c.day)
  HAVING count(*) FILTER (WHERE c.is_teaching) > 0
  ORDER BY 1;
$$;

-- 9. Pricing engine (research R4) -----------------------------------------------------------

CREATE OR REPLACE FUNCTION public.kids_sibling_pct(p_children integer)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_children >= 3 THEN s.sibling_pct_third_plus
    WHEN p_children = 2 THEN s.sibling_pct_second
    ELSE 0::numeric
  END
  FROM public.kids_pricing_settings s
  WHERE s.id;
$$;

-- The only place where Kids prices are computed.
-- p_weekdays NULL = estimate (sum of the N largest weekday counts from the start week,
-- so the final price at assignment is never above the estimate).
CREATE OR REPLACE FUNCTION public.kids_quote(
  p_semester_id uuid,
  p_duration integer,
  p_days integer,
  p_start_week date,
  p_weekdays smallint[] DEFAULT NULL,
  p_sibling_pct numeric DEFAULT 0,
  p_adjustment numeric DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  sem record;
  rule record;
  n_sessions integer;
  base numeric(10, 2);
  sibling numeric(10, 2);
  total numeric(10, 2);
  club numeric(10, 2);
BEGIN
  SELECT * INTO sem FROM public.kids_semesters WHERE id = p_semester_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'semester_not_found' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO rule
  FROM public.kids_price_rules r
  WHERE r.duration_minutes = p_duration AND r.days_per_week = p_days AND r.valid_from <= sem.starts_on
  ORDER BY r.valid_from DESC
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'price_rule_missing' USING ERRCODE = 'P0001';
  END IF;

  IF p_weekdays IS NULL THEN
    SELECT coalesce(sum(t.sessions), 0)::integer INTO n_sessions
    FROM (
      SELECT c.sessions FROM public.kids_weekday_counts(p_semester_id, p_start_week) c
      ORDER BY c.sessions DESC
      LIMIT p_days
    ) t;
  ELSE
    IF cardinality(p_weekdays) <> p_days THEN
      RAISE EXCEPTION 'weekdays_do_not_match_days' USING ERRCODE = 'P0001';
    END IF;
    SELECT coalesce(sum(c.sessions), 0)::integer INTO n_sessions
    FROM public.kids_weekday_counts(p_semester_id, p_start_week) c
    WHERE c.weekday = ANY (p_weekdays);
  END IF;

  base := n_sessions * rule.price_per_session;
  sibling := round(base * coalesce(p_sibling_pct, 0) / 100, 2);
  total := base - sibling + coalesce(p_adjustment, 0);
  IF total < 0 THEN
    RAISE EXCEPTION 'total_below_zero' USING ERRCODE = 'P0001';
  END IF;
  club := n_sessions * rule.club_share_per_session;

  RETURN jsonb_build_object(
    'sessions', n_sessions,
    'price_rule_id', rule.id,
    'price_per_session', rule.price_per_session,
    'club_share_per_session', rule.club_share_per_session,
    'base_amount', base,
    'sibling_pct', coalesce(p_sibling_pct, 0),
    'sibling_amount', sibling,
    'adjustment', coalesce(p_adjustment, 0),
    'total_amount', total,
    'club_share_amount', least(club, total),
    'academy_share_amount', total - least(club, total)
  );
END;
$$;

-- 10. Parent RPCs ---------------------------------------------------------------------------

-- Shared by kids_quote_preview and kids_purchase. Not callable by clients.
CREATE OR REPLACE FUNCTION public.kids_build_purchase(
  p_parent uuid,
  p_registration_id uuid,
  p_semester_id uuid,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  sem record;
  item jsonb;
  reg_child record;
  start_week date;
  m integer;
  k integer;
  pct numeric;
  q jsonb;
  items_out jsonb := '[]'::jsonb;
  purchase_total numeric(10, 2) := 0;
  seen uuid[] := '{}';
  child uuid;
BEGIN
  IF p_parent IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_parent AND p.is_active) THEN
    RAISE EXCEPTION 'client_inactive' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO sem FROM public.kids_semesters WHERE id = p_semester_id;
  IF NOT FOUND OR sem.status <> 'open' THEN
    RAISE EXCEPTION 'semester_not_open' USING ERRCODE = 'P0001';
  END IF;

  IF p_registration_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.kids_registrations r WHERE r.id = p_registration_id AND r.parent_id = p_parent
  ) THEN
    RAISE EXCEPTION 'registration_not_owned' USING ERRCODE = '42501';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'invalid_items' USING ERRCODE = 'P0001';
  END IF;
  m := jsonb_array_length(p_items);
  IF m < 1 OR m > 3 THEN
    RAISE EXCEPTION 'invalid_items' USING ERRCODE = 'P0001';
  END IF;

  -- Siblings already live in this semester (existing enrolments never change).
  SELECT count(DISTINCT e.child_id) INTO k
  FROM public.kids_enrolments e
  WHERE e.parent_id = p_parent AND e.semester_id = p_semester_id AND e.status <> 'cancelled';
  pct := public.kids_sibling_pct(k + m);

  FOR item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    child := nullif(item->>'child_id', '')::uuid;
    IF child IS NULL OR child = ANY (seen) THEN
      RAISE EXCEPTION 'invalid_items' USING ERRCODE = 'P0001';
    END IF;
    seen := seen || child;

    IF NOT EXISTS (SELECT 1 FROM public.children c
                   WHERE c.id = child AND c.parent_id = p_parent AND c.archived_at IS NULL) THEN
      RAISE EXCEPTION 'child_not_owned' USING ERRCODE = '42501';
    END IF;

    IF EXISTS (SELECT 1 FROM public.kids_enrolments e
               WHERE e.child_id = child AND e.semester_id = p_semester_id AND e.status <> 'cancelled') THEN
      RAISE EXCEPTION 'child_already_enrolled' USING ERRCODE = 'P0001';
    END IF;

    -- The product comes from the registration answers (given registration, else the latest).
    SELECT rc.*, r.id AS reg_id INTO reg_child
    FROM public.kids_registration_children rc
    JOIN public.kids_registrations r ON r.id = rc.registration_id
    WHERE rc.child_id = child AND r.parent_id = p_parent
      AND (p_registration_id IS NULL OR r.id = p_registration_id)
    ORDER BY r.signed_at DESC
    LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'child_not_registered' USING ERRCODE = 'P0001';
    END IF;

    BEGIN
      start_week := (item->>'start_week')::date;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'start_week_not_available' USING ERRCODE = 'P0001';
    END;
    IF start_week IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.kids_semester_weeks(p_semester_id) w
      WHERE w.week_start = start_week AND w.available
    ) THEN
      RAISE EXCEPTION 'start_week_not_available' USING ERRCODE = 'P0001';
    END IF;

    q := public.kids_quote(p_semester_id, reg_child.duration_minutes, reg_child.days_per_week,
                           start_week, NULL, pct, 0);

    items_out := items_out || jsonb_build_object(
      'child_id', child,
      'registration_id', reg_child.reg_id,
      'programme', reg_child.programme,
      'duration_minutes', reg_child.duration_minutes,
      'days_per_week', reg_child.days_per_week,
      'start_week', start_week,
      'estimated_sessions', (q->>'sessions')::integer,
      'price_rule_id', q->>'price_rule_id',
      'price_per_session', (q->>'price_per_session')::numeric,
      'club_share_per_session', (q->>'club_share_per_session')::numeric,
      'base_amount', (q->>'base_amount')::numeric,
      'sibling_pct', pct,
      'sibling_amount', (q->>'sibling_amount')::numeric,
      'estimated_total', (q->>'total_amount')::numeric
    );
    purchase_total := purchase_total + (q->>'total_amount')::numeric;
  END LOOP;

  RETURN jsonb_build_object(
    'semester_id', p_semester_id,
    'siblings_already_enrolled', k,
    'items', items_out,
    'purchase_total', purchase_total
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_quote_preview(p_semester_id uuid, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  res jsonb;
BEGIN
  res := public.kids_build_purchase((SELECT auth.uid()), NULL, p_semester_id, p_items);
  -- Club/Academy shares are not shown to parents.
  RETURN jsonb_build_object(
    'items', (SELECT coalesce(jsonb_agg(i - 'club_share_per_session' - 'price_rule_id' - 'registration_id'), '[]'::jsonb)
              FROM jsonb_array_elements(res->'items') i),
    'purchase_total', res->'purchase_total'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_purchase(p_registration_id uuid, p_semester_id uuid, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  parent uuid := (SELECT auth.uid());
  res jsonb;
  item jsonb;
  new_purchase uuid := gen_random_uuid();
  new_id uuid;
  out_items jsonb := '[]'::jsonb;
BEGIN
  IF parent IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  -- One purchase at a time per family and semester (sibling count stays right).
  PERFORM pg_advisory_xact_lock(hashtextextended('kids:' || parent::text || ':' || p_semester_id::text, 0));

  -- Amounts are always recomputed here; anything the browser sends is ignored.
  res := public.kids_build_purchase(parent, p_registration_id, p_semester_id, p_items);

  FOR item IN SELECT * FROM jsonb_array_elements(res->'items') LOOP
    INSERT INTO public.kids_enrolments (
      semester_id, child_id, parent_id, registration_id, purchase_id,
      programme, duration_minutes, days_per_week, start_week,
      price_rule_id, price_per_session, club_share_per_session,
      estimated_sessions, estimated_total, sibling_pct, sibling_amount, sibling_basis
    ) VALUES (
      p_semester_id, (item->>'child_id')::uuid, parent, (item->>'registration_id')::uuid, new_purchase,
      item->>'programme', (item->>'duration_minutes')::smallint, (item->>'days_per_week')::smallint,
      (item->>'start_week')::date,
      (item->>'price_rule_id')::uuid, (item->>'price_per_session')::numeric,
      (item->>'club_share_per_session')::numeric,
      (item->>'estimated_sessions')::integer, (item->>'estimated_total')::numeric,
      (item->>'sibling_pct')::numeric, (item->>'sibling_amount')::numeric,
      jsonb_build_object('siblings_already_enrolled', res->'siblings_already_enrolled',
                         'children_in_purchase', jsonb_array_length(res->'items'))
    )
    RETURNING id INTO new_id;

    INSERT INTO public.kids_enrolment_events (enrolment_id, event, actor, details)
    VALUES (new_id, 'purchased', parent,
            jsonb_build_object('purchase_id', new_purchase, 'estimated_total', item->'estimated_total'));

    out_items := out_items || (item - 'club_share_per_session' - 'price_rule_id' || jsonb_build_object('enrolment_id', new_id));
  END LOOP;

  RETURN jsonb_build_object('purchase_id', new_purchase, 'items', out_items,
                            'purchase_total', res->'purchase_total');
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_set_continuation(p_enrolment_id uuid, p_continues boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  parent uuid := (SELECT auth.uid());
  e record;
  next_sem record;
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND OR parent IS NULL OR e.parent_id <> parent THEN
    RAISE EXCEPTION 'enrolment_not_owned' USING ERRCODE = '42501';
  END IF;
  IF e.status = 'cancelled' THEN
    RAISE EXCEPTION 'enrolment_cancelled' USING ERRCODE = 'P0001';
  END IF;
  IF e.continues_next_semester = coalesce(p_continues, true) THEN
    RETURN jsonb_build_object('enrolment_id', e.id, 'continues_next_semester', e.continues_next_semester);
  END IF;

  IF NOT coalesce(p_continues, true) THEN
    SELECT s2.* INTO next_sem
    FROM public.kids_semesters s1
    JOIN public.kids_semesters s2 ON s2.starts_on > s1.ends_on
    WHERE s1.id = e.semester_id
    ORDER BY s2.starts_on
    LIMIT 1;
    IF FOUND AND next_sem.status = 'open' AND EXISTS (
      SELECT 1 FROM public.kids_enrolments x
      WHERE x.child_id = e.child_id AND x.semester_id = next_sem.id AND x.status <> 'cancelled'
    ) THEN
      RAISE EXCEPTION 'already_enrolled_next_semester' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.kids_enrolments
     SET continues_next_semester = coalesce(p_continues, true), updated_at = now()
   WHERE id = e.id;

  INSERT INTO public.kids_enrolment_events (enrolment_id, event, actor)
  VALUES (e.id, CASE WHEN coalesce(p_continues, true) THEN 'continuing' ELSE 'not_continuing' END, parent);

  RETURN jsonb_build_object('enrolment_id', e.id, 'continues_next_semester', coalesce(p_continues, true));
END;
$$;

-- 11. Service-role RPCs for the kids-admin Edge Function ------------------------------------
-- The Edge Function checks profiles.role = 'admin' and passes the Admin as p_actor.

CREATE OR REPLACE FUNCTION public.kids_check_groups(
  p_duration integer, p_days integer, p_group_ids uuid[]
)
RETURNS smallint[]
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  weekdays smallint[];
  n_groups integer;
BEGIN
  IF p_group_ids IS NULL OR cardinality(p_group_ids) <> p_days THEN
    RAISE EXCEPTION 'group_count_mismatch' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*), array_agg(DISTINCT g.weekday ORDER BY g.weekday)
    INTO n_groups, weekdays
  FROM public.groups g
  WHERE g.id = ANY (p_group_ids);
  IF n_groups <> cardinality(p_group_ids) THEN
    RAISE EXCEPTION 'group_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.groups g WHERE g.id = ANY (p_group_ids)
             AND (g.program <> 'kids' OR NOT g.is_active)) THEN
    RAISE EXCEPTION 'group_not_kids_or_inactive' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.groups g WHERE g.id = ANY (p_group_ids)
             AND (extract(epoch FROM (g.end_time - g.start_time)) / 60)::integer <> p_duration) THEN
    RAISE EXCEPTION 'group_duration_mismatch' USING ERRCODE = 'P0001';
  END IF;
  IF cardinality(weekdays) <> cardinality(p_group_ids) THEN
    RAISE EXCEPTION 'groups_same_weekday' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(weekdays) w WHERE w NOT BETWEEN 1 AND 5) THEN
    RAISE EXCEPTION 'group_not_weekday' USING ERRCODE = 'P0001';
  END IF;
  RETURN weekdays;
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_admin_assign(p_enrolment_id uuid, p_group_ids uuid[], p_actor uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
  weekdays smallint[];
  q jsonb;
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'enrolment_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF e.status <> 'waiting_group' THEN
    RAISE EXCEPTION 'enrolment_not_waiting_group' USING ERRCODE = 'P0001';
  END IF;

  weekdays := public.kids_check_groups(e.duration_minutes, e.days_per_week, p_group_ids);
  q := public.kids_quote(e.semester_id, e.duration_minutes, e.days_per_week, e.start_week,
                         weekdays, e.sibling_pct, e.manual_adjustment);

  DELETE FROM public.kids_enrolment_groups WHERE enrolment_id = e.id;
  INSERT INTO public.kids_enrolment_groups (enrolment_id, group_id, weekday)
  SELECT e.id, g.id, g.weekday FROM public.groups g WHERE g.id = ANY (p_group_ids);

  UPDATE public.kids_enrolments
     SET status = 'waiting_payment',
         price_rule_id = (q->>'price_rule_id')::uuid,
         price_per_session = (q->>'price_per_session')::numeric,
         club_share_per_session = (q->>'club_share_per_session')::numeric,
         sessions = (q->>'sessions')::integer,
         base_amount = (q->>'base_amount')::numeric,
         sibling_amount = (q->>'sibling_amount')::numeric,
         total_amount = (q->>'total_amount')::numeric,
         club_share_amount = (q->>'club_share_amount')::numeric,
         academy_share_amount = (q->>'academy_share_amount')::numeric,
         updated_at = now()
   WHERE id = e.id;

  INSERT INTO public.kids_enrolment_events (enrolment_id, event, actor, details)
  VALUES (e.id, 'assigned', p_actor,
          jsonb_build_object('group_ids', to_jsonb(p_group_ids), 'weekdays', to_jsonb(weekdays), 'quote', q));

  RETURN jsonb_build_object('enrolment_id', e.id, 'weekdays', to_jsonb(weekdays)) || q;
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_admin_reassign(
  p_enrolment_id uuid, p_group_ids uuid[], p_reason text, p_actor uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
  weekdays smallint[];
  old_groups jsonb;
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'enrolment_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF e.status NOT IN ('waiting_payment', 'active') THEN
    RAISE EXCEPTION 'enrolment_not_assigned' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(btrim(coalesce(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;

  weekdays := public.kids_check_groups(e.duration_minutes, e.days_per_week, p_group_ids);
  SELECT coalesce(jsonb_agg(group_id), '[]'::jsonb) INTO old_groups
  FROM public.kids_enrolment_groups WHERE enrolment_id = e.id;

  DELETE FROM public.kids_enrolment_groups WHERE enrolment_id = e.id;
  INSERT INTO public.kids_enrolment_groups (enrolment_id, group_id, weekday)
  SELECT e.id, g.id, g.weekday FROM public.groups g WHERE g.id = ANY (p_group_ids);
  UPDATE public.kids_enrolments SET updated_at = now() WHERE id = e.id;

  -- No price change: any difference is a manual adjustment or handled in Bexio.
  INSERT INTO public.kids_enrolment_events (enrolment_id, event, actor, reason, details)
  VALUES (e.id, 'reassigned', p_actor, p_reason,
          jsonb_build_object('from', old_groups, 'to', to_jsonb(p_group_ids), 'weekdays', to_jsonb(weekdays)));

  RETURN jsonb_build_object('enrolment_id', e.id, 'weekdays', to_jsonb(weekdays));
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_admin_change_product(
  p_enrolment_id uuid, p_programme text, p_duration integer, p_days integer, p_reason text, p_actor uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
  q jsonb;
  regroup boolean;
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'enrolment_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF e.status = 'cancelled' THEN
    RAISE EXCEPTION 'enrolment_cancelled' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.kids_product_allowed(p_programme, p_duration, p_days) THEN
    RAISE EXCEPTION 'product_not_allowed' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(btrim(coalesce(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;

  regroup := (p_duration <> e.duration_minutes OR p_days <> e.days_per_week);

  IF e.invoice_document_id IS NOT NULL THEN
    -- After the invoice the product is only recorded; amounts stay as invoiced.
    IF regroup THEN
      RAISE EXCEPTION 'invoice_already_issued' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.kids_enrolments SET programme = p_programme, updated_at = now() WHERE id = e.id;
  ELSE
    -- Before the invoice the estimate is recomputed; new days/duration need a new assignment.
    q := public.kids_quote(e.semester_id, p_duration, p_days, e.start_week, NULL, e.sibling_pct, e.manual_adjustment);
    IF regroup THEN
      DELETE FROM public.kids_enrolment_groups WHERE enrolment_id = e.id;
    END IF;
    UPDATE public.kids_enrolments
       SET programme = p_programme,
           duration_minutes = p_duration,
           days_per_week = p_days,
           price_rule_id = (q->>'price_rule_id')::uuid,
           price_per_session = (q->>'price_per_session')::numeric,
           club_share_per_session = (q->>'club_share_per_session')::numeric,
           estimated_sessions = (q->>'sessions')::integer,
           estimated_total = (q->>'total_amount')::numeric,
           status = CASE WHEN regroup THEN 'waiting_group' ELSE status END,
           sessions = CASE WHEN regroup THEN NULL ELSE sessions END,
           base_amount = CASE WHEN regroup THEN NULL ELSE base_amount END,
           total_amount = CASE WHEN regroup THEN NULL ELSE total_amount END,
           club_share_amount = CASE WHEN regroup THEN NULL ELSE club_share_amount END,
           academy_share_amount = CASE WHEN regroup THEN NULL ELSE academy_share_amount END,
           updated_at = now()
     WHERE id = e.id;
  END IF;

  INSERT INTO public.kids_enrolment_events (enrolment_id, event, actor, reason, details)
  VALUES (e.id, 'product_changed', p_actor, p_reason,
          jsonb_build_object('from', jsonb_build_object('programme', e.programme, 'duration_minutes', e.duration_minutes,
                                                        'days_per_week', e.days_per_week),
                             'to', jsonb_build_object('programme', p_programme, 'duration_minutes', p_duration,
                                                      'days_per_week', p_days),
                             'needs_new_groups', regroup AND e.invoice_document_id IS NULL));

  RETURN jsonb_build_object('enrolment_id', e.id, 'needs_new_groups', regroup AND e.invoice_document_id IS NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_admin_adjust(
  p_enrolment_id uuid, p_amount numeric, p_reason text, p_actor uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
  new_total numeric(10, 2);
  new_estimate numeric(10, 2);
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'enrolment_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF e.status = 'cancelled' OR e.invoice_document_id IS NOT NULL THEN
    RAISE EXCEPTION 'invoice_already_issued' USING ERRCODE = 'P0001';
  END IF;
  IF p_amount IS NULL OR (p_amount <> 0 AND char_length(btrim(coalesce(p_reason, ''))) = 0) THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;

  new_estimate := e.estimated_total - e.manual_adjustment + p_amount;
  new_total := CASE WHEN e.total_amount IS NULL THEN NULL
                    ELSE e.total_amount - e.manual_adjustment + p_amount END;
  IF new_estimate < 0 OR new_total < 0 THEN
    RAISE EXCEPTION 'total_below_zero' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.kids_enrolments
     SET manual_adjustment = round(p_amount, 2),
         manual_adjustment_reason = nullif(btrim(coalesce(p_reason, '')), ''),
         manual_adjusted_by = p_actor,
         estimated_total = new_estimate,
         total_amount = new_total,
         academy_share_amount = CASE WHEN new_total IS NULL THEN academy_share_amount
                                     ELSE new_total - least(coalesce(club_share_amount, 0), new_total) END,
         club_share_amount = CASE WHEN new_total IS NULL THEN club_share_amount
                                  ELSE least(coalesce(club_share_amount, 0), new_total) END,
         updated_at = now()
   WHERE id = e.id;

  INSERT INTO public.kids_enrolment_events (enrolment_id, event, actor, reason, details)
  VALUES (e.id, 'adjusted', p_actor, p_reason,
          jsonb_build_object('from', e.manual_adjustment, 'to', round(p_amount, 2)));

  RETURN jsonb_build_object('enrolment_id', e.id, 'estimated_total', new_estimate, 'total_amount', new_total);
END;
$$;

CREATE OR REPLACE FUNCTION public.kids_admin_cancel(p_enrolment_id uuid, p_reason text, p_actor uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
  doc_status text;
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'enrolment_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(btrim(coalesce(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;
  IF e.status NOT IN ('waiting_group', 'waiting_payment') THEN
    RAISE EXCEPTION 'cannot_cancel' USING ERRCODE = 'P0001';
  END IF;
  IF e.invoice_document_id IS NOT NULL THEN
    SELECT status INTO doc_status FROM public.billing_documents WHERE id = e.invoice_document_id;
    IF doc_status IS DISTINCT FROM 'cancelled' THEN
      RAISE EXCEPTION 'invoice_not_cancelled' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.kids_enrolments
     SET status = 'cancelled', cancelled_at = now(), updated_at = now()
   WHERE id = e.id;

  INSERT INTO public.kids_enrolment_events (enrolment_id, event, actor, reason, details)
  VALUES (e.id, 'cancelled', p_actor, p_reason, jsonb_build_object('from_status', e.status));

  RETURN jsonb_build_object('enrolment_id', e.id, 'status', 'cancelled');
END;
$$;

-- Registration form (kids-submit-registration, service role): children and registration in one transaction.
CREATE OR REPLACE FUNCTION public.kids_submit_registration(p_parent uuid, p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  g jsonb := p_payload->'guardian';
  em jsonb := p_payload->'emergency';
  c jsonb;
  child uuid;
  reg uuid;
  n integer;
  out_children jsonb := '[]'::jsonb;
BEGIN
  IF p_parent IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_parent AND p.is_active) THEN
    RAISE EXCEPTION 'client_inactive' USING ERRCODE = '42501';
  END IF;
  n := coalesce(jsonb_array_length(p_payload->'children'), 0);
  IF n < 1 OR n > 3 THEN
    RAISE EXCEPTION 'invalid_registration' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.kids_registrations (
    parent_id, language, guardian_name, guardian_relationship, address, postal_code_city, phone, email,
    billing_address, emergency_name, emergency_relationship, emergency_phone,
    accepted_correct_and_authorised, accepted_conditions, accepted_photo_choice, conditions_version,
    signed_name, signed_place, signed_at
  ) VALUES (
    p_parent, p_payload->>'language', g->>'name', g->>'relationship', g->>'address', g->>'postal_code_city',
    g->>'phone', g->>'email', nullif(btrim(coalesce(g->>'billing_address', '')), ''),
    em->>'name', em->>'relationship', em->>'phone',
    coalesce((p_payload->'accepted'->>'correct_and_authorised')::boolean, false),
    coalesce((p_payload->'accepted'->>'conditions')::boolean, false),
    coalesce((p_payload->'accepted'->>'photo_choice')::boolean, false),
    p_payload->>'conditions_version', p_payload->'signature'->>'name', p_payload->'signature'->>'place', now()
  )
  RETURNING id INTO reg;

  FOR c IN SELECT * FROM jsonb_array_elements(p_payload->'children') LOOP
    IF NOT public.kids_product_allowed(c->>'programme', (c->>'duration_minutes')::integer, (c->>'days_per_week')::integer) THEN
      RAISE EXCEPTION 'product_not_allowed' USING ERRCODE = 'P0001';
    END IF;
    child := nullif(c->>'child_id', '')::uuid;
    IF child IS NOT NULL THEN
      UPDATE public.children
         SET first_name = c->>'first_name', last_name = c->>'last_name', date_of_birth = (c->>'date_of_birth')::date,
             emergency_contact_name = em->>'name', emergency_contact_phone = em->>'phone', updated_at = now()
       WHERE id = child AND parent_id = p_parent AND archived_at IS NULL;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'child_not_owned' USING ERRCODE = '42501';
      END IF;
    ELSE
      INSERT INTO public.children (parent_id, first_name, last_name, date_of_birth, emergency_contact_name, emergency_contact_phone)
      VALUES (p_parent, c->>'first_name', c->>'last_name', (c->>'date_of_birth')::date, em->>'name', em->>'phone')
      RETURNING id INTO child;
    END IF;

    INSERT INTO public.kids_registration_children (
      registration_id, child_id, first_name, last_name, date_of_birth, school, experience, other_sports,
      programme, preferred_weekdays, duration_minutes, days_per_week, has_medical_info, medical_details,
      photo_video_consent
    ) VALUES (
      reg, child, c->>'first_name', c->>'last_name', (c->>'date_of_birth')::date,
      nullif(btrim(coalesce(c->>'school', '')), ''), c->>'experience', nullif(btrim(coalesce(c->>'other_sports', '')), ''),
      c->>'programme',
      coalesce((SELECT array_agg(DISTINCT x::smallint ORDER BY x::smallint) FROM jsonb_array_elements_text(c->'preferred_weekdays') x), '{}'),
      (c->>'duration_minutes')::smallint, (c->>'days_per_week')::smallint,
      (c->>'has_medical_info')::boolean,
      CASE WHEN (c->>'has_medical_info')::boolean THEN c->>'medical_details' ELSE NULL END,
      (c->>'photo_video_consent')::boolean
    );
    out_children := out_children || jsonb_build_object('child_id', child);
  END LOOP;

  RETURN jsonb_build_object('registration_id', reg, 'children', out_children,
                            'signed_at', (SELECT signed_at FROM public.kids_registrations WHERE id = reg));
END;
$$;

-- 12. Function privileges -------------------------------------------------------------------

REVOKE EXECUTE ON FUNCTION public.kids_build_purchase(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_check_groups(integer, integer, uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_submit_registration(uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_admin_assign(uuid, uuid[], uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_admin_reassign(uuid, uuid[], text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_admin_change_product(uuid, text, integer, integer, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_admin_adjust(uuid, numeric, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_admin_cancel(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_quote_preview(uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.kids_purchase(uuid, uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.kids_set_continuation(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.kids_quote(uuid, integer, integer, date, smallint[], numeric, numeric) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.kids_semester_calendar(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.kids_weekday_counts(uuid, date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.kids_semester_weeks(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.kids_sibling_pct(integer) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.kids_quote_preview(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_purchase(uuid, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_set_continuation(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_quote(uuid, integer, integer, date, smallint[], numeric, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_semester_calendar(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_weekday_counts(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_semester_weeks(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_sibling_pct(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kids_product_allowed(text, integer, integer) TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.kids_build_purchase(uuid, uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_check_groups(integer, integer, uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_submit_registration(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_admin_assign(uuid, uuid[], uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_admin_reassign(uuid, uuid[], text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_admin_change_product(uuid, text, integer, integer, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_admin_adjust(uuid, numeric, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_admin_cancel(uuid, text, uuid) TO service_role;

-- 13. Admin-only export view (spreadsheet, research R14) -----------------------------------

CREATE OR REPLACE VIEW public.kids_registration_export
WITH (security_invoker = true)
AS
SELECT
  r.id AS registration_id,
  r.signed_at AS registered_at,
  r.language,
  r.guardian_name,
  r.guardian_relationship,
  r.address,
  r.postal_code_city,
  r.phone,
  r.email,
  r.billing_address,
  r.emergency_name,
  r.emergency_relationship,
  r.emergency_phone,
  r.signed_name,
  r.signed_place,
  r.conditions_version,
  rc.child_id,
  rc.first_name AS child_first_name,
  rc.last_name AS child_last_name,
  rc.date_of_birth,
  rc.school,
  rc.experience,
  rc.other_sports,
  rc.programme AS registered_programme,
  rc.preferred_weekdays,
  rc.duration_minutes AS registered_duration_minutes,
  rc.days_per_week AS registered_days_per_week,
  rc.has_medical_info,
  rc.medical_details,
  rc.photo_video_consent,
  s.name AS semester,
  e.id AS enrolment_id,
  e.programme,
  e.duration_minutes,
  e.days_per_week,
  e.start_week,
  e.status,
  e.continues_next_semester,
  (SELECT array_agg(eg.weekday ORDER BY eg.weekday) FROM public.kids_enrolment_groups eg
    WHERE eg.enrolment_id = e.id) AS weekdays,
  (SELECT string_agg(g.name, ', ' ORDER BY eg.weekday) FROM public.kids_enrolment_groups eg
    JOIN public.groups g ON g.id = eg.group_id WHERE eg.enrolment_id = e.id) AS group_names,
  coalesce(e.sessions, e.estimated_sessions) AS sessions,
  coalesce(e.total_amount, e.estimated_total) AS total,
  e.total_amount IS NOT NULL AS total_is_final,
  bd.document_nr AS invoice_number,
  bd.status AS invoice_status
FROM public.kids_registration_children rc
JOIN public.kids_registrations r ON r.id = rc.registration_id
LEFT JOIN public.kids_enrolments e
  ON e.registration_id = r.id AND e.child_id = rc.child_id AND e.status <> 'cancelled'
LEFT JOIN public.kids_semesters s ON s.id = e.semester_id
LEFT JOIN public.billing_documents bd ON bd.id = e.invoice_document_id
WHERE public.is_admin();

REVOKE ALL ON public.kids_registration_export FROM PUBLIC, anon;
GRANT SELECT ON public.kids_registration_export TO authenticated;

-- 14. Seeded semesters (Schule Villmergen Ferienplan, version 03.08.2026) -------------------
-- Data for the Admin to review; not used by any rule in the code.

INSERT INTO public.kids_semesters (name, starts_on, ends_on, status) VALUES
  ('Autumn 2026', '2026-08-10', '2026-12-18', 'closed'),
  ('Spring 2027', '2027-01-04', '2027-07-02', 'draft'),
  ('Autumn 2027', '2027-08-09', '2027-12-23', 'draft')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.kids_semester_closures (semester_id, starts_on, ends_on, reason_type, note)
SELECT s.id, v.starts_on::date, v.ends_on::date, v.reason_type,
       v.note || ' (Schule Villmergen Ferienplan 03.08.2026)'
FROM (VALUES
  ('Autumn 2026', '2026-09-26', '2026-10-11', 'school_holiday', 'Herbstferien'),
  ('Spring 2027', '2027-01-30', '2027-02-14', 'school_holiday', 'Sportferien'),
  ('Spring 2027', '2027-02-04', '2027-02-04', 'school_free_day', 'Schmutziger Donnerstag'),
  ('Spring 2027', '2027-03-26', '2027-03-26', 'school_free_day', 'Karfreitag'),
  ('Spring 2027', '2027-03-29', '2027-03-29', 'school_free_day', 'Ostermontag'),
  ('Spring 2027', '2027-04-10', '2027-04-25', 'school_holiday', 'Frühlingsferien'),
  ('Spring 2027', '2027-05-06', '2027-05-07', 'school_free_day', 'Auffahrt und Freitag danach'),
  ('Spring 2027', '2027-05-17', '2027-05-17', 'school_free_day', 'Pfingstmontag'),
  ('Spring 2027', '2027-05-27', '2027-05-28', 'school_free_day', 'Fronleichnam und Freitag danach'),
  ('Autumn 2027', '2027-10-02', '2027-10-17', 'school_holiday', 'Herbstferien'),
  ('Autumn 2027', '2027-11-01', '2027-11-01', 'school_free_day', 'Allerheiligen')
) AS v (semester, starts_on, ends_on, reason_type, note)
JOIN public.kids_semesters s ON s.name = v.semester
WHERE NOT EXISTS (
  SELECT 1 FROM public.kids_semester_closures c
  WHERE c.semester_id = s.id AND c.starts_on = v.starts_on::date AND c.ends_on = v.ends_on::date
);
