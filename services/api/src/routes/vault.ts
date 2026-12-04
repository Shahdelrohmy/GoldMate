import { Router } from 'express'
import type { GoldRecordFields, VaultRepo } from '../db/vault.js'
import type { ZakatRepo } from '../db/zakat.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { addRecord, deleteRecord, getRecord, getSummary, listRecords, updateRecord } from '../services/vault.js'
import { createRecordSchema, updateRecordSchema } from '../services/vaultInput.js'
import { refreshHawl } from '../services/zakat.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function vaultRouter(verify: TokenVerifier, repo: VaultRepo, zakatRepo?: ZakatRepo): Router {
  const router = Router()
  const auth = requireAuth(verify)

  // A change in the Vault can start or reset the hawl (F-14). The Vault change is already saved,
  // so a failure here is only logged (no details, AGENTS.md) and never fails the request.
  async function refreshZakat(userId: string): Promise<void> {
    if (!zakatRepo) return

    try {
      await refreshHawl(repo, zakatRepo, userId)
    } catch {
      console.error('Could not refresh the zakat hawl after a Vault change')
    }
  }

  router.get('/vault/summary', auth, async (_req, res) => {
    res.json(await getSummary(repo, currentUser(res).id))
  })

  router.get('/vault/records', auth, async (_req, res) => {
    res.json(await listRecords(repo, currentUser(res).id))
  })

  router.post('/vault/records', auth, async (req, res) => {
    const userId = currentUser(res).id
    const input = createRecordSchema.parse(req.body ?? {})
    const record = await addRecord(repo, userId, input)
    await refreshZakat(userId)
    res.status(201).json(record)
  })

  router.get('/vault/records/:id', auth, async (req, res) => {
    res.json(await getRecord(repo, currentUser(res).id, String(req.params['id'])))
  })

  router.patch('/vault/records/:id', auth, async (req, res) => {
    const userId = currentUser(res).id
    // Zod leaves absent fields out of the result, so only the sent fields are updated.
    const changes = updateRecordSchema.parse(req.body ?? {}) as Partial<GoldRecordFields>
    const record = await updateRecord(repo, userId, String(req.params['id']), changes)
    await refreshZakat(userId)
    res.json(record)
  })

  router.delete('/vault/records/:id', auth, async (req, res) => {
    const userId = currentUser(res).id
    await deleteRecord(repo, userId, String(req.params['id']))
    await refreshZakat(userId)
    res.status(204).end()
  })

  return router
}