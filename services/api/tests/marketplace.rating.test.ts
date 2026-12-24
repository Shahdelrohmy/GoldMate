import { describe, expect, it } from 'vitest'
import type { MarketplaceRepo, PublicShopRow } from '../src/db/marketplace.js'
import type { ProductsRepo } from '../src/db/products.js'
import { sortShops, type SortableShop } from '../src/domain/marketplace.js'
import { AppError } from '../src/middleware/error.js'
import { listShops } from '../src/services/marketplace.js'
import type { ShopsQuery } from '../src/services/marketplaceInput.js'

// F-23 Part 3: real rating and reviews_count in the marketplace, and the rating / popular sorting.

const sortable = (
  name: string,
  rating: number | null,
  reviews_count: number,
  distance_km: number | null = null,
): SortableShop => ({
  name,
  distance_km,
  premium: null,
  price_for_weight_piasters: null,
  is_strong_deal: false,
  active_offer: null,
  rating,
  reviews_count,
})

const names = (shops: readonly { name: string }[]) => shops.map((s) => s.name)

describe('sortShops: rating', () => {
  it('higher rating first, unrated shops last', () => {
    const shops = [sortable('Far', 4.5, 3, 9), sortable('Unrated', null, 0, 1), sortable('Low', 3.1, 10, 1), sortable('Near', 4.5, 8, 2)]
    expect(names(sortShops(shops, 'rating'))).toEqual(['Near', 'Far', 'Low', 'Unrated'])
  })

  it('same rating: nearest first, then name', () => {
    expect(names(sortShops([sortable('B', 4, 2, 5), sortable('A', 4, 2, 5), sortable('C', 4, 2, 1)], 'rating'))).toEqual(['C', 'A', 'B'])
  })

  it('same rating: a shop without a distance goes after one with a distance', () => {
    expect(names(sortShops([sortable('NoLocation', 4, 2, null), sortable('Located', 4, 2, 7)], 'rating'))).toEqual(['Located', 'NoLocation'])
  })
})

describe('sortShops: popular', () => {
  it('more reviews first, then higher rating, then nearest', () => {
    const shops = [sortable('Quiet', 4.9, 1, 1), sortable('Busy', 3.2, 20, 9), sortable('BusyBetter', 4.1, 20, 9), sortable('BusyNear', 4.1, 20, 3)]
    expect(names(sortShops(shops, 'popular'))).toEqual(['BusyNear', 'BusyBetter', 'Busy', 'Quiet'])
  })

  it('same reviews and rating: nearest first, then name', () => {
    expect(names(sortShops([sortable('B', 4, 5, 2), sortable('A', 4, 5, 2), sortable('C', 4, 5, 1)], 'popular'))).toEqual(['C', 'A', 'B'])
  })

  it('a shop with no reviews goes last', () => {
    expect(names(sortShops([sortable('New', null, 0, 1), sortable('Old', 2, 1, 50)], 'popular'))).toEqual(['Old', 'New'])
  })
})

const shopRow = (id: string, name: string): PublicShopRow => ({
  id,
  name,
  address: 'Cairo',
  phone: '0100',
  latitude: null,
  longitude: null,
  premium_type: null,
  premium_value: null,
})

function fakeDeps(rows: PublicShopRow[], stars: Record<string, number[]>, extraSettings: Record<string, unknown> = {}) {
  const asked: string[][] = []
  const settings: Record<string, unknown> = { label_tolerance_pct: 10, deal_threshold_pct: 20, ...extraSettings }
  const market: MarketplaceRepo = {
    approvedShops: async () => rows,
    offers: async () => new Map(),
    salesCounts: async () => new Map(),
    ratings: async (shopIds) => {
      asked.push(shopIds)
      const found = new Map<string, number[]>()
      for (const id of shopIds) {
        const s = stars[id]
        if (s) found.set(id, s)
      }
      return found
    },
    findProduct: async () => null,
    readSetting: async (key) => settings[key] ?? null,
  }
  const readPrice = async () => {
    throw new AppError(503, 'price_unavailable', 'No price yet')
  }
  return { deps: { market, products: {} as ProductsRepo, readPrice }, asked }
}

const query = (sort: string) => ({ sort }) as unknown as ShopsQuery
const rows = [shopRow('shop-a', 'Alpha'), shopRow('shop-b', 'Beta'), shopRow('shop-c', 'Gamma')]

describe('marketplace shops: real rating and reviews_count', () => {
  it('rating and reviews_count come from the reviews, null and 0 when there are none', async () => {
    const { deps } = fakeDeps(rows, { 'shop-a': [5, 5] })
    const shops = await listShops(deps, query('nearest'))
    expect(shops.find((s) => s.id === 'shop-a')).toMatchObject({ rating: 3.93, reviews_count: 2 })
    expect(shops.find((s) => s.id === 'shop-b')).toMatchObject({ rating: null, reviews_count: 0 })
  })

  it('uses the default rating settings when app_settings has none', async () => {
    const { deps } = fakeDeps([shopRow('shop-a', 'Alpha')], { 'shop-a': [1] })
    const [shop] = await listShops(deps, query('nearest'))
    expect(shop?.rating).toBe(2.79)
  })

  it('uses low_star_weight from app_settings', async () => {
    const { deps } = fakeDeps([shopRow('shop-a', 'Alpha')], { 'shop-a': [1] }, { low_star_weight: 4 })
    const [shop] = await listShops(deps, query('nearest'))
    expect(shop?.rating).toBe(2.39)
  })

  it('asks for the ratings of the listed shops only', async () => {
    const { deps, asked } = fakeDeps(rows, {})
    await listShops(deps, query('nearest'))
    expect(asked).toEqual([['shop-a', 'shop-b', 'shop-c']])
  })

  it('sort=rating: best rating first, unrated last', async () => {
    const { deps } = fakeDeps(rows, { 'shop-a': [3, 3, 3], 'shop-b': [5, 5] })
    expect(names(await listShops(deps, query('rating')))).toEqual(['Beta', 'Alpha', 'Gamma'])
  })

  it('sort=popular: most reviews first even when the rating is lower', async () => {
    const { deps } = fakeDeps(rows, { 'shop-a': [3, 3, 3], 'shop-b': [5, 5] })
    expect(names(await listShops(deps, query('popular')))).toEqual(['Alpha', 'Beta', 'Gamma'])
  })
})
