import { useRouter } from 'expo-router'
import { createMyOffer, endMyOffer, getMyOffers } from '../api/shop-offers'
import { shopPhotoPath } from '../features/photo/uploadShopPhoto'
import { useShop } from '../features/shop/ShopProvider'
import { useAsyncData } from '../hooks/use-async-data'
import { ShopOffersScreen } from '../screens/ShopOffersScreen'
import { goBack } from '../utils/navigation'

// M5. Money offers go to the API in whole piasters (like the premium); a percent offer stays a percent.
export default function ShopOffersRoute() {
  const router = useRouter()
  const { shop } = useShop()
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getMyOffers, [])
  const base = shop?.premium ?? null
  return (
    <ShopOffersScreen
      status={status === 'empty' ? 'ready' : status}
      offers={data ?? []}
      base={base}
      error={error}
      refreshing={refreshing}
      onBack={() => goBack(router)}
      onRefresh={refresh}
      onRetry={retry}
      onStart={async ({ title, value, days, photo }) => {
        const image_path = await shopPhotoPath(photo)
        await createMyOffer({
          title,
          premium_value: base?.type === 'percent' ? value : Math.round(value * 100),
          ends_at: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
          ...(image_path ? { image_path } : {}),
        })
        refresh()
      }}
      onEnd={async (id) => {
        await endMyOffer(id)
        refresh()
      }}
    />
  )
}
