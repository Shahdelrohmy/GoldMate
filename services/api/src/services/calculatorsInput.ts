import { z } from 'zod'

// Request bodies of /calculators/*. Rules: contracts/openapi.yaml.
// Unknown fields are dropped. The weight rules are the same as for a Gold Record.

const MAX_WEIGHT_G = 9_999_999.999

const piece = {
  weight_g: z
    .number('weight_g must be a number')
    .min(0.001, 'weight_g must be at least 0.001')
    .max(MAX_WEIGHT_G, 'weight_g is too large')
    .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, 'weight_g allows at most 3 decimals'),
  karat: z.union([z.literal(24), z.literal(21), z.literal(18)], { error: 'karat must be 24, 21 or 18' }),
}

function piasters(name: string) {
  return z.int(`${name} must be a whole number`).min(0, `${name} cannot be negative`)
}

export const buySellSchema = z.object({
  ...piece,
  making_charge_piasters: piasters('making_charge_piasters').nullable().optional(),
})

export const breakEvenSchema = z.object({
  ...piece,
  purchase_price_piasters: piasters('purchase_price_piasters'),
})

export const makingChargeSchema = z.object({
  ...piece,
  total_price_piasters: piasters('total_price_piasters'),
})

export type BuySellInput = z.infer<typeof buySellSchema>
export type BreakEvenInput = z.infer<typeof breakEvenSchema>
export type MakingChargeInput = z.infer<typeof makingChargeSchema>