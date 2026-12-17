import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button, Card, Icon, Input, Text } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { Shop, ShopFormInput } from '../types'
import { getCurrentLocation, type Coords } from '../features/location/getCurrentLocation'
import { normalizeDigits } from '../utils/validate-piece'
import { validateShop, type ShopFormErrors } from '../utils/validate-shop'

type ShopFormProps = {
  /** Set when editing a pending or rejected shop: a new license photo is then optional. */
  existing: Shop | null
  onPickLicense: () => Promise<string | null>
  onSubmit: (input: ShopFormInput) => Promise<void>
}

export function ShopForm({ existing, onPickLicense, onSubmit }: ShopFormProps) {
  const { t } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()
  const [name, setName] = useState(existing?.name ?? '')
  const [address, setAddress] = useState(existing?.address ?? '')
  const [phone, setPhone] = useState(existing?.phone ?? '')
  const [license, setLicense] = useState<string | null>(null)
  const [errors, setErrors] = useState<ShopFormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [failed, setFailed] = useState(false)
  // M-4: the shop's own position. Sent with the form; nothing is sent when the shop skips it.
  const [coords, setCoords] = useState<Coords | null>(existing?.latitude != null && existing?.longitude != null ? { latitude: existing.latitude, longitude: existing.longitude } : null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState<'denied' | 'failed' | null>(null)
  const err = (key?: string) => (key ? t(key) : undefined)

  async function useMyLocation() {
    if (locating) return
    setLocating(true)
    setLocationError(null)
    const result = await getCurrentLocation()
    if (result.ok) setCoords(result.coords)
    else setLocationError(result.reason)
    setLocating(false)
  }

  async function submit() {
    if (submitting) return
    const found = validateShop({ name, address, phone, hasLicense: license !== null || existing !== null })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSubmitting(true)
    setFailed(false)
    try {
      await onSubmit({ name: name.trim(), address: address.trim(), phone: normalizeDigits(phone), licenseDataUrl: license ?? undefined, ...(coords ?? {}) })
    } catch {
      setFailed(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View style={{ gap: spacing[4] }}>
      <View>
        <Input label={t('shopName')} placeholder={t('shopPlaceholder')} value={name} onChangeText={setName} maxLength={120} error={err(errors.name)} />
        <Input label={t('shopAddress')} value={address} onChangeText={setAddress} maxLength={300} error={err(errors.address)} />
        <Input label={t('shopPhone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" forceLTR maxLength={20} error={err(errors.phone)} />
      </View>

      <View style={{ gap: spacing[2] }}>
        <Button title={coords ? t('shopLocationChange') : t('shopUseLocation')} variant="outline" fullWidth loading={locating} onPress={useMyLocation} />
        <Text variant="caption" tone={locationError ? 'loss' : coords ? 'profit' : 'muted'} accessibilityRole={locationError ? 'alert' : undefined}>
          {locationError === 'denied' ? t('shopLocationDenied') : locationError === 'failed' ? t('shopLocationFailed') : coords ? t('shopLocationSaved') : t('shopLocationHint')}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('licenseUpload')}
        onPress={async () => {
          const picked = await onPickLicense()
          if (picked) setLicense(picked)
        }}
      >
        <Card flat style={{ alignItems: 'center', padding: spacing[4], gap: spacing[1], borderStyle: 'dashed', borderRadius: radius.card }}>
          <View style={{ width: layout.touchTarget, height: layout.touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardRaised }}>
            <Icon name="camera" color={colors.goldSoft} />
          </View>
          <Text variant="label">{license ? t('licenseAttached') : t('licenseUpload')}</Text>
          <Text variant="caption" tone="muted">
            {license ? t('invoiceChange') : existing ? t('licenseKeep') : t('uploadHint')}
          </Text>
        </Card>
      </Pressable>
      {errors.license ? (
        <Text variant="caption" tone="loss">
          {t(errors.license)}
        </Text>
      ) : null}
      {failed ? (
        <Text variant="caption" tone="loss" accessibilityRole="alert">
          {t('shopSaveFailed')}
        </Text>
      ) : null}
      <Button title={existing ? t('shopResubmit') : t('shopSubmit')} fullWidth loading={submitting} onPress={submit} />
    </View>
  )
}
