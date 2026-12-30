-- 0044: the monthly invoice of 1-3 person memberships counts 4 sessions
-- (owner decision 2026-12-30: "dona igual si hi ha 4 o 5").
--
-- These memberships pay one monthly price for 4 sessions, whether the month has
-- 4 or 5 weeks. A closed day is therefore only discounted when fewer than 4
-- sessions are left, and each missing session is worth a quarter of the price.
-- Before: price / weeks in the month for every closed day, also with 5 weeks.
-- Groups of 4 keep the 0033 rule.
--
-- Which memberships: the purchased product is not a group lesson
-- (lessons.is_group_lesson = false), or, without a product, the Group has room
-- for 3 people or fewer.
--
-- Only membership_month_quote() changes. Charges already created are not touched.
-- Undo: re-run the function from 0033_f117_membership_holiday_discount.sql.

CREATE OR REPLACE FUNCTION public.membership_month_quote(p_membership_id uuid, p_month date)
RETURNS TABLE (
  full_amount numeric,
  sessions_in_month integer,
  missed_sessions integer,
  missed_dates date[],
  discount_amount numeric,
  amount numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  month_start date;
  month_end date;
  price numeric(10, 2);
  group_weekday smallint;
  session_count integer;
  missed date[];
  missed_count integer;
  discount numeric(10, 2);
  four_sessions boolean;
BEGIN
  IF p_membership_id IS NULL OR p_month IS NULL THEN
    RETURN;
  END IF;

  month_start := date_trunc('month', p_month)::date;
  month_end := (month_start + interval '1 month - 1 day')::date;

  -- The product decides; a membership created by hand has none, so its Group
  -- size does.
  SELECT m.monthly_price_amount, g.weekday,
         coalesce(NOT l.is_group_lesson, g.capacity <= 3, false)
    INTO price, group_weekday, four_sessions
    FROM public.memberships AS m
    JOIN public.groups AS g ON g.id = m.group_id
    LEFT JOIN public.lessons AS l ON l.lesson_code = m.source_lesson_code
   WHERE m.id = p_membership_id;

  IF price IS NULL OR group_weekday IS NULL THEN
    RETURN;
  END IF;

  SELECT count(*)::integer
    INTO session_count
    FROM generate_series(month_start, month_end, interval '1 day') AS s (d)
   WHERE extract(dow FROM s.d) = group_weekday;

  IF month_start < date '2027-01-01' THEN
    missed := '{}';
  ELSE
    SELECT coalesce(array_agg(s.d::date ORDER BY s.d), '{}')
      INTO missed
      FROM generate_series(month_start, month_end, interval '1 day') AS s (d)
     WHERE extract(dow FROM s.d) = group_weekday
       AND EXISTS (
         SELECT 1
           FROM public.adult_no_class_days AS n
          WHERE s.d::date BETWEEN n.starts_on AND n.ends_on
       );
  END IF;

  missed_count := coalesce(cardinality(missed), 0);

  -- 4 sessions a month: the fifth week absorbs the first closed day. Only the
  -- sessions below 4 are taken off, each worth a quarter of the price.
  IF four_sessions AND session_count > 0 THEN
    missed_count := greatest(4 - (session_count - missed_count), 0);
    missed := coalesce(missed[cardinality(missed) - missed_count + 1 : cardinality(missed)], '{}');
    session_count := 4;
  END IF;

  IF session_count = 0 OR missed_count = 0 THEN
    discount := 0;
  ELSIF missed_count >= session_count THEN
    discount := price;
  ELSE
    discount := round(price * missed_count / session_count * 20) / 20;
  END IF;

  full_amount := price;
  sessions_in_month := session_count;
  missed_sessions := missed_count;
  missed_dates := missed;
  discount_amount := discount;
  amount := price - discount;
  RETURN NEXT;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.membership_month_quote(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.membership_month_quote(uuid, date) TO service_role;
