import { useRouter } from 'expo-router'
import { MOCK_SHOPS, saveMyShop, simulateShopReview } from '../api'
import { useAuth } from '../features/auth/AuthProvider'
import { pickPhoto } from '../features/photo/pickPhoto'
import { useShop } from '../features/shop/ShopProvider'
import { useLanguage } from '../i18n'
import { ShopScreen } from '../screens/ShopScreen'

export default function ShopRoute() {
  const router = useRouter()
  const { t } = useLanguage()
  const { ownerKey } = useAuth()
  const { status, shop, reload, setShop } = useShop()

  return (
    <ShopScreen
      status={status}
      shop={shop}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onReload={reload}
      onOpenShop={() => router.replace('/price-board')}
      onPickLicense={() => pickPhoto(t, t('licenseUpload'))}
      onSubmit={async (input) => setShop(await saveMyShop(ownerKey, input, shop))}
      onSimulate={
        __DEV__ && MOCK_SHOPS
          ? async (next) => {
              await simulateShopReview(ownerKey, next, next === 'rejected' ? t('shopSampleReason') : null)
              await reload()
            }
          : undefined
      }
    />
  )
}
