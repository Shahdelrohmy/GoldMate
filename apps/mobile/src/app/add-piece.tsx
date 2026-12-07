import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import { Alert } from 'react-native'
import { addVaultRecord } from '../api'
import { useLanguage } from '../i18n'
import { AddPieceScreen } from '../screens'

// base64: true gives the photo bytes directly (see uploadInvoice). quality 0.7 keeps the upload small.
const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false, base64: true }

// Asks camera or gallery, then returns the photo as a data URL (null when the user cancels or does not allow access).
function chooseSource(t: (key: string) => string): Promise<'camera' | 'gallery' | null> {
  return new Promise((resolve) => {
    Alert.alert(t('uploadTitle'), undefined, [
      { text: t('takePhoto'), onPress: () => resolve('camera') },
      { text: t('chooseGallery'), onPress: () => resolve('gallery') },
      { text: t('cancel'), style: 'cancel', onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) })
  })
}

export default function AddPieceRoute() {
  const router = useRouter()
  const { t } = useLanguage()

  async function pickInvoice(): Promise<string | null> {
    const source = await chooseSource(t)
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

  return <AddPieceScreen onBack={() => router.back()} onSubmit={addVaultRecord} onSaved={() => router.back()} onPickInvoice={pickInvoice} />
}
