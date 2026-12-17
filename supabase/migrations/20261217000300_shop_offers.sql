-- W4 (T9): a temporary offer that lowers the shop premium until ends_at. One row per shop (one offer at a time);
-- the API replaces a finished offer when the shop starts a new one. An expired offer is ignored when prices are computed.
create table public.shop_offers (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null unique references public.shops (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  premium_type  public.premium_type not null,
  premium_value numeric(14, 2) not null check (premium_value >= 0),
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz not null,
  check (ends_at > starts_at)
);

alter table public.shop_offers enable row level security;

create policy "shop_offers: owner or admin read" on public.shop_offers
  for select to authenticated using (
    public.is_admin() or exists (select 1 from public.shops s where s.id = tenant_id and s.owner_id = auth.uid())
  );

revoke insert, update, delete on public.shop_offers from authenticated;
grant select on public.shop_offers to authenticated;
grant select, insert, update, delete on public.shop_offers to service_role;
