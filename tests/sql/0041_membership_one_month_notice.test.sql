-- Assertions for 0041_membership_one_month_notice. Read-only: every SELECT must return true.

SELECT
  position('interval ''2 months''' IN pg_get_functiondef('public.guard_membership_status_transition()'::regprocedure)) > 0
  AND position('<= 20' IN pg_get_functiondef('public.guard_membership_status_transition()'::regprocedure)) = 0
  AND position('Europe/Zurich' IN pg_get_functiondef('public.guard_membership_status_transition()'::regprocedure)) > 0
  AS one_month_notice_rule;
