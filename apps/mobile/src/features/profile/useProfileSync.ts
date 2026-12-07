import { useEffect, useRef, useState } from 'react'
import { getActivityConsent } from '../../api'
import { supabase } from '../../lib/supabase'
import { useLanguage } from '../../i18n'
import type { Preferences } from '../../types'
import { useAuth } from '../auth/AuthProvider'
import { usePreferences } from '../settings/usePreferences'

type ProfileFields = {
  language?: 'ar' | 'en'
  jewelryOpinion?: 'include' | 'exclude'
  priceAlerts?: boolean
  zakatReminders?: boolean
}

/** Saves the allowed profile fields to the `profiles` row. Role is never sent: the server owns it. */
export async function saveProfileFields(fields: ProfileFields): Promise<boolean> {
  if (!supabase) return false
  const { data } = await supabase.auth.getUser()
  if (!data.user) return false
  const update: Record<string, string | boolean> = {}
  if (fields.language) update.language = fields.language
  if (fields.jewelryOpinion) update.jewelry_zakat_opinion = fields.jewelryOpinion
  if (fields.priceAlerts !== undefined) update.notify_price_alerts = fields.priceAlerts
  if (fields.zakatReminders !== undefined) update.notify_zakat_reminders = fields.zakatReminders
  if (Object.keys(update).length === 0) return true
  const { error } = await supabase.from('profiles').update(update).eq('id', data.user.id)
  return !error
}

/**
 * What the server already knows about this user. A value that was never chosen is NULL on the server and is left out here,
 * so the phone keeps its own default instead of the server overwriting it.
 */
export async function loadProfilePreferences(): Promise<Partial<Preferences>> {
  if (!supabase) return {}
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return {}
  const { data } = await supabase
    .from('profiles')
    .select('jewelry_zakat_opinion, notify_price_alerts, notify_zakat_reminders')
    .eq('id', auth.user.id)
    .maybeSingle()
  const found: Partial<Preferences> = {}
  if (data?.jewelry_zakat_opinion === 'include' || data?.jewelry_zakat_opinion === 'exclude') found.jewelryOpinion = data.jewelry_zakat_opinion
  if (typeof data?.notify_price_alerts === 'boolean') found.priceAlerts = data.notify_price_alerts
  if (typeof data?.notify_zakat_reminders === 'boolean') found.zakatReminders = data.notify_zakat_reminders
  // The analytics toggle is the `activity_tracking` consent, kept in the consents log by the API.
  found.analyticsConsent = await getActivityConsent().catch(() => false)
  return found
}

/**
 * After sign-in: first take what the server already has (so a new phone or a re-install does not overwrite saved choices with defaults),
 * then keep the profile up to date whenever language or a preference changes.
 */
export function useProfileSync() {
  const { signedIn } = useAuth()
  const { language } = useLanguage()
  const { preferences, update } = usePreferences()
  const [loaded, setLoaded] = useState(false)
  const latest = useRef(preferences)
  latest.current = preferences

  useEffect(() => {
    if (!signedIn) {
      setLoaded(false)
      return
    }
    let cancelled = false
    loadProfilePreferences()
      .then((remote) => !cancelled && update({ ...latest.current, ...remote }))
      .catch(() => {})
      .finally(() => !cancelled && setLoaded(true))
    return () => {
      cancelled = true
    }
  }, [signedIn, update])

  useEffect(() => {
    if (!signedIn || !loaded) return
    saveProfileFields({
      language,
      jewelryOpinion: preferences.jewelryOpinion,
      priceAlerts: preferences.priceAlerts,
      zakatReminders: preferences.zakatReminders,
    }).catch(() => {})
  }, [signedIn, loaded, language, preferences.jewelryOpinion, preferences.priceAlerts, preferences.zakatReminders])
}
