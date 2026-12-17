import { z } from 'zod'
import type { InvoicesRepo } from '../db/invoices.js'
import type { ShopsRepo } from '../db/shops.js'
import { hashInvoiceToken, newInvoiceToken, qrTtlMinutes } from '../domain/invoiceToken.js'
import { AppError } from '../middleware/error.js'
import { requireApprovedShop } from './approvedShop.js'

// Issuing a digital invoice (F-20). Body rules: POST /shops/me/invoices in contracts/openapi.yaml.

export const QR_TTL_SETTING_KEY = 'qr_token_ttl_minutes'

const MAX_WEIGHT_G = 9_999_999.999 // numeric(10, 3) in the database

export const invoiceSchema = z
  .object({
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
      .nullable()
      .default(null),
    product_id: z.guid('product_id must be an id').nullable().default(null),
  })
  // The price already includes the making charge.
  .refine(
    (v) => v.making_charge_piasters === null || v.making_charge_piasters <= v.price_piasters,
    'making_charge_piasters cannot be more than price_piasters',
  )

export type InvoiceInput = z.infer<typeof invoiceSchema>

/** The token is returned here once and never stored; the database keeps its hash. */
export async function issueInvoice(
  shops: ShopsRepo,
  invoices: InvoicesRepo,
  userId: string,
  input: InvoiceInput,
  now: Date = new Date(),
) {
  const shop = await requireApprovedShop(shops, userId)

  if (input.product_id !== null && !(await invoices.ownsProduct(shop.id, input.product_id))) {
    throw new AppError(400, 'validation_failed', 'product_id is not a product of your shop')
  }

  const minutes = qrTtlMinutes(await invoices.setting(QR_TTL_SETTING_KEY))
  const token = newInvoiceToken()
  const expiresAt = new Date(now.getTime() + minutes * 60_000).toISOString()

  const { id } = await invoices.insert(shop.id, { ...input, token_hash: hashInvoiceToken(token), expires_at: expiresAt })

  return { id, token, expires_at: expiresAt }
}
