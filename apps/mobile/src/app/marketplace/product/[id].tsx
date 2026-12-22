import { useLocalSearchParams, useRouter } from 'expo-router'
import { getMarketplaceProduct } from '../../../api'
import { ApiError } from '../../../api/client'
import { useAsyncData } from '../../../hooks/use-async-data'
import { MarketplaceProductScreen } from '../../../screens'
import { goBack } from '../../../utils/navigation'

// M-2: one product of an approved shop.
export default function MarketplaceProductRoute() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, status, error, retry } = useAsyncData(
    async () => {
      try {
        return await getMarketplaceProduct(String(id))
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null
        throw e
      }
    },
    [id],
    (d) => d === null,
  )
  return (
    <MarketplaceProductScreen
      status={status}
      product={data ?? undefined}
      error={error}
      onBack={() => goBack(router)}
      onRetry={retry}
      onOpenShop={(shopId) => router.push({ pathname: '/marketplace/shop/[id]', params: { id: shopId } })}
    />
  )
}
