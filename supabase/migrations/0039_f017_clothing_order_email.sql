-- 0039: order confirmation emails for AGC clothing (feature 017, owner decision 2026-12-16).
--
-- When a client places, changes or cancels a clothing order (or the Admin does it
-- for them), the clothing-order-email Edge Function emails the client a summary.
-- Each email is logged in notifications_log, linked to the order.
--
-- Changes: notifications_log gains clothing_order_id (and the exactly-one-subject
-- check includes it); a service-role function returns what the email needs.
-- No existing row changes, nothing is deleted.
-- Undo: drop the function, restore the four-subject check, drop the column
-- (only possible while no log row uses it).

ALTER TABLE public.notifications_log
  ADD COLUMN IF NOT EXISTS clothing_order_id uuid REFERENCES public.clothing_orders (id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS notifications_log_clothing_order_idx
  ON public.notifications_log (clothing_order_id) WHERE clothing_order_id IS NOT NULL;

ALTER TABLE public.notifications_log
  DROP CONSTRAINT IF EXISTS notifications_log_exactly_one_subject_check;
ALTER TABLE public.notifications_log
  ADD CONSTRAINT notifications_log_exactly_one_subject_check
  CHECK (
    num_nonnulls(booking_id, camp_registration_id, kids_enrolment_id, clothing_bill_id, clothing_order_id) = 1
  );

-- The order (as the website shows it) plus the language and the client's contact.
CREATE OR REPLACE FUNCTION public.clothing_order_for_email(p_order_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.clothing_order_json(o.id) || jsonb_build_object(
    'language', o.language,
    'client_email', p.email,
    'client_first_name', p.first_name,
    'client_name', COALESCE(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name, p.email)
  )
  FROM public.clothing_orders o
  JOIN public.profiles p ON p.id = o.client_id
  WHERE o.id = p_order_id;
$$;

REVOKE EXECUTE ON FUNCTION public.clothing_order_for_email(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clothing_order_for_email(uuid) TO service_role;
