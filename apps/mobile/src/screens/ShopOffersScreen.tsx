import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, ConfirmDialog, Input, OptionChips, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import type { ShopOffer } from '../api/marketplace'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { shortDate } from '../features/market/format'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ShopPremium, ViewStatus } from '../types'
import { toNumber } from '../utils/validate-piece'
import { validatePremiumValue } from '../utils/validate-premium'
import { usePremiumLabel } from './PremiumForm'

type Days = '1' | '3' | '7' | '14'

type ShopOffersScreenProps = {
  status: ViewStatus
  active?: ShopOffer
  /** My usual premium (EGP or %). Null = not set yet, so no offer can start. */
  base: ShopPremium | null
  error?: unknown
  refreshing: boolean
  onBack: () => void
  onRefresh: () => void
  onRetry: () => void
  /** Value is in EGP (or %): the route converts money to piasters. Rejects with an ApiError. */
  onStart: (input: { title: string; value: number; days: number }) => Promise<void>
  onEnd: (id: string) => Promise<void>
}

// M5 (F-24): start or end a temporary offer. The offer premium must be lower than the usual premium (the API checks it again).
export function ShopOffersScreen({ status, active, base, error, refreshing, onBack, onRefresh, onRetry, onStart, onEnd }: ShopOffersScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  const label = usePremiumLabel()
  const [title, setTitle] = useState('')
  const [value, setValue] = useState('')
  const [days, setDays] = useState<Days>('7')
  const [errors, setErrors] = useState<{ title?: string; value?: string }>({})
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)

  const header = <ScreenHeader title={t('offTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  async function submit() {
    if (busy || !base) return
    const next: { title?: string; value?: string } = {}
    if (title.trim().length === 0 || title.trim().length > 120) next.title = t('offErrName')
    const invalid = validatePremiumValue(value)
    if (invalid) next.value = t(invalid)
    else if (toNumber(value) >= base.value) next.value = t('offErrLower')
    setErrors(next)
    if (next.title || next.value) return
    setBusy(true)
    setMessage(null)
    try {
      await onStart({ title: title.trim(), value: toNumber(value), days: Number(days) })
      setTitle('')
      setValue('')
    } catch (e) {
      setMessage((e as { status?: number })?.status === 409 ? t('offConflict') : t('offFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function end() {
    if (!active) return
    setConfirmEnd(false)
    setBusy(true)
    setMessage(null)
    try {
      await onEnd(active.id)
    } catch {
      setMessage(t('offEndFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (status === 'loading') return <Screen>{header}<StatePanel kind="loading" title={t('loading')} /></Screen>
  if (status === 'error') return <Screen>{header}<ErrorPanel error={error} onRetry={onRetry} /></Screen>
  if (!base) return <Screen>{header}<StatePanel kind="empty" icon="prices" title={t('offSetPremiumFirst')} actionLabel={t('back')} onAction={onBack} /></Screen>

  const offerPremium: ShopPremium | null = active
    ? { type: active.premium_type, value: active.premium_type === 'percent' ? active.premium_value : active.premium_value / 100 }
    : null

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      {header}
      <View style={{ gap: spacing[6] }}>
        {active && offerPremium ? (
          <View style={{ gap: spacing[3] }}>
            <Text variant="heading">{t('offRunning')}</Text>
            <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
              <Text variant="body" weight="semibold">
                {active.title}
              </Text>
              <Text variant="label" tone="gold">
                {t('offOfferPremium', { value: label(offerPremium) })}
              </Text>
              <Text variant="caption" tone="muted">
                {t('offBasePremium', { value: label(base) })}
              </Text>
              <Text variant="caption" tone="muted">
                {t('mktOfferEnds', { date: shortDate(active.ends_at, language) })}
              </Text>
            </Card>
            <Button title={t('offEnd')} variant="danger" fullWidth loading={busy} onPress={() => setConfirmEnd(true)} />
          </View>
        ) : (
          <View style={{ gap: spacing[3] }}>
            <Text variant="heading">{t('offNewTitle')}</Text>
            <Text variant="caption" tone="muted">
              {t('offNoneBody')}
            </Text>
            <Text variant="caption" tone="muted">
              {t('offBasePremium', { value: label(base) })}
            </Text>
            <View>
              <Input label={t('offName')} value={title} onChangeText={setTitle} placeholder={t('offNamePlaceholder')} maxLength={120} error={errors.title} />
              <Input
                label={base.type === 'percent' ? t('offValuePercent') : t('offValueEgp')}
                value={value}
                onChangeText={setValue}
                keyboardType="decimal-pad"
                forceLTR
                suffix={base.type === 'percent' ? '%' : t('egp')}
                error={errors.value}
              />
              <Text variant="label" style={{ marginBottom: spacing[2] }}>
                {t('offDuration')}
              </Text>
              <OptionChips
                value={days}
                onChange={setDays}
                options={[
                  { id: '1', label: t('offDay1') },
                  { id: '3', label: t('offDays', { count: 3 }) },
                  { id: '7', label: t('offDays', { count: 7 }) },
                  { id: '14', label: t('offDays', { count: 14 }) },
                ]}
              />
            </View>
            <Button title={t('offStart')} fullWidth loading={busy} onPress={submit} />
          </View>
        )}
        {message ? (
          <Text variant="label" tone="loss">
            {message}
          </Text>
        ) : null}
      </View>
      <ConfirmDialog
        visible={confirmEnd}
        title={t('offEndTitle')}
        message={t('offEndBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('offEnd')}
        onCancel={() => setConfirmEnd(false)}
        onConfirm={end}
      />
    </Screen>
  )
}
