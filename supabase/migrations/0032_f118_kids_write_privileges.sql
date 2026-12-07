-- ============================================================================
-- Migration: 0032_f118_kids_write_privileges
-- Feature  : 013 Kids semester enrolment (follow-up to 0030)
--
-- 0030 granted the intended privileges, but Supabase's default privileges had
-- already given `authenticated` ALL on every new table in public. So parents
-- had table-level INSERT/UPDATE/DELETE/TRUNCATE on the Kids tables. RLS
-- blocked the writes (there are no write policies), but the second layer was
-- missing. This migration resets `authenticated` to exactly what 0030 meant.
--
-- No data changes. The web only reads these tables. Writes go through the
-- kids-admin and kids-submit-registration Edge Functions (service role) and
-- through SECURITY DEFINER RPCs, so none of them depends on these privileges.
-- ============================================================================

REVOKE ALL ON
  public.kids_semesters,
  public.kids_semester_closures,
  public.kids_price_rules,
  public.kids_pricing_settings,
  public.kids_registrations,
  public.kids_registration_children,
  public.kids_enrolments,
  public.kids_enrolment_groups,
  public.kids_enrolment_events,
  public.kids_registration_export
FROM authenticated;

-- Admin-editable reference data: RLS lets only an Admin write (as in 0030).
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.kids_semesters,
  public.kids_semester_closures,
  public.kids_price_rules
TO authenticated;

GRANT SELECT, UPDATE ON public.kids_pricing_settings TO authenticated;

-- Parent and Admin read-only tables: RLS limits the rows.
GRANT SELECT ON
  public.kids_registrations,
  public.kids_registration_children,
  public.kids_enrolments,
  public.kids_enrolment_groups,
  public.kids_enrolment_events,
  public.kids_registration_export
TO authenticated;
