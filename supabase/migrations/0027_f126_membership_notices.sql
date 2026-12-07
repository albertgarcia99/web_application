-- 0027_f126_membership_notices
--
-- F1.26 User Story 6 (spec Session 2026-12-06): records of the membership
-- invoice email, the reminder on the 20th, and the Admin unpaid list.
--
-- Not applied from a developer machine. Whoever administers Supabase applies
-- it after 0024_f109_adult_memberships and 0025_f126_membership_automatic_collection.
--
-- Notices only: nothing here writes membership_period_intents,
-- membership_charge_intents, collection_requests or Memberships (FR-037).
-- The existing hourly membership-collection-run writes these rows with the
-- service role; no new cron job.

-- 1. Cutoff so applying this migration never re-sends old invoices ---------

CREATE TABLE public.membership_notice_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  notices_from timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.membership_notice_settings (id, notices_from)
VALUES (1, now())
ON CONFLICT (id) DO NOTHING;

-- 2. One row per claim and kind (invoice email, reminder) ------------------

CREATE TABLE public.membership_invoice_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  intent_id uuid NOT NULL REFERENCES public.membership_period_intents (id),
  kind text NOT NULL CHECK (kind IN ('invoice_email', 'reminder')),
  status text NOT NULL CHECK (status IN ('sent', 'failed')),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (intent_id, kind),
  CHECK ((status = 'sent') = (sent_at IS NOT NULL))
);

-- 3. One Admin unpaid list per month and Admin ------------------------------

CREATE TABLE public.membership_unpaid_digests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_key text NOT NULL CHECK (period_key ~ '^[0-9]{4}-[0-9]{2}$'),
  admin_id uuid NOT NULL REFERENCES public.profiles (id),
  status text NOT NULL CHECK (status IN ('sent', 'failed')),
  open_count integer NOT NULL DEFAULT 0 CHECK (open_count >= 0),
  open_total numeric(10, 2) NOT NULL DEFAULT 0 CHECK (open_total >= 0),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period_key, admin_id),
  CHECK ((status = 'sent') = (sent_at IS NOT NULL))
);

-- 4. RLS: Admin read only; writes through the service role ------------------

ALTER TABLE public.membership_notice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_invoice_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_unpaid_digests ENABLE ROW LEVEL SECURITY;

CREATE POLICY membership_notice_settings_admin_read ON public.membership_notice_settings
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY membership_invoice_notices_admin_read ON public.membership_invoice_notices
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY membership_unpaid_digests_admin_read ON public.membership_unpaid_digests
  FOR SELECT TO authenticated
  USING (public.is_admin());

REVOKE ALL ON public.membership_notice_settings FROM anon, authenticated;
REVOKE ALL ON public.membership_invoice_notices FROM anon, authenticated;
REVOKE ALL ON public.membership_unpaid_digests FROM anon, authenticated;

GRANT SELECT ON public.membership_notice_settings TO authenticated;
GRANT SELECT ON public.membership_invoice_notices TO authenticated;
GRANT SELECT ON public.membership_unpaid_digests TO authenticated;

GRANT ALL ON public.membership_notice_settings TO service_role;
GRANT ALL ON public.membership_invoice_notices TO service_role;
GRANT ALL ON public.membership_unpaid_digests TO service_role;
