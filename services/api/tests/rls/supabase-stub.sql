-- Minimal stand-in for what Supabase already provides, so our migrations run on an in-memory Postgres (PGlite).
-- Only for tests. It is NOT a migration and is never applied to a real project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text);
-- Supabase reads the user id from the JWT; the tests set the same setting by hand.
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial primary key, bucket_id text references storage.buckets (id), name text not null);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;

-- Like our project: new public tables get NO read or write privileges by default. Migrations must grant them.
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;
grant usage on all sequences in schema storage to anon, authenticated, service_role;
alter default privileges in schema public grant references, trigger, truncate on tables to anon, authenticated, service_role;
