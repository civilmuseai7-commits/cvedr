-- CVEDR migration 0002 — project data column.
--
-- The projects table in 0001 has only typed columns; the soil reference
-- (and any other project-level detail) had nowhere to sync, so it stayed
-- local-only. Add a `data` jsonb column (default '{}') mirroring the one
-- reports / certificates / quotes already have, and sync the full local
-- project record into it (see src/data/supabaseAdapter.ts).
-- RLS is untouched: the existing "projects owner" policy
-- (owner_id = auth.uid()) still covers all rows.
-- No secrets in this file.

alter table if exists public.projects
  add column if not exists data jsonb not null default '{}'::jsonb;
