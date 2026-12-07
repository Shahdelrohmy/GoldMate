import { useRouter } from 'expo-router'
import { calculateBuySell } from '../api'
import { BuySellScreen } from '../screens'

export default function BuySellRoute() {
  const router = useRouter()
  return <BuySellScreen onBack={() => router.back()} onCalculate={calculateBuySell} />
}
