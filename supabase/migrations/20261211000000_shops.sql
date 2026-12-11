-- Shops (F-18, F-19), shop catalog (F-21) and digital invoices with a one-time QR token (F-20).
-- Like the rest of the project: the app can only READ these rows; the API (service role) does all writes,
-- so a shop can never approve itself. Shop data is isolated by tenant_id = shops.id (AGENTS.md).

create type public.shop_status  as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.premium_type as enum ('per_piece', 'per_gram', 'percent');

-- shops ---------------------------------------------------------------------------------
create table public.shops (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null unique references public.profiles (id) on delete cascade,
  name             text not null,
  address          text not null,
  latitude         numeric(9, 6) check (latitude between -90 and 90),
  longitude        numeric(9, 6) check (longitude between -180 and 180),
  phone            text not null,
  license_path     text not null,   -- <owner id>/<file name> in the private bucket "licenses"
  status           public.shop_status not null default 'pending',
  rejection_reason text,
  premium_type     public.premium_type,
  premium_value    numeric(14, 2) check (premium_value >= 0),  -- piasters, or a percentage when type = percent
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  check ((premium_type is null) = (premium_value is null))
);

create index shops_status_idx on public.shops (status, created_at);

-- shop_products: no price column on purpose, the price is computed when it is read.
create table public.shop_products (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.shops (id) on delete cascade,
  name       text not null,
  piece_type public.piece_type not null,
  karat      smallint not null check (karat in (24, 21, 18)),
  weight_g   numeric(10, 3) not null check (weight_g > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index shop_products_tenant_idx on public.shop_products (tenant_id, created_at desc);

-- shop_invoices: only the SHA-256 hash of the QR token is stored, never the token itself.
create table public.shop_invoices (
  id                     uuid primary key default gen_random_uuid(),
  tenant_id              uuid not null references public.shops (id) on delete cascade,
  piece_type             public.piece_type not null,
  karat                  smallint not null check (karat in (24, 21, 18)),
  weight_g               numeric(10, 3) not null check (weight_g > 0),
  price_piasters         bigint not null check (price_piasters >= 0),
  making_charge_piasters bigint check (making_charge_piasters >= 0),
  token_hash             text not null unique,
  expires_at             timestamptz not null,
  used_at                timestamptz,
  used_by                uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  check (making_charge_piasters <= price_piasters)
);

create index shop_invoices_tenant_idx on public.shop_invoices (tenant_id, created_at desc);

create trigger shops_set_updated_at
  before update on public.shops
  for each row execute function public.set_updated_at();
create trigger shop_products_set_updated_at
  before update on public.shop_products
  for each row execute function public.set_updated_at();

-- RLS: a shop sees only its own rows, the Admin sees all, everyone else sees nothing.
alter table public.shops         enable row level security;
alter table public.shop_products enable row level security;
alter table public.shop_invoices enable row level security;

create policy "shops: owner or admin read" on public.shops
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());

create policy "shop_products: owner or admin read" on public.shop_products
  for select to authenticated using (
    public.is_admin() or exists (select 1 from public.shops s where s.id = tenant_id and s.owner_id = auth.uid())
  );

create policy "shop_invoices: owner or admin read" on public.shop_invoices
  for select to authenticated using (
    public.is_admin() or exists (select 1 from public.shops s where s.id = tenant_id and s.owner_id = auth.uid())
  );

revoke insert, update, delete on public.shops, public.shop_products, public.shop_invoices from authenticated;
grant select on public.shops, public.shop_products, public.shop_invoices to authenticated;
grant select, insert, update, delete on public.shops, public.shop_products, public.shop_invoices to service_role;

-- Approving changes two tables, so it is one function (one transaction). Only the API may call it.
create function public.approve_shop(p_shop_id uuid)
returns boolean language plpgsql set search_path = public as $$
declare
  v_owner uuid;
begin
  update public.shops set status = 'approved', rejection_reason = null
   where id = p_shop_id and status = 'pending'
   returning owner_id into v_owner;

  if v_owner is null then
    return false;  -- not found, or not pending
  end if;

  update public.profiles set role = 'shop' where id = v_owner and role = 'individual';
  return true;
end;
$$;

revoke execute on function public.approve_shop(uuid) from public, anon, authenticated;
grant execute on function public.approve_shop(uuid) to service_role;

-- Private bucket for shop licenses. Path: <user id>/<file name>. Sensitive: never log or share these images.
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('licenses', 'licenses', false, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "licenses: owner or admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'licenses' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create policy "licenses: owner upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'licenses' and (storage.foldername(name))[1] = auth.uid()::text);

-- A license the Admin already approved cannot be removed (and so cannot be swapped) from the app.
create policy "licenses: owner delete unless approved" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'licenses'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.shops s where s.license_path = storage.objects.name and s.status in ('approved', 'suspended')
    )
  );
