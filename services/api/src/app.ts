import express, { type Express } from 'express'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { VaultRepo } from './db/vault.js'
import { errorHandler, notFound } from './middleware/error.js'
import { calculatorsRouter } from './routes/calculators.js'
import { healthRouter } from './routes/health.js'
import { meRouter } from './routes/me.js'
import { pricesRouter } from './routes/prices.js'
import { vaultRouter } from './routes/vault.js'
import type { TokenVerifier } from './services/auth.js'

// Builds the Express app. No listening and no env reads here, so tests can create it freely.
export function createApp(deps: {
  verifyToken: TokenVerifier
  supabase?: SupabaseClient
  vaultRepo?: VaultRepo
}): Express {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '1mb' }))

  app.use(healthRouter())
  app.use(meRouter(deps.verifyToken))
  if (deps.supabase) app.use(pricesRouter(deps.verifyToken, deps.supabase))
  if (deps.vaultRepo) app.use(vaultRouter(deps.verifyToken, deps.vaultRepo))
  if (deps.vaultRepo) app.use(calculatorsRouter(deps.verifyToken, deps.vaultRepo))
  // Next routers go here: zakat (see contracts/openapi.yaml).

  app.use(notFound)
  app.use(errorHandler)
  return app
}