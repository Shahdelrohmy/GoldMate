import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { getMarketplaceDeals, getMarketplaceOffers, getMarketplaceProducts, getMarketplaceShops, isQueryComplete, type MarketplaceSort, type ProductSort } from '../../api/marketplace-list'
import type { Coords, MarketplaceProductCard, MarketplaceShop, PremiumType } from '../../api/marketplace'
import { getCurrentLocation, type LocationResult } from '../../features/location/getCurrentLocation'
import { MarketplaceTopBar, type MarketSegment } from '../../features/market/MarketplaceTopBar'
import { useAsyncData } from '../../hooks/use-async-data'
import { useRefreshOnFocus } from '../../hooks/use-refresh-on-focus'
import { MarketplaceProductsScreen, MarketplaceScreen } from '../../screens'
import type { KaratChoice } from '../../screens/MarketplaceScreen'
import { toNumber } from '../../utils/validate-piece'

// Up to 3 decimals, above 0 (same rule as a piece weight; the API wants weight_g >= 0.001).
function parseWeight(text: string): number | undefined {
  if (text.trim() === '') return undefined
  const value = toNumber(text)
  const decimals = (String(value).split('.')[1] ?? '').length
  return Number.isFinite(value) && value >= 0.001 && decimals <= 3 ? value : undefined
}

// M-3 + M-6. Location is asked once while the tab is open (when in use) and sent only as lat/lng on each request: never stored.
export default function ShopsRoute() {
  const router = useRouter()
  const [segment, setSegment] = useState<MarketSegment>('products')
  const [queryText, setQueryText] = useState('')
  const [q, setQ] = useState('')
  const [productSort, setProductSort] = useState<ProductSort>('newest')
  const [sort, setSort] = useState<MarketplaceSort>('nearest')
  const [premiumType, setPremiumType] = useState<PremiumType>()
  const [karat, setKaratChoice] = useState<KaratChoice>('21')
  const [weightText, setWeightText] = useState('')
  const [weightG, setWeightG] = useState<number>()
  const [coords, setCoords] = useState<Coords>()
  const [locationNote, setLocationNote] = useState<'denied' | 'failed' | null>(null)

  const locationRequest = useRef<Promise<LocationResult> | null>(null)
  // The search runs 0.4 s after the last key, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setQ(queryText.trim()), 400)
    return () => clearTimeout(timer)
  }, [queryText])

  const readLocation = () => (locationRequest.current ??= getCurrentLocation())
  const currentAt = async (): Promise<Coords | undefined> => {
    const result = await readLocation()
    return result.ok ? { lat: result.coords.latitude, lng: result.coords.longitude } : undefined
  }
  useEffect(() => {
    readLocation().then((result) => {
      if (result.ok) setCoords({ lat: result.coords.latitude, lng: result.coords.longitude })
      else setLocationNote(result.reason)
    })
  }, [])

  const query = { sort, premiumType, karat: Number(karat) as 24 | 21 | 18, weightG, q }
  const complete = isQueryComplete(query)
  const shops = useAsyncData(
    async () => {
      if (!complete) return [] // the API answers 400 without these values, so wait for the user
      return getMarketplaceShops({ ...query, at: await currentAt() })
    },
    [sort, premiumType, karat, weightG, q],
    (data) => data.length === 0,
  )
  const deals = useAsyncData(async () => getMarketplaceDeals(await currentAt()), [])
  const products = useAsyncData(() => getMarketplaceProducts({ q, sort: productSort }), [q, productSort], (data) => data.length === 0)
  const bestSellers = useAsyncData(() => getMarketplaceProducts({ sort: 'best_selling', limit: 8 }).then((list) => list.filter((x) => x.sales_count > 0)), [])
  const offers = useAsyncData(getMarketplaceOffers, [], (data) => data.length === 0)
  const refreshAll = () => {
    shops.refresh()
    deals.refresh()
    products.refresh()
    bestSellers.refresh()
    offers.refresh()
  }
  useRefreshOnFocus(refreshAll)

  const weightError = sort === 'price_for_weight' && weightText.trim() !== '' && parseWeight(weightText) === undefined
  const openShop = (shop: MarketplaceShop) =>
    router.push({ pathname: '/marketplace/shop/[id]', params: coords ? { id: shop.id, lat: String(coords.lat), lng: String(coords.lng) } : { id: shop.id } })

  const openProduct = (product: MarketplaceProductCard) => router.push({ pathname: '/marketplace/product/[id]', params: { id: product.id } })
  const openShopById = (id: string) => router.push({ pathname: '/marketplace/shop/[id]', params: { id } })
  const topBar = <MarketplaceTopBar query={queryText} onQueryChange={setQueryText} segment={segment} onSegmentChange={setSegment} />

  if (segment !== 'shops') {
    return (
      <MarketplaceProductsScreen
        segment={segment}
        onSegmentChange={setSegment}
        query={queryText}
        onQueryChange={setQueryText}
        searching={q !== ''}
        sort={productSort}
        onSortChange={setProductSort}
        products={products.data ?? []}
        productsStatus={products.status}
        productsError={products.error}
        bestSellers={bestSellers.data ?? []}
        offers={offers.data ?? []}
        offersStatus={offers.status === 'empty' ? 'ready' : offers.status}
        offersError={offers.error}
        refreshing={products.refreshing || offers.refreshing}
        onRefresh={refreshAll}
        onRetry={() => {
          products.retry()
          offers.retry()
        }}
        onOpenProduct={openProduct}
        onOpenShop={openShopById}
      />
    )
  }

  return (
    <MarketplaceScreen
      topSlot={topBar}
      status={shops.status}
      shops={shops.data ?? []}
      error={shops.error}
      deals={deals.data ?? []}
      dealsStatus={deals.status === 'empty' ? 'ready' : deals.status}
      refreshing={shops.refreshing || deals.refreshing}
      locationNote={locationNote}
      sort={sort}
      premiumType={premiumType}
      karat={karat}
      weightText={weightText}
      weightError={weightError}
      needsInput={!complete}
      onSortChange={setSort}
      onPremiumTypeChange={setPremiumType}
      onKaratChange={setKaratChoice}
      onWeightTextChange={setWeightText}
      onWeightApply={() => setWeightG(parseWeight(weightText))}
      onRefresh={refreshAll}
      onRetry={() => {
        shops.retry()
        deals.retry()
      }}
      onOpenShop={openShop}
    />
  )
}
