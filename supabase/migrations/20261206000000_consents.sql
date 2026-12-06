-- F-05: consent log. Two separate consents (privacy, activity_tracking), append-only:
-- every change is a NEW row, and the current state of a consent is its latest row.
-- The app can only READ its own rows; the API (service role) writes them.
create table public.consents (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  consent_type   text not null check (consent_type in ('privacy', 'activity_tracking')),
  granted        boolean not null,
  policy_version text not null,
  created_at     timestamptz not null default now()
);

create index consents_user_type_idx on public.consents (user_id, consent_type, created_at desc);

alter table public.consents enable row level security;

create policy "consents: owner read" on public.consents
  for select to authenticated using (user_id = auth.uid());

revoke insert, update, delete on public.consents from authenticated;

-- New tables get no privileges on this project, so they are granted here (same pattern as 20261205000000_api_role_grants.sql).
-- service_role gets select and insert only: a consent row is never edited or deleted by the API.
-- (Deleting an account removes the rows through the foreign key cascade.)
grant select, insert on public.consents to service_role;
grant select on public.consents to authenticated;

-- Current policy version, edited by the Admin. DEMO placeholder value: the real text and version are a team decision.
insert into public.app_settings (key, value, description)
values ('consent_policy_version', '"DEMO-1"'::jsonb, 'Version of the privacy policy shown at consent time')
on conflict (key) do nothing;