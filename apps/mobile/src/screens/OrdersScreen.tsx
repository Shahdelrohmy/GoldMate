import { useState } from 'react'
import { View } from 'react-native'
import type { ShopOrder } from '../api/orders'
import { Badge, Button, Card, OptionChips, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { gramsText, moneyFromPiasters, shortDate } from '../features/market/format'
import { orderStatusTone } from '../features/market/orderStatus'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type Filter = 'paid' | 'ready' | 'completed' | 'all'

type OrdersScreenProps = {
  status: ViewStatus
  orders: ShopOrder[]
  error?: unknown
  refreshing: boolean
  busyId: string | null
  onRefresh: () => void
  onRetry: () => void
  onStep: (id: string, to: 'ready' | 'completed') => void
}

// F-22: the shop's Orders tab. A paid order is prepared (ready) and then handed over (completed). Pickup only.
// A guest from the shop's web page shows name and phone here, and only here.
export function OrdersScreen({ status, orders, error, refreshing, busyId, onRefresh, onRetry, onStep }: OrdersScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  const [filter, setFilter] = useState<Filter>('paid')
  const options = (['paid', 'ready', 'completed', 'all'] as const).map((f) => ({ id: f, label: t(`ordFilter_${f}`) }))
  const shown = orders.filter((o) => (filter === 'all' ? true : o.status === filter))

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <ScreenHeader title={t('shopTabOrders')} actions={<UtilityActions />} />
      <View style={{ marginBottom: spacing[4] }}>
        <OptionChips options={options} value={filter} onChange={setFilter} />
      </View>
      {status === 'loading' ? <StatePanel kind="loading" title={t('loading')} /> : null}
      {status === 'error' ? <ErrorPanel error={error} onRetry={onRetry} /> : null}
      {status !== 'loading' && status !== 'error' && shown.length === 0 ? (
        <StatePanel kind="empty" icon="vault" title={t('ordersEmptyTitle')} body={t('ordersEmptyBody')} />
      ) : null}
      <View style={{ gap: spacing[3] }}>
        {shown.map((o) => (
          <Card key={o.id} flat style={{ padding: spacing[4], gap: spacing[1] }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
              <Text variant="body" weight="semibold" style={{ flex: 1 }}>{o.product_name}</Text>
              <Badge label={t(`ordStatus_${o.status}`)} tone={orderStatusTone(o.status)} />
            </View>
            <Text variant="caption" tone="muted">
              {t('karatLabel', { karat: formatNumber(o.karat, language) })} · {gramsText(o.weight_g, t, language)} · {shortDate(o.created_at, language)}
            </Text>
            <Text variant="label" tone="gold">{moneyFromPiasters(o.price_piasters, t, language)}</Text>
            <Text variant="label" tone="muted">
              {o.customer.type === 'guest' ? t('ordGuest', { name: o.customer.name ?? '', phone: o.customer.phone ?? '' }) : t('ordAppCustomer')}
            </Text>
            {o.status === 'paid' ? (
              <Button title={t('ordMarkReady')} fullWidth loading={busyId === o.id} disabled={busyId !== null} onPress={() => onStep(o.id, 'ready')} style={{ marginTop: spacing[2] }} />
            ) : null}
            {o.status === 'ready' ? (
              <Button title={t('ordMarkCompleted')} fullWidth loading={busyId === o.id} disabled={busyId !== null} onPress={() => onStep(o.id, 'completed')} style={{ marginTop: spacing[2] }} />
            ) : null}
          </Card>
        ))}
      </View>
    </Screen>
  )
}
