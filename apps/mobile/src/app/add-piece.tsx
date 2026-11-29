import { useRouter } from 'expo-router'
import { addVaultRecord } from '../api'
import { AddPieceScreen } from '../screens'

export default function AddPieceRoute() {
  const router = useRouter()
  return <AddPieceScreen onBack={() => router.back()} onSubmit={addVaultRecord} onSaved={() => router.back()} />
}
