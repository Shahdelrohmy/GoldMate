import { useRouter } from 'expo-router'
import { calculateMakingCharge } from '../api'
import { MakingChargesScreen } from '../screens'
import { goBack } from '../utils/navigation'

export default function MakingChargesRoute() {
  const router = useRouter()
  return <MakingChargesScreen onBack={() => goBack(router)} onCalculate={calculateMakingCharge} />
}
