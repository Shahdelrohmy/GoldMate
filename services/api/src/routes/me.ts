import { Router } from 'express'
import type { AccountRepo } from '../db/account.js'
import type { ConsentsRepo } from '../db/consents.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import { deleteMyAccount, exportMyData } from '../services/account.js'
import type { TokenVerifier } from '../services/auth.js'

// Who am I? Also the simplest way to test that a Supabase token and the role lookup work.
// Plus the account rights of F-05: export my data, delete my account.
export function meRouter(verify: TokenVerifier, account?: AccountRepo, consents?: ConsentsRepo): Router {
  const router = Router()
  const auth = requireAuth(verify)

  router.get('/me', auth, (_req, res) => {
    const user = currentUser(res)
    res.status(200).json({ id: user.id, role: user.role })
  })

  if (account && consents) {
    router.get('/me/export', auth, async (_req, res) => {
      res.json(await exportMyData(account, consents, currentUser(res).id))
    })

    router.delete('/me', auth, async (_req, res) => {
      await deleteMyAccount(account, currentUser(res).id)
      res.status(204).end()
    })
  }

  return router
}
