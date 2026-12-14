import { useRouter } from 'expo-router'
import { useState } from 'react'
import { setConsent } from '../api'
import { useAuth } from '../features/auth/AuthProvider'
import { PrivacyPromptScreen } from '../screens/ConsentsScreen'

export default function PrivacyRoute() {
  const router = useRouter()
  const { ownerKey } = useAuth()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <PrivacyPromptScreen
      saving={saving}
      failed={failed}
      onSkip={() => router.back()}
      onAnswer={async (granted) => {
        setSaving(true)
        setFailed(false)
        try {
          await setConsent(ownerKey, 'privacy', granted)
          router.back()
        } catch {
          setFailed(true)
          setSaving(false)
        }
      }}
    />
  )
}
