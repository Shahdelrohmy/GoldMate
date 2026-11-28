import { useRouter } from 'expo-router'
import { checkPrice } from '../api'
import { PriceCheckScreen } from '../screens'

export default function PriceCheckRoute() {
  const router = useRouter()
  return <PriceCheckScreen onBack={() => router.back()} onCheck={checkPrice} />
}
