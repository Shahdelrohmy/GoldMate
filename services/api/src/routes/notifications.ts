import { Router, type Request, type Response } from 'express'
import type { NotificationsRepo } from '../db/notifications.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { listNotifications, markRead, readSchema } from '../services/notifications.js'

// HTTP only. Every signed-in user reads and marks only their own notifications.
export function notificationsRouter(verify: TokenVerifier, repo: NotificationsRepo): Router {
  const router = Router()
  const signedIn = requireAuth(verify)

  router.get('/notifications', signedIn, async (_req: Request, res: Response) => {
    res.json(await listNotifications(repo, currentUser(res).id))
  })
  router.post('/notifications/read', signedIn, async (req: Request, res: Response) => {
    res.json(await markRead(repo, currentUser(res).id, readSchema.parse(req.body ?? {}).id))
  })
  return router
}
