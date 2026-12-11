import { z } from 'zod'
import type { AdminRepo } from '../db/admin.js'
import { AppError } from '../middleware/error.js'

// Making charge ranges used by the price check (F-16). The numbers come from real shops, never from code.

/** At most `places` decimals, matching the database columns. */
const decimals = (places: number) => (v: number) => Math.abs(v * 10 ** places - Math.round(v * 10 ** places)) < 1e-6

const weight = (name: string) =>
  z.number(`${name} must be a number`).min(0, `${name} cannot be negative`).max(9_999_999.999, `${name} is too large`)
    .refine(decimals(3), `${name} allows at most 3 decimals`)

const percent = (name: string) =>
  z.number(`${name} must be a number`).min(0, `${name} cannot be negative`).max(9999.99, `${name} is too large`)
    .refine(decimals(2), `${name} allows at most 2 decimals`)

const fields = {
  piece_type: z.enum(['coin', 'bar'], { error: 'piece_type must be coin or bar' }),
  min_weight_g: weight('min_weight_g'),
  max_weight_g: weight('max_weight_g'),
  min_pct: percent('min_pct'),
  max_pct: percent('max_pct'),
  source_note: z.string().max(500, 'source_note is too long').nullable(),
}

const rangeSchema = z
  .object({ ...fields, source_note: fields.source_note.default(null) })
  .refine((v) => v.max_weight_g >= v.min_weight_g, 'max_weight_g must be at least min_weight_g')
  .refine((v) => v.max_pct >= v.min_pct, 'max_pct must be at least min_pct')

const changesSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change')

const notFound = () => new AppError(404, 'not_found', 'Price range not found')

export function listRanges(repo: AdminRepo) {
  return repo.listRanges()
}

export function addRange(repo: AdminRepo, body: unknown) {
  return repo.insertRange(rangeSchema.parse(body))
}

/** The rules apply to the range as it will be after the change, not only to the fields that were sent. */
export async function changeRange(repo: AdminRepo, id: string, body: unknown) {
  const changes = changesSchema.parse(body)
  const current = await repo.findRange(id)
  if (!current) throw notFound()

  // rangeSchema drops id and updated_at.
  const updated = await repo.updateRange(id, rangeSchema.parse({ ...current, ...changes }))
  if (!updated) throw notFound()
  return updated
}

export async function removeRange(repo: AdminRepo, id: string): Promise<void> {
  if (!(await repo.deleteRange(id))) throw notFound()
}
