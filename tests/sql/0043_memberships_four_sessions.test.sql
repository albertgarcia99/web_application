-- Assertions for 0043_memberships_four_sessions. Read-only: every SELECT must return true.

SELECT count(*) = 3 AS four_sessions_products
FROM public.lessons
WHERE is_active AND is_subscription
  AND (lesson_code, description) IN (
    ('sub_day_ind_full', '4 lessons/month'),
    ('sub_duo', '4 lessons/month (Price/person)'),
    ('sub_duo_plus', '4 lessons/month (Price/person)')
  );

SELECT NOT is_active AS light_not_sold
FROM public.lessons
WHERE lesson_code = 'sub_day_ind_light';

SELECT count(*) = 2 AS groups_unchanged
FROM public.lessons
WHERE is_active AND lesson_code IN ('sub_morning', 'sub_afternoon') AND description = '1 group/week';
