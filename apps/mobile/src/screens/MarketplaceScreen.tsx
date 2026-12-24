import type { ReactNode } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Badge, Card, Icon, Input, OptionChips, Screen, ScreenHeader, StatePanel, Text, UtilityActions, type Option } from '../components'
import type { MarketplaceShop, PremiumType } from '../api/marketplace'
import type { MarketplaceSort } from '../api/marketplace-list'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { moneyFromPiasters, premiumText, stars } from '../features/market/format'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

export type KaratChoice = '24' | '21' | '18'

type MarketplaceScreenProps = {
  status: ViewStatus
  shops: MarketplaceShop[]
  error?: unknown
  deals: MarketplaceShop[]
  dealsStatus: ViewStatus
  refreshing: boolean
  locationNote: 'denied' | 'failed' | null
  sort: MarketplaceSort
  premiumType: PremiumType | undefined
  karat: KaratChoice
  weightText: string
  weightError: boolean
  /** The chosen sort still needs a premium type, or a karat and a valid weight. */
  needsInput: boolean
  onSortChange: (sort: MarketplaceSort) => void
  onPremiumTypeChange: (type: PremiumType) => void
  onKaratChange: (karat: KaratChoice) => void
  onWeightTextChange: (text: string) => void
  onWeightApply: () => void
  onRefresh: () => void
  onRetry: () => void
  onOpenShop: (shop: MarketplaceShop) => void
  /** Search box and segments, shown under the title. */
  topSlot?: ReactNode
}

const sorts: MarketplaceSort[] = ['nearest', 'lowest_premium', 'price_for_weight', 'deals', 'rating', 'popular']

// M-3 + M-6: the customer's Marketplace tab. The Backend orders and compares; this screen only shows the answer.
export function MarketplaceScreen(props: MarketplaceScreenProps) {
  const { status, shops, error, deals, dealsStatus, refreshing, locationNote, sort, premiumType, karat, weightText, weightError, needsInput } = props
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()

  const premiumOptions: Option<PremiumType | 'none'>[] = [
    { id: 'per_piece', label: t('premiumPerPiece') },
    { id: 'per_gram', label: t('premiumPerGram') },
    { id: 'percent', label: t('premiumPercent') },
  ]
  const karatOptions: Option<KaratChoice>[] = (['24', '21', '18'] as const).map((k) => ({ id: k, label: formatNumber(Number(k), language) }))

  const card = (shop: MarketplaceShop) => {
    const label = shop.comparison.label
    const tone = label === 'below' ? 'profit' : label === 'above' ? 'loss' : 'gold'
    const weightG = Number(weightText.replace(',', '.'))
    return (
      <Pressable key={shop.id} accessibilityRole="button" accessibilityLabel={t('mktShopCardLabel', { name: shop.name })} onPress={() => props.onOpenShop(shop)}>
        <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
            <View style={{ width: layout.touchTarget, height: layout.touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.cardRaised }}>
              <Icon name="shop" size={24} color={colors.goldSoft} />
            </View>
            <View style={{ flex: 1, gap: spacing[1] }}>
              <Text variant="body" weight="semibold">
                {shop.name}
              </Text>
              {shop.distance_km !== null ? (
                <Text variant="caption" tone="muted">
                  {t('mktDistance', { value: formatNumber(shop.distance_km, language, 1) })}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
            <Badge label={t(`mktLabel_${label}`)} tone={tone} />
            {shop.is_strong_deal ? <Badge label={t('mktStrongDeal')} tone="profit" /> : null}
            {shop.active_offer ? <Badge label={t('mktOfferBadge')} tone="profit" /> : null}
          </View>
          {label !== 'not_enough_data' ? (
            <Text variant="caption" tone="muted">
              {t('mktBasedOn', { count: formatNumber(shop.comparison.based_on_shops, language) })}
            </Text>
          ) : null}
          <Text variant="label">{premiumText(shop.premium, t, language)}</Text>
          {sort === 'price_for_weight' ? (
            <Text variant="label" tone={shop.price_for_weight_piasters === null ? 'muted' : 'gold'}>
              {shop.price_for_weight_piasters === null
                ? t('mktNoPriceForWeight')
                : t('mktPriceForWeight', {
                    weight: t('weightValue', { value: formatNumber(weightG, language, 3) }),
                    karat: formatNumber(Number(karat), language),
                    price: moneyFromPiasters(shop.price_for_weight_piasters, t, language),
                  })}
            </Text>
          ) : null}
          <Text variant="label" tone={shop.rating === null ? 'muted' : 'gold'}>
            {shop.rating === null
              ? t('mktNoRating')
              : `${stars(shop.rating)} ${formatNumber(shop.rating, language, 1)} · ${t('dashReviewsCount', { count: formatNumber(shop.reviews_count, language) })}`}
          </Text>
        </Card>
      </Pressable>
    )
  }

  const list = () => {
    if (needsInput) {
      return (
        <Text variant="label" tone="muted">
          {sort === 'lowest_premium' ? t('mktPickPremiumType') : t('mktPickWeight')}
        </Text>
      )
    }
    if (status === 'loading') return <StatePanel kind="loading" title={t('loading')} />
    if (status === 'error') return <ErrorPanel error={error} onRetry={props.onRetry} />
    if (status === 'empty') return <StatePanel kind="empty" icon="shop" title={t('mktEmptyTitle')} body={t('mktEmptyBody')} />
    return <View style={{ gap: spacing[3] }}>{shops.map(card)}</View>
  }

  return (
    <Screen onRefresh={props.onRefresh} refreshing={refreshing}>
      <ScreenHeader title={t('mktTitle')} subtitle={t('mktSubtitle')} actions={<UtilityActions />} />
      {props.topSlot}
      <View style={{ gap: spacing[6] }}>
        {locationNote ? (
          <Text variant="caption" tone="muted">
            {locationNote === 'denied' ? t('mktLocationDenied') : t('mktLocationFailed')}
          </Text>
        ) : null}

        {sort !== 'deals' ? (
          <View style={{ gap: spacing[3] }}>
            <Text variant="heading">{t('mktDealsTitle')}</Text>
            {dealsStatus === 'loading' ? (
              <StatePanel kind="loading" title={t('loading')} />
            ) : dealsStatus === 'error' ? (
              <StatePanel kind="error" title={t('errorTitle')} actionLabel={t('retry')} onAction={props.onRetry} />
            ) : deals.length === 0 ? (
              <Text variant="label" tone="muted">
                {t('mktNoDeals')}
              </Text>
            ) : (
              deals.map(card)
            )}
          </View>
        ) : null}

        <View style={{ gap: spacing[3] }}>
          <Text variant="heading">{t('mktAllShops')}</Text>
          <Text variant="caption" tone="muted">
            {t('mktSortLabel')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing[2] }}>
            {sorts.map((id) => {
              const active = id === sort
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={t(`mktSort_${id}`)}
                  onPress={() => props.onSortChange(id)}
                  style={{
                    minHeight: layout.touchTarget,
                    paddingHorizontal: spacing[4],
                    justifyContent: 'center',
                    borderRadius: radius.pill,
                    borderWidth: layout.stroke,
                    borderColor: active ? colors.gold : colors.border,
                    backgroundColor: active ? colors.gold : colors.card,
                  }}
                >
                  <Text variant="label" style={{ color: active ? colors.onGold : colors.muted }}>
                    {t(`mktSort_${id}`)}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>

          {sort === 'lowest_premium' ? (
            <View style={{ gap: spacing[2] }}>
              <Text variant="label">{t('mktPremiumTypeLabel')}</Text>
              <OptionChips options={premiumOptions} value={premiumType ?? 'none'} onChange={(v) => v !== 'none' && props.onPremiumTypeChange(v)} />
              <Text variant="caption" tone="muted">
                {t('mktPremiumTypeHint')}
              </Text>
            </View>
          ) : null}

          {sort === 'price_for_weight' ? (
            <View>
              <Text variant="label" style={{ marginBottom: spacing[2] }}>
                {t('mktKaratLabel')}
              </Text>
              <View style={{ marginBottom: spacing[4] }}>
                <OptionChips options={karatOptions} value={karat} onChange={props.onKaratChange} />
              </View>
              <Input
                label={t('mktWeightLabel')}
                value={weightText}
                onChangeText={props.onWeightTextChange}
                onBlur={props.onWeightApply}
                onSubmitEditing={props.onWeightApply}
                keyboardType="decimal-pad"
                returnKeyType="done"
                forceLTR
                suffix={t('gram')}
                error={weightError ? t('mktWeightError') : undefined}
              />
            </View>
          ) : null}

          {list()}
        </View>
      </View>
    </Screen>
  )
}
