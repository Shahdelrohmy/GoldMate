import { Pressable, ScrollView, View } from 'react-native'
import { Badge, Card, ProductImage, Screen, ScreenHeader, StatePanel, Text, UtilityActions, OptionChips, type IconName } from '../components'
import type { MarketplaceOffer, MarketplaceProductCard } from '../api/marketplace'
import type { ProductSort } from '../api/marketplace-list'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { gramsText, moneyFromPiasters, shortDate, stars } from '../features/market/format'
import { MarketplaceTopBar, type MarketSegment } from '../features/market/MarketplaceTopBar'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type Props = {
  segment: 'products' | 'offers'
  onSegmentChange: (segment: MarketSegment) => void
  query: string
  onQueryChange: (text: string) => void
  searching: boolean
  sort: ProductSort
  onSortChange: (sort: ProductSort) => void
  products: MarketplaceProductCard[]
  productsStatus: ViewStatus
  productsError?: unknown
  bestSellers: MarketplaceProductCard[]
  offers: MarketplaceOffer[]
  offersStatus: ViewStatus
  offersError?: unknown
  refreshing: boolean
  onRefresh: () => void
  onRetry: () => void
  onOpenProduct: (product: MarketplaceProductCard) => void
  onOpenShop: (shopId: string) => void
}

const typeIcon: Record<MarketplaceProductCard['piece_type'], IconName> = { coin: 'coin', bar: 'bar', jewelry: 'jewelry' }
const gridSorts: ProductSort[] = ['newest', 'best_selling', 'price_asc', 'price_desc']

// MVP: the customer's Marketplace is a store front: products with photos, best sellers, current offers, and search.
export function MarketplaceProductsScreen(p: Props) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()

  const productCard = (product: MarketplaceProductCard, width: number | `${number}%`) => (
    <Pressable key={product.id} accessibilityRole="button" accessibilityLabel={product.name} onPress={() => p.onOpenProduct(product)} style={{ width }}>
      <Card flat style={{ overflow: 'hidden' }}>
        <ProductImage uri={product.image_url} fallback={typeIcon[product.piece_type]} fill height={120} label={product.name} />
        <View style={{ padding: spacing[3], gap: spacing[1] }}>
          <Text variant="label" weight="semibold" numberOfLines={2}>
            {product.name}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {t('karatLabel', { karat: formatNumber(product.karat, language) })} · {gramsText(product.weight_g, t, language)}
          </Text>
          <Text variant="label" tone={product.price_piasters === null ? 'muted' : 'gold'}>
            {product.price_piasters === null ? t('productPriceNotSet') : moneyFromPiasters(product.price_piasters, t, language)}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {product.shop.name}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] }}>
            {product.shop.has_offer ? <Badge label={t('mktOfferBadge')} tone="profit" /> : null}
            {product.sales_count > 0 ? <Badge label={t('mktSold', { count: formatNumber(product.sales_count, language) })} tone="gold" /> : null}
          </View>
        </View>
      </Card>
    </Pressable>
  )

  const offerCard = (offer: MarketplaceOffer, width?: number) => (
    <Pressable key={offer.id} accessibilityRole="button" accessibilityLabel={offer.title} onPress={() => p.onOpenShop(offer.shop.id)} style={width ? { width } : undefined}>
      <Card flat style={{ overflow: 'hidden' }}>
        <ProductImage uri={offer.image_url} fallback="shop" fill height={width ? 110 : 150} label={offer.title} />
        <View style={{ padding: spacing[3], gap: spacing[1] }}>
          <Text variant="label" weight="semibold" numberOfLines={2}>
            {offer.title}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {offer.shop.name}
            {offer.shop.rating !== null ? ` · ${stars(offer.shop.rating)}` : ''}
          </Text>
          {offer.discount_value !== null && offer.discount_value > 0 ? (
            <Badge
              label={t('mktOfferSaves', {
                value: formatNumber(offer.premium_type === 'percent' ? offer.discount_value : offer.discount_value / 100, language, 2),
                unit: offer.premium_type === 'percent' ? '%' : t('egp'),
              })}
              tone="profit"
            />
          ) : null}
          <Text variant="caption" tone="muted">
            {t('mktOfferEnds', { date: shortDate(offer.ends_at, language) })}
          </Text>
        </View>
      </Card>
    </Pressable>
  )

  const section = (title: string, body: React.ReactNode) => (
    <View style={{ gap: spacing[3] }}>
      <Text variant="heading">{title}</Text>
      {body}
    </View>
  )
  const row = (items: React.ReactNode) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing[3] }}>
      {items}
    </ScrollView>
  )

  const productsView = () => {
    if (p.productsStatus === 'loading') return <StatePanel kind="loading" title={t('loading')} />
    if (p.productsStatus === 'error') return <ErrorPanel error={p.productsError} onRetry={p.onRetry} />
    const home = !p.searching
    const running = p.offers.slice(0, 6)
    return (
      <View style={{ gap: spacing[6] }}>
        {home && p.bestSellers.length > 0 ? section(t('mktBestSellers'), row(p.bestSellers.map((x) => productCard(x, 170)))) : null}
        {home && running.length > 0 ? section(t('mktOffersNow'), row(running.map((o) => offerCard(o, 220)))) : null}
        {section(
          p.searching ? t('mktResults') : t('mktAllProducts'),
          <View style={{ gap: spacing[3] }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <OptionChips
                variant="compact"
                value={p.sort}
                onChange={p.onSortChange}
                options={gridSorts.map((id) => ({ id, label: t(`mktPSort_${id}`) }))}
              />
            </ScrollView>
            {p.products.length === 0 ? (
              <StatePanel kind="empty" icon="jewelry" title={t(p.searching ? 'mktNoResultsTitle' : 'mktNoProductsTitle')} body={t(p.searching ? 'mktNoResultsBody' : 'mktNoProductsBody')} />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>{p.products.map((x) => productCard(x, '48%'))}</View>
            )}
          </View>,
        )}
      </View>
    )
  }

  const offersView = () => {
    if (p.offersStatus === 'loading') return <StatePanel kind="loading" title={t('loading')} />
    if (p.offersStatus === 'error') return <ErrorPanel error={p.offersError} onRetry={p.onRetry} />
    const needle = p.query.trim().toLocaleLowerCase()
    const shown = needle ? p.offers.filter((o) => `${o.title} ${o.shop.name}`.toLocaleLowerCase().includes(needle)) : p.offers
    if (shown.length === 0) return <StatePanel kind="empty" icon="shop" title={t('mktNoOffersTitle')} body={t('mktNoOffersBody')} />
    return <View style={{ gap: spacing[3] }}>{shown.map((o) => offerCard(o))}</View>
  }

  return (
    <Screen onRefresh={p.onRefresh} refreshing={p.refreshing}>
      <ScreenHeader title={t('mktTitle')} subtitle={t('mktStoreSubtitle')} actions={<UtilityActions />} />
      <MarketplaceTopBar query={p.query} onQueryChange={p.onQueryChange} segment={p.segment} onSegmentChange={p.onSegmentChange} />
      <View style={{ height: spacing[2] }} />
      {p.segment === 'products' ? productsView() : offersView()}
    </Screen>
  )
}
