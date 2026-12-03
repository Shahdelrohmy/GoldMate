import { Router } from 'express'
import type { GoldRecordFields, VaultRepo } from '../db/vault.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { addRecord, deleteRecord, getRecord, getSummary, listRecords, updateRecord } from '../services/vault.js'
import { createRecordSchema, updateRecordSchema } from '../services/vaultInput.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function vaultRouter(verify: TokenVerifier, repo: VaultRepo): Router {
  const router = Router()
  const auth = requireAuth(verify)

  router.get('/vault/summary', auth, async (_req, res) => {
    res.json(await getSummary(repo, currentUser(res).id))
  })

  router.get('/vault/records', auth, async (_req, res) => {
    res.json(await listRecords(repo, currentUser(res).id))
  })

  router.post('/vault/records', auth, async (req, res) => {
    const input = createRecordSchema.parse(req.body ?? {})
    res.status(201).json(await addRecord(repo, currentUser(res).id, input))
  })

  router.get('/vault/records/:id', auth, async (req, res) => {
    res.json(await getRecord(repo, currentUser(res).id, String(req.params['id'])))
  })

  router.patch('/vault/records/:id', auth, async (req, res) => {
    // Zod leaves absent fields out of the result, so only the sent fields are updated.
    const changes = updateRecordSchema.parse(req.body ?? {}) as Partial<GoldRecordFields>
    res.json(await updateRecord(repo, currentUser(res).id, String(req.params['id']), changes))
  })

  router.delete('/vault/records/:id', auth, async (req, res) => {
    await deleteRecord(repo, currentUser(res).id, String(req.params['id']))
    res.status(204).end()
  })

  return router
}
