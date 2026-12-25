import { Pressable, View } from 'react-native'
import type { Order } from '../api/orders'
import { Badge, Card, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { moneyFromPiasters, shortDate } from '../features/market/format'
import { orderStatusTone } from '../features/market/orderStatus'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'

type MyOrdersScreenProps = {
  status: ViewStatus
  orders: Order[]
  error?: unknown
  refreshing: boolean
  onBack: () => void
  onRefresh: () => void
  onRetry: () => void
  onOpen: (id: string) => void
}

// The customer's own orders, newest first.
export function MyOrdersScreen({ status, orders, error, refreshing, onBack, onRefresh, onRetry, onOpen }: MyOrdersScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <ScreenHeader title={t('ordMyTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      {status === 'loading' ? <StatePanel kind="loading" title={t('loading')} /> : null}
      {status === 'error' ? <ErrorPanel error={error} onRetry={onRetry} /> : null}
      {status === 'empty' ? <StatePanel kind="empty" icon="vault" title={t('ordMyEmptyTitle')} body={t('ordMyEmptyBody')} /> : null}
      {status === 'ready' ? (
        <View style={{ gap: spacing[3] }}>
          {orders.map((o) => (
            <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={o.product_name} onPress={() => onOpen(o.id)}>
              <Card flat style={{ padding: spacing[4], gap: spacing[1] }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
                  <Text variant="body" weight="semibold" style={{ flex: 1 }}>{o.product_name}</Text>
                  <Badge label={t(`ordStatus_${o.status}`)} tone={orderStatusTone(o.status)} />
                </View>
                <Text variant="label" tone="muted">{o.shop.name} · {shortDate(o.created_at, language)}</Text>
                <Text variant="label" tone="gold">{moneyFromPiasters(o.price_piasters, t, language)}</Text>
              </Card>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Screen>
  )
}
