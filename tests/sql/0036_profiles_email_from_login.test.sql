-- Assertions for 0036_profiles_email_from_login.
-- Run after the migration is applied. Every SELECT must return true.

SELECT NOT EXISTS (
  SELECT 1
  FROM public.profiles AS p
  JOIN auth.users AS u ON u.id = p.id
  WHERE (p.email IS NULL OR btrim(p.email) = '')
    AND u.email IS NOT NULL
    AND btrim(u.email) <> ''
) AS no_empty_email_with_login;

SELECT NOT EXISTS (
  SELECT 1
  FROM public.memberships AS m
  JOIN public.profiles AS p ON p.id = m.user_id
  WHERE m.status = 'active'
    AND (p.email IS NULL OR btrim(p.email) = '')
) AS every_active_member_has_email;
