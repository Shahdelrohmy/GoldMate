import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { getMyReview, getShopReviews, getVaultRecords, saveMyReview } from '../../api'
import { ApiError } from '../../api/client'
import { Badge, Button, Card, Input, StatePanel, Text } from '../../components'
import { useAsyncData } from '../../hooks/use-async-data'
import { useLanguage } from '../../i18n'
import { useTheme } from '../../theme'
import { formatNumber } from '../../utils/format'
import { shortDate, stars } from './format'

type ReviewsSectionProps = { shopId: string; shopName: string; onScan: () => void }

// R3 (F-23): the reviews of one shop. A customer may review only after scanning one of the shop's invoice QR codes (Verified Purchase).
export function ReviewsSection({ shopId, shopName, onScan }: ReviewsSectionProps) {
  const { t, language } = useLanguage()
  const { spacing, colors, layout, radius } = useTheme()
  const list = useAsyncData(() => getShopReviews(shopId), [shopId])
  const mine = useAsyncData(() => getMyReview(shopId), [shopId])
  // The API gives no "can I review" flag, so the app checks the Vault: a Shop-Verified piece from this shop means a scanned invoice.
  // The server still decides (403), this only decides whether to show the button or the hint.
  const vault = useAsyncData(() => getVaultRecords(), [])
  const hasVerifiedPurchase = vault.data?.some((p) => p.source === 'verified' && p.shopName === shopName) ?? false

  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const myReview = mine.data ?? null
  const canWrite = myReview !== null || hasVerifiedPurchase

  function openForm() {
    setRating(myReview?.rating ?? 0)
    setComment(myReview?.comment ?? '')
    setFormError(null)
    setEditing(true)
  }

  async function submit() {
    if (rating < 1) return setFormError(t('revPickRating'))
    setBusy(true)
    setFormError(null)
    try {
      await saveMyReview(shopId, { rating, comment: comment.trim() === '' ? null : comment.trim() })
      setEditing(false)
      list.refresh()
      mine.refresh()
    } catch (error) {
      // 403: no redeemed invoice from this shop (or the owner of this shop).
      setFormError(error instanceof ApiError && error.status === 403 ? t('revNeedPurchase') : t('revSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: spacing[3] }}>
      <Text variant="heading">{t('revTitle')}</Text>

      {list.status === 'loading' ? (
        <StatePanel kind="loading" title={t('loading')} />
      ) : list.status === 'error' || !list.data ? (
        <StatePanel kind="error" title={t('revLoadFailed')} actionLabel={t('retry')} onAction={list.retry} />
      ) : (
        <>
          {list.data.rating !== null ? (
            <Text variant="body" tone="gold">
              {stars(list.data.rating)} {formatNumber(list.data.rating, language, 1)} · {t('dashReviewsCount', { count: formatNumber(list.data.reviews_count, language) })}
            </Text>
          ) : (
            <Text variant="label" tone="muted">
              {t('revNone')}
            </Text>
          )}

          {list.data.reviews.map((review) => (
            <Card key={review.id} flat style={{ padding: spacing[4], gap: spacing[2] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
                <Text variant="label" tone="gold">
                  {stars(review.rating)}
                </Text>
                <Text variant="caption" tone="muted">
                  {shortDate(review.created_at, language)}
                </Text>
              </View>
              {review.mine ? <Badge label={t('revYours')} /> : null}
              {review.comment ? <Text variant="body">{review.comment}</Text> : null}
              <Text variant="caption" tone="muted">
                {t('revVerified')}
              </Text>
              {review.reply ? (
                <View style={{ borderStartWidth: layout.strokeStrong, borderStartColor: colors.gold, paddingStart: spacing[3], gap: spacing[1] }}>
                  <Text variant="caption" tone="muted">
                    {t('revReply')}
                  </Text>
                  <Text variant="label">{review.reply}</Text>
                </View>
              ) : null}
            </Card>
          ))}
        </>
      )}

      {editing ? (
        <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
          <Text variant="label">{t('revStars')}</Text>
          <View style={{ flexDirection: 'row', gap: spacing[2] }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityState={{ selected: rating === n }}
                accessibilityLabel={t('revStarsLabel', { count: n })}
                onPress={() => setRating(n)}
                style={{
                  width: layout.touchTarget,
                  height: layout.touchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: radius.md,
                  borderWidth: layout.stroke,
                  borderColor: n <= rating ? colors.gold : colors.border,
                  backgroundColor: n <= rating ? colors.gold : colors.card,
                }}
              >
                <Text variant="heading" tone={n <= rating ? 'onGold' : 'muted'}>
                  ★
                </Text>
              </Pressable>
            ))}
          </View>
          <Input label={t('revComment')} placeholder={t('revCommentPlaceholder')} value={comment} onChangeText={setComment} maxLength={1000} />
          {formError ? (
            <Text variant="label" tone="loss">
              {formError}
            </Text>
          ) : null}
          <Button title={t('revSubmit')} fullWidth loading={busy} onPress={submit} />
          <Button title={t('cancel')} variant="outline" fullWidth disabled={busy} onPress={() => setEditing(false)} />
        </Card>
      ) : canWrite ? (
        <Button title={t(myReview ? 'revEdit' : 'revWrite')} variant="outline" fullWidth onPress={openForm} />
      ) : mine.status !== 'loading' && vault.status !== 'loading' ? (
        <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
          <Text variant="label" tone="muted">
            {t('revNeedPurchase')}
          </Text>
          <Button title={t('vaultScan')} variant="outline" fullWidth onPress={onScan} />
        </Card>
      ) : null}
    </View>
  )
}
