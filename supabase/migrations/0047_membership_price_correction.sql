-- 0047: one membership was sold with the morning product (CHF 240) but trains
-- in an afternoon group (CHF 260). Owner decision 2027-01-01: CHF 260 a month,
-- January 2027 included.
--
-- Data only, one membership: its monthly price, its January charge and the
-- January billing claim (used for the reminder text). The invoice itself is
-- corrected in Bexio; the reconciliation copies its new total.
-- The booking and the purchased product stay as they were sold.
--
-- All or nothing: if any row is not as expected (already changed, or January
-- already paid), nothing is saved.
-- 0045 and 0046 belong to feature 019.
--
-- Undo: the same statements with 240 and 260 swapped, in a new migration.

DO $$
DECLARE
  target constant uuid := '5a9f6377-0a57-40a1-9841-25a58f5dff8b';
  changed integer;
BEGIN
  UPDATE public.memberships
     SET monthly_price_amount = 260.00, updated_at = now()
   WHERE id = target AND status = 'active' AND monthly_price_amount = 240.00;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION '0047: membership not as expected (% rows)', changed;
  END IF;

  UPDATE public.membership_charge_intents
     SET amount = 260.00, full_amount = 260.00
   WHERE membership_id = target AND period_key = '2027-01' AND kind = 'month'
     AND amount = 240.00 AND discount_amount = 0 AND paid_at IS NULL;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION '0047: January charge not as expected (% rows)', changed;
  END IF;

  UPDATE public.membership_period_intents AS i
     SET amount = 260.00, updated_at = now()
    FROM public.membership_charge_intents AS c
   WHERE c.id = i.charge_intent_id
     AND c.membership_id = target AND c.period_key = '2027-01' AND c.kind = 'month'
     AND i.amount = 240.00 AND i.status = 'invoiced' AND i.paid_at IS NULL;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION '0047: January claim not as expected (% rows)', changed;
  END IF;
END;
$$;
