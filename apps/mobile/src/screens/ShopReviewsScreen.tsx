import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Input, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import type { ReviewList } from '../api/marketplace'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { shortDate, stars } from '../features/market/format'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'
import { formatNumber } from '../utils/format'

type ShopReviewsScreenProps = {
  status: ViewStatus
  data?: ReviewList
  error?: unknown
  refreshing: boolean
  onBack: () => void
  onRefresh: () => void
  onRetry: () => void
  /** Rejects when the reply could not be saved. */
  onReply: (reviewId: string, reply: string) => Promise<void>
}

// R4 (F-23): the shop reads its reviews and replies. Customers are anonymous: no name is shown.
export function ShopReviewsScreen({ status, data, error, refreshing, onBack, onRefresh, onRetry, onReply }: ShopReviewsScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  const [openId, setOpenId] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const header = <ScreenHeader title={t('rvTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  async function send(reviewId: string) {
    const reply = text.trim()
    if (reply.length === 0 || reply.length > 1000) return setFieldError(t('rvErrReply'))
    setBusy(true)
    setFieldError(null)
    try {
      await onReply(reviewId, reply)
      setOpenId(null)
    } catch {
      setFieldError(t('rvReplyFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (status === 'loading') return <Screen>{header}<StatePanel kind="loading" title={t('loading')} /></Screen>
  if (status === 'error' || !data) return <Screen>{header}<ErrorPanel error={error} onRetry={onRetry} /></Screen>
  if (data.reviews.length === 0) return <Screen>{header}<StatePanel kind="empty" icon="vault" title={t('rvEmptyTitle')} body={t('rvEmptyBody')} /></Screen>

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      {header}
      <View style={{ gap: spacing[3] }}>
        {data.rating !== null ? (
          <Text variant="heading" tone="gold">
            {t('rvSummary')}: {stars(data.rating)} {formatNumber(data.rating, language, 1)} · {t('dashReviewsCount', { count: formatNumber(data.reviews_count, language) })}
          </Text>
        ) : null}
        {data.reviews.map((review) => (
          <Card key={review.id} flat style={{ padding: spacing[4], gap: spacing[2] }}>
            <Text variant="label" tone="gold">
              {stars(review.rating)} · {shortDate(review.created_at, language)}
            </Text>
            <Text variant="body" tone={review.comment ? undefined : 'muted'}>
              {review.comment ?? t('rvNoComment')}
            </Text>
            {review.reply ? (
              <View style={{ gap: spacing[1] }}>
                <Text variant="caption" tone="muted">
                  {t('rvYourReply')}
                  {review.replied_at ? ` · ${shortDate(review.replied_at, language)}` : ''}
                </Text>
                <Text variant="label">{review.reply}</Text>
              </View>
            ) : null}
            {openId === review.id ? (
              <View style={{ marginTop: spacing[2] }}>
                <Input label={t('rvReplyLabel')} value={text} onChangeText={setText} placeholder={t('rvReplyPlaceholder')} multiline maxLength={1000} error={fieldError ?? undefined} />
                <Button title={t('rvSendReply')} fullWidth loading={busy} onPress={() => send(review.id)} />
              </View>
            ) : (
              <Button
                title={review.reply ? t('rvEditReply') : t('rvReply')}
                variant="outline"
                fullWidth
                onPress={() => {
                  setOpenId(review.id)
                  setText(review.reply ?? '')
                  setFieldError(null)
                }}
              />
            )}
          </Card>
        ))}
      </View>
    </Screen>
  )
}
