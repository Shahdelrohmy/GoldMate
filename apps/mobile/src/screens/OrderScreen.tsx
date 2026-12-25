import { useEffect, useState } from 'react'
import { View } from 'react-native'
import type { Order } from '../api/orders'
import { Badge, Button, Card, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { gramsText, moneyFromPiasters } from '../features/market/format'
import { orderStatusTone } from '../features/market/orderStatus'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type OrderScreenProps = {
  status: ViewStatus
  order?: Order
  error?: unknown
  /** A short message from the last action (for example "card declined"). */
  notice?: string
  busy: boolean
  onBack: () => void
  onRetry: () => void
  onPay: (simulate: 'success' | 'declined') => void
  onCancel: () => void
  onOpenVault: () => void
}

function useSecondsLeft(iso: string | undefined): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return iso ? Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000)) : 0
}

// One order: the locked price, the countdown, and the sandbox payment. NO real money moves here.
// The countdown is for display only: the Backend decides when the lock really ended.
export function OrderScreen({ status, order, error, notice, busy, onBack, onRetry, onPay, onCancel, onOpenVault }: OrderScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  const left = useSecondsLeft(order?.lock_expires_at)
  const header = <ScreenHeader title={t('ordTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  if (status === 'loading') return <Screen>{header}<StatePanel kind="loading" title={t('loading')} /></Screen>
  if (status === 'error') return <Screen>{header}<ErrorPanel error={error} onRetry={onRetry} /></Screen>
  if (!order) return <Screen>{header}<StatePanel kind="empty" icon="vault" title={t('ordNotFound')} actionLabel={t('back')} onAction={onBack} /></Screen>

  const typeLabel = { coin: t('coin'), bar: t('bar'), jewelry: t('jewelry') }
  const waiting = order.status === 'awaiting_payment' && left > 0
  const mm = formatNumber(Math.floor(left / 60), language)
  const ss = formatNumber(left % 60, language).padStart(language === 'ar' ? 1 : 2, '0')

  return (
    <Screen>
      {header}
      <View style={{ gap: spacing[4] }}>
        <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
            <Text variant="heading" style={{ flex: 1 }}>{order.product_name}</Text>
            <Badge label={t(`ordStatus_${order.status}`)} tone={orderStatusTone(order.status)} />
          </View>
          <Text variant="caption" tone="muted">
            {typeLabel[order.piece_type]} · {t('karatLabel', { karat: formatNumber(order.karat, language) })} · {gramsText(order.weight_g, t, language)}
          </Text>
          <Text variant="label" tone="muted">{order.shop.name}</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: spacing[2] }}>{t('ordLockedPrice')}</Text>
          <Text variant="title" tone="gold">{moneyFromPiasters(order.price_piasters, t, language)}</Text>
          {waiting ? <Text variant="label" tone="warning">{t('ordLockLeft', { time: `${mm}:${ss}` })}</Text> : null}
        </Card>

        <Text variant="label" tone="muted">{t('ordSandboxNote')}</Text>
        <Text variant="label" tone="muted">{t('mktPickupOnly')}</Text>
        {notice ? <Text variant="label" tone="loss">{notice}</Text> : null}

        {waiting ? (
          <View style={{ gap: spacing[2] }}>
            <Button title={t('ordPayTest')} fullWidth loading={busy} disabled={busy} onPress={() => onPay('success')} />
            <Button title={t('ordPayDeclined')} variant="outline" fullWidth disabled={busy} onPress={() => onPay('declined')} />
            <Button title={t('ordCancel')} variant="danger" fullWidth disabled={busy} onPress={onCancel} />
          </View>
        ) : null}
        {order.status === 'expired' || (order.status === 'awaiting_payment' && left === 0) ? (
          <Text variant="label" tone="loss">{t('ordExpiredBody')}</Text>
        ) : null}
        {order.status === 'paid' || order.status === 'ready' || order.status === 'completed' ? (
          <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
            <Text variant="heading">{t('ordPaidTitle')}</Text>
            <Text variant="label" tone="muted">{t('ordPaidBody')}</Text>
            <Button title={t('ordOpenVault')} variant="outline" fullWidth onPress={onOpenVault} />
          </Card>
        ) : null}
      </View>
    </Screen>
  )
}
