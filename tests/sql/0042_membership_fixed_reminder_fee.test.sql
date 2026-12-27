-- Assertions for 0042_membership_fixed_reminder_fee. Read-only: every SELECT must return true.
-- Supersedes the "fee_still_ten_percent" check of 0035.

SELECT position('20.00' IN pg_get_functiondef('public.create_membership_charges(date)'::regprocedure)) > 0
   AND position('0.10' IN pg_get_functiondef('public.create_membership_charges(date)'::regprocedure)) = 0
   AND position('cancel_fee' IN pg_get_functiondef('public.create_membership_charges(date)'::regprocedure)) > 0
   AND position('UPDATE public.memberships' IN pg_get_functiondef('public.create_membership_charges(date)'::regprocedure)) = 0
       AS fixed_reminder_fee;

SELECT NOT has_function_privilege('authenticated', 'public.create_membership_charges(date)', 'EXECUTE')
   AND has_function_privilege('service_role', 'public.create_membership_charges(date)', 'EXECUTE')
       AS function_grants;
