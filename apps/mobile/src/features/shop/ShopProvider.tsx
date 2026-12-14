import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getMyShop } from '../../api'
import type { Shop, ViewStatus } from '../../types'
import { useAuth } from '../auth/AuthProvider'

type ShopContextValue = {
  status: ViewStatus
  /** null = no shop registered. */
  shop: Shop | null
  /** Approved shops see the shop tabs instead of the individual ones. */
  approved: boolean
  reload: () => Promise<void>
  setShop: (shop: Shop) => void
}

const ShopContext = createContext<ShopContextValue | null>(null)

export function ShopProvider({ children }: { children: ReactNode }) {
  const { signedIn, ownerKey } = useAuth()
  const [state, setState] = useState<{ status: ViewStatus; shop: Shop | null; owner: string | null }>({ status: 'loading', shop: null, owner: null })

  const reload = useCallback(async () => {
    if (!signedIn) return setState({ status: 'loading', shop: null, owner: null })
    try {
      const shop = await getMyShop(ownerKey)
      setState({ status: 'ready', shop, owner: ownerKey })
    } catch {
      // Keep what was already loaded for this user; only a first load shows the error.
      setState((old) => (old.owner === ownerKey ? old : { status: 'error', shop: null, owner: ownerKey }))
    }
  }, [signedIn, ownerKey])

  useEffect(() => {
    reload()
  }, [reload])

  const setShop = useCallback((shop: Shop) => setState({ status: 'ready', shop, owner: ownerKey }), [ownerKey])

  const value = useMemo<ShopContextValue>(() => {
    // Never show the previous user's shop after an account switch.
    const mine = signedIn && state.owner === ownerKey
    const shop = mine ? state.shop : null
    return { status: mine ? state.status : 'loading', shop, approved: shop?.status === 'approved', reload, setShop }
  }, [signedIn, ownerKey, state, reload, setShop])

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>
}

export function useShop(): ShopContextValue {
  const value = useContext(ShopContext)
  if (!value) throw new Error('useShop must be used inside ShopProvider')
  return value
}
