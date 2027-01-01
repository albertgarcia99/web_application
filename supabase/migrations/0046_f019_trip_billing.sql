-- ============================================================================
-- Migration: 0046_f019_trip_billing
-- Feature  : 019 bookable trips to La Ràpita (invoices, emails, deadlines)
-- Spec     : specs/features/019-trips/   Requires 0045.
--
-- Trips become one more billing subject (trip_registration_id), next to
-- bookings, camps, memberships, Kids and clothing. Adds the functions that the
-- trip-run Edge Function uses, the Admin actions on confirmed trips, and a job
-- every 15 minutes that calls trip-run.
--
-- Additive only: billing_documents and billing_events gain a nullable column;
-- one check and one read policy are extended (existing values stay valid).
-- The job does nothing until trip-run is deployed and a trip is published.
--
-- Undo: SELECT cron.unschedule('trip-run'); drop these functions; restore the
-- check and policy of 0038; drop the columns (while no row uses them).
-- ============================================================================

-- 1. Billing subject ---------------------------------------------------------------

ALTER TABLE public.billing_documents
  ADD COLUMN IF NOT EXISTS trip_registration_id uuid REFERENCES public.trip_registrations (id) ON DELETE RESTRICT;
ALTER TABLE public.billing_events
  ADD COLUMN IF NOT EXISTS trip_registration_id uuid REFERENCES public.trip_registrations (id);

CREATE INDEX IF NOT EXISTS billing_documents_trip_registration_idx
  ON public.billing_documents (trip_registration_id) WHERE trip_registration_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS billing_documents_trip_api_reference_key
  ON public.billing_documents (api_reference) WHERE trip_registration_id IS NOT NULL;

ALTER TABLE public.billing_documents
  DROP CONSTRAINT IF EXISTS billing_documents_exactly_one_subject_check;
ALTER TABLE public.billing_documents
  ADD CONSTRAINT billing_documents_exactly_one_subject_check
  CHECK (
    num_nonnulls(booking_id, camp_registration_id, membership_period_intent_id, kids_enrolment_id, clothing_bill_id,
                 trip_registration_id) = 1
  );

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
    OR EXISTS (
      SELECT 1 FROM public.trip_registrations r
      WHERE r.id = billing_documents.trip_registration_id
        AND r.client_id = (SELECT auth.uid())
    )
  );

-- 2. Cancelling a trip and the deadlines ----------------------------------------------

CREATE OR REPLACE FUNCTION public.trip_cancel(p_trip_id uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r record;
BEGIN
  UPDATE public.trips SET cancelled_at = now(), cancel_reason = p_reason, updated_at = now()
  WHERE id = p_trip_id AND cancelled_at IS NULL;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  FOR r IN SELECT id FROM public.trip_registrations WHERE trip_id = p_trip_id AND cancelled_at IS NULL FOR UPDATE LOOP
    UPDATE public.trip_participants SET cancelled_at = now(), cancel_reason = 'trip_cancelled'
    WHERE registration_id = r.id AND cancelled_at IS NULL;
    UPDATE public.trip_registrations
    SET cancelled_at = now(), cancel_reason = 'trip_cancelled', next_work_at = NULL, work_attempts = 0
    WHERE id = r.id;
    PERFORM public.trip_queue_message('cancelled', 'client', p_trip_id, r.id, NULL,
      jsonb_build_object('reason', p_reason), 'cancelled:' || r.id);
  END LOOP;
END;
$$;

-- Called by trip-run. A missed run is caught up by the next one.
CREATE OR REPLACE FUNCTION public.trips_apply_deadlines(p_now timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_today date := public.trips_today(p_now);
  v_cancelled integer := 0;
  t record;
BEGIN
  -- The decision date is over and the minimum was not reached (FR-020). The row
  -- is locked first, so a last registration that confirms the trip wins.
  FOR t IN
    SELECT tr.id FROM public.trips tr
    WHERE tr.confirmed_at IS NULL AND tr.cancelled_at IS NULL AND tr.decision_date < v_today
      AND (tr.published_at IS NOT NULL
           OR EXISTS (SELECT 1 FROM public.trip_registrations r WHERE r.trip_id = tr.id AND r.cancelled_at IS NULL))
    FOR UPDATE
  LOOP
    PERFORM public.trip_cancel(t.id, 'minimum_not_reached');
    v_cancelled := v_cancelled + 1;
  END LOOP;

  FOR t IN
    SELECT tr.id FROM public.trips tr
    WHERE tr.confirmed_at IS NULL AND tr.cancelled_at IS NULL AND tr.published_at IS NOT NULL
      AND v_today BETWEEN tr.decision_date - 7 AND tr.decision_date
  LOOP
    PERFORM public.trip_queue_message('minimum_warning', 'academy', t.id, NULL, NULL, NULL, 'minimum_warning:' || t.id);
  END LOOP;

  FOR t IN
    SELECT tr.id FROM public.trips tr
    WHERE tr.confirmed_at IS NOT NULL AND tr.cancelled_at IS NULL AND tr.final_club IS NULL
      AND v_today > tr.closing_date AND v_today <= tr.departure_date
  LOOP
    PERFORM public.trip_queue_message('club_proposal', 'academy', t.id, NULL, NULL, NULL, 'club_proposal:' || t.id);
  END LOOP;
  RETURN jsonb_build_object('cancelled', v_cancelled);
END;
$$;

-- One list per trip, once every active registration has its invoice (FR-039).
CREATE OR REPLACE FUNCTION public.trips_queue_whatsapp_lists()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.trip_queue_message('whatsapp_list', 'academy', t.id, NULL, NULL, NULL, 'whatsapp_list:' || t.id)
  FROM public.trips t
  WHERE t.confirmed_at IS NOT NULL AND t.cancelled_at IS NULL AND t.departure_date >= public.trips_today()
    AND EXISTS (SELECT 1 FROM public.trip_registrations r WHERE r.trip_id = t.id AND r.cancelled_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM public.trip_registrations r
                    WHERE r.trip_id = t.id AND r.cancelled_at IS NULL AND r.invoice_document_id IS NULL);
$$;

-- 3. Invoice work --------------------------------------------------------------------------

-- Takes registrations that need something in Bexio, for five minutes, so two
-- runs at the same time never do the same one.
CREATE OR REPLACE FUNCTION public.trip_claim_work(p_limit integer DEFAULT 10)
RETURNS TABLE (registration_id uuid, action text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT r.id, CASE
        WHEN r.cancelled_at IS NOT NULL THEN 'settle'
        WHEN r.invoice_stale THEN 'replace'
        WHEN r.invoice_document_id IS NULL THEN 'issue'
        ELSE 'fee'
      END AS action
    FROM public.trip_registrations r
    JOIN public.trips t ON t.id = r.trip_id
    LEFT JOIN public.billing_documents d ON d.id = r.invoice_document_id
    WHERE (r.worker_lease_until IS NULL OR r.worker_lease_until < now())
      AND (r.next_work_at IS NULL OR r.next_work_at <= now())
      AND (
        -- Also without a saved document: Bexio may hold an invoice that could not
        -- be recorded before the cancellation. The worker looks it up by reference.
        (r.cancelled_at IS NOT NULL AND r.settled_at IS NULL
          AND (num_nonnulls(r.invoice_document_id, r.fee_document_id) > 0 OR t.confirmed_at IS NOT NULL))
        OR (r.cancelled_at IS NULL AND r.invoice_stale AND r.invoice_document_id IS NOT NULL)
        OR (r.cancelled_at IS NULL AND r.invoice_document_id IS NULL AND r.total_amount > 0
            AND t.confirmed_at IS NOT NULL AND t.cancelled_at IS NULL)
        OR (r.cancelled_at IS NULL AND r.fee_document_id IS NULL AND t.cancelled_at IS NULL
            AND d.status IN ('issued', 'partially_paid')
            -- The Admin is settling this one by hand.
            AND r.invoice_error IS DISTINCT FROM 'partly_paid'
            -- Three days of margin: transfers take time to show in Bexio (R-06).
            AND public.trips_today() >= r.invoice_due_date + 3)
      )
    ORDER BY r.created_at
    LIMIT p_limit
    FOR UPDATE OF r SKIP LOCKED
  )
  UPDATE public.trip_registrations r
  SET worker_lease_until = now() + interval '5 minutes'
  FROM due WHERE r.id = due.id
  RETURNING r.id, due.action;
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_invoice_data(p_registration_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', r.id, 'client_id', r.client_id, 'language', r.language, 'active', r.cancelled_at IS NULL,
    'unit_price', r.unit_price, 'total_amount', r.total_amount, 'invoice_version', r.invoice_version,
    'due_date', r.invoice_due_date,
    'trip_name', t.name, 'arrival_date', t.arrival_date, 'departure_date', t.departure_date,
    'participants', COALESCE((SELECT jsonb_agg(p.first_name || ' ' || p.last_name ORDER BY p.created_at, p.id)
      FROM public.trip_participants p WHERE p.registration_id = r.id AND p.cancelled_at IS NULL), '[]'::jsonb),
    'invoice', (SELECT jsonb_build_object('id', d.id, 'external_id', d.external_id, 'document_nr', d.document_nr, 'status', d.status)
      FROM public.billing_documents d WHERE d.id = r.invoice_document_id),
    'fee', (SELECT jsonb_build_object('id', d.id, 'external_id', d.external_id, 'document_nr', d.document_nr, 'status', d.status)
      FROM public.billing_documents d WHERE d.id = r.fee_document_id)
  )
  FROM public.trip_registrations r JOIN public.trips t ON t.id = r.trip_id
  WHERE r.id = p_registration_id;
$$;

-- Saves an issued invoice (or fee invoice), links it and frees the registration.
CREATE OR REPLACE FUNCTION public.trip_record_document(
  p_registration_id uuid, p_kind text, p_external_id text, p_document_nr text, p_api_reference text,
  p_status text, p_total numeric, p_due_date date
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_reg public.trip_registrations%ROWTYPE;
  v_doc uuid;
BEGIN
  SELECT * INTO v_reg FROM public.trip_registrations WHERE id = p_registration_id FOR UPDATE;
  IF NOT FOUND OR p_kind NOT IN ('invoice', 'fee') THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  SELECT id INTO v_doc FROM public.billing_documents
  WHERE api_reference = p_api_reference AND trip_registration_id = p_registration_id;
  IF v_doc IS NULL THEN
    INSERT INTO public.billing_documents (trip_registration_id, provider, external_id, document_nr, api_reference, status, total, currency)
    VALUES (p_registration_id, 'bexio', p_external_id, p_document_nr, p_api_reference, p_status, p_total, 'CHF')
    RETURNING id INTO v_doc;
    INSERT INTO public.billing_events (event_type, trip_registration_id, billing_document_id, details)
    VALUES (CASE p_kind WHEN 'fee' THEN 'trip.fee.issued' ELSE 'trip.invoice.issued' END, p_registration_id, v_doc,
            jsonb_build_object('document_nr', p_document_nr, 'total', p_total));
  END IF;
  IF p_kind = 'fee' THEN
    UPDATE public.trip_registrations SET fee_document_id = v_doc WHERE id = p_registration_id;
    PERFORM public.trip_queue_message('reminder_fee', 'client', v_reg.trip_id, v_reg.id, NULL, NULL, 'reminder_fee:' || v_reg.id);
  ELSE
    -- Someone was cancelled while Bexio was working: correct it next.
    UPDATE public.trip_registrations
    SET invoice_document_id = v_doc, invoice_due_date = p_due_date, invoice_stale = (total_amount <> p_total)
    WHERE id = p_registration_id;
    IF v_reg.invoice_version > 1 THEN
      PERFORM public.trip_queue_message('invoice_replaced', 'client', v_reg.trip_id, v_reg.id, NULL, NULL,
        'invoice_replaced:' || v_reg.id || ':' || v_reg.invoice_version);
    END IF;
  END IF;
  UPDATE public.trip_registrations
  SET worker_lease_until = NULL, next_work_at = NULL, work_attempts = 0, invoice_error = NULL
  WHERE id = p_registration_id;
  RETURN v_doc;
END;
$$;

-- What Bexio says was received for a document. Creates the refund that is still
-- missing, if any: everything for a cancelled registration, or the part above
-- the current total after a medical cancellation. Safe to repeat.
CREATE OR REPLACE FUNCTION public.trip_record_received(p_document_id uuid, p_received numeric, p_status text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_doc public.billing_documents%ROWTYPE;
  v_reg public.trip_registrations%ROWTYPE;
  v_target numeric(10,2);
  v_missing numeric(10,2);
BEGIN
  SELECT * INTO v_doc FROM public.billing_documents WHERE id = p_document_id AND trip_registration_id IS NOT NULL;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  SELECT * INTO v_reg FROM public.trip_registrations WHERE id = v_doc.trip_registration_id FOR UPDATE;
  IF p_status IN ('issued', 'partially_paid', 'paid', 'cancelled') THEN
    UPDATE public.billing_documents SET status = p_status, last_synced_at = now(), updated_at = now() WHERE id = p_document_id;
  END IF;
  IF p_status = 'paid' AND v_reg.invoice_error = 'partly_paid' THEN
    UPDATE public.trip_registrations SET invoice_error = NULL WHERE id = v_reg.id;
  END IF;

  IF v_reg.cancelled_at IS NOT NULL THEN
    v_target := p_received;
  ELSIF v_reg.invoice_document_id = p_document_id THEN
    v_target := GREATEST(p_received - v_reg.total_amount, 0);
  ELSE
    v_target := 0;
  END IF;
  SELECT v_target - COALESCE(sum(f.amount), 0) INTO v_missing FROM public.trip_refunds f
  WHERE f.document_id = p_document_id AND (v_reg.cancelled_at IS NOT NULL OR f.reason <> 'weather');
  IF v_missing > 0 THEN
    INSERT INTO public.trip_refunds (registration_id, document_id, amount, reason, source_key)
    VALUES (v_reg.id, p_document_id, v_missing,
            CASE WHEN v_reg.cancel_reason IN ('trip_cancelled', 'change_rejected') THEN v_reg.cancel_reason ELSE 'medical' END,
            'received:' || p_document_id || ':' || v_target)
    ON CONFLICT (source_key) DO NOTHING;
    RETURN FOUND;
  END IF;
  RETURN false;
END;
$$;

-- The unpaid invoice was cancelled in Bexio; the next one gets a new reference.
CREATE OR REPLACE FUNCTION public.trip_invoice_replaced(p_registration_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.billing_documents SET status = 'cancelled', last_synced_at = now(), updated_at = now()
  WHERE id = (SELECT invoice_document_id FROM public.trip_registrations WHERE id = p_registration_id);
  UPDATE public.trip_registrations
  SET invoice_document_id = NULL, invoice_due_date = NULL, invoice_stale = false, invoice_version = invoice_version + 1,
      worker_lease_until = NULL, next_work_at = NULL, work_attempts = 0, invoice_error = NULL
  WHERE id = p_registration_id AND invoice_document_id IS NOT NULL;
END;
$$;

-- Ends a piece of work. 'done': nothing else to do; 'settled': a cancelled
-- registration is closed in Bexio; 'manual': the Admin must settle it by hand
-- (p_error says why); 'retry': try again later, waiting longer each time.
CREATE OR REPLACE FUNCTION public.trip_finish_work(p_registration_id uuid, p_outcome text, p_error text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.trip_registrations SET
    worker_lease_until = NULL,
    invoice_error = p_error,
    work_attempts = CASE WHEN p_outcome = 'retry' THEN work_attempts + 1 ELSE 0 END,
    next_work_at = CASE WHEN p_outcome = 'retry'
      THEN now() + LEAST(interval '10 minutes' * power(2, LEAST(work_attempts, 6)), interval '6 hours') END,
    settled_at = CASE WHEN p_outcome = 'settled' AND cancelled_at IS NOT NULL THEN now() ELSE settled_at END,
    invoice_stale = CASE WHEN p_outcome = 'manual' THEN false ELSE invoice_stale END
  WHERE id = p_registration_id;
$$;

-- 4. Messages ------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trip_claim_messages(p_limit integer DEFAULT 20)
RETURNS SETOF uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Overtaken by a cancellation before they left.
  UPDATE public.trip_messages m SET status = 'skipped'
  FROM public.trip_registrations r
  WHERE r.id = m.registration_id AND r.cancelled_at IS NOT NULL AND m.status = 'pending' AND m.attempts = 0
    AND m.kind IN ('registered', 'confirmed', 'club', 'changed', 'invoice_replaced', 'reminder_fee', 'whatsapp_new');
  UPDATE public.trip_messages m SET status = 'skipped'
  FROM public.trips t
  WHERE t.id = m.trip_id AND m.status = 'pending' AND m.attempts = 0
    AND ((t.cancelled_at IS NOT NULL AND m.kind IN ('whatsapp_list', 'club_proposal', 'minimum_warning'))
      OR (t.confirmed_at IS NOT NULL AND m.kind = 'minimum_warning'));
  -- A message about an invoice waits for the invoice.
  RETURN QUERY
  WITH due AS (
    SELECT m.id FROM public.trip_messages m
    LEFT JOIN public.trip_registrations r ON r.id = m.registration_id
    WHERE ((m.status = 'pending' AND m.next_attempt_at <= now()) OR (m.status = 'sending' AND m.lease_until < now()))
      AND (m.kind NOT IN ('confirmed', 'invoice_replaced') OR (r.invoice_document_id IS NOT NULL AND NOT r.invoice_stale))
    ORDER BY m.created_at
    LIMIT p_limit
    FOR UPDATE OF m SKIP LOCKED
  )
  UPDATE public.trip_messages m
  SET status = 'sending', attempts = m.attempts + 1, lease_until = now() + interval '5 minutes'
  FROM due WHERE m.id = due.id
  RETURNING m.id;
END;
$$;

-- Everything the email needs, read at the moment of sending. No health information.
CREATE OR REPLACE FUNCTION public.trip_message_data(p_message_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', m.id, 'kind', m.kind, 'audience', m.audience, 'payload', m.payload,
    'language', COALESCE(r.language, q.language, 'DE'),
    'to', CASE m.audience WHEN 'client' THEN c.email WHEN 'requester' THEN q.email END,
    'first_name', CASE m.audience WHEN 'client' THEN c.first_name WHEN 'requester' THEN q.name END,
    'client_name', NULLIF(btrim(concat_ws(' ', c.first_name, c.last_name)), ''),
    'trip', CASE WHEN t.id IS NOT NULL THEN public.trip_public_json(t) || jsonb_build_object(
      'emergency_contact', t.emergency_contact, 'taken', public.trip_taken(t.id),
      'proposed_club', CASE WHEN public.trip_taken(t.id) <= t.small_club_max THEN 'small' ELSE 'large' END) END,
    'participants', (SELECT jsonb_agg(p.first_name || ' ' || p.last_name ORDER BY p.created_at, p.id)
      FROM public.trip_participants p WHERE p.registration_id = r.id AND p.cancelled_at IS NULL),
    'total_amount', r.total_amount, 'due_date', r.invoice_due_date,
    'invoice', (SELECT jsonb_build_object('external_id', d.external_id, 'document_nr', d.document_nr, 'status', d.status)
      FROM public.billing_documents d WHERE d.id = r.invoice_document_id),
    'fee', (SELECT jsonb_build_object('external_id', d.external_id, 'document_nr', d.document_nr, 'total', d.total)
      FROM public.billing_documents d WHERE d.id = r.fee_document_id),
    'numbers', CASE WHEN m.kind = 'whatsapp_list' THEN public.trip_whatsapp_numbers(t.id) ELSE m.payload->'numbers' END,
    'request', CASE WHEN q.id IS NOT NULL THEN to_jsonb(q) END
  )
  FROM public.trip_messages m
  LEFT JOIN public.trips t ON t.id = m.trip_id
  LEFT JOIN public.trip_registrations r ON r.id = m.registration_id
  LEFT JOIN public.profiles c ON c.id = r.client_id
  LEFT JOIN public.trip_date_requests q ON q.id = m.request_id
  WHERE m.id = p_message_id;
$$;

CREATE OR REPLACE FUNCTION public.trip_finish_message(p_id uuid, p_ok boolean, p_error text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.trip_messages SET
    status = CASE WHEN p_ok THEN 'sent' WHEN attempts >= 8 THEN 'failed' ELSE 'pending' END,
    sent_at = CASE WHEN p_ok THEN now() END,
    last_error = CASE WHEN p_ok THEN NULL ELSE left(COALESCE(p_error, 'send_failed'), 200) END,
    next_attempt_at = now() + LEAST(interval '10 minutes' * power(2, GREATEST(attempts - 1, 0)), interval '6 hours'),
    lease_until = NULL
  WHERE id = p_id AND status = 'sending';
$$;

-- 5. Admin actions -----------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trip_admin_lock(p_trip_id uuid)
RETURNS public.trips LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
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
  RETURN v_trip;
END;
$$;

-- With fewer people than the minimum (FR-016).
CREATE OR REPLACE FUNCTION public.trip_admin_confirm(p_trip_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_trip public.trips%ROWTYPE := public.trip_admin_lock(p_trip_id);
BEGIN
  IF v_trip.confirmed_at IS NOT NULL THEN
    RETURN;
  END IF;
  IF public.trip_taken(p_trip_id) = 0 THEN
    RAISE EXCEPTION 'no_participants' USING ERRCODE = 'P0001';
  END IF;
  IF public.trips_today() > v_trip.decision_date THEN
    RAISE EXCEPTION 'decision_date_past' USING ERRCODE = 'P0001';
  END IF;
  PERFORM public.trip_confirm(p_trip_id, (SELECT auth.uid()));
  PERFORM public.trip_wake_worker();
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_cancel(p_trip_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_admin_lock(p_trip_id);
  PERFORM public.trip_cancel(p_trip_id, 'academy');
  PERFORM public.trip_wake_worker();
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_set_club(p_trip_id uuid, p_club text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_trip public.trips%ROWTYPE := public.trip_admin_lock(p_trip_id);
  r record;
BEGIN
  IF p_club IS NULL OR p_club NOT IN ('small', 'large') THEN
    RAISE EXCEPTION 'club_required' USING ERRCODE = 'P0001';
  END IF;
  IF v_trip.confirmed_at IS NULL OR public.trips_today() <= v_trip.closing_date THEN
    RAISE EXCEPTION 'registration_open' USING ERRCODE = 'P0001';
  END IF;
  IF v_trip.final_club IS NOT DISTINCT FROM p_club THEN
    RETURN;
  END IF;
  UPDATE public.trips SET final_club = p_club, updated_at = now() WHERE id = p_trip_id;
  FOR r IN SELECT id FROM public.trip_registrations WHERE trip_id = p_trip_id AND cancelled_at IS NULL LOOP
    PERFORM public.trip_queue_message('club', 'client', p_trip_id, r.id, NULL, NULL, 'club:' || r.id || ':' || gen_random_uuid());
  END LOOP;
  PERFORM public.trip_wake_worker();
END;
$$;

-- Another person takes the place: same price and invoice (FR-022).
CREATE OR REPLACE FUNCTION public.trip_admin_replace_participant(p_participant_id uuid, p_person jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_old public.trip_participants%ROWTYPE;
  v_new uuid;
BEGIN
  SELECT * INTO v_old FROM public.trip_participants WHERE id = p_participant_id;
  PERFORM public.trip_admin_lock(v_old.trip_id);
  UPDATE public.trip_participants SET cancelled_at = now(), cancel_reason = 'replaced'
  WHERE id = p_participant_id AND cancelled_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_cancelled' USING ERRCODE = 'P0001';
  END IF;
  v_new := public.trip_add_participant(v_old.trip_id, v_old.registration_id,
    (SELECT client_id FROM public.trip_registrations WHERE id = v_old.registration_id), p_person);
  PERFORM public.trip_queue_new_numbers(v_old.trip_id, v_old.registration_id, v_new::text, v_new);
  PERFORM public.trip_wake_worker();
  RETURN v_new;
END;
$$;

-- Medical certificate seen by the academy (nothing is stored). trip-run then
-- replaces the unpaid invoice, or records the refund.
CREATE OR REPLACE FUNCTION public.trip_admin_cancel_participant(p_participant_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_person public.trip_participants%ROWTYPE;
  v_left integer;
BEGIN
  SELECT * INTO v_person FROM public.trip_participants WHERE id = p_participant_id;
  PERFORM public.trip_admin_lock(v_person.trip_id);
  PERFORM 1 FROM public.trip_registrations WHERE id = v_person.registration_id FOR UPDATE;
  UPDATE public.trip_participants SET cancelled_at = now(), cancel_reason = 'medical'
  WHERE id = p_participant_id AND cancelled_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_cancelled' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*) INTO v_left FROM public.trip_participants
  WHERE registration_id = v_person.registration_id AND cancelled_at IS NULL;
  UPDATE public.trip_registrations SET
    total_amount = unit_price * v_left,
    invoice_stale = (v_left > 0 AND invoice_document_id IS NOT NULL),
    cancelled_at = CASE WHEN v_left = 0 THEN now() END,
    cancel_reason = CASE WHEN v_left = 0 THEN 'medical' END,
    next_work_at = NULL, work_attempts = 0
  WHERE id = v_person.registration_id;
  PERFORM public.trip_queue_message('withdrawn', 'client', v_person.trip_id, v_person.registration_id, NULL,
    jsonb_build_object('reason', 'medical', 'participant', v_person.first_name || ' ' || v_person.last_name),
    'withdrawn:person:' || p_participant_id);
  PERFORM public.trip_wake_worker();
END;
$$;

-- Training that could not be given in any way (FR-038): part of the price for
-- those minutes, rounded to 5 centimes. p_key makes a repeated click harmless.
CREATE OR REPLACE FUNCTION public.trip_admin_weather_refund(p_trip_id uuid, p_minutes integer, p_key uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_trip public.trips%ROWTYPE := public.trip_admin_lock(p_trip_id);
  v_total integer;
BEGIN
  v_total := cardinality(v_trip.training_dates)
    * (extract(epoch FROM (v_trip.training_end - v_trip.training_start) + (v_trip.match_end - v_trip.match_start)) / 60)::integer;
  IF p_key IS NULL OR EXISTS (SELECT 1 FROM public.trip_refunds WHERE source_key LIKE 'weather:' || p_key || ':%') THEN
    RETURN;
  END IF;
  IF v_trip.confirmed_at IS NULL OR p_minutes IS NULL OR p_minutes <= 0 OR v_trip.weather_minutes + p_minutes > v_total THEN
    RAISE EXCEPTION 'invalid_minutes' USING ERRCODE = 'P0001', DETAIL = (v_total - v_trip.weather_minutes)::text;
  END IF;
  INSERT INTO public.trip_refunds (registration_id, document_id, amount, reason, source_key)
  SELECT r.id, r.invoice_document_id, x.amount, 'weather', 'weather:' || p_key || ':' || r.id
  FROM public.trip_registrations r
  CROSS JOIN LATERAL (SELECT round(r.total_amount * p_minutes / v_total * 20) / 20 AS amount) x
  WHERE r.trip_id = p_trip_id AND r.cancelled_at IS NULL AND x.amount > 0;
  UPDATE public.trips SET weather_minutes = weather_minutes + p_minutes, updated_at = now() WHERE id = p_trip_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.trip_admin_refund_done(p_refund_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  UPDATE public.trip_refunds SET done_at = now(), done_by = (SELECT auth.uid()) WHERE id = p_refund_id AND done_at IS NULL;
END;
$$;

-- Try again now what failed on a trip.
CREATE OR REPLACE FUNCTION public.trip_admin_retry(p_trip_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.trip_require_admin();
  UPDATE public.trip_messages SET status = 'pending', attempts = 0, next_attempt_at = now()
  WHERE trip_id = p_trip_id AND status = 'failed';
  UPDATE public.trip_registrations SET next_work_at = NULL WHERE trip_id = p_trip_id AND next_work_at IS NOT NULL;
  PERFORM public.trip_wake_worker();
END;
$$;

-- 6. Privileges -----------------------------------------------------------------------------------------

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname IN (
             'trip_cancel', 'trips_apply_deadlines', 'trips_queue_whatsapp_lists', 'trip_claim_work', 'trip_invoice_data',
             'trip_record_document', 'trip_record_received', 'trip_invoice_replaced', 'trip_finish_work', 'trip_claim_messages',
             'trip_message_data', 'trip_finish_message', 'trip_admin_lock', 'trip_admin_confirm', 'trip_admin_cancel',
             'trip_admin_set_club', 'trip_admin_replace_participant', 'trip_admin_cancel_participant',
             'trip_admin_weather_refund', 'trip_admin_refund_done', 'trip_admin_retry') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.proname LIKE 'trip_admin_%' AND f.proname <> 'trip_admin_lock' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
    END IF;
  END LOOP;
END $$;

-- 7. Schedule ----------------------------------------------------------------------------------------------
-- Same pattern and secret as activity-reminders (0040); no new secret.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'trip-run') THEN
    PERFORM cron.unschedule('trip-run');
  END IF;
END $$;

SELECT cron.schedule(
  'trip-run',
  '*/15 * * * *',
  $cmd$
    SELECT net.http_post(
      url := 'https://jokjxpogvwxbwdaroqkc.supabase.co/functions/v1/trip-run', -- pragma: allowlist secret
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-scheduler-secret', public.billing_get_secret('bexio_scheduler_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    );
  $cmd$
);
