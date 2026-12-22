import { useRouter } from 'expo-router'
import { calculateBuySell } from '../api'
import { BuySellScreen } from '../screens'
import { goBack } from '../utils/navigation'

export default function BuySellRoute() {
  const router = useRouter()
  return <BuySellScreen onBack={() => goBack(router)} onCalculate={calculateBuySell} />
}
