import { useLocalSearchParams, useRouter } from 'expo-router'
import { getMarketplaceShop, getMarketplaceShopProducts } from '../../../api'
import { ApiError } from '../../../api/client'
import { useAsyncData } from '../../../hooks/use-async-data'
import { MarketplaceShopScreen } from '../../../screens'
import { goBack } from '../../../utils/navigation'

// M-1. Opened from the Marketplace tab. lat and lng are optional: when the tab has the user's location it passes them
// so the page can show the distance (they are sent to the API for that one request and never stored).
export default function MarketplaceShopRoute() {
  const router = useRouter()
  const { id, lat, lng } = useLocalSearchParams<{ id: string; lat?: string; lng?: string }>()
  const at = lat !== undefined && lng !== undefined && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) ? { lat: Number(lat), lng: Number(lng) } : undefined
  // A shop that is not approved (or not found) is a 404: an "empty" state, not an error.
  const shop = useAsyncData(
    async () => {
      try {
        return await getMarketplaceShop(String(id), at)
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null
        throw e
      }
    },
    [id, lat, lng],
    (d) => d === null,
  )
  const products = useAsyncData(() => getMarketplaceShopProducts(String(id)), [id])
  return (
    <MarketplaceShopScreen
      status={shop.status}
      shop={shop.data ?? undefined}
      products={products.data ?? []}
      productsStatus={products.status === 'empty' ? 'ready' : products.status}
      error={shop.error}
      onBack={() => goBack(router)}
      onRetry={() => {
        shop.retry()
        products.retry()
      }}
      onOpenProduct={(productId) => router.push({ pathname: '/marketplace/product/[id]', params: { id: productId } })}
      onScan={() => router.push('/scan-invoice')}
    />
  )
}
