import { Pressable, View } from 'react-native'
import { Badge, Button, Card, Icon, Screen, ScreenHeader, StatePanel, Text, UtilityActions, type IconName } from '../components'
import type { MarketplaceProduct } from '../api/marketplace'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { gramsText, moneyFromPiasters } from '../features/market/format'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type MarketplaceProductScreenProps = {
  status: ViewStatus
  product?: MarketplaceProduct
  error?: unknown
  onBack: () => void
  onRetry: () => void
  onOpenShop: (shopId: string) => void
}

const typeIcon: Record<MarketplaceProduct['piece_type'], IconName> = { coin: 'coin', bar: 'bar', jewelry: 'jewelry' }

// M-2: one product with its live price. The price comes from the API (gold value + the shop's effective premium), never stored.
// Buying online arrives with F-22, so the Order button is shown but locked.
export function MarketplaceProductScreen({ status, product, error, onBack, onRetry, onOpenShop }: MarketplaceProductScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()
  const header = <ScreenHeader title={t('mktProductTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  if (status === 'loading') return <Screen>{header}<StatePanel kind="loading" title={t('loading')} /></Screen>
  if (status === 'error') return <Screen>{header}<ErrorPanel error={error} onRetry={onRetry} /></Screen>
  if (status === 'empty' || !product) {
    return (
      <Screen>
        {header}
        <StatePanel kind="empty" icon="jewelry" title={t('mktProductNotFound')} actionLabel={t('back')} onAction={onBack} />
      </Screen>
    )
  }

  const typeLabel = { coin: t('coin'), bar: t('bar'), jewelry: t('jewelry') }
  const shop = product.shop

  return (
    <Screen>
      {header}
      <View style={{ gap: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: layout.touchTarget + spacing[2], height: layout.touchTarget + spacing[2], alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.cardRaised }}>
            <Icon name={typeIcon[product.piece_type]} size={26} color={colors.goldSoft} />
          </View>
          <View style={{ flex: 1, gap: spacing[1] }}>
            <Text variant="heading">{product.name}</Text>
            <Text variant="caption" tone="muted">
              {typeLabel[product.piece_type]} · {t('karatLabel', { karat: formatNumber(product.karat, language) })} · {gramsText(product.weight_g, t, language)}
            </Text>
          </View>
        </View>

        <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
          <Text variant="caption" tone="muted">
            {t('mktLivePrice')}
          </Text>
          <Text variant="title" tone={product.price_piasters === null ? 'muted' : 'gold'}>
            {product.price_piasters === null ? t('mktPriceUnavailable') : moneyFromPiasters(product.price_piasters, t, language)}
          </Text>
          <Text variant="caption" tone="muted">
            {t('mktPriceNote')}
          </Text>
        </Card>

        <Pressable accessibilityRole="button" accessibilityLabel={shop.name} onPress={() => onOpenShop(shop.id)}>
          <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
            <Text variant="caption" tone="muted">
              {t('mktShopInfo')}
            </Text>
            <Text variant="body" weight="semibold">
              {shop.name}
            </Text>
            <Text variant="label" tone="muted">
              {shop.address}
            </Text>
            <Text variant="label" tone="muted">
              {shop.phone}
            </Text>
            <Badge label={t(`mktLabel_${shop.comparison.label}`)} tone={shop.comparison.label === 'below' ? 'profit' : shop.comparison.label === 'above' ? 'loss' : 'gold'} />
          </Card>
        </Pressable>

        <Text variant="label" tone="muted">
          {t('mktPickupOnly')}
        </Text>
        <Button title={t('mktOrderSoon')} fullWidth disabled />
      </View>
    </Screen>
  )
}
