import { useRouter } from 'expo-router'
import { useEffect, useRef } from 'react'
import { useOnboarding } from '../onboarding/OnboardingProvider'
import { useShop } from './ShopProvider'

/** Someone who chose "Gold shop" at onboarding and has not registered yet is taken to the form once per app start. */
export function useShopPrompt() {
  const router = useRouter()
  const { accountType } = useOnboarding()
  const { status, shop } = useShop()
  const asked = useRef(false)

  useEffect(() => {
    if (asked.current || accountType !== 'shop' || status !== 'ready' || shop) return
    asked.current = true
    router.push('/shop')
  }, [accountType, status, shop, router])
}
