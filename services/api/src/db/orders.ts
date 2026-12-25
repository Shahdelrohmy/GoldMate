import type { SupabaseClient } from '@supabase/supabase-js'

// shop_orders queries (F-22). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop) or user_id (the customer).

export type OrderStatus = 'awaiting_payment' | 'paid' | 'ready' | 'completed' | 'cancelled'

export type OrderRow = {
  id: string
  tenant_id: string
  shop_name: string
  user_id: string | null
  guest_name: string | null
  guest_phone: string | null
  product_id: string | null
  product_name: string
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: 24 | 21 | 18
  weight_g: number
  price_piasters: number
  lock_expires_at: string
  status: OrderStatus
  paid_at: string | null
  created_at: string
}

export type NewOrder = Pick<
  OrderRow,
  'tenant_id' | 'user_id' | 'guest_name' | 'guest_phone' | 'product_id' | 'product_name' | 'piece_type' | 'karat' | 'weight_g' | 'price_piasters' | 'lock_expires_at'
>

export type PayResult = 'ok' | 'expired' | 'not_found' | 'not_payable'

export type OrdersRepo = {
  insert(fields: NewOrder): Promise<OrderRow>
  find(id: string): Promise<OrderRow | null>
  /** Newest first. */
  listByUser(userId: string): Promise<OrderRow[]>
  listByShop(tenantId: string): Promise<OrderRow[]>
  /** Marks it paid, adds the invoice and the Vault record, in one transaction. */
  pay(id: string, paymentRef: string): Promise<PayResult>
  /** Moves a paid order of this shop one step; false = it was not in the `from` status. */
  advance(tenantId: string, id: string, from: OrderStatus, to: OrderStatus): Promise<boolean>
  /** The customer gives up an order that is still awaiting payment. */
  cancelOwn(userId: string, id: string): Promise<boolean>
  /** Raw value of one app_settings row, or null when the row is missing. */
  setting(key: string): Promise<unknown>
}

const COLUMNS =
  'id, tenant_id, user_id, guest_name, guest_phone, product_id, product_name, piece_type, karat, weight_g, price_piasters, lock_expires_at, status, paid_at, created_at, shops(name)'

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

function toOrder(row: unknown): OrderRow {
  const { shops, ...r } = row as Omit<OrderRow, 'shop_name'> & { shops: { name: string } | { name: string }[] | null }
  const shop = Array.isArray(shops) ? shops[0] : shops
  return { ...r, shop_name: shop?.name ?? '', weight_g: Number(r.weight_g), price_piasters: Number(r.price_piasters) }
}

export function createOrdersRepo(client: SupabaseClient): OrdersRepo {
  return {
    async insert(fields) {
      const { data, error } = await client.from('shop_orders').insert(fields).select(COLUMNS).single()
      check('insert order', error)
      return toOrder(data)
    },

    async find(id) {
      const { data, error } = await client.from('shop_orders').select(COLUMNS).eq('id', id).maybeSingle()
      check('find order', error)
      return data ? toOrder(data) : null
    },

    async listByUser(userId) {
      const { data, error } = await client.from('shop_orders').select(COLUMNS).eq('user_id', userId).order('created_at', { ascending: false }).limit(100)
      check('list my orders', error)
      return (data ?? []).map(toOrder)
    },

    async listByShop(tenantId) {
      const { data, error } = await client.from('shop_orders').select(COLUMNS).eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(200)
      check('list shop orders', error)
      return (data ?? []).map(toOrder)
    },

    async pay(id, paymentRef) {
      const { data, error } = await client.rpc('pay_order', { p_order_id: id, p_payment_ref: paymentRef })
      check('pay order', error)
      return (data as { status: PayResult }).status
    },

    async advance(tenantId, id, from, to) {
      const { data, error } = await client.from('shop_orders').update({ status: to }).eq('tenant_id', tenantId).eq('id', id).eq('status', from).select('id')
      check('advance order', error)
      return (data ?? []).length > 0
    },

    async cancelOwn(userId, id) {
      const { data, error } = await client
        .from('shop_orders')
        .update({ status: 'cancelled' })
        .eq('user_id', userId)
        .eq('id', id)
        .eq('status', 'awaiting_payment')
        .select('id')
      check('cancel order', error)
      return (data ?? []).length > 0
    },

    async setting(key) {
      const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
      check('read setting', error)
      return data?.value ?? null
    },
  }
}
