import { z } from 'zod'

// Request body of POST /me/consents. Rules: contracts/openapi.yaml.
// Unknown fields (for example `policy_version`) are dropped: the API sets the version itself.
export const setConsentSchema = z.object({
  consent_type: z.enum(['privacy', 'activity_tracking'], { error: 'consent_type must be privacy or activity_tracking' }),
  granted: z.boolean('granted must be true or false'),
})

export type SetConsentInput = z.infer<typeof setConsentSchema>