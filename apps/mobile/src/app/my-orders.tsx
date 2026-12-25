import { useRouter } from 'expo-router'
import { getMyOrders } from '../api/orders'
import { useAsyncData } from '../hooks/use-async-data'
import { useRefreshOnFocus } from '../hooks/use-refresh-on-focus'
import { MyOrdersScreen } from '../screens'
import { goBack } from '../utils/navigation'

export default function MyOrdersRoute() {
  const router = useRouter()
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getMyOrders, [], (d) => d.length === 0)
  useRefreshOnFocus(refresh)
  return (
    <MyOrdersScreen
      status={status}
      orders={data ?? []}
      error={error}
      refreshing={refreshing}
      onBack={() => goBack(router)}
      onRefresh={refresh}
      onRetry={retry}
      onOpen={(id) => router.push({ pathname: '/order/[id]', params: { id } })}
    />
  )
}
