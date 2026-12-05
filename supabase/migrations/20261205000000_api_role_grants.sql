-- Table privileges for the API and the signed-in app user.
-- The Supabase project does not grant these automatically to new tables, so without them the API cannot
-- read profiles (every request answers 401) or touch the Vault. RLS still decides WHICH rows a user sees.
-- Every later migration that creates a table must grant its own privileges the same way.

-- Backend (secret key, bypasses RLS).
grant select, insert, update, delete on
  public.profiles, public.gold_records, public.gold_prices, public.app_settings,
  public.price_ranges, public.zakat_state, public.zakat_payments
to service_role;

-- Signed-in app user: read only; the RLS policies limit the rows.
grant select on
  public.profiles, public.gold_records, public.gold_prices, public.app_settings,
  public.price_ranges, public.zakat_state, public.zakat_payments
to authenticated;

-- Admin web writes these two directly; the "admin write" policies block everyone else.
grant insert, update, delete on public.app_settings, public.price_ranges to authenticated;
