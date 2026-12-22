import { useRouter } from 'expo-router'
import { calculateBreakEven } from '../api'
import { BreakEvenScreen } from '../screens'
import { goBack } from '../utils/navigation'

export default function BreakEvenRoute() {
  const router = useRouter()
  return <BreakEvenScreen onBack={() => goBack(router)} onCalculate={calculateBreakEven} />
}
