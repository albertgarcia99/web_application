-- Assertions for 0044_membership_four_sessions_quote. Read-only: every SELECT must return true.

SELECT position('four_sessions' IN pg_get_functiondef('public.membership_month_quote(uuid, date)'::regprocedure)) > 0
   AND NOT has_function_privilege('authenticated', 'public.membership_month_quote(uuid, date)', 'EXECUTE')
   AND has_function_privilege('service_role', 'public.membership_month_quote(uuid, date)', 'EXECUTE')
       AS four_sessions_quote;

-- January 2027: a 1-3 person membership keeps 4 sessions on every weekday, so
-- none of them gets a discount.
SELECT coalesce(bool_and(q.discount_amount = 0 AND q.sessions_in_month = 4), true) AS january_full_price
FROM public.memberships AS m
JOIN public.lessons AS l ON l.lesson_code = m.source_lesson_code AND NOT l.is_group_lesson
CROSS JOIN LATERAL public.membership_month_quote(m.id, date '2027-01-01') AS q;
