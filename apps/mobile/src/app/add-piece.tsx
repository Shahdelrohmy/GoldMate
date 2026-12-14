import { useRouter } from 'expo-router'
import { addVaultRecord } from '../api'
import { pickPhoto } from '../features/photo/pickPhoto'
import { useLanguage } from '../i18n'
import { AddPieceScreen } from '../screens'

export default function AddPieceRoute() {
  const router = useRouter()
  const { t } = useLanguage()

  return <AddPieceScreen onBack={() => router.back()} onSubmit={addVaultRecord} onSaved={() => router.back()} onPickInvoice={() => pickPhoto(t, t('uploadTitle'))} />
}
