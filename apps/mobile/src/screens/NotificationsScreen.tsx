import { View } from 'react-native'
import type { AppNotification } from '../api/notifications'
import { Badge, Button, Card, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { moneyFromPiasters, shortDate } from '../features/market/format'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type NotificationsScreenProps = {
  status: ViewStatus
  items: AppNotification[]
  unread: number
  error?: unknown
  refreshing: boolean
  onBack: () => void
  onRefresh: () => void
  onRetry: () => void
  onReadAll: () => void
}

const num = (v: unknown) => (typeof v === 'number' ? v : 0)

// AI-02: the inbox. The Backend sends numbers; this screen writes the sentence. It never predicts a price or advises to buy or sell.
export function NotificationsScreen({ status, items, unread, error, refreshing, onBack, onRefresh, onRetry, onReadAll }: NotificationsScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()

  const body = (n: AppNotification): string => {
    const d = n.data
    if (n.kind === 'price_spike' || n.kind === 'price_drop') {
      const impact = num(d['impact_piasters'])
      return t(n.kind === 'price_spike' ? 'ntfSpikeBody' : 'ntfDropBody', {
        pct: formatNumber(Math.abs(num(d['change_pct'])), language, 2),
        price: moneyFromPiasters(num(d['gram_24k_piasters']), t, language),
        impact: moneyFromPiasters(Math.abs(impact), t, language),
        direction: t(impact >= 0 ? 'ntfImpactUp' : 'ntfImpactDown'),
      })
    }
    if (n.kind === 'order_update') {
      return t('ntfOrderBody', { product: String(d['product_name'] ?? ''), shop: String(d['shop_name'] ?? ''), status: t(`ordStatus_${String(d['status'] ?? 'paid')}`) })
    }
    return t('ntfGenericBody')
  }

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <ScreenHeader title={t('ntfTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      {status === 'loading' ? <StatePanel kind="loading" title={t('loading')} /> : null}
      {status === 'error' ? <ErrorPanel error={error} onRetry={onRetry} /> : null}
      {status === 'empty' ? <StatePanel kind="empty" icon="info" title={t('ntfEmptyTitle')} body={t('ntfEmptyBody')} /> : null}
      {status === 'ready' ? (
        <View style={{ gap: spacing[3] }}>
          {unread > 0 ? <Button title={t('ntfReadAll')} variant="outline" fullWidth onPress={onReadAll} /> : null}
          {items.map((n) => (
            <Card key={n.id} flat style={{ padding: spacing[4], gap: spacing[1] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
                <Text variant="body" weight={n.read ? 'regular' : 'semibold'} style={{ flex: 1 }}>{t(`ntfKind_${n.kind}`)}</Text>
                {!n.read ? <Badge label={t('ntfNew')} tone="gold" /> : null}
              </View>
              <Text variant="label">{body(n)}</Text>
              {n.kind === 'price_spike' || n.kind === 'price_drop' ? <Text variant="caption" tone="muted">{t('ntfNotAdvice')}</Text> : null}
              <Text variant="caption" tone="muted">{shortDate(n.created_at, language)}</Text>
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  )
}
