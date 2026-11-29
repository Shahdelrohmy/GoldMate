import { useRouter } from 'expo-router'
import { CalculatorsScreen } from '../../screens'

export default function CalculatorsRoute() {
  const router = useRouter()
  return <CalculatorsScreen onOpenMaking={() => router.push('/making-charges')} onOpenPriceCheck={() => router.push('/price-check')} />
}
