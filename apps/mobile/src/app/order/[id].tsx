import { useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError } from '../../api/client'
import { cancelOrder, getMyOrders, payOrder } from '../../api/orders'
import { useAsyncData } from '../../hooks/use-async-data'
import { useLanguage } from '../../i18n'
import { OrderScreen } from '../../screens'
import { goBack } from '../../utils/navigation'

// F-22: one order. There is no "get one order" endpoint, so it is found in the customer's list.
export default function OrderRoute() {
  const router = useRouter()
  const { t } = useLanguage()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, status, error, retry, refresh } = useAsyncData(async () => (await getMyOrders()).find((o) => o.id === String(id)) ?? null, [id], (d) => d === null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string>()

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setNotice(undefined)
    try {
      await action()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'payment_declined') setNotice(t('ordDeclined'))
      else if (e instanceof ApiError && e.code === 'gone') setNotice(t('ordExpiredBody'))
      else setNotice(t('ordActionFailed'))
    } finally {
      setBusy(false)
      refresh()
    }
  }

  return (
    <OrderScreen
      status={status}
      order={data ?? undefined}
      error={error}
      notice={notice}
      busy={busy}
      onBack={() => goBack(router)}
      onRetry={retry}
      onPay={(simulate) => run(() => payOrder(String(id), simulate))}
      onCancel={() => run(() => cancelOrder(String(id)))}
      onOpenVault={() => router.push('/vault')}
    />
  )
}
