import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { Button, Card, Input, OptionChips, Screen, ScreenHeader, Text, UtilityActions } from '../components'
import type { ShopProduct } from '../api/marketplace'
import type { ShopInvoice, ShopInvoiceInput } from '../api/shop-invoices'
import { gramsText, moneyFromPiasters } from '../features/market/format'
import { useLanguage } from '../i18n'
import { qrColors, useTheme } from '../theme'
import type { Karat, PieceType } from '../types'
import { formatNumber } from '../utils/format'
import { localizeDigits, localToday, toDisplayDate, toNumber, validatePiece } from '../utils/validate-piece'

/** Seconds left until the token expires, ticking once a second. Display only: the server decides if a token is still valid. */
function useSecondsLeft(expiresAt: string | null): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!expiresAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [expiresAt])
  if (!expiresAt) return null
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000))
}

type ShopInvoiceScreenProps = {
  products: ShopProduct[]
  /** Resolves with the invoice. Rejects when it could not be created. */
  onCreate: (input: ShopInvoiceInput) => Promise<ShopInvoice>
}

// S6 (F-20): the shop issues an invoice. The QR holds only the one-time token; it is not shown as text and not stored.
export function ShopInvoiceScreen({ products, onCreate }: ShopInvoiceScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius } = useTheme()
  const [type, setType] = useState<PieceType>('coin')
  const [karat, setKarat] = useState<`${Karat}`>('21')
  const [weight, setWeight] = useState('')
  const [price, setPrice] = useState('')
  const [making, setMaking] = useState('')
  const [productId, setProductId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [invoice, setInvoice] = useState<ShopInvoice | null>(null)
  const [sold, setSold] = useState<ShopInvoiceInput | null>(null)
  const secondsLeft = useSecondsLeft(invoice?.expires_at ?? null)

  const typeLabel = { coin: t('coin'), bar: t('bar'), jewelry: t('jewelry') }
  const header = <ScreenHeader title={t('invTitle')} actions={<UtilityActions />} />

  function pick(product: ShopProduct) {
    setProductId(product.id)
    setType(product.piece_type)
    setKarat(String(product.karat) as `${Karat}`)
    setWeight(String(product.weight_g))
  }

  async function submit() {
    if (busy) return
    // Same weight, price and making-charge rules as a Vault piece. The date is not part of an invoice (the API uses today).
    const found = validatePiece({ weight, price, making, date: toDisplayDate(localToday()) })
    delete found.date
    setErrors(found as Record<string, string>)
    if (Object.keys(found).length > 0) return
    const body: ShopInvoiceInput = {
      piece_type: type,
      karat: Number(karat) as Karat,
      weight_g: toNumber(weight),
      price_piasters: Math.round(toNumber(price) * 100),
      making_charge_piasters: making.trim() ? Math.round(toNumber(making) * 100) : null,
      product_id: productId,
    }
    setBusy(true)
    setFailed(false)
    try {
      setInvoice(await onCreate(body))
      setSold(body)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setInvoice(null)
    setSold(null)
    setWeight('')
    setPrice('')
    setMaking('')
    setProductId(null)
    setErrors({})
  }

  if (invoice && sold) {
    const expired = secondsLeft === 0
    const clock = `${String(Math.floor((secondsLeft ?? 0) / 60)).padStart(2, '0')}:${String((secondsLeft ?? 0) % 60).padStart(2, '0')}`
    return (
      <Screen>
        {header}
        <View style={{ gap: spacing[4], alignItems: 'center' }}>
          <Text variant="heading">{expired ? t('invExpiredTitle') : t('invQrTitle')}</Text>
          {expired ? (
            // The expired code is removed from the screen so nobody tries to scan it.
            <Text variant="label" tone="muted" style={{ textAlign: 'center' }}>
              {t('invExpiredBody')}
            </Text>
          ) : (
            // White card behind the code: scanners need a light background, also in dark mode.
            <View accessible accessibilityLabel={t('invQrLabel')} style={{ padding: spacing[4], borderRadius: radius.card, backgroundColor: qrColors.background }}>
              <QRCode value={invoice.token} size={240} backgroundColor={qrColors.background} color={qrColors.foreground} />
            </View>
          )}
          <Text variant="label" tone="muted">
            {t('invSummary', {
              type: typeLabel[sold.piece_type],
              karat: t('karatLabel', { karat: formatNumber(sold.karat, language) }),
              weight: gramsText(sold.weight_g, t, language),
              price: moneyFromPiasters(sold.price_piasters, t, language),
            })}
          </Text>
          {expired ? null : (
            <Text variant="label" tone="gold">
              {t('invCountdown', { time: localizeDigits(clock, language) })}
            </Text>
          )}
          <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
            {t('invQrNote')}
          </Text>
          <Button title={t('invNew')} variant="outline" fullWidth onPress={reset} />
        </View>
      </Screen>
    )
  }

  return (
    <Screen>
      {header}
      <View style={{ gap: spacing[3] }}>
        <Text variant="caption" tone="muted">
          {t('invIntro')}
        </Text>

        {products.length > 0 ? (
          <View style={{ gap: spacing[2] }}>
            <Text variant="label">{t('invFromCatalog')}</Text>
            <Text variant="caption" tone="muted">
              {t('invPickHint')}
            </Text>
            {products.map((product) => {
              const active = product.id === productId
              return (
                <Pressable key={product.id} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={product.name} onPress={() => pick(product)}>
                  <Card flat style={{ padding: spacing[3], borderColor: active ? colors.gold : colors.border }}>
                    <Text variant="label">{product.name}</Text>
                  </Card>
                </Pressable>
              )
            })}
          </View>
        ) : null}

        <Text variant="label">{t('type')}</Text>
        <OptionChips
          value={type}
          onChange={(v) => {
            setType(v)
            setProductId(null)
          }}
          options={[
            { id: 'coin', label: t('coin') },
            { id: 'bar', label: t('bar') },
            { id: 'jewelry', label: t('jewelry') },
          ]}
        />
        <Text variant="label">{t('karat')}</Text>
        <OptionChips
          value={karat}
          onChange={(v) => {
            setKarat(v)
            setProductId(null)
          }}
          options={(['24', '21', '18'] as const).map((k) => ({ id: k, label: t('karatLabel', { karat: formatNumber(Number(k), language) }) }))}
        />
        <View style={{ marginTop: spacing[2] }}>
          <Input label={t('weight')} value={weight} onChangeText={(v) => { setWeight(v); setProductId(null) }} keyboardType="decimal-pad" forceLTR suffix={t('gram')} error={errors.weight ? t(errors.weight) : undefined} />
          <Input label={t('invPrice')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" forceLTR suffix={t('egp')} error={errors.price ? t(errors.price) : undefined} />
          <Input label={t('invMaking')} value={making} onChangeText={setMaking} keyboardType="decimal-pad" forceLTR suffix={t('egp')} error={errors.making ? t(errors.making) : undefined} />
        </View>
        {failed ? (
          <Text variant="label" tone="loss">
            {t('invCreateFailed')}
          </Text>
        ) : null}
        <Button title={t('invCreate')} fullWidth loading={busy} onPress={submit} />
      </View>
    </Screen>
  )
}
