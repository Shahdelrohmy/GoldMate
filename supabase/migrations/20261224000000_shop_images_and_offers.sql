-- MVP: product photos, offer photos, and several offers per shop.
-- 1) Photos live in the public bucket "shop-images" (customers must see them). Path: <owner user id>/<file name>.
--    Only the owner of an APPROVED shop may upload or delete inside their own folder. The API checks the path again.
-- 2) A shop may now have several offers at once (it was one). The price a customer sees uses the lowest running offer.

alter table public.shop_products add column image_path text check (image_path is null or char_length(image_path) <= 200);
alter table public.shop_offers add column image_path text check (image_path is null or char_length(image_path) <= 200);

alter table public.shop_offers drop constraint shop_offers_tenant_id_key;
create index shop_offers_tenant_idx on public.shop_offers (tenant_id, ends_at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-images', 'shop-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "shop-images: approved owner upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'shop-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.shops s where s.owner_id = auth.uid() and s.status = 'approved')
  );

create policy "shop-images: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'shop-images' and (storage.foldername(name))[1] = auth.uid()::text);
