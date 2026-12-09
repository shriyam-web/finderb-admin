-- Lets an admin mark a lead as handled. Safe to re-run.
-- The Needs attention lead count ignores handled leads from the last 7 days.
alter table public.leads add column if not exists handled_at timestamptz;
