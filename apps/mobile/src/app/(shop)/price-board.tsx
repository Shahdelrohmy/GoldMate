import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { getLatestPrices, getPriceBoard } from '../../api'
import { ApiError } from '../../api/client'
import { errorReason } from '../../api/error-reason'
import { useAuth } from '../../features/auth/AuthProvider'
import { useAsyncData } from '../../hooks/use-async-data'
import { useLanguage } from '../../i18n'
import { PriceBoardScreen } from '../../screens/PriceBoardScreen'

export default function PriceBoardRoute() {
  const router = useRouter()
  const { language } = useLanguage()
  const { ownerKey } = useAuth()
  const [range, setRange] = useState<'1W' | '1M' | '3M' | '1Y'>('1M')
  // The same gold price trend the customer sees. If it fails the board still works, only the chart card is hidden.
  const trend = useAsyncData(() => getLatestPrices(language, range).catch(() => undefined), [language, range])
  const { data, status, error, refreshing, retry, refresh } = useAsyncData(() => getPriceBoard(ownerKey, language === 'ar' ? 'ar-EG' : 'en-US'), [ownerKey, language])
  // The premium is edited in another tab: reload quietly when this tab comes back. The first focus is skipped (loaded on mount).
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false
        return
      }
      refresh()
    }, []), // eslint-disable-line react-hooks/exhaustive-deps
  )
  const premiumMissing = status === 'error' && error instanceof ApiError && error.code === 'premium_not_set'
  const reason = status === 'error' && !premiumMissing ? errorReason(error) : undefined
  return (
    <PriceBoardScreen
      status={status}
      data={data}
      premiumMissing={premiumMissing}
      errorKey={reason?.key}
      errorCode={reason?.code}
      refreshing={refreshing}
      onRefresh={() => {
        refresh()
        trend.refresh()
      }}
      onRetry={() => {
        retry()
        trend.retry()
      }}
      trend={trend.data}
      range={range}
      onRangeChange={setRange}
      onSetPremium={() => router.navigate('/shop-account')}
    />
  )
}
