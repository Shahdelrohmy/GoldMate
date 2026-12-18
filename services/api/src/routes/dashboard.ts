import { Router, type Request, type Response } from 'express'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getDashboard, type DashboardDeps } from '../services/dashboard.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function dashboardRouter(verify: TokenVerifier, deps: DashboardDeps): Router {
  const router = Router()

  router.get('/shops/me/dashboard', requireAuth(verify), requireRole('shop'), async (_req: Request, res: Response) => {
    res.json(await getDashboard(deps, currentUser(res).id))
  })

  return router
}
