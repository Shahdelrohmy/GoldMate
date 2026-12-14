// Consents (F-05): privacy and activity tracking are two separate consents (GET/POST /me/consents).
import AsyncStorage from '@react-native-async-storage/async-storage'
import { apiFetch, USE_MOCK } from './client'
import type { ConsentStateDto, ConsentType } from './contract'

const MOCK_KEY = '@goldmate_mock_consents:'

const emptyConsent = (consent_type: ConsentType): ConsentStateDto => ({ consent_type, granted: false, policy_version: null, created_at: null })

/** Always both types. `created_at: null` means the user never answered. `owner` only separates users in mock mode. */
export async function getConsents(owner: string): Promise<ConsentStateDto[]> {
  if (USE_MOCK) {
    const raw = await AsyncStorage.getItem(MOCK_KEY + owner)
    return raw ? (JSON.parse(raw) as ConsentStateDto[]) : [emptyConsent('privacy'), emptyConsent('activity_tracking')]
  }
  return (await apiFetch<{ consents: ConsentStateDto[] }>('/me/consents')).consents
}

/** Appends one consent row. The server sets the policy version itself. */
export async function setConsent(owner: string, type: ConsentType, granted: boolean): Promise<ConsentStateDto> {
  if (USE_MOCK) {
    const next: ConsentStateDto = { consent_type: type, granted, policy_version: 'mock', created_at: new Date().toISOString() }
    const all = (await getConsents(owner)).map((c) => (c.consent_type === type ? next : c))
    await AsyncStorage.setItem(MOCK_KEY + owner, JSON.stringify(all))
    return next
  }
  return apiFetch<ConsentStateDto>('/me/consents', { method: 'POST', body: { consent_type: type, granted } })
}
