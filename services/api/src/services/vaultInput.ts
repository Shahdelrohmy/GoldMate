import { z } from 'zod'

// Request bodies of /vault/records. Rules: GoldRecordInput in contracts/openapi.yaml.
// Unknown fields (for example `source` or `owner_id`) are dropped, so the app can never set them.

/** Today as YYYY-MM-DD in Egypt, so a purchase made just after midnight is not seen as "tomorrow" (UTC). */
export function todayInEgypt(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

const MAX_WEIGHT_G = 9_999_999.999 // numeric(10, 3) in the database

const fields = {
  piece_type: z.enum(['coin', 'bar', 'jewelry']),
  karat: z.union([z.literal(24), z.literal(21), z.literal(18)], { error: 'karat must be 24, 21 or 18' }),
  weight_g: z
    .number()
    .min(0.001, 'weight_g must be at least 0.001')
    .max(MAX_WEIGHT_G, 'weight_g is too large')
    .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, 'weight_g allows at most 3 decimals'),
  price_piasters: z.int('price_piasters must be a whole number').min(0, 'price_piasters cannot be negative'),
  making_charge_piasters: z
    .int('making_charge_piasters must be a whole number')
    .min(0, 'making_charge_piasters cannot be negative')
    .nullable(),
  purchased_on: z.iso
    .date('purchased_on must be a real date (YYYY-MM-DD)')
    .refine((v) => v <= todayInEgypt(), 'purchased_on cannot be in the future'),
  shop_name: z.string().nullable(),
  invoice_image_path: z.string().nullable(),
}

export const createRecordSchema = z.object({
  ...fields,
  making_charge_piasters: fields.making_charge_piasters.default(null),
  shop_name: fields.shop_name.default(null),
  invoice_image_path: fields.invoice_image_path.default(null),
})

export const updateRecordSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change')
