-- 0043: adult memberships for 1, 2 or 3 people are sold as 4 sessions a month
-- (owner decision 2026-12-30).
--
-- - Individual (Full), Duo Training and Duo Plus: "1 lesson/week" becomes
--   "4 lessons/month". Same monthly price.
-- - Individual Light (2 lessons/month) is hidden from the website: it is no
--   longer sold. The row stays, so old bookings keep their product.
-- - Group memberships (4 people) and single sessions do not change.
--
-- Undo: set the previous descriptions and is_active = true on the Light row.

UPDATE public.lessons
   SET description = '4 lessons/month', updated_at = now()
 WHERE lesson_code = 'sub_day_ind_full';

UPDATE public.lessons
   SET description = '4 lessons/month (Price/person)', updated_at = now()
 WHERE lesson_code IN ('sub_duo', 'sub_duo_plus');

UPDATE public.lessons
   SET is_active = false, updated_at = now()
 WHERE lesson_code = 'sub_day_ind_light';
