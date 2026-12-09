-- Assertions for 0036_billing_cron_timeout.
-- Run after the migration is applied. Every SELECT must return true.

SELECT count(*) = 1 AS one_collection_job
FROM cron.job WHERE jobname = 'membership-collection-run';

SELECT count(*) = 1 AS one_reconcile_job
FROM cron.job WHERE jobname = 'bexio-reconcile';

SELECT bool_and(
         active
         AND command LIKE '%timeout_milliseconds := 60000%'
         AND command LIKE '%x-scheduler-secret%'
         AND command LIKE '%billing_get_secret(''bexio_scheduler_secret'')%'
       ) AS jobs_active_with_secret_and_60s
FROM cron.job WHERE jobname IN ('membership-collection-run', 'bexio-reconcile');

SELECT (SELECT schedule FROM cron.job WHERE jobname = 'membership-collection-run') = '0 * * * *'
   AND (SELECT schedule FROM cron.job WHERE jobname = 'bexio-reconcile') = '0 */6 * * *'
       AS schedules_unchanged;

SELECT (SELECT command FROM cron.job WHERE jobname = 'membership-collection-run') LIKE '%/functions/v1/membership-collection-run%'
   AND (SELECT command FROM cron.job WHERE jobname = 'bexio-reconcile') LIKE '%/functions/v1/bexio-reconcile%'
       AS urls_unchanged;
