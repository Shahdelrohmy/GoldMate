import { useEffect, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { Button, Card, Icon, Input, OptionChips, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { BuySellCalcInput, BuySellResult, Karat } from '../types'
import { formatNumber } from '../utils/format'

type BuySellScreenProps = {
  onBack: () => void
  /** The calculation is done by the backend (or the mock layer), never inside this screen. */
  onCalculate: (input: BuySellCalcInput) => Promise<BuySellResult>
}

// Accepts Arabic digits and the Arabic decimal mark so the field works with an Arabic keyboard.
const toNumber = (text: string) =>
  Number(text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٫]/g, '.'))

export function BuySellScreen({ onBack, onCalculate }: BuySellScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing } = useTheme()
  const [weight, setWeight] = useState('10')
  const [karat, setKarat] = useState<'24' | '21' | '18'>('21')
  const [making, setMaking] = useState('')
  const [result, setResult] = useState<BuySellResult | null>(null)
  const [failed, setFailed] = useState(false)
  const [runId, setRunId] = useState(0)

  useEffect(() => {
    const weightG = toNumber(weight)
    const makingCharge = making.trim() === '' ? undefined : toNumber(making)
    if (!(weightG > 0) || (makingCharge !== undefined && !(makingCharge >= 0))) {
      setResult(null)
      setFailed(false)
      return
    }
    let cancelled = false
    onCalculate({ weightG, karat: Number(karat) as Karat, makingCharge })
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
  }, [weight, karat, making, runId, onCalculate])

  const money = (value: number) => t('money', { value: formatNumber(value, language, 2) })
  const row = (label: string, value: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[3] }}>
      <Text variant="label" tone="muted" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="label">
        {value}
      </Text>
    </View>
  )

  return (
    <Screen>
      <ScreenHeader title={t('buySell')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      <Input label={t('weight')} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" suffix={t('gram')} forceLTR />
      <View style={{ marginBottom: spacing[4] }}>
        <Text variant="label" style={{ marginBottom: spacing[2] }}>
          {t('karat')}
        </Text>
        <OptionChips value={karat} onChange={setKarat} options={(['24', '21', '18'] as const).map((k) => ({ id: k, label: t('karatLabel', { karat: k }) }))} />
      </View>
      <Input label={t('makingOptional')} value={making} onChangeText={setMaking} keyboardType="decimal-pad" suffix={t('egp')} forceLTR />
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
              {t('buyTotal')}
            </Text>
            <Text variant="display">{money(result.buyTotal)}</Text>
          </View>
          <View style={{ gap: spacing[1] }}>
            <Text variant="caption" tone="muted">
              {t('sellTotal')}
            </Text>
            <Text variant="title">{money(result.sellTotal)}</Text>
          </View>
          <View style={{ gap: spacing[2] }}>
            {row(t('pureWeight'), `${formatNumber(result.pureWeightG, language, 3)} ${t('gram')}`)}
            {row(t('gramPriceKarat'), money(result.gramPrice))}
            {row(t('goldValue'), money(result.goldValue))}
            {row(t('makingCharge'), money(result.makingCharge))}
            {row(t('spreadPerGram'), money(result.spreadPerGram))}
          </View>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2], marginTop: spacing[4] }}>
        <Icon name="info" size={16} color={colors.muted} />
        <Text variant="caption" tone="muted" style={{ flex: 1 }}>
          {`${t('buySellExplanation')} ${t('indicative')}`}
        </Text>
      </View>
    </Screen>
  )
}
