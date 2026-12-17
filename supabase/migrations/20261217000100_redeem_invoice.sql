-- W4 (F-10): a customer scans the shop QR. Marking the invoice used and adding the Vault piece happen in ONE
-- function, so in one transaction: the piece is added once, or nothing changes. Only the API may call it.
-- Two requests at the same moment: the UPDATE locks the row, the second one re-checks used_at and finds no row.
create function public.redeem_invoice(p_user_id uuid, p_token_hash text)
returns jsonb language plpgsql set search_path = public as $$
declare
  v_invoice public.shop_invoices%rowtype;
  v_record_id uuid;
begin
  update public.shop_invoices
     set used_at = now(), used_by = p_user_id
   where token_hash = p_token_hash and used_at is null and expires_at > now()
  returning * into v_invoice;

  if not found then
    select * into v_invoice from public.shop_invoices where token_hash = p_token_hash;
    if not found then
      return jsonb_build_object('status', 'not_found');
    end if;
    return jsonb_build_object('status', case when v_invoice.used_at is not null then 'used' else 'expired' end);
  end if;

  insert into public.gold_records
    (owner_id, piece_type, karat, weight_g, price_piasters, making_charge_piasters, purchased_on, shop_name, source)
  select p_user_id, v_invoice.piece_type, v_invoice.karat, v_invoice.weight_g, v_invoice.price_piasters,
         v_invoice.making_charge_piasters, (now() at time zone 'Africa/Cairo')::date, s.name, 'shop_verified'
    from public.shops s
   where s.id = v_invoice.tenant_id
  returning id into v_record_id;

  return jsonb_build_object('status', 'ok', 'record_id', v_record_id);
end;
$$;

revoke execute on function public.redeem_invoice(uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_invoice(uuid, text) to service_role;
