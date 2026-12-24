import { Pressable, View } from 'react-native'
import { Button, Card, Icon, ProductImage, Screen, ScreenHeader, StatePanel, Text, UtilityActions, type IconName } from '../components'
import type { ShopProduct } from '../api/marketplace'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { gramsText, moneyFromPiasters } from '../features/market/format'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type CatalogScreenProps = {
  status: ViewStatus
  products: ShopProduct[]
  error?: unknown
  refreshing: boolean
  onRefresh: () => void
  onRetry: () => void
  onAdd: () => void
  onOpen: (id: string) => void
  /** Opens the offers screen (add, see and end offers). */
  onOpenOffers: () => void
  offersCount: number
}

const typeIcon: Record<ShopProduct['piece_type'], IconName> = { coin: 'coin', bar: 'bar', jewelry: 'jewelry' }

// S1 (F-21): the shop's catalog. The price is computed by the API on every read (gold value + shop premium); it is never stored.
export function CatalogScreen({ status, products, error, refreshing, onRefresh, onRetry, onAdd, onOpen, onOpenOffers, offersCount }: CatalogScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout, shadows } = useTheme()
  const typeLabel = { coin: t('coin'), bar: t('bar'), jewelry: t('jewelry') }
  // null prices on every product means the shop premium (or the gold price) is missing.
  const noPrices = products.length > 0 && products.every((p) => p.price_piasters === null)

  return (
    <Screen
      onRefresh={onRefresh}
      refreshing={refreshing}
      floatingAction={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('catalogAdd')}
          onPress={onAdd}
          style={{
            width: layout.touchTarget + spacing[2],
            height: layout.touchTarget + spacing[2],
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.pill,
            backgroundColor: colors.gold,
            ...shadows.gold,
          }}
        >
          <Icon name="plus" size={26} color={colors.onGold} />
        </Pressable>
      }
    >
      <ScreenHeader title={t('shopTabCatalog')} actions={<UtilityActions />} />

      <Card flat style={{ padding: spacing[4], gap: spacing[2], marginBottom: spacing[3] }}>
        <Text variant="body" weight="semibold">
          {t('catOffersTitle')}
        </Text>
        <Text variant="caption" tone="muted">
          {offersCount > 0 ? t('catOffersCount', { count: offersCount }) : t('catOffersNone')}
        </Text>
        <Button title={t('catOffersAdd')} variant="outline" fullWidth onPress={onOpenOffers} />
      </Card>

      {status === 'loading' ? (
        <StatePanel kind="loading" title={t('loading')} />
      ) : status === 'error' ? (
        <ErrorPanel error={error} onRetry={onRetry} />
      ) : products.length === 0 ? (
        <StatePanel kind="empty" icon="jewelry" title={t('catalogEmptyTitle')} body={t('catalogEmptyBody')} actionLabel={t('catalogAdd')} onAction={onAdd} />
      ) : (
        <View style={{ gap: spacing[3] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
            <Icon name="info" size={14} color={colors.muted} />
            <Text variant="caption" tone="muted" style={{ flex: 1 }}>
              {t('catalogLiveNote')}
            </Text>
          </View>
          {noPrices ? (
            <Card flat style={{ padding: spacing[3] }}>
              <Text variant="label" tone="warning">
                {t('catalogSetPremium')}
              </Text>
            </Card>
          ) : null}
          {products.map((product) => (
            <Pressable key={product.id} accessibilityRole="button" accessibilityLabel={product.name} onPress={() => onOpen(product.id)}>
              <Card flat style={{ padding: spacing[4], flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                <ProductImage uri={product.image_url} fallback={typeIcon[product.piece_type]} size={layout.touchTarget + spacing[3]} label={product.name} />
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
          ))}
        </View>
      )}
    </Screen>
  )
}
