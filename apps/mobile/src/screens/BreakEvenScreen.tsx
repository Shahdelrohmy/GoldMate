import { useEffect, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { Button, Card, Icon, Input, OptionChips, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { BreakEvenCalcInput, BreakEvenResult, Karat } from '../types'
import { formatNumber } from '../utils/format'

type BreakEvenScreenProps = {
  onBack: () => void
  /** The calculation is done by the backend (or the mock layer), never inside this screen. */
  onCalculate: (input: BreakEvenCalcInput) => Promise<BreakEvenResult>
}

const toNumber = (text: string) =>
  Number(text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٫]/g, '.'))

export function BreakEvenScreen({ onBack, onCalculate }: BreakEvenScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing } = useTheme()
  const [weight, setWeight] = useState('8')
  const [karat, setKarat] = useState<'24' | '21' | '18'>('21')
  const [price, setPrice] = useState('')
  const [result, setResult] = useState<BreakEvenResult | null>(null)
  const [failed, setFailed] = useState(false)
  const [runId, setRunId] = useState(0)

  useEffect(() => {
    const weightG = toNumber(weight)
    const purchasePrice = toNumber(price)
    if (!(weightG > 0) || !(purchasePrice > 0)) {
      setResult(null)
      setFailed(false)
      return
    }
    let cancelled = false
    onCalculate({ weightG, karat: Number(karat) as Karat, purchasePrice })
      .then((value) => {
        if (cancelled) return
        setResult(value)
        setFailed(false)
      })
      .catch(() => {
        if (cancelled) return
        setResult(null)
        setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [weight, karat, price, runId, onCalculate])

  const money = (value: number) => t('money', { value: formatNumber(value, language, 2) })
  const row = (label: string, value: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3] }}>
      <Text variant="label" tone="muted" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="label">{value}</Text>
    </View>
  )

  return (
    <Screen>
      <ScreenHeader title={t('breakEvenCalc')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      <Input label={t('weight')} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" suffix={t('gram')} forceLTR />
      <View style={{ marginBottom: spacing[4] }}>
        <Text variant="label" style={{ marginBottom: spacing[2] }}>
          {t('karat')}
        </Text>
        <OptionChips value={karat} onChange={setKarat} options={(['24', '21', '18'] as const).map((k) => ({ id: k, label: t('karatLabel', { karat: k }) }))} />
      </View>
      <Input label={t('purchasePrice')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" suffix={t('egp')} forceLTR />
      <Button
        title={t('calculate')}
        fullWidth
        onPress={() => {
          Keyboard.dismiss()
          setRunId((n) => n + 1)
        }}
      />

      {failed ? (
        <View style={{ marginTop: spacing[6] }}>
          <StatePanel kind="error" title={t('errorTitle')} body={t('calcFailed')} actionLabel={t('retry')} onAction={() => setRunId((n) => n + 1)} />
        </View>
      ) : null}

      {result ? (
        <Card style={{ marginTop: spacing[6], padding: spacing[4], gap: spacing[3] }}>
          <Text variant="caption" tone="gold">
            {t('result')}
          </Text>
          <View style={{ gap: spacing[1] }}>
            <Text variant="caption" tone="muted">
              {t('breakEvenGram24')}
            </Text>
            <Text variant="display">{money(result.breakEvenGram24)}</Text>
          </View>
          <View style={{ gap: spacing[2] }}>
            {row(t('currentGram24'), money(result.currentGram24))}
            {row(t('breakEvenDiff'), money(Math.abs(result.difference)))}
            {row(t('pureWeight'), `${formatNumber(result.pureWeightG, language, 3)} ${t('gram')}`)}
            {row(t('spreadPerGram'), money(result.spreadPerGram))}
          </View>
          <Text variant="caption" tone={result.difference > 0 ? 'muted' : 'gold'}>
            {result.difference > 0 ? t('breakEvenRise') : t('breakEvenReached')}
          </Text>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2], marginTop: spacing[4] }}>
        <Icon name="info" size={16} color={colors.muted} />
        <Text variant="caption" tone="muted" style={{ flex: 1 }}>
          {`${t('breakEvenExplanation')} ${t('indicative')}`}
        </Text>
      </View>
    </Screen>
  )
}
