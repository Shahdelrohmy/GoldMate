import { Pressable, View } from 'react-native'
import { Badge, Button, Card, Icon, ProductImage, Screen, ScreenHeader, StatePanel, Text, UtilityActions, type IconName } from '../components'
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
  /** F-22: creates the order (the price is locked) and opens it. */
  onOrder: () => void
  ordering: boolean
  orderError?: string
}

const typeIcon: Record<MarketplaceProduct['piece_type'], IconName> = { coin: 'coin', bar: 'bar', jewelry: 'jewelry' }

// M-2: one product with its live price. The price comes from the API (gold value + the shop's effective premium), never stored.
// F-22: Order locks the price for a few minutes, then the customer pays with the sandbox gateway (no real money).
export function MarketplaceProductScreen({ status, product, error, onBack, onRetry, onOpenShop, onOrder, ordering, orderError }: MarketplaceProductScreenProps) {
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
        {product.image_url ? <ProductImage uri={product.image_url} fill height={240} label={product.name} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <ProductImage uri={product.image_url} fallback={typeIcon[product.piece_type]} size={layout.touchTarget + spacing[2]} label={product.name} />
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
        {orderError ? <Text variant="label" tone="loss">{orderError}</Text> : null}
        <Button title={t('mktOrderNow')} fullWidth loading={ordering} disabled={ordering || product.price_piasters === null} onPress={onOrder} />
      </View>
    </Screen>
  )
}
