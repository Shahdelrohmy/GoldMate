-- F-03 Profile and Settings: notification preferences are saved on the profile, not only on the phone.
-- NULL means "never chosen" (the app then keeps its own default), same idea as jewelry_zakat_opinion.
-- Users may update only these columns of their own row (column-level grant, like language).
alter table public.profiles
  add column notify_price_alerts     boolean,
  add column notify_zakat_reminders  boolean;

grant update (notify_price_alerts, notify_zakat_reminders) on public.profiles to authenticated;
