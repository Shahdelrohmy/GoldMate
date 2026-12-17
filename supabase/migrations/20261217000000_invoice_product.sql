-- W4 (F-20): an invoice may name the catalog product that was sold (used by the shop dashboard).
-- The API checks that the product belongs to the same shop. Deleting the product keeps the invoice.
alter table public.shop_invoices
  add column product_id uuid references public.shop_products (id) on delete set null;

create index shop_invoices_product_idx on public.shop_invoices (product_id);
