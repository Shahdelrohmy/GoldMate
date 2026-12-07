import { Image } from 'expo-image'
import { View } from 'react-native'
import { Badge, Card, Icon, Screen, ScreenHeader, StatePanel, Text, UtilityActions, type IconName } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { PieceSource, VaultPiece, ViewStatus } from '../types'
import { formatNumber } from '../utils/format'
import { localizeDigits, toDisplayDate } from '../utils/validate-piece'

type PieceDetailScreenProps = {
  status: ViewStatus
  piece?: VaultPiece
  onBack: () => void
  onRetry?: () => void
  /** Temporary link to the invoice photo: undefined while loading, null when it cannot be shown. */
  invoiceUrl?: string | null
}

// F-09: one Gold Record, read-only. Shows exactly what the user entered, no gold math here (the Backend does the math).
export function PieceDetailScreen({ status, piece, onBack, onRetry, invoiceUrl }: PieceDetailScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()
  const money = (value: number) => t('money', { value: formatNumber(value, language, 2) })
  const typeLabel = { coin: t('coin'), bar: t('bar'), jewelry: t('jewelry') }
  const typeIcon: Record<VaultPiece['type'], IconName> = { coin: 'coin', bar: 'bar', jewelry: 'jewelry' }
  const sourceLabel: Record<PieceSource, string> = { verified: t('shopVerified'), ai: t('aiReviewed'), manual: t('manual') }

  const header = <ScreenHeader title={t('pieceDetails')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  if (status === 'loading' || status === 'error' || status === 'empty' || !piece) {
    return (
      <Screen>
        {header}
        <StatePanel
          kind={status === 'loading' ? 'loading' : status === 'error' ? 'error' : 'empty'}
          icon="vault"
          title={status === 'loading' ? t('loading') : status === 'error' ? t('errorTitle') : t('pieceNotFound')}
          body={status === 'error' ? t('errorBody') : status === 'empty' ? t('pieceNotFoundBody') : undefined}
          actionLabel={status === 'error' ? t('retry') : status === 'empty' ? t('back') : undefined}
          onAction={status === 'error' ? onRetry : status === 'empty' ? onBack : undefined}
        />
      </Screen>
    )
  }

  // Show only the decimals the user typed (max 3): 12.4 not 12.400.
  const weightDigits = Math.min((String(piece.weightG).split('.')[1] ?? '').length, 3)

  const rows: { label: string; value: string; hint?: string }[] = [
    { label: t('karat'), value: t('karatLabel', { karat: formatNumber(piece.karat, language) }) },
    { label: t('weight'), value: t('weightValue', { value: formatNumber(piece.weightG, language, weightDigits) }) },
    { label: t('purchasePrice'), value: money(piece.price), hint: t('priceIncludesMaking') },
    { label: t('makingCharge'), value: piece.makingCharge != null ? money(piece.makingCharge) : t('notProvided') },
    { label: t('purchaseDate'), value: localizeDigits(toDisplayDate(piece.date), language) },
    { label: t('shopName'), value: piece.shopName ?? t('notProvided') },
  ]

  return (
    <Screen>
      {header}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginBottom: spacing[4] }}>
        <View
          style={{
            width: layout.touchTarget + spacing[2],
            height: layout.touchTarget + spacing[2],
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.md,
            backgroundColor: colors.cardRaised,
          }}
        >
          <Icon name={typeIcon[piece.type]} size={26} color={colors.goldSoft} />
        </View>
        <View style={{ flex: 1, alignItems: 'flex-start', gap: spacing[1] }}>
          <Text variant="heading">{typeLabel[piece.type]}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
            {piece.source === 'verified' ? <Icon name="check" size={12} color={colors.goldSoft} /> : null}
            <Badge label={sourceLabel[piece.source]} />
          </View>
        </View>
      </View>

      <Card flat style={{ padding: spacing[4], gap: spacing[4] }}>
        {rows.map((row) => (
          <View key={row.label} style={{ gap: spacing[1] }}>
            <Text variant="caption" tone="muted">
              {row.label}
            </Text>
            <Text variant="body" weight="semibold">
              {row.value}
            </Text>
            {row.hint ? (
              <Text variant="caption" tone="muted">
                {row.hint}
              </Text>
            ) : null}
          </View>
        ))}
      </Card>

      {piece.invoicePath ? (
        <Card flat style={{ padding: spacing[4], gap: spacing[3], marginTop: spacing[4] }}>
          <Text variant="caption" tone="muted">
            {t('invoiceTitle')}
          </Text>
          {invoiceUrl ? (
            <Image
              source={{ uri: invoiceUrl }}
              contentFit="contain"
              accessibilityLabel={t('invoiceTitle')}
              style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.cardRaised }}
            />
          ) : (
            <Text variant="body" tone="muted">
              {invoiceUrl === undefined ? t('loading') : t('invoiceUnavailable')}
            </Text>
          )}
        </Card>
      ) : null}
    </Screen>
  )
}
