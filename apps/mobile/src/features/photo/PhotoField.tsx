import { View } from 'react-native'
import { Button, ProductImage, Text } from '../../components'
import { useLanguage } from '../../i18n'
import { useTheme } from '../../theme'

type PhotoFieldProps = {
  /** The photo the shop already has (public URL). */
  currentUrl?: string | null
  /** From usePhotoField: undefined keep, null removed, data URL new. */
  value: string | null | undefined
  onChoose: () => void
  onRemove: () => void
  disabled?: boolean
}

// Photo box of a product or an offer form: shows the current or the new photo, with change and remove buttons.
export function PhotoField({ currentUrl, value, onChoose, onRemove, disabled }: PhotoFieldProps) {
  const { t } = useLanguage()
  const { spacing } = useTheme()
  const shown = value === undefined ? (currentUrl ?? null) : value
  return (
    <View style={{ marginBottom: spacing[4], gap: spacing[2] }}>
      <Text variant="label">{t('photoLabel')}</Text>
      <ProductImage uri={shown} fill height={160} label={t('photoLabel')} />
      <View style={{ flexDirection: 'row', gap: spacing[2] }}>
        <View style={{ flex: 1 }}>
          <Button title={shown ? t('photoChange') : t('photoAdd')} variant="outline" fullWidth disabled={disabled} onPress={onChoose} />
        </View>
        {shown ? (
          <View style={{ flex: 1 }}>
            <Button title={t('photoRemove')} variant="outline" fullWidth disabled={disabled} onPress={onRemove} />
          </View>
        ) : null}
      </View>
    </View>
  )
}
