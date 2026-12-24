import { useState } from 'react'
import { View } from 'react-native'
import { Button, ConfirmDialog, Input, OptionChips, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import type { ShopProduct, ShopProductInput } from '../api/marketplace'
import { ErrorPanel } from '../features/market/ErrorPanel'
import { PhotoField } from '../features/photo/PhotoField'
import { usePhotoField } from '../features/photo/usePhotoField'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { Karat, PieceType, ViewStatus } from '../types'
import { formatNumber } from '../utils/format'
import { toNumber } from '../utils/validate-piece'
import { validateProduct, type ProductFormErrors } from '../utils/validate-product'

type ProductFormScreenProps = {
  /** Loading state of the existing product (edit mode only). */
  status: ViewStatus
  error?: unknown
  /** Set when editing. Undefined = add mode. */
  existing?: ShopProduct
  onBack: () => void
  onRetry: () => void
  /** photo: undefined = unchanged, null = remove, data URL = new photo (the route uploads it). */
  onSubmit: (input: ShopProductInput, photo: string | null | undefined) => Promise<void>
  onDelete?: () => Promise<void>
}

// S1: add or edit one product. The price is not entered: it is computed from the gold price and the shop premium.
export function ProductFormScreen({ status, error, existing, onBack, onRetry, onSubmit, onDelete }: ProductFormScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  const [name, setName] = useState(existing?.name ?? '')
  const [type, setType] = useState<PieceType>(existing?.piece_type ?? 'coin')
  const [karat, setKarat] = useState<`${Karat}`>(String(existing?.karat ?? 24) as `${Karat}`)
  const [weight, setWeight] = useState(existing ? formatNumber(existing.weight_g, 'en', 3) : '')
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<'save' | 'delete' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const photo = usePhotoField(t('photoProductTitle'))
  const editing = existing !== undefined
  const err = (key?: string) => (key ? t(key) : undefined)
  const title = t(editing ? 'productFormEditTitle' : 'productFormAddTitle')
  const header = <ScreenHeader title={title} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  if (status === 'loading') return <Screen>{header}<StatePanel kind="loading" title={t('loading')} /></Screen>
  if (status === 'error') return <Screen>{header}<ErrorPanel error={error} onRetry={onRetry} /></Screen>

  async function submit() {
    if (busy) return
    const found = validateProduct({ name, weight })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailed(null)
    try {
      await onSubmit({ name: name.trim(), piece_type: type, karat: Number(karat) as Karat, weight_g: toNumber(weight) }, photo.value)
    } catch {
      setFailed('save')
      setBusy(false)
    }
  }

  async function remove() {
    setConfirmDelete(false)
    if (!onDelete) return
    setBusy(true)
    setFailed(null)
    try {
      await onDelete()
    } catch {
      setFailed('delete')
      setBusy(false)
    }
  }

  return (
    <Screen>
      {header}
      <PhotoField currentUrl={existing?.image_url} value={photo.value} onChoose={photo.choose} onRemove={photo.remove} disabled={busy} />

      <Input label={t('productName')} placeholder={t('productNamePlaceholder')} value={name} onChangeText={setName} maxLength={120} error={err(errors.name)} />

      <Text variant="label" style={{ marginBottom: spacing[2] }}>
        {t('productType')}
      </Text>
      <View style={{ marginBottom: spacing[4] }}>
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

      <Text variant="label" style={{ marginBottom: spacing[2] }}>
        {t('karat')}
      </Text>
      <View style={{ marginBottom: spacing[4] }}>
        <OptionChips
          variant="segmented"
          value={karat}
          onChange={setKarat}
          options={(['24', '21', '18'] as const).map((k) => ({ id: k, label: t('karatLabel', { karat: formatNumber(Number(k), language) }) }))}
        />
      </View>

      <Input label={t('weight')} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" forceLTR suffix={t('gram')} error={err(errors.weight)} />

      <Text variant="caption" tone="muted" style={{ marginBottom: spacing[4] }}>
        {t('catalogLiveNote')}
      </Text>

      {failed ? (
        <Text variant="label" tone="loss" style={{ marginBottom: spacing[3] }}>
          {t(failed === 'save' ? 'productSaveFailed' : 'productDeleteFailed')}
        </Text>
      ) : null}

      <View style={{ gap: spacing[3] }}>
        <Button title={t('productSave')} fullWidth loading={busy} onPress={submit} />
        {editing && onDelete ? <Button title={t('productDelete')} variant="danger" fullWidth disabled={busy} onPress={() => setConfirmDelete(true)} /> : null}
      </View>

      <ConfirmDialog
        visible={confirmDelete}
        title={t('productDeleteTitle')}
        message={t('productDeleteBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('productDelete')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={remove}
      />
    </Screen>
  )
}
