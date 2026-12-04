import type { SupabaseClient } from '@supabase/supabase-js'

// Vault queries (F-08). The client uses the secret key, which BYPASSES RLS:
// every query on gold_records MUST filter by owner_id.

export type GoldRecordFields = {
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: 24 | 21 | 18
  weight_g: number
  price_piasters: number
  making_charge_piasters: number | null
  purchased_on: string
  shop_name: string | null
  invoice_image_path: string | null
}

export type GoldRecord = GoldRecordFields & {
  id: string
  source: 'manual' | 'ai_extracted_reviewed' | 'shop_verified'
  created_at: string
}

export type VaultRepo = {
  list(ownerId: string): Promise<GoldRecord[]>
  find(ownerId: string, id: string): Promise<GoldRecord | null>
  insert(ownerId: string, fields: GoldRecordFields): Promise<GoldRecord>
  update(ownerId: string, id: string, changes: Partial<GoldRecordFields>): Promise<GoldRecord | null>
  /** The deleted record, or null when there was nothing to delete. */
  remove(ownerId: string, id: string): Promise<GoldRecord | null>
  removeInvoice(path: string): Promise<void>
  latestPrice(): Promise<{ ounceUsd: number; usdEgp: number } | null>
  /** Raw value of one app_settings row, or null when the row is missing. */
  setting(key: string): Promise<unknown>
}

const COLUMNS =
  'id, piece_type, karat, weight_g, price_piasters, making_charge_piasters, purchased_on, shop_name, source, invoice_image_path, created_at'

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

function toRecord(row: unknown): GoldRecord {
  const r = row as GoldRecord
  return {
    ...r,
    weight_g: Number(r.weight_g),
    price_piasters: Number(r.price_piasters),
    making_charge_piasters: r.making_charge_piasters === null ? null : Number(r.making_charge_piasters),
  }
}

export function createVaultRepo(client: SupabaseClient): VaultRepo {
  const records = () => client.from('gold_records')

  return {
    async list(ownerId) {
      const { data, error } = await records()
        .select(COLUMNS)
        .eq('owner_id', ownerId)
        .order('purchased_on', { ascending: false })
        .order('created_at', { ascending: false })
      check('list gold records', error)
      return (data ?? []).map(toRecord)
    },

    async find(ownerId, id) {
      const { data, error } = await records().select(COLUMNS).eq('owner_id', ownerId).eq('id', id).maybeSingle()
      check('find gold record', error)
      return data ? toRecord(data) : null
    },

    async insert(ownerId, fields) {
      const { data, error } = await records()
        .insert({ ...fields, owner_id: ownerId, source: 'manual' })
        .select(COLUMNS)
        .single()
      check('insert gold record', error)
      return toRecord(data)
    },

    async update(ownerId, id, changes) {
      const { data, error } = await records()
        .update(changes)
        .eq('owner_id', ownerId)
        .eq('id', id)
        .select(COLUMNS)
        .maybeSingle()
      check('update gold record', error)
      return data ? toRecord(data) : null
    },

    async remove(ownerId, id) {
      const { data, error } = await records().delete().eq('owner_id', ownerId).eq('id', id).select(COLUMNS).maybeSingle()
      check('delete gold record', error)
      return data ? toRecord(data) : null
    },

    async removeInvoice(path) {
      const { error } = await client.storage.from('invoices').remove([path])
      check('delete invoice image', error)
    },

    async latestPrice() {
      const { data, error } = await client
        .from('gold_prices')
        .select('ounce_usd, usd_egp')
        .order('fetched_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      check('latest gold price', error)
      return data ? { ounceUsd: Number(data.ounce_usd), usdEgp: Number(data.usd_egp) } : null
    },

    async setting(key) {
      const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
      check('read app setting', error)
      return data ? (data.value as unknown) : null
    },
  }
}
