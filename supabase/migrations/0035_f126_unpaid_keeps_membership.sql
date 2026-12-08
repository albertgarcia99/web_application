-- 0035: an unpaid month no longer cancels the membership (decision of the
-- product owner, 2026-12-08).
--
-- Before: if the previous month was still unpaid on the 1st, the job added the
-- 10 % fee, cancelled an active membership at the end of that month and did not
-- charge the new month.
-- Now: the job still adds the 10 % fee for the unpaid month, but the membership
-- keeps its status and the new month is charged as usual. Only the Admin (or
-- the client by cancelling) ends a membership.
--
-- Only create_membership_charges changes. Its body is the 0033 one minus the
-- cancellation block. No table, column or data changes.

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
  prev_amount numeric(10, 2);
  prev_paid timestamptz;
  inserted_count integer := 0;
BEGIN
  IF p_on IS NULL OR extract(day FROM p_on) <> 1 THEN
    RETURN 0;
  END IF;

  month_key := to_char(p_on, 'YYYY-MM');
  prev_key := to_char((p_on - interval '1 month')::date, 'YYYY-MM');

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
      -- 0035: no automatic cancellation and no skipped month. The membership
      -- stays as it is and the new month below is charged as usual.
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

