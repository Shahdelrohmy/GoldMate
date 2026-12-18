import { useRouter } from 'expo-router'
import { getMyDashboard } from '../../api'
import { useShop } from '../../features/shop/ShopProvider'
import { useAsyncData } from '../../hooks/use-async-data'
import { useRefreshOnFocus } from '../../hooks/use-refresh-on-focus'
import { MyShopScreen } from '../../screens'

// "My shop" tab (S7). The route name stays shop-account; only the tab title changed.
export default function ShopAccountRoute() {
  const router = useRouter()
  const { shop } = useShop()
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getMyDashboard, [])
  useRefreshOnFocus(refresh)
  return (
    <MyShopScreen
      shop={shop}
      status={status}
      dashboard={data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onRetry={retry}
      onOpenCatalog={() => router.push('/catalog')}
      onOpenShopDetails={() => router.push('/shop')}
      onOpenSettings={() => router.push('/account-settings')}
    />
  )
}
