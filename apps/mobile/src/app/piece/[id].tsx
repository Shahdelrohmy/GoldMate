import { useLocalSearchParams, useRouter } from 'expo-router'
import { getInvoiceUrl, getVaultRecord } from '../../api'
import { ApiError } from '../../api/client'
import { useAsyncData } from '../../hooks/use-async-data'
import { PieceDetailScreen } from '../../screens'
import { goBack } from '../../utils/navigation'

export default function PieceDetailRoute() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  // A missing piece (404) is an "empty" state, not an error: the user cannot fix it by retrying.
  const { data, status, retry } = useAsyncData(
    async () => {
      try {
        return await getVaultRecord(String(id))
      } catch (e) {
        if ((e instanceof ApiError && e.status === 404) || (e instanceof Error && e.message === 'not_found')) return null
        throw e
      }
    },
    [id],
    (d) => d === null,
  )
  // The invoice photo is private: ask for a temporary link only once the piece is known to have one.
  const invoicePath = data?.invoicePath
  const invoice = useAsyncData(async () => (invoicePath ? getInvoiceUrl(invoicePath) : null), [invoicePath])
  const invoiceUrl = invoice.status === 'loading' ? undefined : invoice.status === 'error' ? null : (invoice.data ?? null)
  return <PieceDetailScreen status={status} piece={data ?? undefined} onBack={() => goBack(router)} onRetry={retry} invoiceUrl={invoiceUrl} />
}
