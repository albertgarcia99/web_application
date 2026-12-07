-- Assertions for 0032_f118_kids_write_privileges. Read only; every column must be true.

SELECT
  NOT has_table_privilege('authenticated', 'public.kids_enrolments', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.kids_enrolments', 'UPDATE')
    AND NOT has_table_privilege('authenticated', 'public.kids_enrolments', 'DELETE')
    AND NOT has_table_privilege('authenticated', 'public.kids_enrolment_groups', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.kids_enrolment_events', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.kids_registrations', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.kids_registration_children', 'UPDATE')
    AS no_direct_parent_writes,
  (SELECT bool_and(NOT has_table_privilege('authenticated', c.oid, 'TRUNCATE'))
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname LIKE 'kids%' AND c.relkind IN ('r', 'v')) AS no_truncate,
  has_table_privilege('authenticated', 'public.kids_enrolments', 'SELECT')
    AND has_table_privilege('authenticated', 'public.kids_registration_export', 'SELECT') AS reads_kept,
  has_table_privilege('authenticated', 'public.kids_semesters', 'UPDATE')
    AND has_table_privilege('authenticated', 'public.kids_pricing_settings', 'UPDATE')
    AND NOT has_table_privilege('authenticated', 'public.kids_pricing_settings', 'DELETE') AS admin_reference_data;
