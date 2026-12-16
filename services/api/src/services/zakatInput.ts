import { z } from 'zod'
import { todayInEgypt } from './vaultInput.js'

// Request body of POST /zakat/payments. Rules: see the contract in contracts/openapi.yaml.
// Unknown fields (for example `user_id`) are dropped, so the app can never set them.
export const zakatPaymentSchema = z.object({
  paid_on: z.iso
    .date('paid_on must be a real date (YYYY-MM-DD)')
    .refine((v) => v <= todayInEgypt(), 'paid_on cannot be in the future'),
  amount_piasters: z
    .int('amount_piasters must be a whole number')
    .min(1, 'amount_piasters must be at least 1'),
})

export type ZakatPaymentInput = z.infer<typeof zakatPaymentSchema>