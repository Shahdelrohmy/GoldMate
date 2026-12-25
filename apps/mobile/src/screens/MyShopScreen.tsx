import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { Badge, Button, Card, OptionChips, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import type { SalesTotals, ShopDashboard } from '../api/marketplace'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { gramsText, moneyFromPiasters, shortDate, stars } from '../features/market/format'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { Shop, ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type MyShopScreenProps = {
  shop: Shop | null
  status: ViewStatus
  dashboard?: ShopDashboard
  error?: unknown
  refreshing: boolean
  onRefresh: () => void
  onRetry: () => void
  onOpenCatalog: () => void
  onOpenShopDetails: () => void
  onOpenSettings: () => void
  /** M5 and R4 (M2): approved shop only. */
  onOpenOffers?: () => void
  onOpenReviews?: () => void
  /** S4 (M2): the premium form. Shown only for an approved shop. */
  premiumSection?: ReactNode
  /** The shop's web page link and QR. Approved shop only. */
  shareSection?: ReactNode
}

type Period = 'today' | 'month' | 'all_time'

// S7: the "My shop" tab. Sales on top (what was sold), then my products, then the shop details.
// A sale = an invoice a customer redeemed by scanning the QR. No customer identity is shown.
export function MyShopScreen({ shop, status, dashboard, error, refreshing, onRefresh, onRetry, onOpenCatalog, onOpenShopDetails, onOpenSettings, onOpenOffers, onOpenReviews, premiumSection, shareSection }: MyShopScreenProps) {
  const { t, language } = useLanguage()
  const { spacing, colors, radius } = useTheme()
  const [period, setPeriod] = useState<Period>('today')
  const typeLabel: Record<string, string> = { coin: t('coin'), bar: t('bar'), jewelry: t('jewelry') }
  const periodLabel: Record<Period, string> = { today: t('dashToday'), month: t('dashMonth'), all_time: t('dashAllTime') }

  const totalsRow = (label: string, totals: SalesTotals) => (
    <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3] }}>
      <Text variant="label" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="caption" tone="muted">
        {t('dashPieces', { count: formatNumber(totals.count, language) })} · {gramsText(totals.weight_g, t, language)} · {moneyFromPiasters(totals.amount_piasters, t, language)}
      </Text>
    </View>
  )

  const empty = dashboard !== undefined && dashboard.all_time.count === 0 && dashboard.recent_invoices.length === 0

  const salesBlock =
    status === 'loading' ? (
      <StatePanel kind="loading" title={t('loading')} />
    ) : status === 'error' || !dashboard ? (
      <ErrorPanel error={error} onRetry={onRetry} />
    ) : (
      <View style={{ gap: spacing[3] }}>
        <Text variant="heading">{t('dashTitle')}</Text>
        {empty ? (
          <StatePanel kind="empty" icon="vault" title={t('dashEmptyTitle')} body={t('dashEmptyBody')} />
        ) : (
          <>
            <OptionChips
              variant="segmented"
              value={period}
              onChange={setPeriod}
              options={(['today', 'month', 'all_time'] as const).map((p) => ({ id: p, label: periodLabel[p] }))}
            />
            <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
              <Text variant="title">{moneyFromPiasters(dashboard[period].amount_piasters, t, language)}</Text>
              <Text variant="label" tone="muted">
                {t('dashPieces', { count: formatNumber(dashboard[period].count, language) })} · {gramsText(dashboard[period].weight_g, t, language)}
              </Text>
            </Card>

            {Object.entries(dashboard.by_piece_type).some(([, v]) => v.count > 0) ? (
              <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
                <Text variant="label" tone="muted">
                  {t('dashByType')} · {t('dashAllTime')}
                </Text>
                {Object.entries(dashboard.by_piece_type).filter(([, v]) => v.count > 0).map(([key, v]) => totalsRow(typeLabel[key] ?? key, v))}
              </Card>
            ) : null}

            {Object.entries(dashboard.by_karat).some(([, v]) => v.count > 0) ? (
              <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
                <Text variant="label" tone="muted">
                  {t('dashByKarat')} · {t('dashAllTime')}
                </Text>
                {Object.entries(dashboard.by_karat).filter(([, v]) => v.count > 0).map(([key, v]) => totalsRow(t('karatLabel', { karat: formatNumber(Number(key), language) }), v))}
              </Card>
            ) : null}

            {dashboard.top_products.length > 0 ? (
              <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
                <Text variant="label" tone="muted">
                  {t('dashTop')}
                </Text>
                {dashboard.top_products.map((p) => (
                  <View key={p.product_id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3] }}>
                    <Text variant="label" style={{ flex: 1 }}>
                      {p.name}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {t('dashTopCount', { count: formatNumber(p.count, language) })}
                    </Text>
                  </View>
                ))}
              </Card>
            ) : null}

            {dashboard.recent_invoices.length > 0 ? (
              <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
                <Text variant="label" tone="muted">
                  {t('dashRecent')}
                </Text>
                {dashboard.recent_invoices.map((inv) => (
                  <View key={inv.id} style={{ gap: spacing[1] }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3] }}>
                      <Text variant="label" style={{ flex: 1 }}>
                        {typeLabel[inv.piece_type]} · {t('karatLabel', { karat: formatNumber(inv.karat, language) })} · {gramsText(inv.weight_g, t, language)}
                      </Text>
                      <Text variant="label">{moneyFromPiasters(inv.price_piasters, t, language)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
                      <Badge label={t(`invoiceStatus_${inv.status}`)} tone={inv.status === 'redeemed' ? 'profit' : inv.status === 'expired' ? 'loss' : 'gold'} />
                      <Text variant="caption" tone="muted">
                        {shortDate(inv.created_at, language)}
                      </Text>
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </>
        )}

        {dashboard.unredeemed_count > 0 ? (
          <Text variant="caption" tone="muted">
            {t('dashUnredeemed', { count: formatNumber(dashboard.unredeemed_count, language) })}
          </Text>
        ) : null}

        <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
          <Text variant="label" tone="muted">
            {t('dashRating')}
          </Text>
          {dashboard.rating === null ? (
            <Text variant="body">{t('dashNoRating')}</Text>
          ) : (
            <Text variant="body" tone="gold">
              {stars(dashboard.rating)} {formatNumber(dashboard.rating, language, 1)} · {t('dashReviewsCount', { count: formatNumber(dashboard.reviews_count, language) })}
            </Text>
          )}
          <Text variant="label" tone="muted" style={{ marginTop: spacing[2] }}>
            {t('dashActiveOffer')}
          </Text>
          <Text variant="body">
            {dashboard.active_offer ? `${dashboard.active_offer.title} · ${t('mktOfferEnds', { date: shortDate(dashboard.active_offer.ends_at, language) })}` : t('dashNoOffer')}
          </Text>
        </Card>
        <Text variant="caption" tone="muted">
          {t('dashNote')}
        </Text>
      </View>
    )

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <ScreenHeader title={t('shopTabMine')} actions={<UtilityActions />} />
      <View style={{ gap: spacing[6] }}>
        {shop ? (
          <Card style={{ padding: spacing[4], flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
            <View style={{ width: 56, height: 56, borderRadius: radius.pill, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="title" tone="onGold">
                {shop.name.trim().charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1, gap: spacing[1], alignItems: 'flex-start' }}>
              <Text variant="heading">{shop.name}</Text>
              <Text variant="caption" tone="muted">
                {shop.address}
              </Text>
              <Badge label={t(`shopStatus_${shop.status}`)} tone={shop.status === 'approved' ? 'profit' : shop.status === 'pending' ? 'gold' : 'loss'} />
            </View>
          </Card>
        ) : null}
        {salesBlock}

        <View style={{ gap: spacing[3] }}>
          <Text variant="heading">{t('myProducts')}</Text>
          <Button title={t('myProductsOpen')} variant="outline" fullWidth onPress={onOpenCatalog} />
        </View>

        <View style={{ gap: spacing[3] }}>
          <Text variant="heading">{t('myShopData')}</Text>
          {shop ? (
            <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
              <Text variant="heading">{shop.name}</Text>
              <Text variant="label" tone="muted">
                {shop.address}
              </Text>
              <Text variant="label" tone="muted">
                {shop.phone}
              </Text>
            </Card>
          ) : null}
          {shareSection}
          {premiumSection}
          {onOpenOffers ? <Button title={t('offAction')} variant="outline" fullWidth onPress={onOpenOffers} /> : null}
          {onOpenReviews ? <Button title={t('offReviewsAction')} variant="outline" fullWidth onPress={onOpenReviews} /> : null}
          <Button title={t('shopTitle')} variant="outline" fullWidth onPress={onOpenShopDetails} />
          {/* Settings holds language, privacy, export, delete account and the way to sign out (F-05). */}
          <Button title={t('settings')} variant="outline" fullWidth onPress={onOpenSettings} />
        </View>
      </View>
    </Screen>
  )
}
