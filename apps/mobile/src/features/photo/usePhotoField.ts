import { useState } from 'react'
import { Alert } from 'react-native'
import { useLanguage } from '../../i18n'
import { pickPhoto } from './pickPhoto'

/**
 * State of one optional photo in a form.
 * `value`: undefined = keep what the shop has, null = remove it, a data URL = a new photo to upload on save.
 */
export function usePhotoField(title: string) {
  const { t } = useLanguage()
  const [value, setValue] = useState<string | null | undefined>(undefined)
  return {
    value,
    async choose() {
      try {
        const photo = await pickPhoto(t, title)
        if (photo) setValue(photo)
      } catch {
        Alert.alert(t('errorTitle'), t('photoPickFailed'))
      }
    },
    remove: () => setValue(null),
    reset: () => setValue(undefined),
  }
}
