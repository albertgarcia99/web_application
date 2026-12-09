-- 0036: the hourly membership billing run and the 6-hourly Bexio payment check
-- wait up to 60 seconds for the Edge Function, as 0004 and 0025 intended.
--
-- Production had both jobs without timeout_milliseconds (pg_net default 5 s),
-- so most calls were logged as "Timeout of 5000 ms" although the functions kept
-- working. Same URL, headers, secret and schedule; only the wait changes.
-- cron.schedule with an existing job name replaces that job's command in place,
-- so there is no moment without the job. No table, column or data changes.
--
-- Undo: run cron.schedule again with the same commands without
-- timeout_milliseconds.

SELECT cron.schedule(
  'membership-collection-run',
  '0 * * * *',
  $cmd$
    SELECT net.http_post(
      url := 'https://jokjxpogvwxbwdaroqkc.supabase.co/functions/v1/membership-collection-run', -- pragma: allowlist secret
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-scheduler-secret', public.billing_get_secret('bexio_scheduler_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cmd$
);

SELECT cron.schedule(
  'bexio-reconcile',
  '0 */6 * * *',
  $cmd$
    SELECT net.http_post(
      url := 'https://jokjxpogvwxbwdaroqkc.supabase.co/functions/v1/bexio-reconcile',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-scheduler-secret', public.billing_get_secret('bexio_scheduler_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cmd$
);
