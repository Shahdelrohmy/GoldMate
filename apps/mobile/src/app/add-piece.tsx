import { useRouter } from 'expo-router'
import { addVaultRecord } from '../api'
import { pickPhoto } from '../features/photo/pickPhoto'
import { useLanguage } from '../i18n'
import { AddPieceScreen } from '../screens'
import { goBack } from '../utils/navigation'

export default function AddPieceRoute() {
  const router = useRouter()
  const { t } = useLanguage()

  return <AddPieceScreen onBack={() => goBack(router)} onSubmit={addVaultRecord} onSaved={() => goBack(router)} onPickInvoice={() => pickPhoto(t, t('uploadTitle'))} />
}
