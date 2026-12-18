import { useRouter } from 'expo-router'
import { getMyProducts } from '../../api'
import { useAsyncData } from '../../hooks/use-async-data'
import { useRefreshOnFocus } from '../../hooks/use-refresh-on-focus'
import { CatalogScreen } from '../../screens'

export default function CatalogRoute() {
  const router = useRouter()
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getMyProducts, [], (d) => d.length === 0)
  // Coming back from the product form: show the new list without a flicker.
  useRefreshOnFocus(refresh)
  return (
    <CatalogScreen
      status={status}
      products={data ?? []}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onRetry={retry}
      onAdd={() => router.push('/product-form')}
      onOpen={(id) => router.push({ pathname: '/product-form', params: { id } })}
    />
  )
}
