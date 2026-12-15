-- ============================================================================
-- Migration: 0038_f017_clothing_orders
-- Feature  : 017 AGC clothing orders (pay on arrival)
-- Spec     : specs/features/017-clothing-orders/
--
-- Adds the clothing catalogue (cuts, garments, sizes), prices, ordering rounds
-- opened and closed by an Admin, orders with lines and garment sizes, and one
-- bill per client per round. The bill becomes a fourth billing subject
-- (clothing_bill_id) next to bookings, camps, memberships and Kids, so the
-- existing Bexio invoice, reconciliation and invoice preview are reused.
--
-- Additive only: new tables and functions; billing tables gain a nullable
-- column and their checks are extended (existing values kept).
-- Nobody is charged by this migration. Invoices are issued only when an Admin
-- marks a closed round as arrived (Edge Function clothing-admin).
-- ============================================================================

-- 1. Catalogue ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.clothing_options (
  cut       text NOT NULL CHECK (cut IN ('men', 'women', 'boys', 'girls')),
  slot      text NOT NULL CHECK (slot IN ('top', 'hoodie', 'bottom_long', 'bottom_short')),
  garment   text NOT NULL CHECK (garment IN ('tshirt', 'tanktop', 'hoodie', 'trousers', 'leggings', 'shorts', 'skirt')),
  sizes     text[] NOT NULL CHECK (cardinality(sizes) > 0),
  position  integer NOT NULL DEFAULT 0,
  PRIMARY KEY (cut, slot, garment)
);

INSERT INTO public.clothing_options (cut, slot, garment, sizes, position) VALUES
  ('men',   'top',          'tshirt',   ARRAY['S','M','L','XL','2XL','3XL'], 1),
  ('men',   'hoodie',       'hoodie',   ARRAY['XS','S','M','L','XL','2XL','3XL','4XL'], 1),
  ('men',   'bottom_long',  'trousers', ARRAY['S','M','L','XL','2XL'], 1),
  ('men',   'bottom_short', 'shorts',   ARRAY['S','M','L','XL','2XL'], 1),
  ('women', 'top',          'tshirt',   ARRAY['S','M','L','XL','2XL'], 1),
  ('women', 'top',          'tanktop',  ARRAY['S','M','L','XL','2XL'], 2),
  ('women', 'hoodie',       'hoodie',   ARRAY['S','M','L','XL','2XL'], 1),
  ('women', 'bottom_long',  'trousers', ARRAY['S','M','L','XL','2XL'], 1),
  ('women', 'bottom_long',  'leggings', ARRAY['S','M','L','XL','2XL'], 2),
  ('women', 'bottom_short', 'skirt',    ARRAY['S','M','L','XL','2XL'], 1),
  ('boys',  'top',          'tshirt',   ARRAY['4','8','12','16'], 1),
  ('boys',  'hoodie',       'hoodie',   ARRAY['3-4','5-6','7-8','9-10','11-12','XS','S'], 1),
  ('boys',  'bottom_long',  'trousers', ARRAY['6','8','10','12','14','16'], 1),
  ('boys',  'bottom_short', 'shorts',   ARRAY['3-4','5-6','7-8','9-11','12-13','S'], 1),
  ('girls', 'top',          'tshirt',   ARRAY['4','8','12','16'], 1),
  ('girls', 'hoodie',       'hoodie',   ARRAY['3-4','5-6','7-8','9-10','11-12','XS','S'], 1),
  ('girls', 'bottom_long',  'trousers', ARRAY['6','8','10','12','14','16'], 1),
  ('girls', 'bottom_short', 'shorts',   ARRAY['3-4','5-6','7-8','9-11','12-13','S'], 1),
  ('girls', 'bottom_short', 'skirt',    ARRAY['6/8','8/10','10/12','12/14'], 2)
ON CONFLICT (cut, slot, garment) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.clothing_prices (
  age_group  text NOT NULL CHECK (age_group IN ('adult', 'child')),
  item       text NOT NULL CHECK (item IN ('pack', 'top', 'hoodie', 'bottom_long', 'bottom_short')),
  amount     numeric(10,2) NOT NULL CHECK (amount > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (age_group, item)
);

INSERT INTO public.clothing_prices (age_group, item, amount) VALUES
  ('adult', 'pack', 129), ('adult', 'top', 19), ('adult', 'hoodie', 42),
  ('adult', 'bottom_long', 42), ('adult', 'bottom_short', 42),
  ('child', 'pack', 109), ('child', 'top', 17), ('child', 'hoodie', 39),
  ('child', 'bottom_long', 39), ('child', 'bottom_short', 29)
ON CONFLICT (age_group, item) DO NOTHING;

-- 2. Rounds, orders, bills ----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.clothing_rounds (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (btrim(name) <> ''),
  opened_at   timestamptz NOT NULL DEFAULT now(),
  opened_by   uuid REFERENCES public.profiles (id),
  closed_at   timestamptz,
  closed_by   uuid REFERENCES public.profiles (id),
  arrived_at  timestamptz,
  CONSTRAINT clothing_rounds_arrived_after_close CHECK (arrived_at IS NULL OR closed_at IS NOT NULL)
);
-- At most one open round.
CREATE UNIQUE INDEX IF NOT EXISTS clothing_rounds_one_open
  ON public.clothing_rounds ((true)) WHERE closed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.clothing_bills (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id             uuid NOT NULL REFERENCES public.clothing_rounds (id) ON DELETE RESTRICT,
  client_id            uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  total                numeric(10,2) NOT NULL CHECK (total >= 0),
  language             text NOT NULL DEFAULT 'DE',
  invoice_document_id  uuid,
  created_at           timestamptz NOT NULL DEFAULT now(),
  invoiced_at          timestamptz,
  paid_at              timestamptz,
  picked_up_at         timestamptz,
  picked_up_by         uuid REFERENCES public.profiles (id),
  picked_up_unpaid     boolean NOT NULL DEFAULT false,
  CONSTRAINT clothing_bills_one_per_client_round UNIQUE (round_id, client_id)
);

CREATE TABLE IF NOT EXISTS public.clothing_orders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id      uuid NOT NULL REFERENCES public.clothing_rounds (id) ON DELETE RESTRICT,
  client_id     uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  status        text NOT NULL DEFAULT 'ordered' CHECK (status IN ('ordered', 'cancelled')),
  bill_id       uuid REFERENCES public.clothing_bills (id) ON DELETE RESTRICT,
  language      text NOT NULL DEFAULT 'DE' CHECK (language IN ('EN', 'ES', 'DE', 'FR', 'IT')),
  created_by    uuid NOT NULL REFERENCES public.profiles (id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  cancelled_at  timestamptz
);
CREATE INDEX IF NOT EXISTS clothing_orders_round_client_idx ON public.clothing_orders (round_id, client_id);
CREATE INDEX IF NOT EXISTS clothing_orders_client_idx ON public.clothing_orders (client_id);

CREATE TABLE IF NOT EXISTS public.clothing_order_lines (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        uuid NOT NULL REFERENCES public.clothing_orders (id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('pack', 'single')),
  cut             text NOT NULL CHECK (cut IN ('men', 'women', 'boys', 'girls')),
  age_group       text NOT NULL CHECK (age_group IN ('adult', 'child')),
  child_id        uuid REFERENCES public.children (id) ON DELETE RESTRICT,
  recipient_name  text NOT NULL,
  unit_price      numeric(10,2) NOT NULL CHECK (unit_price > 0),
  position        integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS clothing_order_lines_order_idx ON public.clothing_order_lines (order_id);

CREATE TABLE IF NOT EXISTS public.clothing_line_items (
  line_id  uuid NOT NULL REFERENCES public.clothing_order_lines (id) ON DELETE CASCADE,
  slot     text NOT NULL CHECK (slot IN ('top', 'hoodie', 'bottom_long', 'bottom_short')),
  garment  text NOT NULL,
  size     text NOT NULL,
  PRIMARY KEY (line_id, slot)
);

-- 3. Billing spine ------------------------------------------------------------

ALTER TABLE public.billing_documents
  ADD COLUMN IF NOT EXISTS clothing_bill_id uuid REFERENCES public.clothing_bills (id) ON DELETE RESTRICT;
ALTER TABLE public.billing_operations
  ADD COLUMN IF NOT EXISTS clothing_bill_id uuid REFERENCES public.clothing_bills (id);
ALTER TABLE public.billing_events
  ADD COLUMN IF NOT EXISTS clothing_bill_id uuid REFERENCES public.clothing_bills (id);
ALTER TABLE public.notifications_log
  ADD COLUMN IF NOT EXISTS clothing_bill_id uuid REFERENCES public.clothing_bills (id) ON DELETE RESTRICT;

ALTER TABLE public.clothing_bills
  DROP CONSTRAINT IF EXISTS clothing_bills_invoice_document_fkey;
ALTER TABLE public.clothing_bills
  ADD CONSTRAINT clothing_bills_invoice_document_fkey
  FOREIGN KEY (invoice_document_id) REFERENCES public.billing_documents (id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS billing_documents_clothing_bill_key
  ON public.billing_documents (clothing_bill_id) WHERE clothing_bill_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS billing_documents_clothing_api_reference_key
  ON public.billing_documents (api_reference) WHERE clothing_bill_id IS NOT NULL;

ALTER TABLE public.billing_documents
  DROP CONSTRAINT IF EXISTS billing_documents_exactly_one_subject_check;
ALTER TABLE public.billing_documents
  ADD CONSTRAINT billing_documents_exactly_one_subject_check
  CHECK (
    num_nonnulls(booking_id, camp_registration_id, membership_period_intent_id, kids_enrolment_id, clothing_bill_id) = 1
  );

ALTER TABLE public.notifications_log
  DROP CONSTRAINT IF EXISTS notifications_log_exactly_one_subject_check;
ALTER TABLE public.notifications_log
  ADD CONSTRAINT notifications_log_exactly_one_subject_check
  CHECK (
    num_nonnulls(booking_id, camp_registration_id, kids_enrolment_id, clothing_bill_id) = 1
  );

ALTER TABLE public.billing_operations
  DROP CONSTRAINT IF EXISTS billing_operations_kind_check;
ALTER TABLE public.billing_operations
  ADD CONSTRAINT billing_operations_kind_check
  CHECK (kind IN (
    'contact_sync',
    'invoice_issue',
    'invoice_cancel',
    'reconcile_check',
    'camp_invoice_issue',
    'camp_invoice_cancel',
    'membership_invoice_issue',
    'kids_invoice_issue',
    'kids_late_fee_issue',
    'clothing_invoice_issue'
  ));

DROP POLICY IF EXISTS "Admins and owners can read billing documents" ON public.billing_documents;
CREATE POLICY "Admins and owners can read billing documents"
  ON public.billing_documents
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookings
      WHERE bookings.id = billing_documents.booking_id
        AND bookings.user_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.camp_registrations
      WHERE camp_registrations.id = billing_documents.camp_registration_id
        AND camp_registrations.parent_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.membership_period_intents AS intent
      JOIN public.collection_subjects AS subject ON subject.id = intent.subject_id
      WHERE intent.id = billing_documents.membership_period_intent_id
        AND subject.client_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.kids_enrolments e
      WHERE e.id = billing_documents.kids_enrolment_id
        AND e.parent_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.clothing_bills b
      WHERE b.id = billing_documents.clothing_bill_id
        AND b.client_id = (SELECT auth.uid())
    )
  );

-- 4. Row Level Security -------------------------------------------------------

ALTER TABLE public.clothing_options     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_prices      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_rounds      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_orders      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_line_items  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clothing_bills       ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Everyone reads clothing options" ON public.clothing_options;
CREATE POLICY "Everyone reads clothing options" ON public.clothing_options
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Everyone reads clothing prices" ON public.clothing_prices;
CREATE POLICY "Everyone reads clothing prices" ON public.clothing_prices
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Admins read clothing rounds" ON public.clothing_rounds;
CREATE POLICY "Admins read clothing rounds" ON public.clothing_rounds
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Owners and admins read clothing orders" ON public.clothing_orders;
CREATE POLICY "Owners and admins read clothing orders" ON public.clothing_orders
  FOR SELECT TO authenticated
  USING (client_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "Owners and admins read clothing lines" ON public.clothing_order_lines;
CREATE POLICY "Owners and admins read clothing lines" ON public.clothing_order_lines
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.clothing_orders o
               WHERE o.id = clothing_order_lines.order_id AND o.client_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Owners and admins read clothing items" ON public.clothing_line_items;
CREATE POLICY "Owners and admins read clothing items" ON public.clothing_line_items
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.clothing_order_lines l
               JOIN public.clothing_orders o ON o.id = l.order_id
               WHERE l.id = clothing_line_items.line_id AND o.client_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Owners and admins read clothing bills" ON public.clothing_bills;
CREATE POLICY "Owners and admins read clothing bills" ON public.clothing_bills
  FOR SELECT TO authenticated
  USING (client_id = (SELECT auth.uid()) OR public.is_admin());

-- Supabase gives `authenticated` ALL on new tables by default (see 0032).
-- Reads only; every write goes through the functions below.
REVOKE ALL ON
  public.clothing_options, public.clothing_prices, public.clothing_rounds,
  public.clothing_orders, public.clothing_order_lines, public.clothing_line_items,
  public.clothing_bills
FROM anon, authenticated;
GRANT SELECT ON public.clothing_options, public.clothing_prices TO anon, authenticated;
GRANT SELECT ON
  public.clothing_rounds, public.clothing_orders, public.clothing_order_lines,
  public.clothing_line_items, public.clothing_bills
TO authenticated;

-- 5. Internal helpers (not callable by clients) -------------------------------

-- One order as the website shows it: lines, total, derived state, bill.
CREATE OR REPLACE FUNCTION public.clothing_order_json(p_order_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', o.id,
    'round_id', o.round_id,
    'round_name', r.name,
    'client_id', o.client_id,
    'created_at', o.created_at,
    'status', o.status,
    'state', CASE
      WHEN o.status = 'cancelled' THEN 'cancelled'
      WHEN b.id IS NULL OR b.invoiced_at IS NULL THEN 'ordered'
      WHEN b.picked_up_at IS NOT NULL THEN 'picked_up'
      WHEN b.paid_at IS NOT NULL THEN 'paid'
      ELSE 'invoiced' END,
    'editable', (o.status = 'ordered' AND o.bill_id IS NULL AND r.closed_at IS NULL),
    'total', COALESCE((SELECT sum(l.unit_price) FROM public.clothing_order_lines l WHERE l.order_id = o.id), 0),
    'lines', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', l.id, 'kind', l.kind, 'cut', l.cut, 'age_group', l.age_group,
        'child_id', l.child_id, 'recipient_name', l.recipient_name, 'unit_price', l.unit_price,
        'items', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('slot', i.slot, 'garment', i.garment, 'size', i.size)
                           ORDER BY array_position(ARRAY['top','hoodie','bottom_long','bottom_short'], i.slot))
          FROM public.clothing_line_items i WHERE i.line_id = l.id), '[]'::jsonb)
      ) ORDER BY l.position)
      FROM public.clothing_order_lines l WHERE l.order_id = o.id), '[]'::jsonb),
    'bill', CASE WHEN b.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', b.id, 'total', b.total, 'document_nr', d.document_nr,
      'invoiced_at', b.invoiced_at, 'paid_at', b.paid_at, 'picked_up_at', b.picked_up_at) END
  )
  FROM public.clothing_orders o
  JOIN public.clothing_rounds r ON r.id = o.round_id
  LEFT JOIN public.clothing_bills b ON b.id = o.bill_id
  LEFT JOIN public.billing_documents d ON d.id = b.invoice_document_id
  WHERE o.id = p_order_id;
$$;

-- 6. Public and client functions ---------------------------------------------

CREATE OR REPLACE FUNCTION public.clothing_catalog()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'open_round', (SELECT jsonb_build_object('id', r.id, 'name', r.name)
                   FROM public.clothing_rounds r WHERE r.closed_at IS NULL LIMIT 1),
    'prices', (SELECT jsonb_object_agg(g.age_group, g.items) FROM (
                 SELECT p.age_group, jsonb_object_agg(p.item, p.amount) AS items
                 FROM public.clothing_prices p GROUP BY p.age_group) g),
    'options', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                 'cut', o.cut, 'slot', o.slot, 'garment', o.garment, 'sizes', to_jsonb(o.sizes))
                 ORDER BY o.cut, o.slot, o.position)
               FROM public.clothing_options o), '[]'::jsonb)
  );
$$;

-- Create an order (p_order_id null) or replace its lines. Prices always come
-- from clothing_prices; anything else the browser sends is ignored.
CREATE OR REPLACE FUNCTION public.clothing_save_order(
  p_order_id uuid,
  p_lines jsonb,
  p_client_id uuid DEFAULT NULL,
  p_language text DEFAULT 'DE'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := (SELECT auth.uid());
  admin boolean := public.is_admin();
  v_client uuid;
  client_profile record;
  ord record;
  v_round_id uuid;
  v_order_id uuid;
  lang text := upper(COALESCE(p_language, 'DE'));
  line jsonb;
  item jsonb;
  line_kind text;
  line_cut text;
  line_age text;
  line_child uuid;
  line_name text;
  line_price numeric(10,2);
  new_line uuid;
  slots text[];
  pos integer := 0;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;
  IF lang NOT IN ('EN', 'ES', 'DE', 'FR', 'IT') THEN lang := 'DE'; END IF;

  IF p_order_id IS NULL THEN
    IF p_client_id IS NOT NULL AND p_client_id <> caller AND NOT admin THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
    END IF;
    v_client := COALESCE(p_client_id, caller);
    SELECT r.id INTO v_round_id FROM public.clothing_rounds r WHERE r.closed_at IS NULL;
    IF v_round_id IS NULL AND admin THEN
      -- An Admin may still add an order for a client to the last round that has not arrived.
      SELECT r.id INTO v_round_id FROM public.clothing_rounds r
       WHERE r.arrived_at IS NULL ORDER BY r.opened_at DESC LIMIT 1;
    END IF;
    IF v_round_id IS NULL THEN
      RAISE EXCEPTION 'round_closed' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT o.*, r.closed_at AS round_closed_at, r.arrived_at AS round_arrived_at INTO ord
      FROM public.clothing_orders o JOIN public.clothing_rounds r ON r.id = o.round_id
     WHERE o.id = p_order_id FOR UPDATE OF o;
    IF NOT FOUND OR (ord.client_id <> caller AND NOT admin) THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
    END IF;
    IF ord.status <> 'ordered' OR ord.bill_id IS NOT NULL OR ord.round_arrived_at IS NOT NULL THEN
      RAISE EXCEPTION 'order_not_editable' USING ERRCODE = 'P0001';
    END IF;
    IF ord.round_closed_at IS NOT NULL AND NOT admin THEN
      RAISE EXCEPTION 'round_closed' USING ERRCODE = 'P0001';
    END IF;
    v_client := ord.client_id;
    v_round_id := ord.round_id;
  END IF;

  SELECT p.id, p.email, p.is_active,
         COALESCE(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name, '') AS name
    INTO client_profile
    FROM public.profiles p WHERE p.id = v_client;
  IF NOT FOUND OR NOT client_profile.is_active THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF client_profile.email IS NULL OR btrim(client_profile.email) = '' THEN
    RAISE EXCEPTION 'no_email' USING ERRCODE = 'P0001';
  END IF;

  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
    RAISE EXCEPTION 'empty_order' USING ERRCODE = 'P0001';
  END IF;
  IF jsonb_array_length(p_lines) > 30 THEN
    RAISE EXCEPTION 'invalid_line' USING ERRCODE = 'P0001';
  END IF;

  IF p_order_id IS NULL THEN
    INSERT INTO public.clothing_orders (round_id, client_id, created_by, language)
    VALUES (v_round_id, v_client, caller, lang)
    RETURNING id INTO v_order_id;
  ELSE
    v_order_id := p_order_id;
    DELETE FROM public.clothing_order_lines WHERE clothing_order_lines.order_id = p_order_id;
    UPDATE public.clothing_orders SET updated_at = now(), language = lang WHERE id = p_order_id;
  END IF;

  FOR line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    pos := pos + 1;
    line_kind := line->>'kind';
    line_cut := line->>'cut';
    IF line_kind NOT IN ('pack', 'single') OR line_cut NOT IN ('men', 'women', 'boys', 'girls')
       OR jsonb_typeof(line->'items') <> 'array' THEN
      RAISE EXCEPTION 'invalid_line' USING ERRCODE = 'P0001';
    END IF;
    line_age := CASE WHEN line_cut IN ('men', 'women') THEN 'adult' ELSE 'child' END;

    line_child := NULLIF(line->>'child_id', '')::uuid;
    IF line_child IS NULL THEN
      line_name := client_profile.name;
    ELSE
      SELECT btrim(c.first_name || ' ' || c.last_name) INTO line_name
        FROM public.children c
       WHERE c.id = line_child AND c.parent_id = v_client AND c.archived_at IS NULL;
      IF line_name IS NULL THEN
        RAISE EXCEPTION 'child_not_yours' USING ERRCODE = '42501';
      END IF;
    END IF;

    SELECT array_agg(DISTINCT i->>'slot') INTO slots FROM jsonb_array_elements(line->'items') i;
    IF line_kind = 'pack' AND (jsonb_array_length(line->'items') <> 4 OR cardinality(slots) <> 4) THEN
      RAISE EXCEPTION 'invalid_line' USING ERRCODE = 'P0001';
    END IF;
    IF line_kind = 'single' AND jsonb_array_length(line->'items') <> 1 THEN
      RAISE EXCEPTION 'invalid_line' USING ERRCODE = 'P0001';
    END IF;

    SELECT p.amount INTO line_price FROM public.clothing_prices p
     WHERE p.age_group = line_age
       AND p.item = CASE WHEN line_kind = 'pack' THEN 'pack' ELSE slots[1] END;
    IF line_price IS NULL THEN
      RAISE EXCEPTION 'invalid_line' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.clothing_order_lines (order_id, kind, cut, age_group, child_id, recipient_name, unit_price, position)
    VALUES (v_order_id, line_kind, line_cut, line_age, line_child, COALESCE(line_name, ''), line_price, pos)
    RETURNING id INTO new_line;

    FOR item IN SELECT * FROM jsonb_array_elements(line->'items') LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.clothing_options o
         WHERE o.cut = line_cut AND o.slot = item->>'slot' AND o.garment = item->>'garment'
           AND (item->>'size') = ANY (o.sizes)
      ) THEN
        RAISE EXCEPTION 'invalid_size' USING ERRCODE = 'P0001';
      END IF;
      INSERT INTO public.clothing_line_items (line_id, slot, garment, size)
      VALUES (new_line, item->>'slot', item->>'garment', item->>'size');
    END LOOP;
  END LOOP;

  RETURN public.clothing_order_json(v_order_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_cancel_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller uuid := (SELECT auth.uid());
  admin boolean := public.is_admin();
  ord record;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;
  SELECT o.*, r.closed_at AS round_closed_at, r.arrived_at AS round_arrived_at INTO ord
    FROM public.clothing_orders o JOIN public.clothing_rounds r ON r.id = o.round_id
   WHERE o.id = p_order_id FOR UPDATE OF o;
  IF NOT FOUND OR (ord.client_id <> caller AND NOT admin) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF ord.status <> 'ordered' OR ord.bill_id IS NOT NULL OR ord.round_arrived_at IS NOT NULL THEN
    RAISE EXCEPTION 'order_not_editable' USING ERRCODE = 'P0001';
  END IF;
  IF ord.round_closed_at IS NOT NULL AND NOT admin THEN
    RAISE EXCEPTION 'round_closed' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.clothing_orders
     SET status = 'cancelled', cancelled_at = now(), updated_at = now()
   WHERE id = p_order_id;
  RETURN public.clothing_order_json(p_order_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_my_orders()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(jsonb_agg(public.clothing_order_json(o.id) ORDER BY o.created_at DESC), '[]'::jsonb)
  FROM public.clothing_orders o
  WHERE o.client_id = (SELECT auth.uid());
$$;

-- 7. Admin functions ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.clothing_require_admin()
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_rounds()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.clothing_require_admin();
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', r.name, 'opened_at', r.opened_at, 'closed_at', r.closed_at, 'arrived_at', r.arrived_at,
      'orders', (SELECT count(*) FROM public.clothing_orders o WHERE o.round_id = r.id AND o.status = 'ordered'),
      'clients', (SELECT count(DISTINCT o.client_id) FROM public.clothing_orders o
                   WHERE o.round_id = r.id AND o.status = 'ordered'),
      'bills', (SELECT count(*) FROM public.clothing_bills b WHERE b.round_id = r.id AND b.invoiced_at IS NOT NULL),
      'paid', (SELECT count(*) FROM public.clothing_bills b WHERE b.round_id = r.id AND b.paid_at IS NOT NULL),
      'picked_up', (SELECT count(*) FROM public.clothing_bills b WHERE b.round_id = r.id AND b.picked_up_at IS NOT NULL)
    ) ORDER BY r.opened_at DESC)
    FROM public.clothing_rounds r), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_open_round(p_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_id uuid;
BEGIN
  PERFORM public.clothing_require_admin();
  IF EXISTS (SELECT 1 FROM public.clothing_rounds WHERE closed_at IS NULL) THEN
    RAISE EXCEPTION 'round_already_open' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.clothing_rounds (name, opened_by)
  VALUES (COALESCE(NULLIF(btrim(p_name), ''), to_char(now(), 'YYYY-MM-DD')), (SELECT auth.uid()))
  RETURNING id INTO new_id;
  RETURN jsonb_build_object('id', new_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_close_round(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.clothing_require_admin();
  UPDATE public.clothing_rounds
     SET closed_at = now(), closed_by = (SELECT auth.uid())
   WHERE id = p_round_id AND closed_at IS NULL;
  RETURN jsonb_build_object('id', p_round_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_orders(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.clothing_require_admin();
  RETURN COALESCE((
    SELECT jsonb_agg(public.clothing_order_json(o.id) || jsonb_build_object('client', jsonb_build_object(
      'id', p.id,
      'name', COALESCE(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name, p.email),
      'email', p.email)) ORDER BY o.created_at)
    FROM public.clothing_orders o JOIN public.profiles p ON p.id = o.client_id
    WHERE o.round_id = p_round_id), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_summary(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.clothing_require_admin();
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('cut', s.cut, 'slot', s.slot, 'garment', s.garment,
                                        'size', s.size, 'quantity', s.quantity)
           ORDER BY array_position(ARRAY['men','women','boys','girls'], s.cut),
                    array_position(ARRAY['top','hoodie','bottom_long','bottom_short'], s.slot),
                    s.opt_position, s.size_position)
    FROM (
      SELECT l.cut, i.slot, i.garment, i.size, count(*) AS quantity,
             min(opt.position) AS opt_position,
             min(array_position(opt.sizes, i.size)) AS size_position
      FROM public.clothing_orders o
      JOIN public.clothing_order_lines l ON l.order_id = o.id
      JOIN public.clothing_line_items i ON i.line_id = l.id
      LEFT JOIN public.clothing_options opt ON opt.cut = l.cut AND opt.slot = i.slot AND opt.garment = i.garment
      WHERE o.round_id = p_round_id AND o.status = 'ordered'
      GROUP BY l.cut, i.slot, i.garment, i.size
    ) s), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_bills(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.clothing_require_admin();
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', b.id, 'client_id', b.client_id,
      'client_name', COALESCE(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name, p.email),
      'total', b.total, 'document_nr', d.document_nr, 'invoiced_at', b.invoiced_at,
      'paid_at', b.paid_at, 'picked_up_at', b.picked_up_at, 'picked_up_unpaid', b.picked_up_unpaid
    ) ORDER BY p.last_name, p.first_name, p.email)
    FROM public.clothing_bills b
    JOIN public.profiles p ON p.id = b.client_id
    LEFT JOIN public.billing_documents d ON d.id = b.invoice_document_id
    WHERE b.round_id = p_round_id), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_set_price(p_age_group text, p_item text, p_amount numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.clothing_require_admin();
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'invalid_price' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.clothing_prices
     SET amount = round(p_amount, 2), updated_at = now()
   WHERE age_group = p_age_group AND item = p_item;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_price' USING ERRCODE = 'P0001';
  END IF;
  RETURN public.clothing_catalog()->'prices';
END;
$$;

CREATE OR REPLACE FUNCTION public.clothing_admin_mark_picked_up(p_bill_id uuid, p_confirm_unpaid boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  b record;
BEGIN
  PERFORM public.clothing_require_admin();
  SELECT * INTO b FROM public.clothing_bills WHERE id = p_bill_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF b.picked_up_at IS NULL THEN
    IF b.paid_at IS NULL AND NOT COALESCE(p_confirm_unpaid, false) THEN
      RAISE EXCEPTION 'not_paid' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.clothing_bills
       SET picked_up_at = now(), picked_up_by = (SELECT auth.uid()), picked_up_unpaid = (b.paid_at IS NULL)
     WHERE id = p_bill_id;
  END IF;
  RETURN jsonb_build_object('id', p_bill_id);
END;
$$;

-- 8. Service-role functions (Edge Functions only) ------------------------------

-- Marks a closed round as arrived and creates one bill per client (idempotent).
-- Returns the bills that still need an invoice.
CREATE OR REPLACE FUNCTION public.clothing_prepare_bills(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r record;
BEGIN
  SELECT * INTO r FROM public.clothing_rounds WHERE id = p_round_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF r.closed_at IS NULL THEN
    RAISE EXCEPTION 'round_open' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.clothing_rounds SET arrived_at = COALESCE(arrived_at, now()) WHERE id = p_round_id;

  INSERT INTO public.clothing_bills (round_id, client_id, total, language)
  SELECT o.round_id, o.client_id, 0,
         (array_agg(o.language ORDER BY o.updated_at DESC))[1]
  FROM public.clothing_orders o
  WHERE o.round_id = p_round_id AND o.status = 'ordered'
  GROUP BY o.round_id, o.client_id
  ON CONFLICT (round_id, client_id) DO NOTHING;

  UPDATE public.clothing_orders o
     SET bill_id = b.id, updated_at = now()
    FROM public.clothing_bills b
   WHERE b.round_id = o.round_id AND b.client_id = o.client_id
     AND o.round_id = p_round_id AND o.status = 'ordered' AND o.bill_id IS NULL;

  -- Totals only move while no invoice exists.
  UPDATE public.clothing_bills b
     SET total = COALESCE((
       SELECT sum(l.unit_price) FROM public.clothing_orders o
       JOIN public.clothing_order_lines l ON l.order_id = o.id
       WHERE o.bill_id = b.id AND o.status = 'ordered'), 0)
   WHERE b.round_id = p_round_id AND b.invoice_document_id IS NULL;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('bill_id', b.id, 'client_id', b.client_id, 'total', b.total))
    FROM public.clothing_bills b
    WHERE b.round_id = p_round_id AND b.invoice_document_id IS NULL AND b.total > 0), '[]'::jsonb);
END;
$$;

-- Everything the invoice and the email need for one bill.
CREATE OR REPLACE FUNCTION public.clothing_bill_for_invoice(p_bill_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', b.id, 'round_id', b.round_id, 'round_name', r.name, 'client_id', b.client_id,
    'total', b.total, 'language', b.language, 'invoice_document_id', b.invoice_document_id,
    'client_first_name', p.first_name, 'client_name',
    COALESCE(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name, p.email),
    'client_email', p.email,
    'lines', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'kind', l.kind, 'cut', l.cut, 'recipient_name', l.recipient_name, 'unit_price', l.unit_price,
        'items', COALESCE((SELECT jsonb_agg(jsonb_build_object('slot', i.slot, 'garment', i.garment, 'size', i.size)
                            ORDER BY array_position(ARRAY['top','hoodie','bottom_long','bottom_short'], i.slot))
                           FROM public.clothing_line_items i WHERE i.line_id = l.id), '[]'::jsonb)
      ) ORDER BY o.created_at, l.position)
      FROM public.clothing_orders o JOIN public.clothing_order_lines l ON l.order_id = o.id
      WHERE o.bill_id = b.id AND o.status = 'ordered'), '[]'::jsonb)
  )
  FROM public.clothing_bills b
  JOIN public.clothing_rounds r ON r.id = b.round_id
  JOIN public.profiles p ON p.id = b.client_id
  WHERE b.id = p_bill_id;
$$;

CREATE OR REPLACE FUNCTION public.clothing_mark_invoice_issued(p_bill_id uuid, p_document_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.billing_documents d
                 WHERE d.id = p_document_id AND d.clothing_bill_id = p_bill_id) THEN
    RETURN false;
  END IF;
  UPDATE public.clothing_bills
     SET invoice_document_id = p_document_id, invoiced_at = COALESCE(invoiced_at, now())
   WHERE id = p_bill_id AND (invoice_document_id IS NULL OR invoice_document_id = p_document_id);
  RETURN FOUND;
END;
$$;

-- Paid in Bexio → ready for pick-up. Once; true only the first time.
CREATE OR REPLACE FUNCTION public.clothing_mark_bill_paid(p_document_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.clothing_bills b
     SET paid_at = now(),
         invoice_document_id = COALESCE(b.invoice_document_id, p_document_id),
         invoiced_at = COALESCE(b.invoiced_at, now())
    FROM public.billing_documents d
   WHERE d.id = p_document_id AND d.clothing_bill_id = b.id AND b.paid_at IS NULL;
  RETURN FOUND;
END;
$$;

-- 9. Privileges ------------------------------------------------------------------

REVOKE EXECUTE ON FUNCTION public.clothing_order_json(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.clothing_require_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_prepare_bills(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.clothing_bill_for_invoice(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.clothing_mark_invoice_issued(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.clothing_mark_bill_paid(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_prepare_bills(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.clothing_bill_for_invoice(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.clothing_mark_invoice_issued(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.clothing_mark_bill_paid(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.clothing_save_order(uuid, jsonb, uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_cancel_order(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_my_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clothing_save_order(uuid, jsonb, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_cancel_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_my_orders() TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_require_admin() TO authenticated;

GRANT EXECUTE ON FUNCTION public.clothing_catalog() TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.clothing_admin_rounds() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_admin_open_round(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_admin_close_round(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_admin_orders(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_admin_summary(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_admin_bills(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_admin_set_price(text, text, numeric) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.clothing_admin_mark_picked_up(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clothing_admin_rounds() TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_admin_open_round(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_admin_close_round(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_admin_orders(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_admin_summary(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_admin_bills(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_admin_set_price(text, text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_admin_mark_picked_up(uuid, boolean) TO authenticated;
