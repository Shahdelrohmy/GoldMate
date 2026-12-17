-- W4 (F-23 basics): one review per user per shop, with an optional reply from the shop.
-- "Verified purchase only" and "a shop cannot review itself" are checked by the API, which does all writes.
create table public.shop_reviews (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.shops (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  comment    text check (char_length(comment) <= 1000),
  reply      text check (char_length(reply) between 1 and 1000),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id),
  check ((reply is null) = (replied_at is null))
);

create index shop_reviews_user_idx on public.shop_reviews (user_id);

create trigger shop_reviews_set_updated_at
  before update on public.shop_reviews
  for each row execute function public.set_updated_at();

-- RLS: the app sees only the rows of the author, of the author's own shop, or everything for the Admin.
-- Public review lists are served by the API with chosen fields (no user_id).
alter table public.shop_reviews enable row level security;

create policy "shop_reviews: author, shop owner or admin read" on public.shop_reviews
  for select to authenticated using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.shops s where s.id = tenant_id and s.owner_id = auth.uid())
  );

revoke insert, update, delete on public.shop_reviews from authenticated;
grant select on public.shop_reviews to authenticated;
grant select, insert, update, delete on public.shop_reviews to service_role;

-- Starting values from the W4 plan; the Admin changes them. An existing value is never overwritten.
insert into public.app_settings (key, value, description) values
  ('rating_prior_mean',   '3.5'::jsonb, 'Rating: starting average of the Bayesian formula (1 to 5)'),
  ('rating_prior_weight', '5'::jsonb,   'Rating: how many reviews the starting average counts for'),
  ('low_star_weight',     '2'::jsonb,   'Rating: weight of a 1 or 2 star review (other reviews weigh 1)'),
  ('deal_threshold_pct',  '10'::jsonb,  'Marketplace: Strong Deal when more than this percent below the median premium'),
  ('label_tolerance_pct', '5'::jsonb,   'Marketplace: premium "as usual" within this percent of the median')
on conflict (key) do nothing;
