import { useRouter } from 'expo-router'
import { calculateMakingCharge } from '../api'
import { MakingChargesScreen } from '../screens'

export default function MakingChargesRoute() {
  const router = useRouter()
  return <MakingChargesScreen onBack={() => router.back()} onCalculate={calculateMakingCharge} />
}
