import { useRouter } from 'expo-router'
import { CalculatorsScreen } from '../../screens'

export default function CalculatorsRoute() {
  const router = useRouter()
  return (
    <CalculatorsScreen
      onOpenMaking={() => router.push('/making-charges')}
      onOpenBuySell={() => router.push('/buy-sell')}
      onOpenBreakEven={() => router.push('/break-even')}
      onOpenPriceCheck={() => router.push('/price-check')}
    />
  )
}
