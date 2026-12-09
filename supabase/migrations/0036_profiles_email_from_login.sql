-- 0036: fill empty profile emails with the client's login email
-- (decision of the product owner, 2026-12-09).
--
-- Some profiles have an empty email although the client has a login account.
-- The app copies the login email into the profile only when the client signs
-- in, and the Admin screen has no email field. The monthly membership invoice
-- email reads profiles.email, so a client who never signs in would not receive
-- it. On 2026-12-09 there were 14 such profiles, one with an active membership.
--
-- Only profiles whose email is NULL or empty change; a profile that already
-- has an email is never touched. No other column, no deletes.
-- Undo: set those profiles' email back to NULL (their ids are the ones that
-- had an empty email before this migration).

UPDATE public.profiles AS p
   SET email = u.email,
       updated_at = now()
  FROM auth.users AS u
 WHERE u.id = p.id
   AND u.email IS NOT NULL
   AND btrim(u.email) <> ''
   AND (p.email IS NULL OR btrim(p.email) = '');
