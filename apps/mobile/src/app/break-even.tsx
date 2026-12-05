import { useRouter } from 'expo-router'
import { calculateBreakEven } from '../api'
import { BreakEvenScreen } from '../screens'

export default function BreakEvenRoute() {
  const router = useRouter()
  return <BreakEvenScreen onBack={() => router.back()} onCalculate={calculateBreakEven} />
}
