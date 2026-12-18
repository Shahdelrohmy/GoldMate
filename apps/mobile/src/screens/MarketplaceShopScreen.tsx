import { Linking, Pressable, View } from 'react-native'
import { Badge, Button, Card, Icon, Screen, ScreenHeader, StatePanel, Text, UtilityActions, type IconName } from '../components'
import type { MarketplaceShopDetail, ShopProduct } from '../api/marketplace'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { gramsText, moneyFromPiasters, premiumText, shortDate, stars } from '../features/market/format'
import { ReviewsSection } from '../features/market/ReviewsSection'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type MarketplaceShopScreenProps = {
  status: ViewStatus
  shop?: MarketplaceShopDetail
  products: ShopProduct[]
  productsStatus: ViewStatus
  error?: unknown
  onBack: () => void
  onRetry: () => void
  onOpenProduct: (id: string) => void
  onScan: () => void
}

const typeIcon: Record<ShopProduct['piece_type'], IconName> = { coin: 'coin', bar: 'bar', jewelry: 'jewelry' }

// M-1: one approved shop for the customer: premium label, price board, products and reviews. Public fields only.
export function MarketplaceShopScreen({ status, shop, products, productsStatus, error, onBack, onRetry, onOpenProduct, onScan }: MarketplaceShopScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()
  const header = <ScreenHeader title={shop?.name ?? t('mktShopInfo')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  if (status === 'loading') return <Screen>{header}<StatePanel kind="loading" title={t('loading')} /></Screen>
  if (status === 'error') return <Screen>{header}<ErrorPanel error={error} onRetry={onRetry} /></Screen>
  if (status === 'empty' || !shop) {
    return (
      <Screen>
        {header}
        <StatePanel kind="empty" icon="vault" title={t('mktShopNotFound')} body={t('mktShopNotFoundBody')} actionLabel={t('back')} onAction={onBack} />
      </Screen>
    )
  }

  const typeLabel = { coin: t('coin'), bar: t('bar'), jewelry: t('jewelry') }
  const label = shop.comparison.label
  const labelTone = label === 'below' ? 'profit' : label === 'above' ? 'loss' : 'gold'
  const hasLocation = shop.latitude !== null && shop.longitude !== null
  const openMaps = () => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${shop.latitude},${shop.longitude}`).catch(() => {})

  return (
    <Screen>
      {header}
      <View style={{ gap: spacing[6] }}>
        <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
            <Badge label={t(`mktLabel_${label}`)} tone={labelTone} />
            {shop.is_strong_deal ? <Badge label={t('mktStrongDeal')} tone="profit" /> : null}
          </View>
          {label !== 'not_enough_data' ? (
            <Text variant="caption" tone="muted">
              {t('mktBasedOn', { count: formatNumber(shop.comparison.based_on_shops, language) })}
            </Text>
          ) : null}
          <Text variant="label">{premiumText(shop.premium, t, language)}</Text>
          {shop.rating !== null ? (
            <Text variant="label" tone="gold">
              {stars(shop.rating)} {formatNumber(shop.rating, language, 1)} · {t('dashReviewsCount', { count: formatNumber(shop.reviews_count, language) })}
            </Text>
          ) : null}
          <Text variant="label" tone="muted">
            {shop.address}
          </Text>
          <Text variant="label" tone="muted">
            {shop.phone}
          </Text>
          {shop.distance_km !== null ? (
            <Text variant="caption" tone="muted">
              {t('mktDistance', { value: formatNumber(shop.distance_km, language, 1) })}
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {t('mktPickupOnly')}
          </Text>
          {hasLocation ? <Button title={t('mktOpenMaps')} variant="outline" fullWidth onPress={openMaps} /> : null}
        </Card>

        {shop.active_offer ? (
          <Card flat style={{ padding: spacing[4], gap: spacing[1], borderColor: colors.gold }}>
            <Text variant="label" tone="gold">
              {t('mktOffer', { title: shop.active_offer.title })}
            </Text>
            <Text variant="caption" tone="muted">
              {t('mktOfferEnds', { date: shortDate(shop.active_offer.ends_at, language) })}
            </Text>
          </Card>
        ) : null}

        <View style={{ gap: spacing[3] }}>
          <Text variant="heading">{t('mktPriceBoard')}</Text>
          {shop.price_board ? (
            <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
              {(['24', '21', '18'] as const).map((k) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text variant="label">{t('karatLabel', { karat: formatNumber(Number(k), language) })}</Text>
                  <Text variant="label" tone="gold">
                    {t('moneyPerGram', { value: formatNumber(shop.price_board!.shop_gram_price_piasters[k] / 100, language, 2) })}
                  </Text>
                </View>
              ))}
              <Text variant="caption" tone="muted">
                {t('mktPriceBoardNote')}
              </Text>
            </Card>
          ) : (
            <Text variant="label" tone="muted">
              {t('mktPriceUnavailable')}
            </Text>
          )}
        </View>

        <View style={{ gap: spacing[3] }}>
          <Text variant="heading">{t('mktProducts')}</Text>
          {productsStatus === 'loading' ? (
            <StatePanel kind="loading" title={t('loading')} />
          ) : productsStatus === 'error' ? (
            <StatePanel kind="error" title={t('errorTitle')} actionLabel={t('retry')} onAction={onRetry} />
          ) : products.length === 0 ? (
            <Text variant="label" tone="muted">
              {t('mktNoProducts')}
            </Text>
          ) : (
            products.map((product) => (
              <Pressable key={product.id} accessibilityRole="button" accessibilityLabel={product.name} onPress={() => onOpenProduct(product.id)}>
                <Card flat style={{ padding: spacing[4], flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                  <View
                    style={{ width: layout.touchTarget, height: layout.touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.cardRaised }}
                  >
                    <Icon name={typeIcon[product.piece_type]} size={24} color={colors.goldSoft} />
                  </View>
                  <View style={{ flex: 1, gap: spacing[1] }}>
                    <Text variant="body" weight="semibold">
                      {product.name}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {typeLabel[product.piece_type]} · {t('karatLabel', { karat: formatNumber(product.karat, language) })} · {gramsText(product.weight_g, t, language)}
                    </Text>
                  </View>
                  <Text variant="label" tone={product.price_piasters === null ? 'muted' : 'gold'}>
                    {product.price_piasters === null ? t('productPriceNotSet') : moneyFromPiasters(product.price_piasters, t, language)}
                  </Text>
                </Card>
              </Pressable>
            ))
          )}
        </View>

        <ReviewsSection shopId={shop.id} shopName={shop.name} onScan={onScan} />
      </View>
    </Screen>
  )
}
