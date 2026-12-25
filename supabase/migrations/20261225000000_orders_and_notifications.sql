-- MVP: online orders with sandbox payment and Price Lock (F-22), and in-app notifications (AI-02).
-- Additive only.

create table public.shop_orders (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.shops (id) on delete cascade,
  user_id         uuid references public.profiles (id) on delete set null,
  guest_name      text check (char_length(guest_name) between 1 and 80),
  guest_phone     text check (char_length(guest_phone) between 6 and 20),
  product_id      uuid references public.shop_products (id) on delete set null,
  -- A copy of the product at order time: the order stays readable if the shop edits or deletes the product.
  product_name    text not null,
  piece_type      public.piece_type not null,
  karat           smallint not null check (karat in (24, 21, 18)),
  weight_g        numeric(10, 3) not null check (weight_g > 0),
  -- Price Lock: the price is computed once, when the order is created, and kept until lock_expires_at.
  price_piasters  bigint not null check (price_piasters >= 0),
  lock_expires_at timestamptz not null,
  status          text not null default 'awaiting_payment'
                  check (status in ('awaiting_payment', 'paid', 'ready', 'completed', 'cancelled')),
  payment_ref     text,
  paid_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (user_id is not null or (guest_name is not null and guest_phone is not null))
);

create index shop_orders_tenant_idx on public.shop_orders (tenant_id, created_at desc);
create index shop_orders_user_idx on public.shop_orders (user_id, created_at desc);

create trigger shop_orders_set_updated_at
  before update on public.shop_orders
  for each row execute function public.set_updated_at();

alter table public.shop_orders enable row level security;

create policy "shop_orders: customer, shop owner or admin read" on public.shop_orders
  for select to authenticated using (
    user_id = auth.uid()
    or private.is_admin()
    or exists (select 1 from public.shops s where s.id = tenant_id and s.owner_id = auth.uid())
  );

revoke insert, update, delete on public.shop_orders from authenticated;
grant select on public.shop_orders to authenticated;
grant select, insert, update, delete on public.shop_orders to service_role;

-- Paying changes three tables (order, invoice, vault record), so it is one function = one transaction.
-- The sandbox gateway only creates p_payment_ref; no real money moves. Only the API may call it.
create function public.pay_order(p_order_id uuid, p_payment_ref text)
returns jsonb language plpgsql set search_path = public as $$
declare
  v_order public.shop_orders%rowtype;
  v_shop_name text;
begin
  update public.shop_orders
     set status = 'paid', payment_ref = p_payment_ref, paid_at = now()
   where id = p_order_id and status = 'awaiting_payment' and lock_expires_at > now()
  returning * into v_order;

  if not found then
    select * into v_order from public.shop_orders where id = p_order_id;
    if not found then
      return jsonb_build_object('status', 'not_found');
    end if;
    return jsonb_build_object('status', case when v_order.status = 'awaiting_payment' then 'expired' else 'not_payable' end);
  end if;

  -- The Digital Invoice of the sale. Already used: it counts as a sale (best sellers, shop dashboard), nobody can scan it again.
  insert into public.shop_invoices
    (tenant_id, piece_type, karat, weight_g, price_piasters, product_id, token_hash, expires_at, used_at, used_by)
  values
    (v_order.tenant_id, v_order.piece_type, v_order.karat, v_order.weight_g, v_order.price_piasters, v_order.product_id,
     'order:' || v_order.id::text, now(), now(), v_order.user_id);

  -- A signed-in customer gets the piece in the Vault as Shop-Verified. A guest has no Vault.
  if v_order.user_id is not null then
    select name into v_shop_name from public.shops where id = v_order.tenant_id;
    insert into public.gold_records
      (owner_id, piece_type, karat, weight_g, price_piasters, purchased_on, shop_name, source)
    values
      (v_order.user_id, v_order.piece_type, v_order.karat, v_order.weight_g, v_order.price_piasters,
       (now() at time zone 'Africa/Cairo')::date, v_shop_name, 'shop_verified');
  end if;

  return jsonb_build_object('status', 'ok');
end;
$$;

revoke execute on function public.pay_order(uuid, text) from public, anon, authenticated;
grant execute on function public.pay_order(uuid, text) to service_role;

insert into public.app_settings (key, value, description) values
  ('price_lock_minutes', '10'::jsonb, 'Orders: how many minutes the price of a new order stays locked while the customer pays'),
  ('alert_z_threshold',  '2'::jsonb,  'Notifications: a price move is unusual when its Z-score is above this'),
  ('alert_daily_cap',    '3'::jsonb,  'Notifications: the most notifications one user gets per day')
on conflict (key) do nothing;

create table public.user_notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('price_spike', 'price_drop', 'order_update', 'review_reply', 'strong_deal')),
  -- Numbers only (Backend computes); the app writes the sentence in the user's language.
  data       jsonb not null default '{}'::jsonb,
  -- One notification per user per event: the same event never notifies twice.
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  unique (user_id, dedupe_key)
);

create index user_notifications_user_idx on public.user_notifications (user_id, created_at desc);

alter table public.user_notifications enable row level security;

create policy "user_notifications: owner read" on public.user_notifications
  for select to authenticated using (user_id = auth.uid());

revoke insert, update, delete on public.user_notifications from authenticated;
grant select on public.user_notifications to authenticated;
grant select, insert, update, delete on public.user_notifications to service_role;
