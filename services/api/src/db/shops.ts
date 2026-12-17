import type { SupabaseClient } from '@supabase/supabase-js'
import type { Premium } from '../domain/offers.js'
import type { ShopRow } from './admin.js'

// "My shop" queries (F-18). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by owner_id. The app can only read the shops table; the API writes it.

export type ShopFields = {
  name: string
  address: string
  phone: string
  license_path: string
  latitude: number | null
  longitude: number | null
}

/** The only two states in which the owner may edit the shop. */
export type EditableShopStatus = 'pending' | 'rejected'

export type ShopsRepo = {
  /** null = this user has no shop. */
  findByOwner(ownerId: string): Promise<ShopRow | null>
  /** New shop, status pending. null = this user already has a shop (one shop per user). */
  insert(ownerId: string, fields: ShopFields): Promise<ShopRow | null>
  /**
   * Changes the shop of this owner, but only while its status is still `currentStatus` (checked inside the UPDATE).
   * When currentStatus is 'rejected' the shop goes back to pending and the rejection reason is cleared.
   * null = nothing was updated (no shop, or its status changed in the meantime).
   */
  updateOwn(ownerId: string, currentStatus: EditableShopStatus, changes: Partial<ShopFields>): Promise<ShopRow | null>
  /** Saves the premium of this owner's shop, only while it is approved. null = nothing was updated. */
  setPremium(ownerId: string, premium: Premium): Promise<ShopRow | null>
}

const SHOP_COLUMNS =
  'id, owner_id, name, address, latitude, longitude, phone, license_path, status, rejection_reason, premium_type, premium_value, created_at'

/** Postgres: unique_violation. */
const UNIQUE_VIOLATION = '23505'

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

const numberOrNull = (value: unknown): number | null => (value === null ? null : Number(value))

function toShop(row: unknown): ShopRow {
  const r = row as ShopRow
  return {
    ...r,
    latitude: numberOrNull(r.latitude),
    longitude: numberOrNull(r.longitude),
    premium_value: numberOrNull(r.premium_value),
  }
}

export function createShopsRepo(client: SupabaseClient): ShopsRepo {
  return {
    async findByOwner(ownerId) {
      const { data, error } = await client.from('shops').select(SHOP_COLUMNS).eq('owner_id', ownerId).maybeSingle()
      check('read my shop', error)
      return data ? toShop(data) : null
    },

    async insert(ownerId, fields) {
      const { data, error } = await client
        .from('shops')
        .insert({ owner_id: ownerId, ...fields })
        .select(SHOP_COLUMNS)
        .single()
      if (error?.code === UNIQUE_VIOLATION) return null
      check('register shop', error)
      return toShop(data)
    },

    async updateOwn(ownerId, currentStatus, changes) {
      const values = currentStatus === 'rejected' ? { ...changes, status: 'pending', rejection_reason: null } : changes
      const { data, error } = await client
        .from('shops')
        .update(values)
        .eq('owner_id', ownerId)
        .eq('status', currentStatus)
        .select(SHOP_COLUMNS)
        .maybeSingle()
      check('update my shop', error)
      return data ? toShop(data) : null
    },

    async setPremium(ownerId, premium) {
      const { data, error } = await client
        .from('shops')
        .update({ premium_type: premium.type, premium_value: premium.value })
        .eq('owner_id', ownerId)
        .eq('status', 'approved')
        .select(SHOP_COLUMNS)
        .maybeSingle()
      check('set shop premium', error)
      return data ? toShop(data) : null
    },
  }
}