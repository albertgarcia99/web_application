-- 0042: the late-payment charge on adult memberships becomes a fixed reminder
-- fee of CHF 20 instead of 10 % of the month (owner decision 2026-12-27:
-- "lo más legal posible").
--
-- Why: under the Swiss Code of Obligations a creditor may always claim 5 %
-- default interest a year (art. 104 CO). Anything more, such as a reminder fee
-- or a percentage surcharge, must be agreed beforehand in the Terms, and a
-- court may reduce it if it is excessive (art. 163 CO). A small fixed reminder
-- fee (CHF 20-30 is common practice) is the usual, easily defended form; 10 %
-- of a CHF 240-490 month (CHF 24-49) was higher and harder to justify.
--
-- Rule: still one charge per unpaid month, added on the 1st of the next month
-- (claim kind and period key unchanged: 'cancel_fee', '<YYYY-MM>:fee').
-- The membership keeps running (0035). Fees already issued are not touched.
--
-- Only create_membership_charges changes (body from 0035, fee amount only).
-- Undo: re-run the function from 0035_f126_unpaid_keeps_membership.sql.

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
        20.00, -- fixed reminder fee agreed in the Terms (0042), not a percentage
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

