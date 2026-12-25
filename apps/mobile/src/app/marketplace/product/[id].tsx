import { useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { createOrder } from '../../../api/orders'
import { getMarketplaceProduct } from '../../../api'
import { ApiError } from '../../../api/client'
import { useAsyncData } from '../../../hooks/use-async-data'
import { MarketplaceProductScreen } from '../../../screens'
import { useLanguage } from '../../../i18n'
import { goBack } from '../../../utils/navigation'

// M-2: one product of an approved shop.
export default function MarketplaceProductRoute() {
  const router = useRouter()
  const { t } = useLanguage()
  const [ordering, setOrdering] = useState(false)
  const [orderError, setOrderError] = useState<string>()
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
      ordering={ordering}
      orderError={orderError}
      onOrder={async () => {
        setOrdering(true)
        setOrderError(undefined)
        try {
          const order = await createOrder(String(id))
          router.push({ pathname: '/order/[id]', params: { id: order.id } })
        } catch (e) {
          setOrderError(e instanceof ApiError && e.code === 'price_not_available' ? t('mktPriceUnavailable') : t('ordCreateFailed'))
        } finally {
          setOrdering(false)
        }
      }}
      onOpenShop={(shopId) => router.push({ pathname: '/marketplace/shop/[id]', params: { id: shopId } })}
    />
  )
}
