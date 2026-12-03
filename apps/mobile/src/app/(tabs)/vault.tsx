import { useRouter } from 'expo-router'
import { useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { getVaultRecords, getVaultSummary } from '../../api'
import { useAsyncData } from '../../hooks/use-async-data'
import { VaultScreen } from '../../screens'

export default function VaultRoute() {
  const router = useRouter()
  const { data, status, retry } = useAsyncData(async () => ({ pieces: await getVaultRecords(), summary: await getVaultSummary() }), [], (d) => d.pieces.length === 0)
  // Reload when the user comes back from the Add screen.
  useFocusEffect(useCallback(() => { retry() }, [])) // eslint-disable-line react-hooks/exhaustive-deps
  return <VaultScreen status={status} summary={data?.summary} pieces={data?.pieces ?? []} onAdd={() => router.push('/add-piece')} onOpenPiece={(id) => router.push({ pathname: '/piece/[id]', params: { id } })} onRetry={retry} />
}
