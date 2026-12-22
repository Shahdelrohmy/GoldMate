import { useRouter } from 'expo-router'
import { useState } from 'react'
import { getConsents, setConsent } from '../api'
import { useAuth } from '../features/auth/AuthProvider'
import { useAsyncData } from '../hooks/use-async-data'
import { ConsentsScreen } from '../screens/ConsentsScreen'
import { goBack } from '../utils/navigation'

export default function ConsentsRoute() {
  const router = useRouter()
  const { ownerKey } = useAuth()
  const { data, status, retry, refresh } = useAsyncData(() => getConsents(ownerKey), [ownerKey])
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const granted = (type: string) => data?.find((c) => c.consent_type === type)?.granted ?? false

  return (
    <ConsentsScreen
      status={status}
      privacy={granted('privacy')}
      tracking={granted('activity_tracking')}
      saving={saving}
      failed={failed}
      onBack={() => goBack(router)}
      onRetry={retry}
      onChange={async (type, next) => {
        setSaving(true)
        setFailed(false)
        try {
          await setConsent(ownerKey, type, next)
          // The switch shows what the server has, so it is read again instead of guessed.
          await refresh()
        } catch {
          setFailed(true)
        } finally {
          setSaving(false)
        }
      }}
    />
  )
}
