import { useRouter } from 'expo-router'
import { redeemShopQr } from '../api'
import { ApiError } from '../api/client'
import { ScanInvoiceScreen } from '../screens'
import { goBack } from '../utils/navigation'

// F-10: scan a shop invoice QR from the Vault. Errors are turned into a translation key for the screen.
export default function ScanInvoiceRoute() {
  const router = useRouter()
  return (
    <ScanInvoiceScreen
      onBack={() => goBack(router)}
      onRedeem={async (token) => {
        try {
          return (await redeemShopQr(token)).id
        } catch (error) {
          const reason =
            error instanceof ApiError
              ? error.status === 409 ? 'scanErr_used' : error.status === 410 ? 'scanErr_expired' : error.status === 404 ? 'scanErr_notFound' : 'scanErr_unknown'
              : 'scanErr_unknown'
          throw { reason }
        }
      }}
      onViewPiece={(id) => router.replace({ pathname: '/piece/[id]', params: { id } })}
    />
  )
}
