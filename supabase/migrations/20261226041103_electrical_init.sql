-- ECO NOVA Electrical (electrical.econovaengineer.com): shares auth/profiles with trip, airflow and build
create table public.electrical_access (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  granted_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.electrical_access enable row level security;

create function public.electrical_ok() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.active
    and (p.role = 'admin' or 'users' = any(p.perms) or exists (select 1 from public.electrical_access a where a.user_id = p.id)))
$$;
revoke execute on function public.electrical_ok() from public, anon;
grant execute on function public.electrical_ok() to authenticated;

create table public.electrical_projects (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid(),
  owner_name text,
  name text not null default 'โปรเจกต์ใหม่',
  kind text not null default 'building',
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  share text not null default 'none' check (share in ('none','view','edit')),
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index electrical_projects_owner_idx on public.electrical_projects(owner);
alter table public.electrical_projects enable row level security;

create table public.electrical_library (
  id uuid primary key default gen_random_uuid(),
  cat text not null,
  name text not null,
  spec jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.electrical_library enable row level security;

create function public.electrical_projects_guard() returns trigger
language plpgsql set search_path to '' as $$
begin
  if old.owner is distinct from (select auth.uid()) then
    new.share := old.share; new.owner_name := old.owner_name;
  end if;
  new.owner := old.owner;
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.electrical_projects_guard() from public, anon, authenticated;
create trigger electrical_projects_guard before update on public.electrical_projects
  for each row execute function public.electrical_projects_guard();

create policy electrical_access_select on public.electrical_access for select to authenticated using (user_id = (select auth.uid()) or public.has_perm('users'));
create policy electrical_access_insert on public.electrical_access for insert to authenticated with check (public.has_perm('users'));
create policy electrical_access_delete on public.electrical_access for delete to authenticated using (public.has_perm('users'));

create policy electrical_select on public.electrical_projects for select to authenticated using (public.electrical_ok() and (owner = (select auth.uid()) or share in ('view','edit')));
create policy electrical_insert on public.electrical_projects for insert to authenticated with check (owner = (select auth.uid()) and public.electrical_ok());
create policy electrical_update on public.electrical_projects for update to authenticated using (public.electrical_ok() and (owner = (select auth.uid()) or share = 'edit')) with check (public.electrical_ok() and (owner = (select auth.uid()) or share = 'edit'));
create policy electrical_delete on public.electrical_projects for delete to authenticated using (owner = (select auth.uid()) and public.electrical_ok());

create policy electrical_library_select on public.electrical_library for select to authenticated using (public.electrical_ok());
create policy electrical_library_insert on public.electrical_library for insert to authenticated with check (public.electrical_ok() and created_by = (select auth.uid()));
create policy electrical_library_delete on public.electrical_library for delete to authenticated using (public.electrical_ok() and (created_by = (select auth.uid()) or public.has_perm('users')));

revoke all on public.electrical_access, public.electrical_projects, public.electrical_library from anon, authenticated;
grant select, insert, update, delete on public.electrical_projects to authenticated;
grant select, insert, delete on public.electrical_access, public.electrical_library to authenticated;
