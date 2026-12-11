import type { SupabaseClient } from '@supabase/supabase-js'

// Admin queries (F-18, F-26). The client uses the secret key, which BYPASSES RLS:
// these functions return every user's rows, so only routes behind requireRole('admin') may call them.

export type ShopStatus = 'pending' | 'approved' | 'rejected' | 'suspended'

export type ShopRow = {
  id: string
  owner_id: string
  name: string
  address: string
  latitude: number | null
  longitude: number | null
  phone: string
  license_path: string
  status: ShopStatus
  rejection_reason: string | null
  premium_type: 'per_piece' | 'per_gram' | 'percent' | null
  premium_value: number | null
  created_at: string
}

export type PriceRangeFields = {
  piece_type: 'coin' | 'bar'
  min_weight_g: number
  max_weight_g: number
  min_pct: number
  max_pct: number
  source_note: string | null
}

export type PriceRangeRow = PriceRangeFields & { id: string; updated_at: string }

export type SettingRow = { value: unknown; updated_at: string }

export type AdminRepo = {
  listShops(status?: ShopStatus): Promise<ShopRow[]>
  findShop(id: string): Promise<ShopRow | null>
  /** Sets the shop to approved and the owner's role to shop, in one transaction. false = it was not pending. */
  approveShop(id: string): Promise<boolean>
  /** false = it was not pending. */
  rejectShop(id: string, reason: string): Promise<boolean>
  /** Temporary link to a file in the private licenses bucket, or null when the file is missing. */
  licenseUrl(path: string, seconds: number): Promise<string | null>

  getSetting(key: string): Promise<SettingRow | null>
  saveSetting(key: string, value: number, adminId: string): Promise<SettingRow>

  listRanges(): Promise<PriceRangeRow[]>
  findRange(id: string): Promise<PriceRangeRow | null>
  insertRange(fields: PriceRangeFields): Promise<PriceRangeRow>
  updateRange(id: string, fields: PriceRangeFields): Promise<PriceRangeRow | null>
  /** false = there was nothing to delete. */
  deleteRange(id: string): Promise<boolean>
}

const SHOP_COLUMNS =
  'id, owner_id, name, address, latitude, longitude, phone, license_path, status, rejection_reason, premium_type, premium_value, created_at'
const RANGE_COLUMNS = 'id, piece_type, min_weight_g, max_weight_g, min_pct, max_pct, source_note, updated_at'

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

function toRange(row: unknown): PriceRangeRow {
  const r = row as PriceRangeRow
  return {
    ...r,
    min_weight_g: Number(r.min_weight_g),
    max_weight_g: Number(r.max_weight_g),
    min_pct: Number(r.min_pct),
    max_pct: Number(r.max_pct),
  }
}

export function createAdminRepo(client: SupabaseClient): AdminRepo {
  return {
    async listShops(status) {
      let query = client.from('shops').select(SHOP_COLUMNS)
      if (status) query = query.eq('status', status)
      const { data, error } = await query.order('created_at', { ascending: true })
      check('list shops', error)
      return (data ?? []).map(toShop)
    },

    async findShop(id) {
      const { data, error } = await client.from('shops').select(SHOP_COLUMNS).eq('id', id).maybeSingle()
      check('find shop', error)
      return data ? toShop(data) : null
    },

    async approveShop(id) {
      const { data, error } = await client.rpc('approve_shop', { p_shop_id: id })
      check('approve shop', error)
      return data === true
    },

    async rejectShop(id, reason) {
      const { data, error } = await client
        .from('shops')
        .update({ status: 'rejected', rejection_reason: reason })
        .eq('id', id)
        .eq('status', 'pending')
        .select('id')
      check('reject shop', error)
      return (data ?? []).length > 0
    },

    async licenseUrl(path, seconds) {
      const { data, error } = await client.storage.from('licenses').createSignedUrl(path, seconds)
      // A missing file is not a server error: the Admin still sees the shop and can reject it.
      if (error) return null
      return data.signedUrl
    },

    async getSetting(key) {
      const { data, error } = await client.from('app_settings').select('value, updated_at').eq('key', key).maybeSingle()
      check('read app setting', error)
      return data as SettingRow | null
    },

    async saveSetting(key, value, adminId) {
      const { data, error } = await client
        .from('app_settings')
        .upsert({ key, value, updated_by: adminId }, { onConflict: 'key' })
        .select('value, updated_at')
        .single()
      check('save app setting', error)
      return data as SettingRow
    },

    async listRanges() {
      const { data, error } = await client
        .from('price_ranges')
        .select(RANGE_COLUMNS)
        .order('piece_type', { ascending: true })
        .order('min_weight_g', { ascending: true })
      check('list price ranges', error)
      return (data ?? []).map(toRange)
    },

    async findRange(id) {
      const { data, error } = await client.from('price_ranges').select(RANGE_COLUMNS).eq('id', id).maybeSingle()
      check('find price range', error)
      return data ? toRange(data) : null
    },

    async insertRange(fields) {
      const { data, error } = await client.from('price_ranges').insert(fields).select(RANGE_COLUMNS).single()
      check('add price range', error)
      return toRange(data)
    },

    async updateRange(id, fields) {
      const { data, error } = await client.from('price_ranges').update(fields).eq('id', id).select(RANGE_COLUMNS).maybeSingle()
      check('update price range', error)
      return data ? toRange(data) : null
    },

    async deleteRange(id) {
      const { data, error } = await client.from('price_ranges').delete().eq('id', id).select('id')
      check('delete price range', error)
      return (data ?? []).length > 0
    },
  }
}
