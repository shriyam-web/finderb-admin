-- Lets a correct PIN on /email/lock lock every open panel for that admin.
-- Safe to run more than once.

alter table public.admin_panel_pins
  add column if not exists remote_lock_at timestamptz;
