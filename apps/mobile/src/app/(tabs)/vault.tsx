import { useRouter } from 'expo-router'
import { useFocusEffect } from 'expo-router'
import { useCallback, useRef } from 'react'
import { getVaultRecords, getVaultSummary } from '../../api'
import { useAsyncData } from '../../hooks/use-async-data'
import { VaultScreen } from '../../screens'

export default function VaultRoute() {
  const router = useRouter()
  const { data, status, refresh, retry } = useAsyncData(async () => ({ pieces: await getVaultRecords(), summary: await getVaultSummary() }), [], (d) => d.pieces.length === 0)
  // Reload when the user comes back (from the Add or Details screen or another tab), quietly: the list stays visible.
  // The first focus is skipped because useAsyncData already loads once on mount.
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false
        return
      }
      refresh()
    }, []), // eslint-disable-line react-hooks/exhaustive-deps
  )
  return <VaultScreen status={status} summary={data?.summary} pieces={data?.pieces ?? []} onAdd={() => router.push('/add-piece')} onScan={() => router.push('/scan-invoice')} onOpenPiece={(id) => router.push({ pathname: '/piece/[id]', params: { id } })} onRetry={retry} />
}
