-- ============================================================================
-- Migration: 0031_f118_kids_billing
-- Feature  : 013 Kids semester enrolment (specs/features/013-kids-semester-memberships)
--
-- Not applied until the person gives an explicit yes. Needs 0030 applied first.
--
-- Additive only:
--   1. kids_enrolment_id on billing_documents, billing_operations, billing_events,
--      notifications_log; exactly-one checks and operation kinds extended,
--      every existing value from 0014/0025 kept
--   2. parents read their own Kids invoices
--   3. service-role functions: invoice issued, reminder, late fee, activation,
--      list of what is due
--   4. daily pg_cron job calling the kids-collection-run Edge Function
-- The daily job does nothing until an Admin assigns days and an invoice exists.
-- ============================================================================

-- 1. Billing spine ---------------------------------------------------------------

ALTER TABLE public.billing_documents
  ADD COLUMN IF NOT EXISTS kids_enrolment_id uuid
    REFERENCES public.kids_enrolments (id) ON DELETE RESTRICT;

ALTER TABLE public.billing_operations
  ADD COLUMN IF NOT EXISTS kids_enrolment_id uuid
    REFERENCES public.kids_enrolments (id);

ALTER TABLE public.billing_events
  ADD COLUMN IF NOT EXISTS kids_enrolment_id uuid
    REFERENCES public.kids_enrolments (id);

ALTER TABLE public.notifications_log
  ADD COLUMN IF NOT EXISTS kids_enrolment_id uuid
    REFERENCES public.kids_enrolments (id) ON DELETE RESTRICT;

-- Not unique: one semester invoice plus at most one late-fee invoice per enrolment.
CREATE INDEX IF NOT EXISTS billing_documents_kids_enrolment_id_idx
  ON public.billing_documents (kids_enrolment_id) WHERE kids_enrolment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS billing_documents_kids_api_reference_key
  ON public.billing_documents (api_reference) WHERE kids_enrolment_id IS NOT NULL;

ALTER TABLE public.billing_documents
  DROP CONSTRAINT IF EXISTS billing_documents_exactly_one_subject_check;
ALTER TABLE public.billing_documents
  ADD CONSTRAINT billing_documents_exactly_one_subject_check
  CHECK (
    num_nonnulls(booking_id, camp_registration_id, membership_period_intent_id, kids_enrolment_id) = 1
  );

ALTER TABLE public.notifications_log
  DROP CONSTRAINT IF EXISTS notifications_log_exactly_one_subject_check;
ALTER TABLE public.notifications_log
  ADD CONSTRAINT notifications_log_exactly_one_subject_check
  CHECK (
    num_nonnulls(booking_id, camp_registration_id, kids_enrolment_id) = 1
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
    'kids_late_fee_issue'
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
  );

-- 2. Service-role functions -------------------------------------------------------

-- Records the semester invoice once (idempotent).
CREATE OR REPLACE FUNCTION public.kids_mark_invoice_issued(p_enrolment_id uuid, p_document_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'enrolment_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF e.invoice_document_id IS NOT NULL THEN
    RETURN e.invoice_document_id = p_document_id;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.billing_documents d
                 WHERE d.id = p_document_id AND d.kids_enrolment_id = p_enrolment_id) THEN
    RAISE EXCEPTION 'document_not_for_enrolment' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.kids_enrolments
     SET invoice_document_id = p_document_id, invoice_issued_at = now(), updated_at = now()
   WHERE id = e.id;
  INSERT INTO public.kids_enrolment_events (enrolment_id, event, details)
  VALUES (e.id, 'invoice_issued', jsonb_build_object('document_id', p_document_id));
  RETURN true;
END;
$$;

-- Claims the reminder once; true only for the caller that should send it.
CREATE OR REPLACE FUNCTION public.kids_claim_reminder(p_enrolment_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.kids_enrolments
     SET reminder_sent_at = now(), updated_at = now()
   WHERE id = p_enrolment_id AND reminder_sent_at IS NULL AND status = 'waiting_payment';
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  INSERT INTO public.kids_enrolment_events (enrolment_id, event) VALUES (p_enrolment_id, 'reminder_sent');
  RETURN true;
END;
$$;

-- Undo a claimed reminder whose email failed, so the next run tries again.
CREATE OR REPLACE FUNCTION public.kids_release_reminder(p_enrolment_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.kids_enrolments SET reminder_sent_at = NULL, updated_at = now() WHERE id = p_enrolment_id;
  DELETE FROM public.kids_enrolment_events
   WHERE id = (SELECT id FROM public.kids_enrolment_events
               WHERE enrolment_id = p_enrolment_id AND event = 'reminder_sent'
               ORDER BY created_at DESC LIMIT 1);
$$;

-- Records the late-fee invoice once (idempotent).
CREATE OR REPLACE FUNCTION public.kids_mark_late_fee(p_enrolment_id uuid, p_document_id uuid, p_amount numeric)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
BEGIN
  SELECT * INTO e FROM public.kids_enrolments WHERE id = p_enrolment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'enrolment_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF e.late_fee_document_id IS NOT NULL THEN
    RETURN e.late_fee_document_id = p_document_id;
  END IF;
  IF p_document_id = e.invoice_document_id OR NOT EXISTS (
    SELECT 1 FROM public.billing_documents d WHERE d.id = p_document_id AND d.kids_enrolment_id = p_enrolment_id
  ) THEN
    RAISE EXCEPTION 'document_not_for_enrolment' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.kids_enrolments
     SET late_fee_document_id = p_document_id, late_fee_amount = round(p_amount, 2),
         late_fee_issued_at = now(), updated_at = now()
   WHERE id = e.id;
  INSERT INTO public.kids_enrolment_events (enrolment_id, event, details)
  VALUES (e.id, 'late_fee_issued', jsonb_build_object('document_id', p_document_id, 'amount', round(p_amount, 2)));
  RETURN true;
END;
$$;

-- Activation when the semester invoice is fully paid. Once only; late-fee invoices never activate.
CREATE OR REPLACE FUNCTION public.activate_kids_enrolment(p_document_id uuid, p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  e record;
  doc record;
BEGIN
  SELECT * INTO doc FROM public.billing_documents WHERE id = p_document_id;
  IF NOT FOUND OR doc.kids_enrolment_id IS NULL THEN
    RETURN jsonb_build_object('activated', false, 'reason', 'not_kids_document');
  END IF;
  IF doc.status <> 'paid' THEN
    RETURN jsonb_build_object('activated', false, 'reason', 'not_paid');
  END IF;
  SELECT * INTO e FROM public.kids_enrolments WHERE id = doc.kids_enrolment_id FOR UPDATE;
  IF e.invoice_document_id IS DISTINCT FROM p_document_id THEN
    RETURN jsonb_build_object('activated', false, 'reason', 'not_semester_invoice');
  END IF;
  IF e.status <> 'waiting_payment' THEN
    RETURN jsonb_build_object('activated', false, 'reason', 'not_waiting_payment');
  END IF;
  UPDATE public.kids_enrolments
     SET status = 'active', activated_at = p_now, updated_at = now()
   WHERE id = e.id;
  INSERT INTO public.kids_enrolment_events (enrolment_id, event, details)
  VALUES (e.id, 'activated', jsonb_build_object('document_id', p_document_id));
  RETURN jsonb_build_object('activated', true, 'enrolment_id', e.id);
END;
$$;

-- What the daily job must do. Dates compared in Europe/Zurich.
--   invoice  : days assigned but the semester invoice is still missing (issue failed)
--   activate : semester invoice paid but the enrolment not yet active (safety net)
--   reminder / late_fee : see the settings; a missed day catches up once;
--              if both are due, only the late fee is sent.
CREATE OR REPLACE FUNCTION public.kids_collection_due(p_now timestamptz DEFAULT now())
RETURNS TABLE (enrolment_id uuid, action text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH s AS (
    SELECT reminder_after_days, late_fee_after_days FROM public.kids_pricing_settings WHERE id
  ),
  open_invoices AS (
    SELECT e.id, e.reminder_sent_at, e.late_fee_document_id,
           (p_now AT TIME ZONE 'Europe/Zurich')::date - (e.invoice_issued_at AT TIME ZONE 'Europe/Zurich')::date AS age_days
    FROM public.kids_enrolments e
    JOIN public.billing_documents d ON d.id = e.invoice_document_id
    WHERE e.status = 'waiting_payment'
      AND e.invoice_issued_at IS NOT NULL
      AND d.status IN ('issued', 'partially_paid')
  )
  SELECT o.id, 'late_fee'::text
  FROM open_invoices o, s
  WHERE o.late_fee_document_id IS NULL AND o.age_days >= s.late_fee_after_days
  UNION ALL
  SELECT o.id, 'reminder'::text
  FROM open_invoices o, s
  WHERE o.reminder_sent_at IS NULL AND o.late_fee_document_id IS NULL
    AND o.age_days >= s.reminder_after_days AND o.age_days < s.late_fee_after_days
  UNION ALL
  SELECT e.id, 'invoice'::text
  FROM public.kids_enrolments e
  WHERE e.status = 'waiting_payment' AND e.invoice_document_id IS NULL
  UNION ALL
  SELECT e.id, 'activate'::text
  FROM public.kids_enrolments e
  JOIN public.billing_documents d ON d.id = e.invoice_document_id
  WHERE e.status = 'waiting_payment' AND d.status = 'paid';
$$;

REVOKE EXECUTE ON FUNCTION public.kids_mark_invoice_issued(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_claim_reminder(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_release_reminder(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_mark_late_fee(uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.activate_kids_enrolment(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kids_collection_due(timestamptz) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.kids_mark_invoice_issued(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_claim_reminder(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_release_reminder(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_mark_late_fee(uuid, uuid, numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.activate_kids_enrolment(uuid, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.kids_collection_due(timestamptz) TO service_role;

-- 3. Daily job: 07:00 UTC (08:00 Zurich in winter, 09:00 in summer) ---------------
-- Same pattern and secret as membership-collection-run (0025); no new secret.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'kids-collection-run') THEN
    PERFORM cron.unschedule('kids-collection-run');
  END IF;
END $$;

SELECT cron.schedule(
  'kids-collection-run',
  '0 7 * * *',
  $cmd$
    SELECT net.http_post(
      url := 'https://jokjxpogvwxbwdaroqkc.supabase.co/functions/v1/kids-collection-run', -- pragma: allowlist secret
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-scheduler-secret', public.billing_get_secret('bexio_scheduler_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cmd$
);
