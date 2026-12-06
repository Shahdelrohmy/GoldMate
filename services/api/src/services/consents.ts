import { z } from 'zod'
import type { ConsentRow, ConsentsRepo, ConsentType } from '../db/consents.js'
import { AppError } from '../middleware/error.js'
import type { SetConsentInput } from './consentsInput.js'

// Consent rules (F-05). HTTP lives in routes/, queries in db/.
// Privacy and activity tracking are two separate consents. Rows are only appended:
// the current state of a type is its newest row.

/** app_settings key of the current privacy policy version. Edited by the Admin. */
export const POLICY_VERSION_SETTING_KEY = 'consent_policy_version'

export const CONSENT_TYPES: readonly ConsentType[] = ['privacy', 'activity_tracking']

export type ConsentState = {
  consent_type: ConsentType
  granted: boolean
  policy_version: string | null
  created_at: string | null
}

function toState(row: ConsentRow): ConsentState {
  return {
    consent_type: row.consent_type,
    granted: row.granted,
    policy_version: row.policy_version,
    created_at: row.created_at,
  }
}

/** Both types, always. A type with no row yet is granted: false. On equal times the later row of the list wins. */
export function currentConsents(rows: readonly ConsentRow[]): ConsentState[] {
  return CONSENT_TYPES.map((type) => {
    let newest: ConsentRow | null = null

    for (const row of rows) {
      if (row.consent_type === type && (newest === null || Date.parse(row.created_at) >= Date.parse(newest.created_at))) {
        newest = row
      }
    }

    return newest ? toState(newest) : { consent_type: type, granted: false, policy_version: null, created_at: null }
  })
}

export async function getConsents(repo: ConsentsRepo, userId: string): Promise<ConsentState[]> {
  return currentConsents(await repo.list(userId))
}

/** Grants or withdraws one consent by appending a row with the current policy version. Never guesses the version. */
export async function setConsent(repo: ConsentsRepo, userId: string, input: SetConsentInput): Promise<ConsentState> {
  const version = z.string().min(1).safeParse(await repo.setting(POLICY_VERSION_SETTING_KEY))

  if (!version.success) {
    console.error(`app_settings.${POLICY_VERSION_SETTING_KEY} is missing or not valid`)
    throw new AppError(500, 'internal_error', 'Something went wrong')
  }

  return toState(
    await repo.add(userId, {
      consent_type: input.consent_type,
      granted: input.granted,
      policy_version: version.data,
    }),
  )
}