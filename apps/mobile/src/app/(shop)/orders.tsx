import { useState } from 'react'
import { getShopOrders, setShopOrderStatus } from '../../api/orders'
import { useAsyncData } from '../../hooks/use-async-data'
import { useRefreshOnFocus } from '../../hooks/use-refresh-on-focus'
import { OrdersScreen } from '../../screens'

// F-22: the shop's orders. The Backend allows only paid -> ready -> completed.
export default function OrdersRoute() {
  const { data, status, error, refreshing, refresh, retry } = useAsyncData(getShopOrders, [], (d) => d.length === 0)
  const [busyId, setBusyId] = useState<string | null>(null)
  useRefreshOnFocus(refresh)
  return (
    <OrdersScreen
      status={status === 'empty' ? 'ready' : status}
      orders={data ?? []}
      error={error}
      refreshing={refreshing}
      busyId={busyId}
      onRefresh={refresh}
      onRetry={retry}
      onStep={async (id, to) => {
        setBusyId(id)
        try {
          await setShopOrderStatus(id, to)
        } finally {
          setBusyId(null)
          refresh()
        }
      }}
    />
  )
}
