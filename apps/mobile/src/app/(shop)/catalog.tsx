import { useRouter } from 'expo-router'
import { getMyProducts } from '../../api'
import { getMyOffers } from '../../api/shop-offers'
import { useAsyncData } from '../../hooks/use-async-data'
import { useRefreshOnFocus } from '../../hooks/use-refresh-on-focus'
import { CatalogScreen } from '../../screens'

export default function CatalogRoute() {
  const router = useRouter()
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getMyProducts, [], (d) => d.length === 0)
  // Only the number of running offers is needed here; a failure just shows "no offers" (the offers screen shows the real error).
  const offers = useAsyncData(() => getMyOffers().catch(() => []), [])
  // Coming back from the product form or the offers screen: show the new lists without a flicker.
  useRefreshOnFocus(() => {
    refresh()
    offers.refresh()
  })
  return (
    <CatalogScreen
      status={status}
      products={data ?? []}
      error={error}
      refreshing={refreshing}
      onRefresh={() => {
        refresh()
        offers.refresh()
      }}
      onRetry={retry}
      onAdd={() => router.push('/product-form')}
      onOpen={(id) => router.push({ pathname: '/product-form', params: { id } })}
      onOpenOffers={() => router.push('/shop-offers')}
      offersCount={(offers.data ?? []).filter((o) => o.active).length}
    />
  )
}
