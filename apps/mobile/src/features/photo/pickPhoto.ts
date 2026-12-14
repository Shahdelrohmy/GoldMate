import * as ImagePicker from 'expo-image-picker'
import { Alert } from 'react-native'

// base64: true gives the photo bytes directly (see api/upload.ts). quality 0.7 keeps the upload small.
const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false, base64: true }

type Translate = (key: string) => string

function chooseSource(t: Translate, title: string): Promise<'camera' | 'gallery' | null> {
  return new Promise((resolve) => {
    Alert.alert(title, undefined, [
      { text: t('takePhoto'), onPress: () => resolve('camera') },
      { text: t('chooseGallery'), onPress: () => resolve('gallery') },
      { text: t('cancel'), style: 'cancel', onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) })
  })
}

/** Asks camera or gallery, then returns the photo as a data URL (null when cancelled or access is not allowed). */
export async function pickPhoto(t: Translate, title: string): Promise<string | null> {
  const source = await chooseSource(t, title)
  if (!source) return null
  const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) {
    Alert.alert(t('errorTitle'), t('photoPermission'))
    return null
  }
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(OPTIONS) : await ImagePicker.launchImageLibraryAsync(OPTIONS)
  const asset = result.canceled ? null : result.assets[0]
  if (!asset?.base64) return null
  const mime = asset.mimeType === 'image/png' || asset.mimeType === 'image/webp' ? asset.mimeType : 'image/jpeg'
  return `data:${mime};base64,${asset.base64}`
}
