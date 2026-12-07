import { Router } from 'express'
import type { ConsentsRepo } from '../db/consents.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getConsents, setConsent } from '../services/consents.js'
import { setConsentSchema } from '../services/consentsInput.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function consentsRouter(verify: TokenVerifier, repo: ConsentsRepo): Router {
  const router = Router()
  const auth = requireAuth(verify)

  router.get('/me/consents', auth, async (_req, res) => {
    res.json({ consents: await getConsents(repo, currentUser(res).id) })
  })

  router.post('/me/consents', auth, async (req, res) => {
    const input = setConsentSchema.parse(req.body ?? {})
    res.status(201).json(await setConsent(repo, currentUser(res).id, input))
  })

  return router
}