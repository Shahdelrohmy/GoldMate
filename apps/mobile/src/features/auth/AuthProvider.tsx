import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'

export type UserRole = 'individual' | 'shop' | 'admin'
type AuthValues = { name: string; email: string; password: string }

type AuthContextValue = {
  /** False until the saved session has been read from the phone. */
  ready: boolean
  signedIn: boolean
  /** Email and name of the signed-in user (null in dev mode or when signed out). */
  user: { email: string | null; name: string | null } | null
  /** Separates users in the on-phone mocks. Never sent to the server. */
  ownerKey: string
  /** True when no Supabase keys are set: sign-in is faked locally so the screens can be tried. */
  devMode: boolean
  /** Real role from the `profiles` row (null in dev mode or while loading). The server owns it. */
  role: UserRole | null
  /** Set when an admin tried to sign in: the Admin Panel is web only. The auth screen shows a message once. */
  adminBlocked: boolean
  clearAdminBlocked: () => void
  signIn: (values: AuthValues) => Promise<void>
  signUp: (values: AuthValues) => Promise<{ needsEmailConfirmation: boolean }>
  resetPassword: (email: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [localSignedIn, setLocalSignedIn] = useState(false) // dev mode only
  const [ready, setReady] = useState(false)
  const [role, setRole] = useState<UserRole | null>(null)
  const [adminBlocked, setAdminBlocked] = useState(false)

  useEffect(() => {
    if (!supabase) {
      setReady(true)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  // Read the role (RLS lets a user read only their own row). Admins use the web panel only, so they are signed out here.
  const userId = session?.user.id ?? null
  useEffect(() => {
    if (!supabase || !userId) {
      setRole(null)
      return
    }
    let cancelled = false
    supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        const next = (data?.role as UserRole | undefined) ?? 'individual' // no row or read error: treat as individual, the API still checks the role
        if (next === 'admin') {
          setAdminBlocked(true)
          supabase?.auth.signOut()
          return
        }
        setRole(next)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const clearAdminBlocked = useCallback(() => setAdminBlocked(false), [])

  const signIn = useCallback(async ({ email, password }: AuthValues) => {
    if (!supabase) return setLocalSignedIn(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }, [])

  const signUp = useCallback(async ({ name, email, password }: AuthValues) => {
    if (!supabase) {
      setLocalSignedIn(true)
      return { needsEmailConfirmation: false }
    }
    // The database trigger that creates the profile row (role individual) is TL's part of F-01.
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } })
    if (error) throw error
    return { needsEmailConfirmation: data.session === null }
  }, [])

  const resetPassword = useCallback(async (email: string) => {
    if (!supabase) return
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    if (error) throw error
  }, [])

  const signOut = useCallback(async () => {
    setLocalSignedIn(false)
    if (supabase) await supabase.auth.signOut()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      // With a saved session, wait for the role too, so the tabs never flash before the admin check.
      ready: ready && (!session || role !== null),
      signedIn: supabase ? session !== null && role !== null : localSignedIn,
      user: session ? { email: session.user.email ?? null, name: (session.user.user_metadata?.name as string | undefined) ?? null } : null,
      ownerKey: session?.user.id ?? 'dev',
      devMode: !supabase, role, adminBlocked, clearAdminBlocked, signIn, signUp, resetPassword, signOut }),
    [ready, session, role, adminBlocked, clearAdminBlocked, localSignedIn, signIn, signUp, resetPassword, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
