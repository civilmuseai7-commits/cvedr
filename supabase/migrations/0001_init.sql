-- CVEDR initial schema — Supabase (Postgres) migration 0001
-- Free tier. Every table: owner_id uuid, RLS enabled, policy owner_id = auth.uid().
-- Per-account isolation is absolute. Guest data never reaches these tables
-- (guest mode is local-only: IndexedDB/localStorage).
-- No secrets in this file. Run it in the Supabase SQL editor (see docs/SETUP-SUPABASE.md).

-- Profiles: one row per auth user. First account created is the admin.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  display_name text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles owner" on public.profiles
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  location text,
  country text not null default 'EG',
  project_type text,
  land_area numeric,
  land_area_unit text not null default 'm2',
  code_standard text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.projects enable row level security;
create policy "projects owner" on public.projects
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Daily reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  report_date date not null,
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'approved', 'rejected')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy "reports owner" on public.reports
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Report photos (metadata; files live in the 'report-photos' storage bucket)
create table if not exists public.report_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  report_id uuid not null references public.reports (id) on delete cascade,
  storage_path text not null,
  taken_at timestamptz,
  latitude numeric,
  longitude numeric,
  created_at timestamptz not null default now()
);
alter table public.report_photos enable row level security;
create policy "report_photos owner" on public.report_photos
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Stock items (per project)
create table if not exists public.stock_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  unit text not null,
  quantity numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.stock_items enable row level security;
create policy "stock_items owner" on public.stock_items
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- BOQ items
create table if not exists public.boq_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  description text not null,
  unit text not null,
  quantity numeric not null default 0,
  unit_price numeric not null default 0,
  executed_quantity numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.boq_items enable row level security;
create policy "boq_items owner" on public.boq_items
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Payment certificates
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  number text not null,
  total numeric not null default 0,
  vat_rate numeric not null default 0.14,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.certificates enable row level security;
create policy "certificates owner" on public.certificates
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Quotes
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  title text not null,
  profit_percent numeric not null default 0,
  vat_rate numeric not null default 0.14,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.quotes enable row level security;
create policy "quotes owner" on public.quotes
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Template usage tracking (which templates an account has used)
create table if not exists public.templates_usage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  template_id text not null,
  used_at timestamptz not null default now()
);
alter table public.templates_usage enable row level security;
create policy "templates_usage owner" on public.templates_usage
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Storage bucket for report photos (owner-scoped: path starts with the user's uid)
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', false)
on conflict (id) do nothing;

create policy "report-photos owner read" on storage.objects
  for select using (
    bucket_id = 'report-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "report-photos owner insert" on storage.objects
  for insert with check (
    bucket_id = 'report-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "report-photos owner update" on storage.objects
  for update using (
    bucket_id = 'report-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "report-photos owner delete" on storage.objects
  for delete using (
    bucket_id = 'report-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
