-- Local market premium (F-07): how much higher the Egyptian market gram price is than the international price
-- (ounce x USD/EGP / 31.1035). A percentage, edited by the Admin. The API applies it to the 24K gram price, so every
-- karat, the Vault summary, the calculators and the zakat value use the same price.
-- 3.34 is a TRIAL value from one comparison on 2026-12-07 with a public price page (24K: 6746.95 vs 6528.97 EGP).
-- It is not a rule: the Admin changes it. 0 means no premium (the pure international price).
insert into public.app_settings (key, value, description)
values (
  'local_market_premium_pct',
  '3.34'::jsonb,
  'Percent added to the international gram price to match the Egyptian market (0 to 50). Trial value, set by the Admin.'
)
on conflict (key) do nothing;
