-- W4 (T4): fixes for the Supabase security advisor warnings.

-- 1) set_updated_at: fixed search_path (now() is in pg_catalog, which is always searched).
alter function public.set_updated_at() set search_path = '';

-- 2) handle_new_user is only a trigger. Nobody needs to call it through /rest/v1/rpc.
--    The trigger keeps working: Postgres does not check EXECUTE when a trigger fires.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 3) is_admin is used by RLS policies, so signed-in users must keep EXECUTE. It moves to a schema the
--    REST API does not expose. Existing policies follow the function (they point to it, not to its name).
--    NEW migrations must write private.is_admin().
create schema if not exists private;
grant usage on schema private to authenticated, service_role;
alter function public.is_admin() set schema private;
revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated, service_role;

-- 4) Deleting the account of an Admin who saved a setting must not fail.
alter table public.app_settings drop constraint app_settings_updated_by_fkey;
alter table public.app_settings
  add constraint app_settings_updated_by_fkey
  foreign key (updated_by) references public.profiles (id) on delete set null;
