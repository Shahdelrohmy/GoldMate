-- "I paid zakat" (POST /zakat/payments) records the amount too. NULL only for rows written before this column.
alter table public.zakat_payments
  add column amount_piasters bigint check (amount_piasters > 0);
