import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Input, OptionChips, Text } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { PremiumType, ShopPremium } from '../types'
import { formatNumber } from '../utils/format'
import { toNumber } from '../utils/validate-piece'
import { validatePremiumValue } from '../utils/validate-premium'

/** "50 EGP per piece", "2.5%": how a premium is written on screen. Display only. */
export function usePremiumLabel() {
  const { t, language } = useLanguage()
  return (premium: ShopPremium) => {
    const value = formatNumber(premium.value, language, 2)
    if (premium.type === 'percent') return `${value}%`
    return `${value} ${t('egp')} / ${premium.type === 'per_piece' ? t('premiumPerPiece') : t('premiumPerGram')}`
  }
}

type PremiumFormProps = {
  current: ShopPremium | null
  onSave: (premium: ShopPremium) => Promise<void>
}

/** Pick the premium type, type the value, save. Only an approved shop can save (the API answers 403 otherwise). */
export function PremiumForm({ current, onSave }: PremiumFormProps) {
  const { t } = useLanguage()
  const { spacing } = useTheme()
  const label = usePremiumLabel()
  const [type, setType] = useState<PremiumType>(current?.type ?? 'per_gram')
  const [value, setValue] = useState(current ? formatNumber(current.value, 'en', 2).replace(/,/g, '') : '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [outcome, setOutcome] = useState<'saved' | 'failed' | null>(null)

  const hint = { per_piece: 'premiumPerPieceHint', per_gram: 'premiumPerGramHint', percent: 'premiumPercentHint' }[type]

  async function submit() {
    if (saving) return
    const found = validatePremiumValue(value)
    setError(found)
    if (found) return
    setSaving(true)
    setOutcome(null)
    try {
      await onSave({ type, value: toNumber(value) })
      setOutcome('saved')
    } catch {
      setOutcome('failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
      <Text variant="heading">{t('shopPremiumTitle')}</Text>
      <Text variant="label" tone="muted">
        {current ? label(current) : t('shopPremiumNone')}
      </Text>
      <Text variant="label">{t('shopPremiumType')}</Text>
      <OptionChips
        variant="segmented"
        value={type}
        onChange={(next) => {
          setType(next)
          setOutcome(null)
        }}
        options={[
          { id: 'per_piece', label: t('premiumPerPiece') },
          { id: 'per_gram', label: t('premiumPerGram') },
          { id: 'percent', label: t('premiumPercent') },
        ]}
      />
      <Text variant="caption" tone="muted">
        {t(hint)}
      </Text>
      <Input
        label={type === 'percent' ? t('premiumValuePercent') : t('premiumValueEgp')}
        value={value}
        onChangeText={(text) => {
          setValue(text)
          setOutcome(null)
        }}
        keyboardType="decimal-pad"
        forceLTR
        suffix={type === 'percent' ? '%' : t('egp')}
        error={error ? t(error) : undefined}
        maxLength={12}
      />
      <Text variant="caption" tone="warning">
        {t('premiumWarning')}
      </Text>
      {outcome === 'saved' ? (
        <Text variant="caption" tone="profit" accessibilityRole="alert">
          {t('premiumSaved')}
        </Text>
      ) : null}
      {outcome === 'failed' ? (
        <Text variant="caption" tone="loss" accessibilityRole="alert">
          {t('premiumSaveFailed')}
        </Text>
      ) : null}
      <Button title={t('premiumSave')} fullWidth loading={saving} onPress={submit} />
    </Card>
  )
}
