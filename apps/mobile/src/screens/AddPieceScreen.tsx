import { useEffect, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button, Card, Icon, Input, OptionChips, Screen, ScreenHeader, Text, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { Karat, NewPieceInput, PieceType } from '../types'
import { formatDateInput, localizeDigits, localToday, parseDisplayDate, toDisplayDate, toNumber, validatePiece, type PieceFormErrors } from '../utils/validate-piece'

type AddPieceScreenProps = {
  onBack: () => void
  /** Saves the piece (real API is connected by B). */
  onSubmit: (piece: NewPieceInput) => void | Promise<void>
  onSaved: () => void
  /** Opens the camera or gallery and returns the photo's file uri, or null when the user cancels. */
  onPickInvoice?: () => Promise<string | null>
}

export function AddPieceScreen({ onBack, onSubmit, onSaved, onPickInvoice }: AddPieceScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()
  const [type, setType] = useState<PieceType>('coin')
  const [karat, setKarat] = useState<'24' | '21' | '18'>('21')
  const [weight, setWeight] = useState('')
  const [price, setPrice] = useState('')
  const [making, setMaking] = useState('')
  const [date, setDate] = useState(() => localizeDigits(toDisplayDate(localToday()), language))
  const [shop, setShop] = useState('')
  const [errors, setErrors] = useState<PieceFormErrors>({})
  const [saved, setSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [invoiceUri, setInvoiceUri] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  // Switching the app language also switches the digits already typed in the date field.
  useEffect(() => setDate((current) => localizeDigits(current, language)), [language])

  async function save() {
    if (submitting || saved) return
    const found = validatePiece({ weight, price, making, date })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSubmitting(true)
    setFailed(false)
    try {
      await onSubmit({
        type,
        karat: Number(karat) as Karat,
        weightG: toNumber(weight),
        price: toNumber(price),
        makingCharge: making.trim() ? toNumber(making) : undefined,
        date: parseDisplayDate(date) ?? date,
        shopName: shop.trim() || undefined,
        invoiceUri: invoiceUri ?? undefined,
      })
      setSaved(true)
      timer.current = setTimeout(onSaved, 650)
    } catch {
      setFailed(true)
    } finally {
      setSubmitting(false)
    }
  }

  const err = (key?: string) => (key ? t(key) : undefined)

  const label = (text: string) => (
    <Text variant="label" style={{ marginBottom: spacing[2] }}>
      {text}
    </Text>
  )

  return (
    <Screen>
      <ScreenHeader title={t('addPiece')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      <View style={{ gap: spacing[6] }}>
        <View>
          {label(t('type'))}
          <OptionChips
            variant="segmented"
            value={type}
            onChange={setType}
            options={[
              { id: 'coin', label: t('coin'), icon: 'coin' },
              { id: 'bar', label: t('bar'), icon: 'bar' },
              { id: 'jewelry', label: t('jewelry'), icon: 'jewelry' },
            ]}
          />
        </View>
        <View>
          {label(t('karat'))}
          <OptionChips
            value={karat}
            onChange={setKarat}
            options={(['24', '21', '18'] as const).map((k) => ({ id: k, label: t('karatLabel', { karat: k }) }))}
          />
        </View>
        <View>
          <Input label={t('weight')} placeholder={t('weightPlaceholder')} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" suffix={t('gram')} error={err(errors.weight)} />
          <Input label={t('purchasePrice')} placeholder={t('pricePlaceholder')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" suffix={t('egp')} error={err(errors.price)} />
          <Input label={t('makingCharge')} placeholder={t('makingPlaceholder')} value={making} onChangeText={setMaking} keyboardType="decimal-pad" suffix={t('egp')} error={err(errors.making)} />
          <Input label={t('purchaseDate')} placeholder={t('dateHint')} value={date} onChangeText={(text) => setDate(formatDateInput(text, language))} keyboardType="number-pad" forceLTR maxLength={10} error={err(errors.date)} />
          <Input label={t('shopName')} placeholder={t('shopPlaceholder')} value={shop} onChangeText={setShop} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('uploadTitle')}
          accessibilityState={{ disabled: !onPickInvoice }}
          onPress={async () => {
            const picked = await onPickInvoice?.()
            if (picked) setInvoiceUri(picked)
          }}
          style={{ opacity: onPickInvoice ? 1 : 0.6 }}
        >
          <Card flat style={{ minHeight: spacing[12] * 2, alignItems: 'center', justifyContent: 'center', padding: spacing[4], gap: spacing[1], borderStyle: 'dashed', borderRadius: radius.card }}>
            <View style={{ width: layout.touchTarget, height: layout.touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardRaised }}>
              <Icon name="camera" color={colors.goldSoft} />
            </View>
            <Text variant="label">{invoiceUri ? t('invoiceAttached') : t('uploadTitle')}</Text>
            <Text variant="caption" tone="muted">
              {invoiceUri ? t('invoiceChange') : t('uploadHint')}
            </Text>
          </Card>
        </Pressable>

        {failed ? (
          <Text variant="caption" tone="loss" accessibilityRole="alert">
            {t('saveFailed')}
          </Text>
        ) : null}

        <Button
          title={saved ? t('saved') : t('save')}
          fullWidth
          disabled={saved || submitting}
          icon={saved ? <Icon name="check" color={colors.onGold} /> : undefined}
          onPress={save}
        />
      </View>
    </Screen>
  )
}
