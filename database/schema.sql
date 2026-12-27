-- =====================================================================
-- CivicFix AI — Database schema (Supabase / PostgreSQL 15+)
-- Run order: schema.sql -> policies.sql -> seed.sql
-- The script is idempotent: safe to re-run in the Supabase SQL editor.
-- =====================================================================

create extension if not exists "pgcrypto";

-- Private schema for helper functions (NOT exposed through the Data API)
create schema if not exists private;

-- ---------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 120),
  email       text,
  role        text not null default 'citizen' check (role in ('citizen', 'admin')),
  created_at  timestamptz not null default now()
);
create index if not exists profiles_role_idx on public.profiles (role);

-- Every new auth user gets a CITIZEN profile. Role is never taken from
-- user-editable metadata; admins are promoted through a controlled process.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    new.email,
    'citizen'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- departments (SIMULATED municipal departments)
-- ---------------------------------------------------------------------
create table if not exists public.departments (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null unique check (char_length(name) between 2 and 120),
  supported_categories  text[] not null default '{}',
  description           text,
  is_active             boolean not null default true,
  is_demo_data          boolean not null default true,
  created_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- teams (DEMONSTRATION field teams)
-- ---------------------------------------------------------------------
create table if not exists public.teams (
  id                 uuid primary key default gen_random_uuid(),
  department_id      uuid not null references public.departments (id) on delete cascade,
  team_name          text not null check (char_length(team_name) between 2 and 120),
  service_area       text,
  skills             text[] not null default '{}',
  availability       text not null default 'available'
                       check (availability in ('available', 'busy', 'offline')),
  description        text,
  latitude           double precision check (latitude between -90 and 90),
  longitude          double precision check (longitude between -180 and 180),
  service_radius_km  double precision not null default 8 check (service_radius_km > 0),
  is_demo_data       boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (department_id, team_name)
);
create index if not exists teams_department_idx on public.teams (department_id);

-- ---------------------------------------------------------------------
-- incidents
-- ---------------------------------------------------------------------
create table if not exists public.incidents (
  id               uuid primary key default gen_random_uuid(),
  citizen_id       uuid references public.profiles (id) on delete set null,
  title            text not null check (char_length(title) between 5 and 150),
  description      text not null check (char_length(description) between 10 and 4000),
  category         text not null check (category in (
                     'road_damage', 'garbage_overflow', 'water_leakage', 'drainage_blockage',
                     'broken_streetlight', 'public_infrastructure', 'pedestrian_safety', 'other')),
  image_url        text,                     -- storage object path in bucket incident-images
  latitude         double precision check (latitude between -90 and 90),
  longitude        double precision check (longitude between -180 and 180),
  address          text check (char_length(address) <= 300),
  additional_info  text check (char_length(additional_info) <= 2000),
  severity         text check (severity in ('low', 'medium', 'high', 'critical')),
  status           text not null default 'submitted' check (status in (
                     'submitted', 'investigating', 'awaiting_approval', 'assigned',
                     'in_progress', 'resolved', 'rejected')),
  department_id    uuid references public.departments (id) on delete set null,
  ai_summary       text,
  ai_confidence    numeric(4, 3) check (ai_confidence between 0 and 1),
  ai_mode          text check (ai_mode in ('gemini', 'demo')),
  client_request_id text,                    -- idempotency key from the client (double-submit guard)
  is_demo_data     boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint incidents_coords_pair check ((latitude is null) = (longitude is null))
);
create unique index if not exists incidents_client_request_uidx
  on public.incidents (citizen_id, client_request_id) where client_request_id is not null;
create index if not exists incidents_citizen_idx   on public.incidents (citizen_id);
create index if not exists incidents_status_idx    on public.incidents (status);
create index if not exists incidents_category_idx  on public.incidents (category);
create index if not exists incidents_created_idx   on public.incidents (created_at desc);
create index if not exists incidents_coords_idx    on public.incidents (latitude, longitude);

drop trigger if exists incidents_updated_at on public.incidents;
create trigger incidents_updated_at before update on public.incidents
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- duplicate_matches (never auto-merged; always reviewed by a human)
-- ---------------------------------------------------------------------
create table if not exists public.duplicate_matches (
  id                   uuid primary key default gen_random_uuid(),
  incident_id          uuid not null references public.incidents (id) on delete cascade,
  matched_incident_id  uuid not null references public.incidents (id) on delete cascade,
  similarity_score     numeric(5, 4) not null check (similarity_score between 0 and 1),
  distance_meters      double precision check (distance_meters >= 0),
  match_reason         text,
  recommendation       text,
  review_status        text not null default 'pending'
                         check (review_status in ('pending', 'confirmed_duplicate', 'not_duplicate')),
  reviewed_by          uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  unique (incident_id, matched_incident_id),
  check (incident_id <> matched_incident_id)
);
create index if not exists duplicate_matches_incident_idx on public.duplicate_matches (incident_id);

-- ---------------------------------------------------------------------
-- work_orders
-- ---------------------------------------------------------------------
create table if not exists public.work_orders (
  id                    uuid primary key default gen_random_uuid(),
  incident_id           uuid not null references public.incidents (id) on delete cascade,
  department_id         uuid references public.departments (id) on delete set null,
  team_id               uuid references public.teams (id) on delete set null,
  task_description      text not null check (char_length(task_description) between 5 and 4000),
  priority              text not null check (priority in ('low', 'medium', 'high', 'critical')),
  approval_status       text not null default 'pending'
                          check (approval_status in ('pending', 'approved', 'rejected')),
  work_status           text not null default 'pending'
                          check (work_status in ('pending', 'assigned', 'in_progress', 'completed', 'cancelled')),
  rejection_reason      text,
  created_by_agent      boolean not null default false,
  approved_by           uuid references public.profiles (id) on delete set null,
  approved_at           timestamptz,
  completion_image_url  text,
  completion_notes      text,
  completed_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint wo_rejection_needs_reason check (approval_status <> 'rejected' or rejection_reason is not null),
  constraint wo_work_requires_approval check (work_status in ('pending', 'cancelled') or approval_status = 'approved')
);
create index if not exists work_orders_incident_idx on public.work_orders (incident_id);
create index if not exists work_orders_approval_idx on public.work_orders (approval_status);
-- Only one open (pending/approved & not finished) work order per incident
create unique index if not exists work_orders_one_open_per_incident
  on public.work_orders (incident_id)
  where approval_status in ('pending', 'approved') and work_status not in ('completed', 'cancelled');

drop trigger if exists work_orders_updated_at on public.work_orders;
create trigger work_orders_updated_at before update on public.work_orders
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- agent_runs (one row per investigation run; structured result)
-- ---------------------------------------------------------------------
create table if not exists public.agent_runs (
  id           uuid primary key default gen_random_uuid(),
  incident_id  uuid not null references public.incidents (id) on delete cascade,
  mode         text not null check (mode in ('gemini', 'demo')),
  model        text,
  status       text not null default 'running' check (status in ('running', 'completed', 'partial', 'failed')),
  result       jsonb not null default '{}'::jsonb,
  error_message text,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index if not exists agent_runs_incident_idx on public.agent_runs (incident_id, started_at desc);
create unique index if not exists agent_runs_one_running
  on public.agent_runs (incident_id) where status = 'running';

-- ---------------------------------------------------------------------
-- agent_logs (every tool execution)
-- ---------------------------------------------------------------------
create table if not exists public.agent_logs (
  id               uuid primary key default gen_random_uuid(),
  incident_id      uuid references public.incidents (id) on delete cascade,
  run_id           uuid references public.agent_runs (id) on delete cascade,
  step_index       integer not null default 0,
  tool_name        text not null,
  action           text,
  input_data       jsonb not null default '{}'::jsonb,
  output_data      jsonb not null default '{}'::jsonb,
  execution_status text not null check (execution_status in ('started', 'success', 'error', 'skipped')),
  error_message    text,
  duration_ms      integer,
  created_at       timestamptz not null default now()
);
create index if not exists agent_logs_incident_idx on public.agent_logs (incident_id, created_at);
create index if not exists agent_logs_run_idx on public.agent_logs (run_id, step_index);

-- ---------------------------------------------------------------------
-- incident_updates (timeline)
-- ---------------------------------------------------------------------
create table if not exists public.incident_updates (
  id           uuid primary key default gen_random_uuid(),
  incident_id  uuid not null references public.incidents (id) on delete cascade,
  updated_by   uuid references public.profiles (id) on delete set null,
  actor_type   text not null default 'system' check (actor_type in ('citizen', 'admin', 'agent', 'system')),
  old_status   text,
  new_status   text,
  message      text not null,
  image_url    text,
  is_internal  boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists incident_updates_incident_idx on public.incident_updates (incident_id, created_at);

-- ---------------------------------------------------------------------
-- notifications (in-app only)
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  incident_id  uuid references public.incidents (id) on delete cascade,
  title        text not null,
  message      text not null,
  is_read      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, is_read, created_at desc);
