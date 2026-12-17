import { z } from 'zod'
import type { ShopRow } from '../db/admin.js'
import type { OffersRepo } from '../db/offers.js'
import type { ProductRow, ProductsRepo } from '../db/products.js'
import type { ShopsRepo } from '../db/shops.js'
import { effectivePremium, productPricePiasters } from '../domain/premium.js'
import { AppError } from '../middleware/error.js'
import { requireApprovedShop } from './approvedShop.js'
import { basePremium, type PriceReader } from './premium.js'

// Shop catalog (F-21). Rules: /shops/me/products in contracts/openapi.yaml.

export const productSchema = z.object({
  name: z.string('name is required').trim().min(1, 'name is required').max(120, 'name is too long'),
  piece_type: z.enum(['coin', 'bar', 'jewelry'], 'piece_type must be coin, bar or jewelry'),
  karat: z.literal([24, 21, 18], 'karat must be 24, 21 or 18'),
  weight_g: z
    .number('weight_g must be a number')
    .min(0.001, 'weight_g must be at least 0.001')
    .max(9_999_999, 'weight_g is too large') // numeric(10, 3)
    .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, 'weight_g allows at most 3 decimals'),
})

export const productUpdateSchema = productSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Send at least one field to change')

export type ProductInput = z.infer<typeof productSchema>
export type ProductUpdate = z.infer<typeof productUpdateSchema>

export type CatalogDeps = {
  shops: ShopsRepo
  offers: OffersRepo
  products: ProductsRepo
  readPrice: PriceReader
}

/** Returns a function that adds the live price to a row. The price is null without a gold price or a premium. */
async function pricer(deps: CatalogDeps, shop: ShopRow, now: Date) {
  const premium = effectivePremium(basePremium(shop), await deps.offers.find(shop.id), now)
  const price = premium
    ? await deps.readPrice().catch((err: unknown) => {
        if (err instanceof AppError && err.code === 'price_unavailable') return null
        throw err
      })
    : null

  return (row: ProductRow) => ({
    ...row,
    price_piasters:
      premium && price
        ? productPricePiasters(row.weight_g, row.karat, price.gram_price_piasters['24'], premium)
        : null,
    is_estimate: true,
  })
}

const notFound = () => new AppError(404, 'not_found', 'Product not found')

export async function listProducts(deps: CatalogDeps, userId: string, now: Date = new Date()) {
  const shop = await requireApprovedShop(deps.shops, userId)
  const rows = await deps.products.list(shop.id)
  return rows.map(await pricer(deps, shop, now))
}

export async function addProduct(deps: CatalogDeps, userId: string, input: ProductInput, now: Date = new Date()) {
  const shop = await requireApprovedShop(deps.shops, userId)
  const row = await deps.products.insert(shop.id, input)
  return (await pricer(deps, shop, now))(row)
}

export async function editProduct(
  deps: CatalogDeps,
  userId: string,
  productId: string,
  changes: ProductUpdate,
  now: Date = new Date(),
) {
  const shop = await requireApprovedShop(deps.shops, userId)
  const row = z.guid().safeParse(productId).success
    ? await deps.products.update(shop.id, productId, changes as Partial<ProductInput>)
    : null
  if (!row) throw notFound()
  return (await pricer(deps, shop, now))(row)
}

export async function deleteProduct(deps: CatalogDeps, userId: string, productId: string): Promise<void> {
  const shop = await requireApprovedShop(deps.shops, userId)
  const removed = z.guid().safeParse(productId).success && (await deps.products.remove(shop.id, productId))
  if (!removed) throw notFound()
}
