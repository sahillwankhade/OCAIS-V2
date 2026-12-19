-- Run only on the isolated local database or under a separately approved activation.
-- See https://supabase.com/docs/guides/cron/install.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('ocais-phase7k-reporting','*/15 * * * *',
  'select ocais_private.report_refresh_summaries()');
