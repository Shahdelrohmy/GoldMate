import { useRouter } from 'expo-router'
import { checkPrice } from '../api'
import { PriceCheckScreen } from '../screens'
import { goBack } from '../utils/navigation'

export default function PriceCheckRoute() {
  const router = useRouter()
  return <PriceCheckScreen onBack={() => goBack(router)} onCheck={checkPrice} />
}
