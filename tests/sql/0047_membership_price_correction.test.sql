-- Assertions for 0047_membership_price_correction. Read-only: every SELECT must return true.

SELECT m.monthly_price_amount = 260.00
   AND c.amount = 260.00 AND c.full_amount = 260.00 AND c.discount_amount = 0
   AND i.amount = 260.00 AS corrected_to_260
FROM public.memberships AS m
JOIN public.membership_charge_intents AS c
  ON c.membership_id = m.id AND c.period_key = '2027-01' AND c.kind = 'month'
JOIN public.membership_period_intents AS i ON i.charge_intent_id = c.id
WHERE m.id = '5a9f6377-0a57-40a1-9841-25a58f5dff8b';

-- February is charged at the new price.
SELECT q.amount = 260.00 AS february_260
FROM public.membership_month_quote('5a9f6377-0a57-40a1-9841-25a58f5dff8b', date '2027-02-01') AS q;
