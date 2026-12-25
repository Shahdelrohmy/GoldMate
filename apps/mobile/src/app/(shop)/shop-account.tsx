import { useRouter } from 'expo-router'
import { getMyDashboard, setShopPremium } from '../../api'
import { useAuth } from '../../features/auth/AuthProvider'
import { ShareStorefront } from '../../features/shop/ShareStorefront'
import { useShop } from '../../features/shop/ShopProvider'
import { useAsyncData } from '../../hooks/use-async-data'
import { useRefreshOnFocus } from '../../hooks/use-refresh-on-focus'
import { MyShopScreen, PremiumForm } from '../../screens'

// "My shop" tab (S7, M1) with the premium form (F-19, S4, M2). The route name stays shop-account.
// Shop details are read-only here (an approved shop cannot be edited, the API answers 409).
export default function ShopAccountRoute() {
  const router = useRouter()
  const { ownerKey } = useAuth()
  const { shop, setShop } = useShop()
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
      onOpenOffers={shop?.status === 'approved' ? () => router.push('/shop-offers') : undefined}
      onOpenReviews={shop?.status === 'approved' ? () => router.push('/shop-reviews') : undefined}
      shareSection={shop?.status === 'approved' && shop.id ? <ShareStorefront shopId={shop.id} /> : null}
      premiumSection={
        shop?.status === 'approved' ? <PremiumForm current={shop.premium} onSave={async (premium) => setShop(await setShopPremium(ownerKey, premium))} /> : null
      }
    />
  )
}
