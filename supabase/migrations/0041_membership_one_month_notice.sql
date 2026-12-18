-- 0041: adult memberships need one full month's notice to cancel
-- (owner decision 2026-12-18; replaces the "20th of the month" cutoff of 0024/0028).
--
-- A client or admin cancelling in any month M keeps the place, and pays, until
-- the end of month M+1. Example: cancelling on 5 or 28 December ends the
-- membership on 31 January (January is charged, February is not); cancelling
-- on 1 January ends it on 28 February.
--
-- Only guard_membership_status_transition() changes, and only the effective-date
-- calculation. Memberships already cancelled keep their date. No data changes.
--
-- Undo: re-run the function from 0028_f109p2_membership_auto_enrolment.sql.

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
    -- One full month's notice (owner decision 2026-12-18): whatever the day of
    -- the month, the next month is still charged and the place lasts until its end.
    zurich_today := (timezone('Europe/Zurich', now()))::date;
    NEW.cancellation_effective_on :=
      (date_trunc('month', zurich_today::timestamp) + interval '2 months' - interval '1 day')::date;
  ELSIF NOT caller_is_admin OR charge_job THEN
    RAISE EXCEPTION 'membership transition is not permitted'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
