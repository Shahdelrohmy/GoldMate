import { useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { useLanguage } from '../../i18n'
import { useAuth } from '../auth/AuthProvider'
import { usePreferences } from '../settings/usePreferences'

/** Saves the allowed profile fields (language, jewelry zakat opinion) to the `profiles` row. Role is never sent: the server owns it. */
export async function saveProfileFields(fields: { language?: 'ar' | 'en'; jewelryOpinion?: 'include' | 'exclude' }): Promise<boolean> {
  if (!supabase) return false
  const { data } = await supabase.auth.getUser()
  if (!data.user) return false
  const update: Record<string, string> = {}
  if (fields.language) update.language = fields.language
  if (fields.jewelryOpinion) update.jewelry_zakat_opinion = fields.jewelryOpinion
  if (Object.keys(update).length === 0) return true
  const { error } = await supabase.from('profiles').update(update).eq('id', data.user.id)
  return !error
}

/** Once per sign-in and whenever language or the jewelry opinion changes, copy them from the phone to the profile. */
export function useProfileSync() {
  const { signedIn } = useAuth()
  const { language } = useLanguage()
  const { preferences } = usePreferences()
  useEffect(() => {
    if (!signedIn) return
    saveProfileFields({ language, jewelryOpinion: preferences.jewelryOpinion }).catch(() => {})
  }, [signedIn, language, preferences.jewelryOpinion])
}
