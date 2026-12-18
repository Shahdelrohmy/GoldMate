import { View } from 'react-native'
import { Card, Button, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { PriceBoard, ViewStatus } from '../types'
import { formatNumber } from '../utils/format'
import { usePremiumLabel } from './PremiumForm'

type PriceBoardScreenProps = {
  status: ViewStatus
  data?: PriceBoard
  /** Translation key + code from api/error-reason.ts when loading failed. */
  errorKey?: string
  errorCode?: string
  /** The API says the premium is not set yet (409 premium_not_set). */
  premiumMissing?: boolean
  refreshing?: boolean
  onRefresh?: () => void
  onRetry?: () => void
  onSetPremium: () => void
}

/** The shop's own live prices: market price per karat and the shop price with its premium (F-19). */
export function PriceBoardScreen({ status, data, errorKey, errorCode, premiumMissing, refreshing, onRefresh, onRetry, onSetPremium }: PriceBoardScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  const premiumLabel = usePremiumLabel()
  const ready = status === 'ready' && data

  const content = () => {
    if (premiumMissing) {
      return <StatePanel kind="empty" icon="prices" title={t('priceBoardNoPremiumTitle')} body={t('priceBoardNoPremiumBody')} actionLabel={t('priceBoardSetPremium')} onAction={onSetPremium} />
    }
    if (status === 'loading') return <StatePanel kind="loading" title={t('loading')} />
    if (status === 'error') {
      return (
        <StatePanel
          kind="error"
          title={t('errorTitle')}
          body={`${errorKey ? t(errorKey) : t('errorBody')}${errorCode ? ` (${errorCode})` : ''}`}
          actionLabel={t('retry')}
          onAction={onRetry}
        />
      )
    }
    if (!ready) return <StatePanel kind="empty" icon="prices" title={t('noPricesTitle')} body={t('noEstimatesBody')} />
    return (
      <View style={{ gap: spacing[3] }}>
        <Text variant="label" tone="muted">
          {t('priceBoardPremiumLine', { premium: premiumLabel(data.premium) })}
        </Text>
        {data.rows.map((row) => (
          <Card key={row.karat} flat style={{ padding: spacing[4], gap: spacing[2] }}>
            <Text variant="heading">
              {t('karat')} {formatNumber(row.karat, language)}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3] }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="caption" tone="muted">
                  {t('priceBoardMarket')}
                </Text>
                <Text variant="body">{formatNumber(row.marketPerGram, language, 2)}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="caption" tone="muted">
                  {t('priceBoardYours')}
                </Text>
                <Text variant="heading" tone="gold">
                  {formatNumber(row.shopPerGram, language, 2)}
                </Text>
              </View>
            </View>
            <Text variant="caption" tone="muted">
              {t('perGram')}
            </Text>
          </Card>
        ))}
        {data.premium.type === 'per_piece' ? (
          <Text variant="caption" tone="muted">
            {t('priceBoardPerPieceNote')}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted">
          {t('priceBoardEstimate')}
        </Text>
        <Button title={t('priceBoardSetPremium')} variant="outline" fullWidth onPress={onSetPremium} />
      </View>
    )
  }

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <ScreenHeader title={t('priceBoardTitle')} subtitle={ready ? t('priceBoardSubtitle', { time: data.updatedAt }) : undefined} actions={<UtilityActions />} />
      {content()}
    </Screen>
  )
}
