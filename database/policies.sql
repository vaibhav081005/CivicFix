-- =====================================================================
-- CivicFix AI — Row Level Security, grants and storage policies
-- Run AFTER schema.sql. Idempotent.
--
-- Access model
--   * The FastAPI backend uses the service-role key (bypasses RLS) and
--     enforces authorization itself (JWT verification + role checks).
--   * These policies are defence-in-depth: any request made directly to
--     the Supabase Data API with a user JWT is restricted to what that
--     user is allowed to see/do.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Role helper. SECURITY DEFINER is required to read profiles without
-- recursive RLS evaluation. It lives in the non-exposed `private` schema
-- and only ever answers for the calling user (auth.uid()).
-- ---------------------------------------------------------------------
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.departments       enable row level security;
alter table public.teams             enable row level security;
alter table public.incidents         enable row level security;
alter table public.duplicate_matches enable row level security;
alter table public.work_orders       enable row level security;
alter table public.agent_runs        enable row level security;
alter table public.agent_logs        enable row level security;
alter table public.incident_updates  enable row level security;
alter table public.notifications     enable row level security;

-- ---------------------------------------------------------------------
-- Table privileges (Data API exposure). anon gets nothing.
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select on public.profiles, public.departments, public.teams, public.incidents,
                public.duplicate_matches, public.work_orders, public.agent_runs,
                public.agent_logs, public.incident_updates, public.notifications
  to authenticated;

-- Citizens may only change their display name
grant update (full_name) on public.profiles to authenticated;

-- Citizens may create incidents (only these columns)
grant insert (citizen_id, title, description, category, image_url, latitude, longitude,
              address, additional_info, client_request_id)
  on public.incidents to authenticated;

-- Admin-only writes (row access further limited by policies below)
grant update on public.incidents, public.duplicate_matches, public.work_orders,
                public.departments, public.teams to authenticated;
grant insert on public.departments, public.teams, public.work_orders, public.incident_updates
  to authenticated;
grant update (is_read) on public.notifications to authenticated;

grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ---------------------------------------------------------------------
-- departments / teams: readable by signed-in users, writable by admins
-- ---------------------------------------------------------------------
drop policy if exists "departments: read" on public.departments;
create policy "departments: read" on public.departments
  for select to authenticated using (true);

drop policy if exists "departments: admin insert" on public.departments;
create policy "departments: admin insert" on public.departments
  for insert to authenticated with check ((select private.is_admin()));

drop policy if exists "departments: admin update" on public.departments;
create policy "departments: admin update" on public.departments
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

drop policy if exists "teams: read" on public.teams;
create policy "teams: read" on public.teams
  for select to authenticated using (true);

drop policy if exists "teams: admin insert" on public.teams;
create policy "teams: admin insert" on public.teams
  for insert to authenticated with check ((select private.is_admin()));

drop policy if exists "teams: admin update" on public.teams;
create policy "teams: admin update" on public.teams
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------------
-- incidents
-- ---------------------------------------------------------------------
drop policy if exists "incidents: citizen reads own, admin reads all" on public.incidents;
create policy "incidents: citizen reads own, admin reads all" on public.incidents
  for select to authenticated
  using (citizen_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "incidents: citizen creates own submitted" on public.incidents;
create policy "incidents: citizen creates own submitted" on public.incidents
  for insert to authenticated
  with check (citizen_id = (select auth.uid()) and status = 'submitted' and severity is null);

drop policy if exists "incidents: admin update" on public.incidents;
create policy "incidents: admin update" on public.incidents
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------------
-- duplicate_matches: admin only
-- ---------------------------------------------------------------------
drop policy if exists "duplicates: admin read" on public.duplicate_matches;
create policy "duplicates: admin read" on public.duplicate_matches
  for select to authenticated using ((select private.is_admin()));

drop policy if exists "duplicates: admin update" on public.duplicate_matches;
create policy "duplicates: admin update" on public.duplicate_matches
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------------
-- work_orders: admin full; citizen may read the work order of own incident
-- ---------------------------------------------------------------------
drop policy if exists "work_orders: read" on public.work_orders;
create policy "work_orders: read" on public.work_orders
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (select 1 from public.incidents i
               where i.id = incident_id and i.citizen_id = (select auth.uid()))
  );

drop policy if exists "work_orders: admin insert" on public.work_orders;
create policy "work_orders: admin insert" on public.work_orders
  for insert to authenticated with check ((select private.is_admin()));

drop policy if exists "work_orders: admin update" on public.work_orders;
create policy "work_orders: admin update" on public.work_orders
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------------
-- agent_runs / agent_logs: admin read only (written by backend)
-- ---------------------------------------------------------------------
drop policy if exists "agent_runs: admin read" on public.agent_runs;
create policy "agent_runs: admin read" on public.agent_runs
  for select to authenticated using ((select private.is_admin()));

drop policy if exists "agent_logs: admin read" on public.agent_logs;
create policy "agent_logs: admin read" on public.agent_logs
  for select to authenticated using ((select private.is_admin()));

-- ---------------------------------------------------------------------
-- incident_updates: citizens see public updates on their own incidents
-- ---------------------------------------------------------------------
drop policy if exists "incident_updates: read" on public.incident_updates;
create policy "incident_updates: read" on public.incident_updates
  for select to authenticated
  using (
    (select private.is_admin())
    or (not is_internal and exists (select 1 from public.incidents i
          where i.id = incident_id and i.citizen_id = (select auth.uid())))
  );

drop policy if exists "incident_updates: admin insert" on public.incident_updates;
create policy "incident_updates: admin insert" on public.incident_updates
  for insert to authenticated with check ((select private.is_admin()));

-- ---------------------------------------------------------------------
-- notifications: own only
-- ---------------------------------------------------------------------
drop policy if exists "notifications: read own" on public.notifications;
create policy "notifications: read own" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "notifications: mark own read" on public.notifications;
create policy "notifications: mark own read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Storage: private bucket for incident & resolution photographs.
-- Backend uploads with the service role and serves short-lived signed URLs.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('incident-images', 'incident-images', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "incident-images: owner read" on storage.objects;
create policy "incident-images: owner read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'incident-images'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );

drop policy if exists "incident-images: owner upload" on storage.objects;
create policy "incident-images: owner upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'incident-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
